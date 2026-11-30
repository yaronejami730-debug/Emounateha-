#!/usr/bin/env node
/* PORTE DE DÉPLOIEMENT — à lancer AVANT tout déploiement (voir DEPLOIEMENT.md).
   Lance toute la batterie de tests des paiements (serveurs jetables, Stripe TEST, aucun vrai paiement, aucun vrai mail),
   le contrôle de chaque page sur chaque téléphone, le contrôle de rapidité, le contrôle des polices et la veille Légifrance.
   Si TOUT passe et que l'arbre git est propre, écrit le laissez-passer `.deploiement-verifie` (commit + date).
   Au moindre échec ou doute : pas de laissez-passer, code de sortie 1, on ne déploie pas.

   DURÉE (Yarone, 29 nov 2026 : « le déploiement dure au maximum 10 minutes ») : la porte doit tenir en 5 minutes environ.
   Pour cela tout tourne EN MÊME TEMPS : les tests de paiement entre eux (deux tests qui utilisent le même port local passent l'un après
   l'autre), et le contrôle des téléphones à côté ; la rapidité est mesurée ensuite, machine au calme, pour ne pas fausser les temps.
   Aucun contrôle n'est retiré ni allégé pour gagner du temps. `--serie` relance tout l'un après l'autre (pour chercher un test instable). */
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const RACINE = path.join(__dirname, '..'), TESTS = path.join(RACINE, 'local-stripe-test', 'tests'), PASS = path.join(RACINE, '.deploiement-verifie');
const SERIE = process.argv.includes('--serie'), DEBUT = Date.now();
// sortie complète de chaque contrôle, à relire après coup (DEPLOIEMENT.md, étape 3 : preuve des reçus de mensualités)
const JOURNAUX = path.join(os.tmpdir(), 'porte-deploiement'); fs.mkdirSync(JOURNAUX, { recursive: true });
const garder = (nom, sortie) => { try { fs.writeFileSync(path.join(JOURNAUX, nom.replace(/\.js$/, '') + '.log'), sortie); } catch (e) {} };
const git = a => spawnSync('git', a, { cwd: RACINE, encoding: 'utf8' }).stdout.trim();
try { fs.unlinkSync(PASS); } catch (e) {}                       // l'ancien laissez-passer ne vaut plus rien
const problemes = [], avertissements = [];
/* libère les ports des serveurs JETABLES des tests (3183 à 3199, ou seulement ceux d'un test) : un test laisse parfois son serveur allumé
   et bloque le suivant. On ne tue que `node server.js` lancé avec MAIL_SIMULATE=1 et un dossier de données temporaire (jamais un vrai serveur). */
function libererPorts(ports) {
  const cibles = ports && ports.length ? ports.map(p => '-iTCP:' + p) : ['-iTCP:3183-3199'];
  const l = spawnSync('lsof', ['-nP', ...cibles, '-sTCP:LISTEN', '-t'], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
  for (const pid of new Set(l)) { const e = spawnSync('ps', ['eww', '-p', pid], { encoding: 'utf8' }).stdout; if (/MAIL_SIMULATE=1/.test(e) && /DATA_DIR=\/(var\/folders|tmp|private)/.test(e)) { try { process.kill(Number(pid)); } catch (x) {} } }
}
// lance une commande sans bloquer les autres ; délai dépassé = on la tue (et c'est un échec)
const lancer = (args, cwd, delai) => new Promise(res => {
  const t0 = Date.now(); let out = '', fini = false;
  const c = spawn('node', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  const rendre = code => { if (fini) return; fini = true; clearTimeout(minuteur); res({ code, sortie: out, s: Math.round((Date.now() - t0) / 1000) }); };
  const minuteur = setTimeout(() => { out += '\nDÉLAI DÉPASSÉ (' + Math.round(delai / 1000) + ' s) : contrôle arrêté'; try { c.kill('SIGKILL'); } catch (e) {} rendre(-2); }, delai);
  c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; });
  c.on('error', e => { out += '\n' + e.message; rendre(-1); }); c.on('close', rendre);
});

libererPorts();
const sale = git(['status', '--porcelain']);
if (sale) problemes.push('arbre git non propre (fichiers modifiés ou non suivis) : committer d\'abord, on déploie exactement ce qui est testé :\n' + sale.split('\n').slice(0, 12).map(l => '     ' + l).join('\n'));
{ const qui = (spawnSync('vercel', ['whoami'], { cwd: RACINE, encoding: 'utf8', timeout: 30000 }).stdout || '').trim().split('\n').pop();   // le bon compte Vercel (30 nov 2026 : la CLI était sur un autre compte de Yarone)
  if (qui !== 'emounateha770-1135') problemes.push('compte Vercel « ' + (qui || 'inconnu') + ' » au lieu de « emounateha770-1135 » : se reconnecter avec « vercel login » avant tout déploiement'); }
if (!fs.existsSync(path.join(RACINE, 'local-stripe-test', '.env'))) problemes.push('local-stripe-test/.env absent : impossible de lancer les tests Stripe TEST');
let total = 0, echecs = 0;

/* 1. Tests des paiements, reçus, mensualités, commission… (local-stripe-test/tests). Chaque fichier DOIT s'exécuter, avec zéro échec. */
const fichiers = fs.readdirSync(TESTS).filter(f => f.endsWith('.js')).sort();
async function paiements() {
  // ports locaux de chaque test (3183 à 3199), lus dans son code : deux tests qui partagent un port ne tournent jamais ensemble
  const attente = fichiers.map(f => ({ f, ports: [...new Set(fs.readFileSync(path.join(TESTS, f), 'utf8').match(/\b31[89]\d\b/g) || [])] }));
  attente.sort((a, b) => b.ports.length - a.ports.length);   // d'abord ceux qui démarrent un serveur (les plus longs)
  const enCours = new Map(), MAX = SERIE ? 1 : 5, rendus = [];
  // on ne libère QUE les ports du test qui démarre ou finit (jamais tous : on tuerait les serveurs des tests en cours)
  const liberer = t => { if (t.ports.length) libererPorts(t.ports); };
  await new Promise(fin => {
    const avancer = () => {
      if (!attente.length && !enCours.size) return fin();
      for (let i = 0; i < attente.length && enCours.size < MAX; i++) {
        const t = attente[i];
        if ([...enCours.values()].some(e => e.ports.some(p => t.ports.includes(p)))) continue;
        attente.splice(i, 1); i--; enCours.set(t.f, t); liberer(t);
        lancer([path.join(TESTS, t.f)], path.join(RACINE, 'local-stripe-test'), 600000).then(r => { enCours.delete(t.f); liberer(t); rendus.push({ ...t, ...r }); avancer(); });
      }
    };
    avancer();
  });
  for (const r of rendus.sort((a, b) => a.f.localeCompare(b.f))) {
    garder(r.f, r.sortie);
    const nbEchecs = (r.sortie.match(/^\s*ECHEC/gm) || []).length, nbOk = (r.sortie.match(/^\s*ok\s/gm) || []).length, bon = r.code === 0 && nbEchecs === 0 && nbOk > 0;
    total += nbOk + nbEchecs; echecs += nbEchecs;
    console.log((bon ? ' PASSE ' : ' ÉCHEC ') + r.f.padEnd(28) + nbOk + ' ok, ' + nbEchecs + ' échec  (' + r.s + ' s)');
    if (!bon) { problemes.push(r.f + ' : ' + (nbOk === 0 ? 'aucun contrôle exécuté (le test ne tourne pas : c\'est un échec)' : r.code !== 0 && !nbEchecs ? 'sortie anormale (code ' + r.code + ')' : nbEchecs + ' contrôle(s) en échec')); console.log(r.sortie.split('\n').filter(l => /ECHEC|Error|erreur|DÉLAI/i.test(l)).slice(0, 10).map(l => '       ' + l.trim()).join('\n')); }
  }
  if (rendus.length !== fichiers.length) problemes.push('tests de paiement : ' + rendus.length + ' fichiers exécutés sur ' + fichiers.length + ' (un test qui ne tourne pas est un échec)');
}

/* 2. Règles n° 1 et n° 2 : chaque page du site sur chaque téléphone (≈ 45 modèles), cover jamais coupé, aucun débordement.
      Captures des pages KO dans le dossier temporaire « affichage-telephones ». Un seul KO = pas de déploiement.
   3. Règle n° 4 : rapidité de chaque page et de la page de don, mesurée APRÈS le contrôle des téléphones (machine au calme). */
let lignesAffichage = '', lignesRapidite = '';
async function affichagePuisRapidite() {
  let r = await lancer([path.join(__dirname, 'verifier-affichage-telephones.js'), '--gamme', 'toutes', '--paralleles', SERIE ? '4' : '6', '--captures', 'ko', '--sortie', path.join(os.tmpdir(), 'affichage-telephones')], RACINE, 900000);
  garder('affichage-telephones', r.sortie);
  let kos = r.sortie.split('\n').filter(l => /^KO /.test(l)), oks = r.sortie.split('\n').filter(l => /^ok /.test(l)), bon = r.code === 0 && !kos.length && oks.length > 0;
  lignesAffichage = (bon ? ' PASSE ' : ' ÉCHEC ') + 'affichage téléphones'.padEnd(28) + oks.length + ' modèles ok, ' + kos.length + ' KO  (' + r.s + ' s)';
  if (!bon) { problemes.push('affichage téléphones : ' + (oks.length + kos.length === 0 ? 'le contrôle ne tourne pas (c\'est un échec)' : kos.length + ' modèle(s) KO') + ' — voir node scripts/verifier-affichage-telephones.js'); lignesAffichage += '\n' + r.sortie.split('\n').filter(l => /^KO |→|DÉLAI/.test(l)).slice(0, 15).map(l => '       ' + l.trim()).join('\n'); }
  else total += oks.length;
  r = await lancer([path.join(__dirname, 'verifier-rapidite.js')], RACINE, 600000);
  garder('rapidite', r.sortie);
  kos = r.sortie.split('\n').filter(l => /^KO /.test(l)); oks = r.sortie.split('\n').filter(l => /^ok /.test(l)); bon = r.code === 0 && !kos.length && oks.length > 0;
  lignesRapidite = (bon ? ' PASSE ' : ' ÉCHEC ') + 'rapidité des pages'.padEnd(28) + oks.length + ' pages ok, ' + kos.length + ' KO  (' + r.s + ' s)';
  if (!bon) { problemes.push('rapidité : ' + (oks.length + kos.length === 0 ? 'le contrôle ne tourne pas (c\'est un échec)' : kos.length + ' page(s) trop lente(s) ou trop lourde(s)') + ' — voir node scripts/verifier-rapidite.js'); lignesRapidite += '\n' + r.sortie.split('\n').filter(l => /^KO |→|DÉLAI|ECHEC/.test(l)).slice(0, 12).map(l => '       ' + l.trim()).join('\n'); }
  else total += oks.length;
}

/* 5. Règle n° 6 : polices. Le français dans la même police que « Émounatéha » de l'accueil, l'hébreu dans la même police que « אמונתך »,
      sur chaque page du site, la page de don et l'espace donateur (police RÉELLEMENT affichée, demandée à Chrome). */
let lignePolices = '';
async function polices() {
  const r = await lancer([path.join(__dirname, 'verifier-polices.js')], RACINE, 300000);
  garder('polices', r.sortie);
  const kos = r.sortie.split('\n').filter(l => /^KO /.test(l)), oks = r.sortie.split('\n').filter(l => /^ok /.test(l)), bon = r.code === 0 && !kos.length && oks.length > 0;
  lignePolices = (bon ? ' PASSE ' : ' ÉCHEC ') + 'polices (français / hébreu)'.padEnd(28) + oks.length + ' pages ok, ' + kos.length + ' KO  (' + r.s + ' s)';
  if (!bon) { problemes.push('polices : ' + (oks.length + kos.length === 0 ? 'le contrôle ne tourne pas (c\'est un échec)' : kos.length + ' page(s) avec une autre police') + ' — voir node scripts/verifier-polices.js'); lignePolices += '\n' + r.sortie.split('\n').filter(l => /^KO |→|ECHEC|DÉLAI/.test(l)).slice(0, 12).map(l => '       ' + l.trim()).join('\n'); }
  else total += oks.length;
}

/* 6. Syntaxe de tout le JavaScript servi aux visiteurs (un script cassé = un bouton ou un formulaire qui disparaît). Quelques secondes. */
let ligneSyntaxe = '';
async function syntaxe() {
  const r = await lancer([path.join(__dirname, 'verifier-syntaxe.js')], RACINE, 120000); garder('syntaxe', r.sortie);
  const bon = r.code === 0 && /TOUT OK/.test(r.sortie);
  ligneSyntaxe = (bon ? ' PASSE ' : ' ÉCHEC ') + 'syntaxe JavaScript'.padEnd(28) + r.sortie.trim().split('\n').pop();
  if (!bon) { problemes.push('syntaxe JavaScript : ' + r.sortie.trim().split('\n').pop()); ligneSyntaxe += '\n' + r.sortie.split('\n').filter(l => /^KO /.test(l)).slice(0, 10).map(l => '       ' + l.trim()).join('\n'); }
}

/* 4. Veille légale des reçus CERFA sur Légifrance (API PISTE). Changement → mail d'alerte à l'association, la porte reste ouverte.
      Identifiants PISTE absents → avertissement (décision de Yarone du 29 nov 2026). Identifiants présents mais contrôle impossible → porte fermée. */
let ligneLegifrance = '';
async function legifrance() {
  const r = await lancer([path.join(__dirname, 'veille-legifrance.js')], RACINE, 180000), sortie = r.sortie, bon = r.code === 0, nonFaite = r.code === 3;   // 3 = identifiants PISTE absents
  ligneLegifrance = (bon ? ' PASSE ' : nonFaite ? ' AVERT. ' : ' ÉCHEC ') + 'veille Légifrance (CERFA)'.padEnd(28) + (bon ? (/CHANGÉ/.test(sortie) ? 'changement détecté, association prévenue' : 'aucun changement') : nonFaite ? 'NON FAITE : identifiants PISTE absents' : sortie.trim().split('\n').pop());
  if (nonFaite) avertissements.push('veille Légifrance NON FAITE : identifiants PISTE absents. Les règles du CERFA n\'ont PAS été comparées à Légifrance pour ce déploiement. Créer le compte sur piste.gouv.fr et renseigner PISTE_CLIENT_ID / PISTE_CLIENT_SECRET dans local-stripe-test/.env.');
  else if (!bon) problemes.push('veille Légifrance : ' + sortie.trim().split('\n').pop());
}

(async () => {
  console.log('Porte de déploiement : ' + fichiers.length + ' fichiers de tests de paiement, contrôle des téléphones, rapidité, veille Légifrance' + (SERIE ? ' (en série)' : ' (en parallèle)') + '\n');
  if (SERIE) { await syntaxe(); await paiements(); await affichagePuisRapidite(); await polices(); await legifrance(); }
  else await Promise.all([syntaxe(), paiements(), affichagePuisRapidite().then(polices), legifrance()]);   // polices après la rapidité (mesures au calme)
  libererPorts();
  console.log(ligneSyntaxe + '\n' + lignesAffichage + '\n' + lignesRapidite + '\n' + lignePolices + '\n' + ligneLegifrance);
  const duree = Math.round((Date.now() - DEBUT) / 1000);
  console.log('\nSorties complètes : ' + JOURNAUX);
  console.log('\n' + total + ' contrôles, ' + echecs + ' en échec — porte passée en ' + Math.floor(duree / 60) + ' min ' + (duree % 60) + ' s');
  if (avertissements.length) { console.log('\nAVERTISSEMENTS (à dire à Yarone dans le rapport de déploiement) :'); avertissements.forEach(p => console.log(' ! ' + p)); }
  if (problemes.length) { console.log('\nDÉPLOIEMENT INTERDIT :'); problemes.forEach(p => console.log(' - ' + p)); process.exit(1); }
  fs.writeFileSync(PASS, JSON.stringify({ commit: git(['rev-parse', 'HEAD']), date: new Date().toISOString(), controles: total, duree, avertissements }) + '\n');
  console.log('\nTout passe. Laissez-passer écrit (.deploiement-verifie, commit ' + git(['rev-parse', '--short', 'HEAD']) + '). Il reste à déployer, puis à lancer scripts/verifier-apres-deploiement.js.');
})().catch(e => { console.error('PORTE EN PANNE (c\'est un échec, on ne déploie pas) : ' + (e && e.stack || e)); process.exit(1); });
