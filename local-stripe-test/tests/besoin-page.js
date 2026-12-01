// PAGE D'UNE CAGNOTTE (« besoin ») — 30 nov 2026 : Yarone voyait d'anciens chiffres tant qu'il ne rechargeait pas la page.
// Serveur de dons neuf (port 3198, données jetables, Stripe TEST, mails simulés) et faux site principal (port 3199) qui décrit la cagnotte « essai-rapidite ».
// Vrai navigateur : la page reste ouverte, un don arrive par ce lien, on revient sur la page → le nouveau total s'affiche sans recharger.
// Aussi : réponse rapide, et la page du CRM / l'API du site lisent les cagnottes en parallèle. Aucun vrai paiement, aucun vrai mail.
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
const env = Object.fromEntries(fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n').filter(l => /^[A-Z0-9_]+=/.test(l)).map(l => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')]));
if (!/^sk_test_/.test(env.STRIPE_SECRET_KEY)) { console.log('clé non test : arrêt'); process.exit(1); }
const stripe = require(path.join(ROOT, 'node_modules', 'stripe'))(env.STRIPE_SECRET_KEY), puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const B = 'http://127.0.0.1:3198', wait = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  ECHEC', m, c ? '' : JSON.stringify(x === undefined ? null : x).slice(0, 400)); }; const T = t => console.log('\n— ' + t);
const FICHE = { slug: 'essai-rapidite', titre: 'Cagnotte d\'essai', beneficiaire: 'Famille test', description: 'Essai automatique', objectif: 100000, actif: true };
const site = http.createServer((q, r) => { if (/^\/api\/besoin\?slug=essai-rapidite/.test(q.url)) { r.writeHead(200, { 'content-type': 'application/json' }); return r.end(JSON.stringify(FICHE)); } r.writeHead(404, { 'content-type': 'application/json' }); r.end('{}'); }).listen(3199, '127.0.0.1');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'besoin-'));
const srv = spawn('node', ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: '3198', SITE_URL: 'http://127.0.0.1:3199', DATA_DIR: dir, MAIL_SIMULATE: '1', CERFA_SECRET: 'essai-' + Date.now() }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
let browser = null;
const fin = async () => { try { if (browser) await browser.close(); } catch (e) {} try { process.kill(-srv.pid); } catch (e) { srv.kill(); } site.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} console.log('\n' + pass + ' ok, ' + fail + ' échec'); process.exit(fail ? 1 : 0); };
async function call(m, u, b) { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', origin: B }, body: b ? JSON.stringify(b) : undefined }); return { st: r.status, j: (r.headers.get('content-type') || '').includes('json') ? await r.json() : null }; }
const P = { type: 'particulier', prenom: 'Léa', nom: 'Essai', adresse: '8 avenue Félix Faure', cp: '69003', ville: 'Lyon', email: 'lea.essai@exemple.com', montant: '25', frequence: 'ponctuel', besoin: 'essai-rapidite', envoyerEmail: true };
async function don(montant) { const i = await call('POST', '/api/intent', { ...P, montant: String(montant) }); if (i.st !== 200) return i; await stripe.paymentIntents.confirm(i.j.id, { payment_method: 'pm_card_visa', return_url: B + '/' }); return call('POST', '/api/finalize', { id: i.j.id }); }
(async () => {
  for (let k = 0; k < 60; k++) { try { if ((await fetch(B + '/api/config')).ok) break; } catch (e) {} await wait(250); }
  T('Code : lectures en parallèle (plus de lenteur), relecture automatique');
  const cag = fs.readFileSync(path.join(ROOT, 'cagnottes.js'), 'utf8'), site0 = fs.readFileSync(path.join(ROOT, '..', 'server.js'), 'utf8'), crm = fs.readFileSync(path.join(ROOT, '..', 'crm-app', 'app.js'), 'utf8'), page = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  ok(/aLire\.slice\(i, i \+ 6\)\.map\(async s =>/.test(cag), 'Stripe : les cagnottes sont lues en même temps (6 à la fois), plus l\'une après l\'autre');
  ok(/await Promise\.all\(\[\s*\(async \(\) => \{ try \{ const x = await fetch\(DON_URL \+ '\/api\/admin\/recus'/.test(site0) && /lu: new Date\(\)\.toISOString\(\)/.test(site0), 'CRM, onglet Besoins : reçus et frais Stripe lus en même temps ; heure de lecture renvoyée');
  ok(/route === 'besoins'/.test(crm) && /addEventListener\('visibilitychange'/.test(crm) && /Chiffres à jour à/.test(crm), 'CRM : cagnottes relues toutes les 30 s et dès qu\'on revient sur l\'onglet, heure affichée');
  ok(/const relire = \(\) => fetch\('\/api\/besoin\/' \+ b\.slug, \{ cache: 'no-store' \}\)/.test(page) && /pageshow', e => \{ if \(e\.persisted\) relire\(\)/.test(page), 'page de la cagnotte : total relu toutes les 60 s, au retour sur la page et quand le téléphone la ressort de sa mémoire');

  T('Vrai navigateur : la page reste ouverte, un don arrive, on revient → nouveau total sans recharger');
  let d = await don(25); ok(d.st === 200 && d.j && d.j.numero, 'premier don de 25 € par le lien de la cagnotte : payé, reçu ' + (d.j && d.j.numero), d);
  // lancement de Chrome : un 2e essai si la machine est chargée (porte de déploiement, plusieurs navigateurs en même temps) — le contrôle lui-même ne change pas
  try { browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new' }); } catch (e) { await wait(3000); browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new' }); }
  const p = await browser.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.setViewport({ width: 390, height: 844, isMobile: true });
  const t0 = Date.now(); await p.goto(B + '/besoin/essai-rapidite', { waitUntil: 'load' }); const tPage = Date.now() - t0;
  const total = () => p.evaluate(() => { const s = document.querySelector('.bs-n strong'); return s ? s.textContent.replace(/\s/g, '') : null; });
  let v = null; for (let k = 0; k < 40 && !(v && /25/.test(v)); k++) { await wait(250); v = await total(); }
  ok(/^25/.test(v || ''), 'à l\'ouverture : 25 € collectés', v);
  ok(tPage < 3000, 'page de la cagnotte chargée en ' + tPage + ' ms (moins de 3 s)', tPage);
  const a0 = Date.now(); const api = await call('GET', '/api/besoin/essai-rapidite'), tApi = Date.now() - a0;
  ok(api.st === 200 && tApi < 1500, 'chiffres de la cagnotte renvoyés en ' + tApi + ' ms', [api.st, tApi]);
  d = await don(40); ok(d.st === 200 && d.j && d.j.numero, 'pendant que la page est ouverte : nouveau don de 40 €, reçu ' + (d.j && d.j.numero), d);
  await wait(1200); ok(/^25/.test((await total()) || ''), 'tant qu\'on ne revient pas sur la page : rien ne bouge (normal)');
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });   // retour sur la page
  v = null; for (let k = 0; k < 40 && !(v && /65/.test(v)); k++) { await wait(250); v = await total(); }
  ok(/^65/.test(v || ''), 'retour sur la page : 65 € affichés tout seuls, sans recharger', v);
  const tt = await call('GET', '/api/besoins/totaux');
  ok(tt.st === 200 && tt.j && tt.j.totaux && tt.j.totaux['essai-rapidite'] === 6500, 'totaux de toutes les cagnottes en une demande : 65 € pour celle-ci (en centimes)', tt.j);
  ok(!errs.length, 'aucune erreur JavaScript', errs);
  await fin();
})().catch(async e => { console.log('  ECHEC erreur du test', e.message, log.slice(-800)); fail++; await fin(); });
