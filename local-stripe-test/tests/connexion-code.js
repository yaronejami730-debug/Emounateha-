// CONNEXION PAR CODE (règle de Yarone du 1er déc 2026) — serveur de dons neuf (port 3174, données jetables, mails et SMS simulés).
// La personne choisit de recevoir son code par e-mail ou par SMS (Brevo, expéditeur « Emounateha »). Le SMS ne part que vers un numéro DÉJÀ
// enregistré sur le compte ; sans numéro, ou si le SMS échoue, le code part par e-mail. Le code reçu ouvre bien le compte.
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
const env = Object.fromEntries(fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n').filter(l => /^[A-Z0-9_]+=/.test(l)).map(l => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')]));
if (!/^sk_test_/.test(env.STRIPE_SECRET_KEY)) { console.log('clé non test : arrêt'); process.exit(1); }
process.env.DATA_KEY = env.DATA_KEY;
const vault = require(path.join(ROOT, 'vault.js'));
const B = 'http://127.0.0.1:3174', wait = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  ECHEC', m, c ? '' : JSON.stringify(x === undefined ? null : x).slice(0, 500)); };
const site = http.createServer((q, r) => { r.writeHead(404, { 'content-type': 'application/json' }); r.end('{}'); }).listen(3175, '127.0.0.1');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'connexion-'));
const srv = spawn('node', ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: '3174', SITE_URL: 'http://127.0.0.1:3175', DATA_DIR: dir, MAIL_SIMULATE: '1', DEV_SHOW_CODE: '1', CERFA_SECRET: 'essai-' + Date.now() }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
const fin = () => { try { process.kill(-srv.pid); } catch (e) { srv.kill(); } site.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} console.log('\n' + pass + ' ok, ' + fail + ' échec'); process.exit(fail ? 1 : 0); };
async function call(m, u, b) { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', origin: B }, body: b ? JSON.stringify(b) : undefined }); const ct = r.headers.get('content-type') || ''; return { st: r.status, j: ct.includes('json') ? await r.json() : null, set: r.headers.get('set-cookie') || '' }; }
const DATA = path.join(dir, 'data.json'), ecrire = d => vault.writeFile(DATA, Buffer.from(JSON.stringify(d)));
(async () => {
  for (let k = 0; k < 80; k++) { try { const r = await fetch(B + '/api/config'); if (r.ok) break; } catch (e) {} await wait(250); }
  ecrire({ counters: {}, pending: {}, receipts: {}, users: { 'avec.tel@exemple.com': { email: 'avec.tel@exemple.com', createdAt: 1, profiles: { particulier: { prenom: 'Léa', nom: 'Cohen', adresse: '1 rue X', cp: '75001', ville: 'Paris', tel: '0612345678' } } } } });
  console.log('\n— Code par e-mail');
  let n0 = log.length, r = await call('POST', '/api/auth/request', { email: 'sans.tel@exemple.com', canal: 'email' });
  ok(r.st === 200 && r.j.ok && /^\d{6}$/.test(r.j.devCode || ''), 'e-mail choisi : code envoyé', r);
  await wait(200); ok(/\[connexion\] email non envoyé/.test(log.slice(n0)) && !/SMS/.test(log.slice(n0)), 'il part par e-mail, aucun SMS', log.slice(n0, n0 + 300));
  const v = await call('POST', '/api/auth/verify', { email: 'sans.tel@exemple.com', code: r.j.devCode });
  ok(v.st === 200 && /don_sid=/.test(v.set), 'le code reçu ouvre le compte', v);
  console.log('\n— Code par SMS');
  n0 = log.length; r = await call('POST', '/api/auth/request', { email: 'sans.tel2@exemple.com', canal: 'sms' });
  await wait(200); ok(r.st === 200 && /\[connexion\] email non envoyé/.test(log.slice(n0)), 'SMS choisi mais aucun numéro enregistré : le code part par e-mail (même réponse, rien n\'est révélé)', log.slice(n0, n0 + 300));
  n0 = log.length; r = await call('POST', '/api/auth/request', { email: 'avec.tel@exemple.com', canal: 'sms' });
  await wait(200); ok(r.st === 200 && /\[connexion\] SMS non envoyé \(adresse de test/.test(log.slice(n0)) && /\[connexion\] email non envoyé/.test(log.slice(n0)), 'SMS choisi, numéro enregistré : SMS tenté vers CE numéro ; SMS impossible → le code part par e-mail', log.slice(n0, n0 + 400));
  const src = fs.readFileSync(path.join(ROOT, 'accounts.js'), 'utf8'), mail = fs.readFileSync(path.join(ROOT, 'mailer.js'), 'utf8');
  ok(/const tel = req\.body\.canal === 'sms' \? telConnu\(d, email\) : ''/.test(src), 'le SMS ne part que vers un numéro déjà enregistré sur le compte (jamais un numéro donné par celui qui demande)');
  ok(/sender: 'Emounateha'/.test(mail), 'SMS Brevo, expéditeur « Emounateha »');
  for (const f of ['public/index.html', 'public/espace/index.html']) { const h = fs.readFileSync(path.join(ROOT, f), 'utf8'); ok(/Recevoir le code par :/.test(h) && /value="sms"/.test(h) && /canal \}\)/.test(h), f + ' : choix « E-mail / SMS » avant d\'envoyer le code'); }
  fin();
})().catch(e => { console.log('  ECHEC exception', e.message, log.slice(-600)); fin(); });
