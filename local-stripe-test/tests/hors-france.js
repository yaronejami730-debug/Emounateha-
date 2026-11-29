// DONATEUR HORS DE FRANCE (demande de Yarone, 29 nov 2026) : le reçu fiscal (Cerfa) part TOUJOURS ; si le code postal n'est pas
// français, est inconnu en France ou ne correspond pas à la ville, le mail prévient « ce reçu peut ne pas être valable »,
// dans la langue du donateur (hébreu s'il a écrit en hébreu, sinon la langue choisie sur le site, sinon français).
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
  console.log('\n— Domicile en France : JAMAIS d\'avertissement (y compris lieux-dits, quartiers, communes déléguées, CEDEX, outre-mer)');
  const FRANCE = [['75011', 'Paris'], ['75011', 'PARIS 11E'], ['69003', 'Lyon'], ['13008', 'Marseille 8e'], ['97400', 'Saint-Denis'], ['06000', 'Nice'], ['93200', 'St Denis'], ['67000', 'Strasbourg'], ['20000', 'Ajaccio'], ['92200', 'Neuilly-sur-Seine'], ['92200', 'Neuilly sur seine'], ['75016', 'Paris CEDEX 16'],
    // adresses réelles qui étaient averties à tort (relecture du 29 nov 2026) : nom d'usage, commune déléguée, quartier
    ['94210', 'La Varenne Saint Hilaire'], ['59160', 'Lomme'], ['59260', 'Hellemmes'], ['74960', 'Cran-Gevrier'], ['74600', 'Seynod'], ['06160', 'Juan les Pins'], ['13540', 'Puyricard'], ['13290', 'Les Milles'], ['59240', 'Malo les Bains'], ['50120', 'Equeurdreville-Hainneville'], ['78112', 'Fourqueux'], ['92800', 'La Défense'], ['92400', 'La Défense'],
    // outre-mer
    ['97490', 'Sainte-Clotilde'], ['97434', 'Saint-Gilles-les-Bains'], ['97122', 'Jarry'], ['98704', 'Faa\'a'], ['97133', 'Gustavia'], ['97150', 'Marigot'], ['98713', 'Papeete'], ['97500', 'Saint-Pierre'],
    // codes absents de la liste des communes : code général d'une grande ville, CEDEX
    ['75000', 'Paris'], ['69000', 'Lyon'], ['13000', 'Marseille'], ['75800', 'Paris Cedex 08'], ['92908', 'Paris La Défense Cedex'], ['69421', 'Lyon Cedex 03'], ['13281', 'Marseille Cedex 06'], ['67081', 'Strasbourg Cedex'],
    // ville écrite en hébreu, code postal avec une espace, faute de frappe dans la ville, autre ville que celle du code postal
    ['75019', 'פריז'], ['75 011', 'Paris'], ['69003', 'Lyonn'], ['75011', 'Bruxelles']];
  for (const [cp, v] of FRANCE) ok(A.domicile({ cp, ville: v }).france === true, `${cp} ${v} → France`, A.domicile({ cp, ville: v }));
  ok(A.avertissement(don('75011', 'Paris'), opt) === null, 'reçu d\'un donateur parisien : aucun avertissement');
  console.log('\n— Hors de France : avertissement');
  for (const [cp, v, raison] of [['10001', 'New York', 'cp-inconnu'], ['28001', 'Madrid', 'cp-inconnu'], ['10115', 'Berlin', 'cp-inconnu'], ['98000', 'Monaco', 'cp-inconnu'], ['6100000', 'Tel Aviv', 'cp-etranger'], ['', 'Jérusalem', 'cp-etranger'], ['SW1A 1AA', 'London', 'cp-etranger'], ['H2X 1Y4', 'Montréal', 'cp-etranger'], ['1000', 'Bruxelles', 'cp-etranger'], ['1201', 'Genève', 'cp-etranger']])
    ok(A.domicile({ cp, ville: v }).raison === raison, `« ${cp} ${v} » → hors de France (${raison})`, A.domicile({ cp, ville: v }));
  console.log('\n— Langue du donateur');
  ok(A.langue({ prenom: 'שרה', nom: 'Lévy' }, '') === 'he', 'lettres hébraïques tapées → hébreu');
  ok(A.langue({ prenom: 'Sarah' }, 'a=1; em_lang=en') === 'en', 'site en anglais → anglais');
  ok(A.langue({ prenom: 'Sarah' }, 'em_lang=he') === 'he', 'site en hébreu → hébreu');
  ok(A.langue({ prenom: 'Sarah' }, '') === 'fr', 'par défaut → français');
  const fr = A.avertissement(don('', 'Jérusalem'), opt), en = A.avertissement(don('10001', 'New York', 'en'), opt), he = A.avertissement(don('', 'ירושלים', 'he'), opt);
  ok(he && he.texte.includes('\u202A01 23 45 67 89 · contact@emounateha.fr\u202C'), 'hébreu : téléphone et e-mail gardés de gauche à droite (lisibles)', he && he.texte);
  ok((A.avertissement({ ...don('', 'X'), langue: 'constructor' }, opt) || {}).titre === fr.titre, 'langue inconnue : avertissement en français');
  ok(fr && /peut ne pas être valable/.test(fr.titre) && /domicilié\(e\) hors de France/.test(fr.texte) && fr.texte.includes('01 23 45 67 89') && /nouveau reçu/.test(fr.texte), 'texte français : peut ne pas être valable, hors de France, téléphone, nouveau reçu', fr);
  ok(en && /may not be valid/.test(en.titre) && /outside France/.test(en.texte) && en.dir === 'ltr', 'texte anglais', en);
  ok(he && he.dir === 'rtl' && /[֐-׿]/.test(he.titre) && /Cerfa/.test(he.texte), 'texte hébreu, de droite à gauche', he);
  ok(A.avertissement({ ...don('', 'Genève'), type: 'entreprise' }, opt) === null, 'don professionnel (SIREN obligatoire = entreprise française) : pas d\'avertissement');
  console.log('\n— Mensualités et reçus renvoyés depuis le CRM (pas de fiche de formulaire)');
  ok(A.avertissement({ type: 'particulier', langue: 'fr', domicile: { cp: '69003', ville: 'Lyon' } }, opt) === null, 'mensualité d\'un donateur lyonnais (adresse Stripe) : aucun avertissement');
  ok(!!A.avertissement({ type: 'particulier', langue: 'en', domicile: { cp: 'NW1 6XE', ville: 'London' } }, opt), 'mensualité d\'un donateur à Londres : avertissement');
  ok(!!A.avertissement({ type: 'particulier', langue: 'he', domicile: { cp: '', ville: 'Jerusalem' } }, opt), 'mensualité d\'un donateur à Jérusalem, sans code postal : avertissement');
  ok(A.avertissement({ type: 'particulier', domicile: { cp: '', ville: '' } }, opt) === null, 'client Stripe sans adresse : on ne conclut rien, aucun avertissement');
  ok(A.avertissement({ type: 'particulier', langue: 'fr', mensuel: true, echeance: 2, impr: { adresse: '8 avenue Félix Faure, 69003 Lyon' } }, opt) === null, 'reçu d\'une 2e mensualité renvoyé depuis le CRM (adresse seulement dans la fiche imprimée) : aucun avertissement');
  ok(A.avertissement({ type: 'particulier', langue: 'fr', adresse: 'Bât. A, 3 rue de la Paix, 75002 Paris' }, opt) === null, 'adresse avec virgule dans la rue : aucun avertissement');
  ok(A.avertissement({ type: 'particulier', adresse: '12 rue X, 75011 Paris, France' }, opt) === null, 'ville suivie de « , France » : aucun avertissement');
  ok(A.avertissement({ type: 'particulier', adresse: '12345 rue X, 75 011 Paris' }, opt) === null, 'nombre à 5 chiffres dans la rue et code postal avec espace : aucun avertissement');
  ok(!!A.avertissement({ type: 'particulier', langue: 'he', adresse: '12 Jaffa Street,  Jerusalem' }, opt), 'adresse imprimée sans code postal français (Jérusalem) : avertissement');
  ok(A.avertissement({ type: 'particulier', langue: 'fr' }, opt) === null, 'aucune adresse connue : aucun avertissement');
  { const src = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
    ok(/langue: m\.langue/.test(src) && /langue: don\.langue \|\| 'fr', donateur/.test(src) && /domicile: \{ cp: ad\.postal_code/.test(src), 'langue gardée dans Stripe ; langue et adresse Stripe reprises à chaque mensualité');
    ok(/postal_code: don\.form\.cp/.test(src) && !/postal_code: \(don\.adresse\.match/.test(src), 'client Stripe : code postal tel que saisi (plus de devinette dans l\'adresse)');
    ok(/langue: r\.langue \|\| 'fr', nom: ent/.test(src), 'reçu corrigé par le donateur : la langue est conservée'); }
  console.log('\n— Sécurité : l\'avertissement ne peut jamais empêcher l\'envoi du reçu');
  { const erreurs = console.error; console.error = () => {};
    ok(A.avertissement(null, opt) === null && A.avertissement(undefined) === null, 'don absent : pas d\'erreur, pas d\'avertissement');
    ok(A.avertissement({ type: 'particulier', form: { cp: { toString() { throw new Error('boum'); } }, ville: 'Paris' } }, opt) === null, 'donnée cassée : erreur avalée, le reçu part sans avertissement');
    console.error = erreurs; }
  ok(/require\('\.\/codes-postaux-fr\.json'\)/.test(fs.readFileSync(path.join(ROOT, 'adresse-fr.js'), 'utf8')), 'liste des codes postaux chargée par un require statique (embarquée sur Vercel)');
  ok(fs.existsSync(path.join(ROOT, 'codes-postaux-fr.json')) && Object.keys(require(path.join(ROOT, 'codes-postaux-fr.json')).cp).length > 6000, 'liste des codes postaux présente et complète (plus de 6 000 codes)');
  console.log('\n— Mail du reçu');
  const base = { prenom: 'Sarah', montant: 5200, dateDon: '2026-11-29T11:00:00.000Z', mode: 'Paiement en ligne', numero: 'A2026/0100' };
  const sans = await m.donEmail(base); ok(!/peut ne pas être valable/.test(plat(sans.html)) && !/peut ne pas être valable/.test(sans.text), 'donateur en France : mail inchangé');
  const a = await m.donEmail({ ...base, avis: he }), h = plat(a.html);
  ok(h.includes(he.titre) && a.html.includes('dir="rtl"') && a.html.includes('lang="he"'), 'mail : avertissement en hébreu, de droite à gauche');
  ok(h.includes('A2026/0100') && /Reçu fiscal|reçu fiscal/i.test(h), 'le reçu (Cerfa) est quand même annoncé et joint');
  ok(a.text.startsWith(he.titre), 'version texte : avertissement en tête');
  const e = await m.donEmail({ ...base, avis: en }); ok(plat(e.html).includes('may not be valid'), 'mail : avertissement en anglais');
  console.log('\n— Serveur : code postal étranger accepté, reçu toujours fabriqué');
  const src = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8'), page = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  ok(!/!\/\^\\d\{5\}\$\/\.test\(cp\)/.test(src) && /\[A-Za-z0-9 -\]\{0,10\}/.test(src), 'serveur : code postal étranger (ou vide) accepté');
  ok(/id="cp" maxlength="10"/.test(page) && /Code postal français : 5 chiffres\. Si vous habitez hors de France, appuyez de nouveau/.test(page) && /cpHorsFrance !== cpv/.test(page) && /check2\(true\)/.test(page), 'formulaire : code postal étranger accepté après confirmation (second appui) ; une faute de frappe française est signalée');
  ok((src.match(/avis: adresseFr\.avertissement\(/g) || []).length === 2 && /const avis = don \? adresseFr\.avertissement/.test(src), 'avertissement branché sur le mail du reçu, le renvoi depuis le CRM et le mail de secours');
  ok(/langue: adresseFr\.langue\(/.test(src) && /validerDonateur\(req\.body, req\.headers\.cookie\)/.test(src), 'langue du donateur enregistrée avec le don');
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('\n' + pass + ' ok, ' + fail + ' échec'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  ECHEC exception', e.message); process.exit(1); });
