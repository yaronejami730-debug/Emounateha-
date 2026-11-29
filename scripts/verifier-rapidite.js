// Contrôle de RAPIDITÉ (règle n° 4 de DEPLOIEMENT.md, Yarone 29 nov 2026 : « toutes les pages doivent être rapides ;
// dès qu'on appuie sur un bouton, la page qui doit arriver doit être rapide »).
// Chaque page du site + la page de don, sur un téléphone moyen (iPhone 12, processeur ralenti ×4) en 4G (80 ms, 9 Mbit/s ; le serveur local parle HTTP/1.1, plus lent que le HTTP/2 du vrai site quand une page a beaucoup de petits fichiers).
// Serveurs statiques JETABLES (compression gzip comme Vercel) : jamais server.js de la racine, aucun appel à la base.
// Seuils (un seul dépassé = KO = pas de déploiement) :
//   1er affichage ≤ 1,8 s · page complète ≤ 3,5 s · poids ≤ 1,5 Mo (hors audio/vidéo) · blocage du processeur ≤ 300 ms
//   aucune image de plus de 100 Ko plus de 4 fois plus large que sa plus grande taille d'affichage (→ python3 scripts/images-web.py)
// Usage : node scripts/verifier-rapidite.js [--page /chemin/]     Sortie 1 au moindre KO.
const fs = require('fs'), path = require('path'), http = require('http'), zlib = require('zlib');
const puppeteer = require(path.join(__dirname, '..', 'local-stripe-test', 'node_modules', 'puppeteer-core'));
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const { pages } = require('./verifier-affichage-telephones.js');
const SITE = path.join(__dirname, '..', 'public'), DON = path.join(__dirname, '..', 'local-stripe-test', 'public');
const S = { fcp: 1800, load: 3500, poids: 1536, blocage: 300, imgKo: 100, imgRatio: 4 };
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const COMPRESSE = /\.(html|css|js|json|svg|webmanifest)$/;
function serveur(racine) {
  return new Promise(res => { const s = http.createServer((q, r) => {
    let f = path.join(racine, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(racine)) { r.writeHead(403); return r.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); else if (!fs.existsSync(f) && fs.existsSync(f + '/index.html')) f += '/index.html';
    if (!fs.existsSync(f) || /\.(mp3|m4a|mp4)$/.test(f)) { r.writeHead(404); return r.end(); }
    const t = TYPES[path.extname(f)] || 'application/octet-stream';
    if (COMPRESSE.test(f) && /gzip/.test(q.headers['accept-encoding'] || '')) { r.writeHead(200, { 'content-type': t, 'content-encoding': 'gzip' }); return r.end(zlib.gzipSync(fs.readFileSync(f))); }
    r.writeHead(200, { 'content-type': t }); fs.createReadStream(f).pipe(r);
  }).listen(0, '127.0.0.1', () => res(s)); });
}
(async () => {
  const seule = (() => { const i = process.argv.indexOf('--page'); return i > 0 ? process.argv[i + 1] : null; })();
  const s1 = await serveur(SITE), s2 = await serveur(DON), A = 'http://127.0.0.1:' + s1.address().port, B = 'http://127.0.0.1:' + s2.address().port;
  // /simulateur/ = outil interne d'aperçu iPhone : il charge tout l'accueil dans un cadre (son poids est celui de l'accueil, déjà contrôlé)
  let L = [...pages().filter(u => u !== '/simulateur/').map(u => ({ nom: u, url: A + u })), { nom: 'page de don (don.emounateha.fr)', url: B + '/' }];
  if (seule) L = L.filter(x => x.nom === seule);
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new' }), res = [];
  for (const x of L) {
    const g = await b.newPage();
    await g.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await g.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1');
    const c = await g.target().createCDPSession();
    await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
    await c.send('Network.emulateNetworkConditions', { offline: false, latency: 80, downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 });
    await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    let poids = 0; c.on('Network.loadingFinished', e => { poids += e.encodedDataLength; });
    const types = {}; c.on('Network.responseReceived', e => { types[e.requestId] = e.response.mimeType; });
    await g.setRequestInterception(true);
    g.on('request', r => { const u = r.url(); if (u.startsWith(A) || u.startsWith(B) || u.startsWith('data:') || /js\.stripe\.com|api\.stripe\.com|m\.stripe\.network/.test(u)) r.continue(); else r.abort(); });
    g.on('dialog', d => d.dismiss());
    await g.evaluateOnNewDocument(() => { window.__lt = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push(e.duration); }).observe({ type: 'longtask', buffered: true }); } catch (e) {} });
    const t0 = Date.now(); let ko = [];
    try { await g.goto(x.url, { waitUntil: 'load', timeout: 30000 }); } catch (e) { ko.push('la page ne finit pas de charger en 30 s'); }
    const load = Date.now() - t0;
    await new Promise(r => setTimeout(r, 700));
    const m = await g.evaluate(() => {
      const fcp = (performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime || 0;
      const blocage = (window.__lt || []).reduce((a, d) => a + Math.max(0, d - 50), 0);
      const disp = {}; for (const i of document.images) { const w = i.getBoundingClientRect().width; if (w) disp[i.currentSrc] = Math.max(disp[i.currentSrc] || 0, w); }
      const lourdes = performance.getEntriesByType('resource').filter(r => /\.(png|jpe?g|webp|gif)(\?|$)/.test(r.name) && r.encodedBodySize > 0).map(r => {
        const im = [...document.images].find(i => i.currentSrc === r.name); return { u: r.name.split('/').slice(3).join('/'), k: Math.round(r.encodedBodySize / 1024), nat: im ? im.naturalWidth : 0, aff: disp[r.name] || 0 }; });
      return { fcp: Math.round(fcp), blocage: Math.round(blocage), lourdes };
    });
    // les sons et vidéos ne comptent pas dans le poids (ils ne se chargent qu'à la lecture)
    const ko2 = Math.round(poids / 1024);
    if (m.fcp > S.fcp) ko.push('1er affichage ' + m.fcp + ' ms (max ' + S.fcp + ')');
    if (load > S.load) ko.push('page complète ' + load + ' ms (max ' + S.load + ')');
    if (ko2 > S.poids) ko.push('poids ' + ko2 + ' Ko (max ' + S.poids + ')');
    if (m.blocage > S.blocage) ko.push('processeur bloqué ' + m.blocage + ' ms (max ' + S.blocage + ')');
    for (const i of m.lourdes) if (i.k > S.imgKo && i.aff && i.nat > S.imgRatio * i.aff) ko.push('image trop lourde : ' + i.u + ' ' + i.k + ' Ko, ' + i.nat + ' px pour ' + Math.round(i.aff) + ' px affichés');
    res.push({ page: x.nom, ok: !ko.length, ko, fcp: m.fcp, load, poids: ko2, blocage: m.blocage });
    console.log((ko.length ? 'KO ' : 'ok ') + x.nom.padEnd(34) + ' 1er affichage ' + String(m.fcp).padStart(5) + ' ms | complète ' + String(load).padStart(5) + ' ms | ' + String(ko2).padStart(5) + ' Ko | blocage ' + String(m.blocage).padStart(4) + ' ms' + (ko.length ? '\n     → ' + ko.join(' | ') : ''));
    await g.close();
  }
  await b.close(); s1.close(); s2.close();
  const n = res.filter(r => !r.ok).length;
  console.log('\n' + (n ? 'ÉCHEC : ' + n + ' page(s) trop lente(s) ou trop lourde(s)' : 'TOUT OK') + ' — ' + res.length + ' pages');
  process.exit(n ? 1 : 0);
})().catch(e => { console.error('ECHEC contrôle de rapidité : ' + e.message); process.exit(1); });
