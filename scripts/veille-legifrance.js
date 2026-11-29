#!/usr/bin/env node
/* VEILLE LÉGALE DES REÇUS FISCAUX (CERFA) — lancée par la porte de déploiement (Yarone, 29 nov 2026).
   Lit sur Légifrance, par l'API officielle PISTE, le texte EN VIGUEUR des articles qui encadrent nos reçus,
   et le compare à la version de référence enregistrée (scripts/legifrance-reference.json).
   - Rien n'a changé : OK.
   - Un article a changé : e-mail d'alerte à l'association (et à l'administrateur) « le système a détecté un changement sur la
     génération des CERFA », avec l'ancien et le nouveau texte. Décision de Yarone : alerte par mail SEULEMENT, le déploiement continue.
   - Identifiants PISTE absents : veille NON FAITE, code de sortie 3 → la porte affiche un AVERTISSEMENT bien visible mais ne se ferme pas
     (décision de Yarone du 29 nov 2026, « pousse sans Légifrance cette fois », tant que le compte PISTE n'existe pas).
   - Identifiants présents mais vérification impossible (PISTE refuse, API injoignable, article introuvable) : ÉCHEC → la porte se ferme
     (un contrôle qui ne tourne pas est un échec, voir DEPLOIEMENT.md).
   Identifiants : PISTE_CLIENT_ID et PISTE_CLIENT_SECRET dans local-stripe-test/.env (compte gratuit sur piste.gouv.fr, API « Légifrance »).
   Usage : node scripts/veille-legifrance.js            → contrôle (+ mail si changement)
           node scripts/veille-legifrance.js --accepter → après lecture du changement : la version en vigueur devient la référence
           node scripts/veille-legifrance.js --sans-mail → contrôle sans envoyer de mail (essais) */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const RACINE = path.join(__dirname, '..'), REF = path.join(__dirname, 'legifrance-reference.json');
const ENV = (() => { try { return Object.fromEntries(fs.readFileSync(path.join(RACINE, 'local-stripe-test', '.env'), 'utf8').split('\n').filter(l => /^[A-Z0-9_]+=/.test(l)).map(l => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')])); } catch (e) { return {}; } })();
const ID = process.env.PISTE_CLIENT_ID || ENV.PISTE_CLIENT_ID, SECRET = process.env.PISTE_CLIENT_SECRET || ENV.PISTE_CLIENT_SECRET;
const API = 'https://api.piste.gouv.fr/dila/legifrance/lf-engine-app', OAUTH = 'https://oauth.piste.gouv.fr/api/oauth/token';
const CGI = 'LEGITEXT000006069577', LPF = 'LEGITEXT000006069583';
// Articles qui fixent ce que doit contenir un reçu et qui y a droit
const ARTICLES = [
  { code: CGI, num: '200', objet: 'Réduction d\'impôt des particuliers (66 % / 75 %), organismes éligibles, reçu (Cerfa 11580)' },
  { code: CGI, num: '238 bis', objet: 'Réduction d\'impôt des entreprises (60 %), plafonds, reçu (Cerfa 16216)' },
  { code: CGI, num: '1740 A', objet: 'Amende pour délivrance irrégulière de reçus' },
  { code: CGI, num: '222 bis', objet: 'Obligation de déclarer chaque année le montant des dons et le nombre de reçus délivrés' },
  { code: LPF, num: 'L14 A', objet: 'Contrôle par l\'administration de la régularité des reçus délivrés' },
];

async function jeton() {
  const r = await fetch(OAUTH, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'client_credentials', client_id: ID, client_secret: SECRET, scope: 'openid' }) });
  if (!r.ok) throw new Error('PISTE refuse les identifiants (HTTP ' + r.status + ')');
  return (await r.json()).access_token;
}
async function article(t, a) {
  const r = await fetch(API + '/consult/getArticleWithIdAndNum', { method: 'POST', headers: { authorization: 'Bearer ' + t, 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ id: a.code, num: a.num }) });
  if (!r.ok) throw new Error('article ' + a.num + ' : HTTP ' + r.status);
  const j = await r.json(), x = j.article || j;
  const texte = String(x.texte || x.texteHtml || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (texte.length < 50) throw new Error('article ' + a.num + ' : texte introuvable dans la réponse de Légifrance');
  return { num: a.num, code: a.code, objet: a.objet, id: x.id || '', etat: x.etat || '', debut: x.dateDebut || '', texte, empreinte: crypto.createHash('sha256').update(texte).digest('hex') };
}

async function alerter(changes) {
  const lm = path.join(RACINE, 'local-stripe-test');
  module.paths.unshift(path.join(lm, 'node_modules'));
  const mailer = require(path.join(lm, 'mailer.js')), ASSO = JSON.parse(fs.readFileSync(path.join(lm, 'asso.config.json'), 'utf8'));
  const lignes = ['Le système a détecté un changement sur Légifrance dans un texte qui encadre la génération des reçus fiscaux (CERFA).', 'Les reçus continuent d\'être envoyés comme avant. Merci de regarder ce changement et de dire s\'il faut modifier les reçus.', ''];
  for (const c of changes) lignes.push('• ' + (c.code === CGI ? 'Code général des impôts' : 'Livre des procédures fiscales') + ', article ' + c.num + ' — ' + c.objet, '  En vigueur depuis : ' + (c.nouveau.debut ? new Date(c.nouveau.debut).toLocaleDateString('fr-FR') : 'inconnu'), '  AVANT : ' + (c.ancien ? c.ancien.texte : '(première lecture)'), '  MAINTENANT : ' + c.nouveau.texte, '');
  const html = lignes.map(l => '<p style="margin:0 0 8px;white-space:pre-wrap;font-family:Arial,sans-serif;font-size:14px;">' + l.replace(/[&<>]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[x])) + '</p>').join('');
  for (const to of [...new Set([ASSO.email, mailer.ADMIN_EMAIL()])])
    await mailer.send({ to, toName: ASSO.nom, subject: 'Attention : changement détecté sur les règles des reçus fiscaux (CERFA)', html, text: lignes.join('\n') });
}

(async () => {
  const accepter = process.argv.includes('--accepter'), sansMail = process.argv.includes('--sans-mail');
  // code 3 = veille NON FAITE faute d'identifiants : la porte l'affiche en avertissement (décision de Yarone, 29 nov 2026), sans bloquer
  if (!ID || !SECRET) { console.log('NON FAITE veille Légifrance : identifiants PISTE absents (PISTE_CLIENT_ID / PISTE_CLIENT_SECRET dans local-stripe-test/.env)'); process.exit(3); }
  const t = await jeton(), lus = [];
  for (const a of ARTICLES) lus.push(await article(t, a));
  const ref = fs.existsSync(REF) ? JSON.parse(fs.readFileSync(REF, 'utf8')) : null;
  if (!ref || accepter) {
    fs.writeFileSync(REF, JSON.stringify({ date: new Date().toISOString(), articles: lus }, null, 1) + '\n');
    console.log((ref ? 'référence mise à jour' : 'première lecture : référence enregistrée') + ' (' + lus.length + ' articles) → scripts/legifrance-reference.json, à committer');
    for (const a of lus) console.log('  ok  article ' + a.num + ' en vigueur depuis ' + (a.debut ? new Date(a.debut).toLocaleDateString('fr-FR') : '?'));
    process.exit(0);
  }
  const changes = lus.map(n => ({ ...n, nouveau: n, ancien: ref.articles.find(a => a.code === n.code && a.num === n.num) })).filter(c => !c.ancien || c.ancien.empreinte !== c.nouveau.empreinte);
  for (const a of lus) console.log((changes.some(c => c.num === a.num && c.code === a.code) ? '  CHANGÉ ' : '  ok  ') + 'article ' + a.num + ' — ' + a.objet);
  if (changes.length) {
    if (!sansMail) { await alerter(changes); console.log('\nChangement détecté : e-mail d\'alerte envoyé à l\'association. Le déploiement peut continuer (décision de Yarone : alerte seulement).\nAprès lecture : node scripts/veille-legifrance.js --accepter'); }
    else console.log('\nChangement détecté (mail non envoyé : --sans-mail).');
  } else console.log('\nAucun changement sur Légifrance depuis le ' + new Date(ref.date).toLocaleDateString('fr-FR') + '.');
  process.exit(0);
})().catch(e => { console.log('ECHEC veille Légifrance : ' + e.message); process.exit(1); });
