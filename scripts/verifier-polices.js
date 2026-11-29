// Contrôle des POLICES (règle n° 6 de DEPLOIEMENT.md, Yarone 29 nov 2026) : partout sur le site, le français est écrit dans la même
// police que le mot « Émounatéha » de l'accueil, et l'hébreu dans la même police que « אמונתך » de l'accueil.
// Le contrôle demande à Chrome quelle police il a RÉELLEMENT utilisée pour chaque texte visible (pas seulement ce que dit le CSS).
// La référence est relevée sur l'accueil à chaque passage : si quelqu'un change la police de l'accueil, toutes les pages doivent suivre.
// Exceptions voulues : chiffres, €, %, @, adresses e-mail, sites, téléphones (police Inter : la police française n'a pas de chiffres) ; symboles et emojis.
// La page Torah reçoit un Houmach d'essai avec Rachi (hébreu et traduction) pour contrôler aussi ces textes.
// Serveurs statiques JETABLES : jamais server.js de la racine. Usage : node scripts/verifier-polices.js [--page /chemin/]   Sortie 1 au moindre KO.
const fs = require('fs'), path = require('path'), http = require('http');
const puppeteer = require(path.join(__dirname, '..', 'local-stripe-test', 'node_modules', 'puppeteer-core'));
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const { pages } = require('./verifier-affichage-telephones.js');
const SITE = path.join(__dirname, '..', 'public'), DON = path.join(__dirname, '..', 'local-stripe-test', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
function serveur(racine) {
  return new Promise(res => { const s = http.createServer((q, r) => {
    let f = path.join(racine, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(racine)) { r.writeHead(403); return r.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); else if (!fs.existsSync(f) && fs.existsSync(f + '/index.html')) f += '/index.html';
    if (!fs.existsSync(f) || /\.(mp3|m4a|mp4)$/.test(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  }).listen(0, '127.0.0.1', () => res(s)); });
}
// Houmach d'essai (Béréchit 1:1-2) avec Rachi, pour la page Torah
const ESSAI_TORAH = { title: 'Houmach', ref: 'Béréchit 1:1-2', trLang: 'fr', rachi: true, rachiTrLang: 'fr', rachiNote: 'Rachi : traduction française d\'Émounatéha, faite depuis l\'hébreu.', sections: [{ head: 'Chapitre 1', headHe: 'פרק א', items: [
  { n: 1, he: 'בְּרֵאשִׁית בָּרָא אֱלֹהִים אֵת הַשָּׁמַיִם וְאֵת הָאָרֶץ׃', tr: 'Au commencement, Dieu créa le ciel et la terre.', rachi: [{ dh: 'בְּרֵאשִׁית', he: 'אָמַר רַבִּי יִצְחָק לֹא הָיָה צָרִיךְ לְהַתְחִיל אֶת הַתּוֹרָה', dhTr: 'Au commencement', tr: 'Rabbi Its\'hak a dit : la Torah aurait dû commencer.' }] },
  { n: 2, he: 'וְהָאָרֶץ הָיְתָה תֹהוּ וָבֹהוּ', tr: 'Or la terre n\'était que solitude et chaos.', rachi: [{ dh: 'תֹהוּ וָבֹהוּ', he: 'תֹּהוּ לְשׁוֹן תְּמָהּ וְשִׁמָּמוֹן', dhTr: 'Solitude et chaos', tr: 'Tohou exprime l\'étonnement et la stupeur.' }] }] }] };

// relevé : quelle police pour chaque texte visible, et combien de lettres françaises / hébraïques / autres il contient
async function releve(b, url, torah) {
  const g = await b.newPage(); await g.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await g.setRequestInterception(true);
  g.on('request', r => { const u = r.url();
    if (/\/api\/etude-texte/.test(u)) return r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(ESSAI_TORAH) });
    if (/^http:\/\/127\.0\.0\.1/.test(u) || u.startsWith('data:')) return r.continue();
    r.abort(); });
  g.on('dialog', d => d.dismiss());
  try { await g.goto(url, { waitUntil: 'load', timeout: 30000 }); } catch (e) {}
  if (torah) { await g.evaluate(() => { const t = document.querySelector('.stab[data-p="houmach"]'); if (t) t.click(); }); for (let k = 0; k < 20; k++) { if (await g.evaluate(() => !!document.querySelector('.erachi'))) break; await new Promise(r => setTimeout(r, 250)); } }
  await g.evaluate(async () => { await document.fonts.ready; }); await new Promise(r => setTimeout(r, 400));
  const c = await g.target().createCDPSession(); await c.send('DOM.enable'); await c.send('CSS.enable');
  const items = await g.evaluate(() => {
    const L = []; const vus = new Set(), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let t;
    while ((t = w.nextNode())) {
      const e = t.parentElement; if (!e || vus.has(e) || e.closest('script,style,noscript,svg,.skiptranslate')) continue;
      const propre = [...e.childNodes].filter(x => x.nodeType === 3).map(x => x.textContent).join('');
      if (!/[A-Za-zÀ-ÿ֐-׿]/.test(propre)) continue;
      const txt = propre;   // Chrome donne les polices du texte posé directement dans l'élément (pas celui de ses enfants) : on compte les lettres de la même façon
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e); let cache = false;
      for (let x = e; x; x = x.parentElement) { const c2 = getComputedStyle(x); if (c2.display === 'none' || c2.visibility === 'hidden' || +c2.opacity === 0) { cache = true; break; } }
      if (!r.width || !r.height || cache) continue;
      vus.add(e); e.setAttribute('data-police', String(L.length));
      // ce qui peut légitimement être dans une autre police : chiffres, symboles, ponctuation, espaces, adresses e-mail / sites / téléphones entiers
      const sansTech = txt.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+|(https?:\/\/)?(www\.)?[\w-]+\.(fr|com|org|net)(\/\S*)?|\+?\d[\d .]{6,}\d/g, m => '0'.repeat(m.length));
      L.push({ i: L.length, txt: txt.trim().slice(0, 50), fr: (sansTech.match(/[A-Za-zÀ-ÿŒœ]/g) || []).length, he: (txt.match(/[א-ת]/g) || []).length });
    }
    return L;
  });
  const { root } = await c.send('DOM.getDocument', { depth: -1 }), out = [];
  for (const it of items) {
    const { nodeId } = await c.send('DOM.querySelector', { nodeId: root.nodeId, selector: '[data-police="' + it.i + '"]' }); if (!nodeId) continue;
    try { const m = {}; for (const f of (await c.send('CSS.getPlatformFontsForNode', { nodeId })).fonts) m[f.familyName] = (m[f.familyName] || 0) + f.glyphCount; it.polices = Object.entries(m); } catch (e) { continue; }   // une police découpée en plusieurs fichiers (lettres simples, accentuées) : additionnée
    out.push(it);
  }
  const torahOk = torah ? await g.evaluate(() => ({ rachi: !!document.querySelector('.erachi'), rachiFr: !!document.querySelector('.erachi .ert'), verset: !!document.querySelector('#etxt .eb') })) : null;
  await g.close();
  return { items: out, torahOk };
}

(async () => {
  const seule = (() => { const i = process.argv.indexOf('--page'); return i > 0 ? process.argv[i + 1] : null; })();
  const s1 = await serveur(SITE), s2 = await serveur(DON), A = 'http://127.0.0.1:' + s1.address().port, B = 'http://127.0.0.1:' + s2.address().port;
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  // 1. référence : l'accueil, « Émounatéha » en français et « אמונתך » en hébreu
  const acc = await releve(b, A + '/'), compte = (k) => { const m = {}; for (const it of acc.items) { if (!it[k]) continue; for (const [f, n] of it.polices) m[f] = (m[f] || 0) + n; } return Object.entries(m).sort((x, y) => y[1] - x[1]); };
  const REF_FR = (compte('fr')[0] || [])[0], REF_HE = (acc.items.filter(it => it.he).flatMap(it => it.polices).sort((x, y) => y[1] - x[1])[0] || [])[0];
  if (!REF_FR || !REF_HE) { console.log('ECHEC contrôle des polices : référence introuvable sur l\'accueil (français : ' + REF_FR + ', hébreu : ' + REF_HE + ')'); process.exit(1); }
  console.log('Référence (accueil) : français → ' + REF_FR + ' ; hébreu → ' + REF_HE + '\n');
  // 2. toutes les pages
  let L = [...pages().filter(u => u !== '/simulateur/').map(u => ({ nom: u, url: A + u, torah: u === '/torah/' })), { nom: 'page de don (don.emounateha.fr)', url: B + '/' }, { nom: 'espace donateur', url: B + '/espace/' }];
  if (seule) L = L.filter(x => x.nom === seule);
  const SYMBOLES = /emoji|symbol|\.SF|Menlo|Apple Symbols|Zapf|Times|Arial Unicode|Noto Sans Symbols/i;
  let nKo = 0;
  for (const x of L) {
    const r = x.nom === '/' ? acc : await releve(b, x.url, x.torah), ko = [];
    for (const it of r.items) {
      const autres = it.polices.filter(([f]) => f !== REF_FR && f !== REF_HE), autresLettres = autres.filter(([f]) => !/^Inter$/.test(f) && !SYMBOLES.test(f)).reduce((a, [, n]) => a + n, 0);
      const autresTout = autres.reduce((a, [, n]) => a + n, 0), lettres = it.fr + it.he;
      const enFr = (it.polices.find(([f]) => f === REF_FR) || [, 0])[1], enHe = (it.polices.find(([f]) => f === REF_HE) || [, 0])[1];
      // hébreu : chaque lettre hébraïque dans la police hébraïque de référence (les espaces aussi, s'il n'y a que de l'hébreu)
      if (it.he && enHe < it.he) ko.push('hébreu pas dans ' + REF_HE + ' : « ' + it.txt + ' » (' + it.polices.map(p => p[0] + ' ' + p[1]).join(', ') + ')');
      // français : chaque lettre française dans la police française de référence ; une autre police n'est admise que pour les chiffres, symboles, e-mails, sites, téléphones
      else if (it.fr && (enFr < it.fr || autresLettres > 0) && autresTout + enFr + enHe > 0) {
        const glyphesHorsRef = autresTout, nonLettres = Math.max(0, autresTout + enFr + enHe - lettres);
        if (enFr < it.fr || glyphesHorsRef > nonLettres) ko.push('français pas dans ' + REF_FR + ' : « ' + it.txt + ' » (' + it.polices.map(p => p[0] + ' ' + p[1]).join(', ') + ')');
      }
    }
    if (x.torah && !(r.torahOk && r.torahOk.rachi && r.torahOk.rachiFr && r.torahOk.verset)) ko.push('Houmach d\'essai avec Rachi non affiché : la police de Rachi n\'a pas pu être contrôlée (un contrôle qui ne tourne pas est un échec)');
    if (!r.items.length) ko.push('aucun texte contrôlé sur la page');
    if (ko.length) nKo++;
    console.log((ko.length ? 'KO ' : 'ok ') + x.nom.padEnd(34) + r.items.length + ' textes' + (ko.length ? '\n     → ' + [...new Set(ko)].slice(0, 8).join('\n     → ') : ''));
  }
  await b.close(); s1.close(); s2.close();
  console.log('\n' + (nKo ? 'ÉCHEC : ' + nKo + ' page(s) avec une autre police' : 'TOUT OK') + ' — ' + L.length + ' pages');
  process.exit(nKo ? 1 : 0);
})().catch(e => { console.error('ECHEC contrôle des polices : ' + e.message); process.exit(1); });
