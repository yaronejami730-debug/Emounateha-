// DONATEUR HORS DE FRANCE (règle de Yarone du 1er déc 2026, remplace celle du 29 nov) : domicilié hors de France (outre-mer = France)
// → ATTESTATION DE PAIEMENT, jamais de reçu fiscal. C'est le donateur qui le dit : adresse choisie dans les suggestions de la Base Adresse
// Nationale = France ; adresse tapée à la main → « Votre adresse est-elle en France ? Oui / Non ». Le mail l'explique dans sa langue.
// Module d'e-mail copié dans un dossier jetable avec des réglages factices : aucune lecture de la base, aucun envoi.
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  ECHEC', m, c ? '' : JSON.stringify(x === undefined ? null : x).slice(0, 400)); };
const A = require(path.join(ROOT, 'adresse-fr.js'));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hors-france-'));
fs.writeFileSync(path.join(dir, 'mailer.js'), fs.readFileSync(path.join(ROOT, 'mailer.js'), 'utf8').replace('async function settings() {', "async function settings() { return { orgName: 'Émounatéha', publicUrl: 'https://www.emounateha.fr' };"));
module.paths.unshift(path.join(ROOT, 'node_modules'), path.join(ROOT, '..', 'node_modules'));
process.env.NODE_PATH = [path.join(ROOT, 'node_modules'), path.join(ROOT, '..', 'node_modules')].join(path.delimiter); require('module').Module._initPaths();
const m = require(path.join(dir, 'mailer.js'));
const plat = h => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
const opt = { asso: 'Émounatéha', contact: '01 23 45 67 89 · contact@emounateha.fr' };
const don = (cp, ville, langue = 'fr', type = 'particulier') => ({ type, langue, ville, form: { cp, ville, prenom: 'Sarah', nom: 'Lévy' } });
(async () => {
  console.log('\n— Base Adresse / codes postaux (gardés pour la saisie) : outre-mer, CEDEX, lieux-dits = France');
  for (const [cp, v] of [['75011', 'Paris'], ['97400', 'Saint-Denis'], ['97122', 'Jarry'], ['98713', 'Papeete'], ['75800', 'Paris Cedex 08'], ['94210', 'La Varenne Saint Hilaire']]) ok(A.domicile({ cp, ville: v }).france === true, `${cp} ${v} → France`, A.domicile({ cp, ville: v }));
  console.log('\n— La réponse du donateur décide');
  const d = (enFrance, langue = 'fr', type = 'particulier') => ({ type, langue, enFrance });
  ok(A.horsFrance(d('non')) === true, '« Non, pas en France » → attestation de paiement');
  ok(!A.horsFrance(d('oui')) && !A.horsFrance(d('ban')) && !A.horsFrance(d('')), '« Oui », suggestion choisie ou pas de réponse (anciens dons, CRM) → reçu fiscal');
  ok(!A.horsFrance(d('non', 'fr', 'entreprise')), 'don professionnel (SIREN = entreprise française) → toujours le reçu fiscal');
  ok(A.avertissement(d('oui'), opt) === null && A.avertissement(d('ban'), opt) === null, 'donateur en France : aucun message particulier');
  console.log('\n— Langue du donateur');
  ok(A.langue({ prenom: 'שרה', nom: 'Lévy' }, '') === 'he', 'lettres hébraïques tapées → hébreu');
  ok(A.langue({ prenom: 'Sarah' }, 'a=1; em_lang=en') === 'en', 'site en anglais → anglais');
  ok(A.langue({ prenom: 'Sarah' }, '') === 'fr', 'par défaut → français');
  const fr = A.avertissement(d('non'), opt), en = A.avertissement(d('non', 'en'), opt), he = A.avertissement(d('non', 'he'), opt);
  ok(fr && fr.attestation && /pas un reçu fiscal/.test(fr.titre) && /aucune réduction d'impôt/.test(fr.texte) && fr.texte.includes('01 23 45 67 89'), 'texte français : attestation de paiement, pas de réduction d\'impôt, contact', fr);
  ok(en && /not a tax receipt/.test(en.titre) && en.dir === 'ltr', 'texte anglais', en);
  ok(he && he.dir === 'rtl' && /[֐-׿]/.test(he.titre) && he.texte.includes('‪01 23 45 67 89 · contact@emounateha.fr‬'), 'texte hébreu, de droite à gauche, téléphone lisible', he);
  ok((A.avertissement({ ...d('non'), langue: 'constructor' }, opt) || {}).titre === fr.titre, 'langue inconnue : français');
  { const erreurs = console.error; console.error = () => {};
    ok(A.avertissement(null, opt) === null && A.avertissement(undefined) === null, 'don absent : pas d\'erreur');
    console.error = erreurs; }
  console.log('\n— Mail');
  const base = { prenom: 'Sarah', montant: 5200, dateDon: '2026-11-29T11:00:00.000Z', mode: 'Paiement en ligne', numero: 'ATT2026/00001' };
  const a = await m.donEmail({ ...base, avis: he }), h = plat(a.html);
  ok(h.includes(he.titre) && a.html.includes('dir="rtl"') && a.text.startsWith(he.titre), 'mail : explication en hébreu, en tête');
  console.log('\n— Serveur, modèle et formulaire');
  const src = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8'), page = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8'), att = fs.readFileSync(path.join(ROOT, 'templates', 'attestation.html'), 'utf8');
  ok(/function nextNumeroAttestation/.test(src) && /attestation \? nextNumeroAttestation\(annee\) : nextNumero\(annee\)/.test(src), 'attestation : numérotation à part (la suite des reçus fiscaux n\'est jamais touchée)');
  ok(/CE DOCUMENT N'EST PAS UN REÇU FISCAL/.test(att) && !/2041|11580|16216|cerfa/i.test(att.replace(/<!--[\s\S]*?-->/g, '')) && /aucune réduction d'impôt/.test(att), 'modèle d\'attestation : « n\'est pas un reçu fiscal », aucun numéro Cerfa ni case fiscale');
  ok(/en_france: don\.enFrance/.test(src) && /enFrance: m\.en_france/.test(src), 'don mensuel : la réponse est gardée dans Stripe et reprise à chaque mensualité');
  ok(/enFrance: r\.enFrance \|\| \(r\.attestation \? 'non' : ''\)/.test(src), 'reçu corrigé par le donateur : reste une attestation');
  ok(/Attestation-paiement/.test(src) && /'Attestation de paiement' : 'attestation de paiement'/.test(src), 'mail et pièce jointe : « attestation de paiement », jamais « reçu fiscal »');
  ok(/\['ban', 'oui', 'non'\]\.includes\(b\.enFrance\)/.test(src), 'serveur : réponse ban / oui / non');
  ok(/id="gFrance"/.test(page) && /Votre adresse est-elle en France \?/.test(page) && /adrBan = true; upFrance\(\)/.test(page) && /enFrance: enFranceDe\(\)/.test(page), 'formulaire : suggestion choisie = France ; sinon la question Oui / Non est posée');
  ok(/outre-mer compris/.test(page), 'formulaire : l\'outre-mer est dit « en France »');
  ok(fs.existsSync(path.join(ROOT, 'codes-postaux-fr.json')), 'liste des codes postaux présente');
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('\n' + pass + ' ok, ' + fail + ' échec'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  ECHEC exception', e.message); process.exit(1); });
