// REÇU AU NOM DE QUI ? (règle de Yarone du 1er déc 2026, conforme à la loi) — serveur de dons neuf (port 3176, données jetables, Stripe TEST, mails simulés).
// Un reçu fiscal est au nom de la personne qui donne, de son CONJOINT (mariage, PACS) ou de sa société ; jamais d'un ami, d'un enfant, d'un parent.
// Un seul conjoint par compte ; le reçu reste dans le compte de celui qui a donné : plus aucun lien entre comptes (« dons faits en votre nom »).
// Aucun vrai paiement, aucun vrai mail.
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
const env = Object.fromEntries(fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n').filter(l => /^[A-Z0-9_]+=/.test(l)).map(l => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')]));
if (!/^sk_test_/.test(env.STRIPE_SECRET_KEY)) { console.log('clé non test : arrêt'); process.exit(1); }
process.env.DATA_KEY = env.DATA_KEY;
const vault = require(path.join(ROOT, 'vault.js'));
const B = 'http://127.0.0.1:3176', wait = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  ECHEC', m, c ? '' : JSON.stringify(x === undefined ? null : x).slice(0, 500)); }; const T = t => console.log('\n— ' + t);
const site = http.createServer((q, r) => { r.writeHead(404, { 'content-type': 'application/json' }); r.end('{}'); }).listen(3177, '127.0.0.1');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'conjoint-'));
const srv = spawn('node', ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: '3176', SITE_URL: 'http://127.0.0.1:3177', DATA_DIR: dir, MAIL_SIMULATE: '1', CERFA_SECRET: 'essai-' + Date.now() }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
const fin = () => { try { process.kill(-srv.pid); } catch (e) { srv.kill(); } site.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} console.log('\n' + pass + ' ok, ' + fail + ' échec'); process.exit(fail ? 1 : 0); };
async function call(m, u, b, h = {}) { const r = await fetch(B + u, { method: m, redirect: 'manual', headers: { 'content-type': 'application/json', origin: B, ...h }, body: b ? JSON.stringify(b) : undefined }); const ct = r.headers.get('content-type') || ''; return { st: r.status, j: ct.includes('json') ? await r.json() : null }; }
const DATA = path.join(dir, 'data.json'), lire = () => JSON.parse(vault.readFile(DATA).toString('utf8')), ecrire = d => vault.writeFile(DATA, Buffer.from(JSON.stringify(d)));
const session = email => { const tok = crypto.randomBytes(32).toString('hex'), D = lire(); D.sessions = D.sessions || {}; D.sessions[crypto.createHash('sha256').update(tok).digest('hex')] = { email, exp: Date.now() + 3600e3 }; ecrire(D); return { cookie: 'don_sid=' + tok }; };
const P = { type: 'particulier', prenom: 'David', nom: 'Cohen', adresse: '8 avenue Félix Faure', cp: '69003', ville: 'Lyon', enFrance: 'ban', email: 'david.cohen@exemple.com', tel: '0612345678', montant: '36', frequence: 'ponctuel', duree: 'infini', repartition: 'mois', envoyerEmail: true, affectation: '' };
const FEMME = { prenom: 'Sarah', nom: 'Cohen', adresse: '8 avenue Félix Faure', cp: '69003', ville: 'Lyon', tel: '' };

(async () => {
  for (let k = 0; k < 80; k++) { try { const r = await fetch(B + '/api/config'); if (r.ok) break; } catch (e) {} await wait(250); }
  ecrire({ counters: {}, pending: {}, receipts: {} });
  const S = session(P.email);

  T('Conjoint : une seule personne, avec la case cochée');
  let r = await call('PUT', '/api/me/proche', { data: FEMME }, S);
  ok(r.st === 400 && /conjoint/.test(r.j.error), 'sans la case « mon conjoint » : refusé', r);
  r = await call('PUT', '/api/me/proche', { data: FEMME, accord: true }, S);
  const idF = r.j && r.j.id;
  ok(r.st === 200 && idF && r.j.profiles.proches.length === 1 && r.j.profiles.proches[0].conjoint === true, 'conjoint enregistré (case cochée)', r);
  ok(!(lire().users[P.email].profiles.proches[0].email), 'l\'email de la personne n\'est plus demandé (plus de lien entre comptes)');
  r = await call('PUT', '/api/me/proche', { data: { ...FEMME, prenom: 'Rachel', nom: 'Lévy' }, accord: true }, S);
  ok(r.st === 400 && /Un seul conjoint/.test(r.j.error), 'deuxième personne (ami, enfant, parent…) : refusé, un seul conjoint par compte', r);
  r = await call('PUT', '/api/me/proche', { id: idF, data: { ...FEMME, adresse: '12 rue de la Paix', cp: '75002', ville: 'Paris' }, accord: true }, S);
  ok(r.st === 200 && r.j.id === idF, 'le conjoint peut être corrigé (déménagement)', r);

  T('Don au nom du conjoint');
  r = await call('POST', '/api/intent', { ...P, procheId: idF }, S);
  ok(r.st === 200 && r.j && r.j.id, 'don au nom du conjoint : paiement préparé', r);
  const pend = Object.values(lire().pending || {}).find(x => x.proche === idF) || Object.values(lire().pending || {}).find(x => x.don && x.don.proche === idF);
  ok(!!pend, 'le don est noté au nom du conjoint, dans le compte de celui qui donne', Object.values(lire().pending || {}).map(x => Object.keys(x)));

  T('Ancien profil « proche » (avant la règle) : refusé tant qu\'il n\'est pas confirmé comme conjoint');
  { const D = lire(); D.users[P.email].profiles.proches.push({ id: 'Pancien1', prenom: 'Léa', nom: 'Martin', adresse: '1 rue X', cp: '75001', ville: 'Paris', tel: '', email: 'lea@exemple.com', accordAt: 1, createdAt: 1 }); ecrire(D); }
  r = await call('POST', '/api/intent', { ...P, procheId: 'Pancien1' }, S);
  ok(r.st === 400 && /conjoint/.test(r.j.error), 'don au nom d\'un ancien « proche » non confirmé : refusé, avant tout paiement', r);
  r = await call('PUT', '/api/me/proche', { id: 'Pancien1', data: { prenom: 'Léa', nom: 'Martin', adresse: '1 rue X', cp: '75001', ville: 'Paris' }, accord: true }, S);
  ok(r.st === 400 && /Un seul conjoint/.test(r.j.error), 'impossible de le confirmer : le conjoint est déjà enregistré', r);

  T('Plus aucun lien entre comptes : chacun ne voit que ses propres dons');
  { const D = lire(); D.receipts.rAutre = { numero: 'TEST-2026-0099', file: 'recu_x.pdf', donorEmail: 'autre@exemple.com', vuPar: P.email, montant: 1000, dateDon: new Date().toISOString(), nom: 'David COHEN' }; ecrire(D); }
  r = await call('GET', '/api/me/receipts', null, S);
  ok(r.st === 200 && Array.isArray(r.j.offerts) && r.j.offerts.length === 0 && r.j.liens.length === 0, 'un reçu fait par un autre compte n\'apparaît plus dans « dons faits en votre nom »', r.j && { offerts: r.j.offerts, liens: r.j.liens });
  const src = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8'), page = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  ok(!/out\.vuPar = /.test(src), 'serveur : plus aucun reçu rattaché au compte d\'une autre personne (vuPar)');
  ok(/Au nom de mon conjoint/.test(page) && !/Donner au nom d'une autre personne/.test(page) && /ne permet pas de faire un reçu au nom d\\'un ami/.test(page), 'formulaire : « Au nom de mon conjoint », la loi expliquée, plus d\'« autre personne »');
  ok(/Le reçu est à votre nom, à celui de votre conjoint ou de votre société/.test(page), 'formulaire : la règle est dite simplement');
  fin();
})().catch(e => { console.log('  ECHEC exception', e.message, log.slice(-800)); fin(); });
