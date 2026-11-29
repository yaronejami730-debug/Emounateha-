// Contrôle d'affichage sur téléphones (règles n° 1 et n° 2 de DEPLOIEMENT.md).
//  Règle n° 1 : la pochette (cover) d'une musique s'affiche toujours EN ENTIER, ratio d'origine intact, jamais rognée / zoomée / étirée.
//  Règle n° 2 : aucune page ne déborde en largeur ; aucun texte, bouton ou image coupé.
//
// Usage : node scripts/verifier-affichage-telephones.js --gamme iphone|samsung|pixel|huawei|xiaomi|toutes [--sortie <dossier>] [--modele "<nom>"]
// Sort avec le code 1 s'il reste un seul KO.
//
// Sécurité : sert le dossier public/ par un petit serveur statique JETABLE (port aléatoire). Ne lance JAMAIS server.js
// (base de production). Les appels /api/* répondent 404 : aucune donnée réelle n'est lue ni écrite.
// Chaque écran est contrôlé à deux hauteurs : hauteur utile du navigateur (barres d'adresse / d'onglets visibles), puis écran entier.
// Les modèles qui ont exactement le même écran (largeur, hauteur, système) sont contrôlés une seule fois : le résultat vaut pour chacun.
// Options : --paralleles N (navigateurs en même temps), --captures toutes|ko|non, --modele "<nom>", --page /chemin/.
const fs = require('fs'), path = require('path'), http = require('http');
const puppeteer = require(path.join(__dirname, '..', 'local-stripe-test', 'node_modules', 'puppeteer-core'));
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PUBLIC = path.join(__dirname, '..', 'public');

// Dimensions CSS (viewport en portrait) et densité. ios = barres Safari (~ 100 px en bas + haut), android = barre Chrome + navigation.
const GAMMES = {
  iphone: [
    ['iPhone SE (1re gén.)', 320, 568, 2], ['iPhone SE (2e/3e gén.)', 375, 667, 2], ['iPhone 8 Plus', 414, 736, 3],
    ['iPhone X / XS / 11 Pro', 375, 812, 3], ['iPhone XR / 11', 414, 896, 2], ['iPhone XS Max / 11 Pro Max', 414, 896, 3],
    ['iPhone 12 mini / 13 mini', 360, 780, 3], ['iPhone 12 / 13 / 14', 390, 844, 3], ['iPhone 14 Pro / 15 / 16', 393, 852, 3],
    ['iPhone 14 Plus / 15 Plus / 16 Plus', 428, 926, 3], ['iPhone 15 Pro Max', 430, 932, 3], ['iPhone 16 Pro', 402, 874, 3],
    ['iPhone 16 Pro Max / 17 Pro Max', 440, 956, 3],
  ].map(d => [...d, 'ios']),
  samsung: [
    ['Galaxy S8 / S9', 360, 740, 4], ['Galaxy S20 / S21', 360, 800, 3], ['Galaxy S22 / S23 / S24', 360, 780, 3],
    ['Galaxy S23 Ultra / S24 Ultra', 384, 824, 3.75], ['Galaxy S25 Ultra', 412, 891, 3.5], ['Galaxy A12 / A13', 360, 800, 2],
    ['Galaxy A34 / A35', 412, 915, 2.625], ['Galaxy A54 / A55', 384, 854, 2.8125], ['Galaxy Z Fold 5 (fermé)', 344, 882, 2.625],
    ['Galaxy Z Fold 5 (ouvert)', 690, 829, 2.625], ['Galaxy Z Flip 5 / 6', 412, 1004, 2.625],
  ].map(d => [...d, 'android']),
  pixel: [
    ['Pixel 3', 393, 786, 2.75], ['Pixel 4a / 5', 393, 851, 2.75], ['Pixel 6 / 6a / 7', 412, 915, 2.625],
    ['Pixel 7 Pro', 412, 892, 3.5], ['Pixel 8', 412, 915, 2.625], ['Pixel 8 Pro / 9 Pro XL', 448, 998, 3],
    ['Pixel 9 / 9 Pro', 412, 923, 2.625], ['Pixel Fold (fermé)', 412, 732, 2.625],
  ].map(d => [...d, 'android']),
  huawei: [
    ['Huawei P30 / P30 Pro', 360, 780, 3], ['Huawei P40', 360, 800, 3], ['Huawei Mate 20 Pro', 360, 780, 4],
    ['Huawei Nova 9', 393, 873, 2.75], ['Honor 50 / 70 / 90', 412, 915, 3], ['Honor X8', 360, 800, 3],
    ['Honor Magic 5 Pro', 412, 914, 3.5],
  ].map(d => [...d, 'android']),
  xiaomi: [
    ['Xiaomi Redmi Note 10 / 11', 393, 873, 2.75], ['Xiaomi Redmi Note 12 / 13', 393, 873, 2.75], ['Xiaomi 13 / 14', 393, 851, 2.75],
    ['Poco X5 / X6', 393, 873, 2.75], ['Oppo A57 / A78', 360, 800, 2], ['Oppo Find X5', 360, 780, 3],
    ['OnePlus 9 / Nord 2', 412, 915, 2.625], ['OnePlus 11 / 12', 412, 919, 3.5],
  ].map(d => [...d, 'android']),
};
const BARRES = { ios: 150, android: 136 }; // hauteur prise par le navigateur et le système (adresse, onglets, état, navigation)

function pages() {
  const L = [];
  (function parcours(dir) {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (fs.statSync(p).isDirectory()) parcours(p);
      else if (f === 'index.html') L.push('/' + path.relative(PUBLIC, dir).split(path.sep).join('/') + (dir === PUBLIC ? '' : '/'));
    }
  })(PUBLIC);
  return L.map(u => u.replace(/^\/\/$/, '/')).sort();
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
function serveur() {
  return new Promise(res => {
    const s = http.createServer((req, rep) => {
      let u = decodeURIComponent(req.url.split('?')[0]);
      let f = path.join(PUBLIC, u);
      if (!f.startsWith(PUBLIC)) { rep.writeHead(403); return rep.end(); }
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      else if (!fs.existsSync(f) && fs.existsSync(f + '/index.html')) f = f + '/index.html';
      else if (!fs.existsSync(f) && /^\/musique\/[a-z0-9-]+\/?$/.test(u)) f = path.join(PUBLIC, 'musique', 'index.html');
      if (!fs.existsSync(f) || /\.(mp3|m4a|mp4)$/.test(f)) { rep.writeHead(404); return rep.end(); }
      rep.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(rep);
    });
    s.listen(0, '127.0.0.1', () => res(s));
  });
}

// --- contrôles exécutés DANS la page ---
function controler(opts) {
  const vw = innerWidth, vh = innerHeight, ko = [];
  const vis = e => { for (let x = e; x && x.nodeType === 1; x = x.parentElement) { const c = getComputedStyle(x); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0) return false; } const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const nom = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.classList.length ? '.' + [...e.classList].join('.') : '') + (e.textContent.trim() ? ' « ' + e.textContent.trim().slice(0, 30) + ' »' : (e.src ? ' ' + e.src.split('/').pop() : ''));
  const anime = e => { for (let x = e; x && x.nodeType === 1; x = x.parentElement) if (getComputedStyle(x).animationName !== 'none' && /defil|marquee|ticker|scroll/i.test(getComputedStyle(x).animationName)) return true; return false; };
  // ancêtre qui défile horizontalement (carrousel volontaire) ?
  const defile = e => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) { const c = getComputedStyle(x); if (/(auto|scroll)/.test(c.overflowX) && x.scrollWidth > x.clientWidth) return true; } return false; };
  // ancêtre fixe hors écran volontairement (tiroir fermé) ?
  const tiroir = e => { for (let x = e; x && x.nodeType === 1; x = x.parentElement) { const c = getComputedStyle(x); if (c.position === 'fixed') { const r = x.getBoundingClientRect(); return r.left >= vw - 1 || r.right <= 1 || r.top >= vh - 1 || r.bottom <= 1; } } return false; };
  // 1. débordement horizontal de la page
  const sw = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
  if (sw > vw + 1) {
    const fautifs = [...document.querySelectorAll('body *')].filter(e => vis(e) && !defile(e) && !tiroir(e) && !anime(e)).filter(e => { const r = e.getBoundingClientRect(); return r.right > vw + 1 + scrollX || r.left < -1; }).filter(e => !e.parentElement || (() => { const r = e.parentElement.getBoundingClientRect(); return !(r.right > vw + 1 || r.left < -1); })()).slice(0, 5).map(nom);
    ko.push('débordement horizontal : page de ' + sw + ' px pour ' + vw + ' px' + (fautifs.length ? ' (' + fautifs.join(' ; ') + ')' : ''));
  }
  // 2. éléments coupés (texte, bouton, image) : sortis de l'écran en largeur ou rognés par un parent
  const horsJeu = e => e.getBoundingClientRect().right <= 0; // masqué volontairement à gauche (piège à robots, texte pour lecteur d écran)
  const cibles = [...document.querySelectorAll('h1,h2,h3,h4,p,li,a,button,input,select,textarea,label,img,svg,span,b,strong,small,td,th')].filter(e => vis(e) && !horsJeu(e) && !defile(e) && !tiroir(e) && !anime(e));
  for (const e of cibles) {
    const r = e.getBoundingClientRect();
    if (r.right > vw + 1 || r.left < -1) { ko.push('coupé par le bord de l\'écran : ' + nom(e) + ' (' + Math.round(r.left) + '→' + Math.round(r.right) + ' px)'); continue; }
    const c = getComputedStyle(e);
    if (e.tagName !== 'IMG' && e.tagName !== 'INPUT' && e.tagName !== 'TEXTAREA' && e.tagName !== 'SELECT' && e.childElementCount === 0 && e.textContent.trim() && /(hidden|clip)/.test(c.overflowX) && e.scrollWidth > e.clientWidth + 1)
      ko.push('texte coupé' + (c.textOverflow === 'ellipsis' ? ' (points de suspension)' : '') + ' : ' + nom(e));
    // rogné par un ancêtre overflow:hidden
    for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) {
      const cx = getComputedStyle(x); if (!/(hidden|clip)/.test(cx.overflowX + cx.overflowY)) continue;
      const rx = x.getBoundingClientRect();
      if (r.left < rx.left - 1 || r.right > rx.right + 1 || r.top < rx.top - 1 || r.bottom > rx.bottom + 1) {
        if (/(auto|scroll)/.test(cx.overflowY) || /(auto|scroll)/.test(cx.overflowX)) break; // conteneur défilant : on peut faire défiler
        ko.push('rogné par son conteneur : ' + nom(e) + ' dans ' + nom(x).split(' «')[0]); }
      break;
    }
  }
  // 3. pochettes (règle n° 1)
  const pochettes = [...document.querySelectorAll('img')].filter(i => /\/musique\/[^/]+\.(jpe?g|png|webp)/.test(i.currentSrc || i.src) && vis(i));
  for (const i of pochettes) {
    if (!i.complete || !i.naturalWidth) { ko.push('pochette non chargée : ' + i.src.split('/').pop()); continue; }
    const c = getComputedStyle(i), r = i.getBoundingClientRect();
    const bw = r.width - parseFloat(c.borderLeftWidth) - parseFloat(c.borderRightWidth) - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight);
    const bh = r.height - parseFloat(c.borderTopWidth) - parseFloat(c.borderBottomWidth) - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom);
    const nr = i.naturalWidth / i.naturalHeight, br = bw / bh, id = nom(i).split(' ')[0] + ' ' + i.src.split('/').pop();
    if (c.objectFit === 'cover') ko.push('pochette rognée (object-fit: cover) : ' + id);
    else if ((c.objectFit === 'fill' || c.objectFit === 'none') && Math.abs(br / nr - 1) > 0.015) ko.push('pochette déformée (ratio ' + br.toFixed(3) + ' au lieu de ' + nr.toFixed(3) + ') : ' + id);
    else if (c.objectFit === 'none' && (bw < i.naturalWidth - 1 || bh < i.naturalHeight - 1)) ko.push('pochette rognée (object-fit: none) : ' + id);
    // rognée par un ancêtre (overflow hidden) ou par l'écran (calque fixe qu'on ne peut pas faire défiler)
    for (let x = i.parentElement; x && x !== document.documentElement; x = x.parentElement) {
      const cx = getComputedStyle(x), rx = x.getBoundingClientRect();
      if (/(hidden|clip)/.test(cx.overflowX + cx.overflowY) && (r.left < rx.left - 1 || r.right > rx.right + 1 || r.top < rx.top - 1 || r.bottom > rx.bottom + 1)) ko.push('pochette rognée par ' + nom(x).split(' «')[0] + ' : ' + id);
      if (cx.position === 'fixed' && (r.top < -1 || r.bottom > vh + 1 || r.left < -1 || r.right > vw + 1)) ko.push('pochette hors de l\'écran (lecteur plein écran) : ' + id);
    }
    if (r.right > vw + 1 || r.left < -1) ko.push('pochette coupée par le bord de l\'écran : ' + id);
  }
  // 4. lecteur plein écran ouvert : tout doit tenir dans l'écran (calque fixe, pas de défilement)
  const plein = document.querySelector('.plein.on');
  if (plein) for (const e of plein.querySelectorAll('button,input,.titre,.artiste,.temps,img')) {
    if (!vis(e)) continue; const r = e.getBoundingClientRect();
    if (r.bottom > vh + 1 || r.top < -1 || r.right > vw + 1 || r.left < -1) ko.push('lecteur plein écran : ' + nom(e) + ' sort de l\'écran (' + Math.round(r.top) + '→' + Math.round(r.bottom) + ' px sur ' + vh + ')');
  }
  // 5. image cassée (fichier introuvable) : seulement les images servies par le site lui-même (/api, /yt, /u, /diffusion n'existent pas en local)
  for (const i of document.images) {
    const u = i.currentSrc || i.src; if (!u || u.startsWith('data:') || !u.startsWith(location.origin)) continue;
    const ch = new URL(u).pathname; if (/^\/(api|yt|u|diffusion|hebcal)\//.test(ch)) continue;
    if (i.complete && !i.naturalWidth) ko.push('image cassée (fichier introuvable) : ' + ch);
  }
  return { ko: [...new Set(ko)], pochettes: pochettes.length };
}

// En bas de page (on ne peut plus faire défiler), un élément fixe flottant ne doit cacher aucun bouton, lien, champ ou texte.
function recouvrement() {
  // vrai bas de page, même si la page a grandi entre-temps ; défilement INSTANTANÉ (certaines pages ont un défilement animé : on mesurerait en cours de route)
  scrollTo({ top: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight), behavior: 'instant' });
  const vw = innerWidth, vh = innerHeight, out = [];
  const vis = e => { for (let x = e; x && x.nodeType === 1; x = x.parentElement) { const c = getComputedStyle(x); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0) return false; } const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const nom = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.classList.length ? '.' + [...e.classList].join('.') : '') + (e.textContent.trim() ? ' « ' + e.textContent.trim().slice(0, 30) + ' »' : '');
  const fixes = [...document.querySelectorAll('body *')].filter(e => { const c = getComputedStyle(e); if (c.position !== 'fixed' || !vis(e)) return false; const r = e.getBoundingClientRect(); return r.width * r.height < vw * vh * 0.2 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw; })
    .filter(e => !e.parentElement.closest('[style*="fixed"]') && ![...document.querySelectorAll('body *')].some(o => o !== e && o.contains(e) && getComputedStyle(o).position === 'fixed'));
  if (!fixes.length) return out;
  const cibles = [...document.querySelectorAll('a,button,input,select,textarea,label,h1,h2,h3,h4,p,li,td')].filter(e => vis(e) && !fixes.some(f => f.contains(e) || e.contains(f)));
  for (const f of fixes) {
    const rf = f.getBoundingClientRect();
    for (const e of cibles) {
      const r = e.getBoundingClientRect(), w = Math.min(r.right, rf.right) - Math.max(r.left, rf.left), h = Math.min(r.bottom, rf.bottom) - Math.max(r.top, rf.top);
      if (w > 4 && h > 4 && document.elementFromPoint(Math.max(r.left, rf.left) + w / 2, Math.max(r.top, rf.top) + h / 2) && f.contains(document.elementFromPoint(Math.max(r.left, rf.left) + w / 2, Math.max(r.top, rf.top) + h / 2)))
        out.push('caché par un élément fixe en bas de page : ' + nom(e) + ' sous ' + nom(f).split(' «')[0]);
    }
  }
  return [...new Set(out)].slice(0, 6);
}

async function main() {
  const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
  const g = arg('gamme', 'toutes'), sortie = path.resolve(arg('sortie', path.join(require('os').tmpdir(), 'affichage-telephones'))), seul = arg('modele');
  // --paralleles N : nombre de navigateurs en même temps (1 à 8) ; --captures toutes|ko|non : toutes les captures, seulement les pages KO, ou aucune
  const N = Math.max(1, Math.min(8, parseInt(arg('paralleles', '6'), 10) || 6)), captures = arg('captures', 'toutes');
  if (!['toutes', 'ko', 'non'].includes(captures)) { console.error('--captures : toutes, ko ou non'); process.exit(2); }
  let modeles = g === 'toutes' ? Object.values(GAMMES).flat() : GAMMES[g];
  if (!modeles) { console.error('gamme inconnue : ' + g + ' (' + Object.keys(GAMMES).join(', ') + ', toutes)'); process.exit(2); }
  if (seul) modeles = modeles.filter(m => m[0] === seul);
  if (!modeles.length) { console.error('aucun modèle ne correspond'); process.exit(2); }
  fs.mkdirSync(sortie, { recursive: true });
  const s = await serveur(), base = 'http://127.0.0.1:' + s.address().port, L = pages();
  // états du lecteur de musique : liste, lecteur plein écran ouvert par le lien d'un titre, et pochettes d'autres formats (portrait 3:4, paysage 16:9)
  const parcours = [...L.map(u => ({ u, nom: u }))];
  parcours.push({ u: '/musique/', nom: '/musique/ (lecteur ouvert)', ouvrir: true });
  parcours.push({ u: '/musique/yud-tet-kislev/', nom: '/musique/ (pochette portrait 3:4)', format: [900, 1200] });
  parcours.push({ u: '/musique/yud-tet-kislev/', nom: '/musique/ (pochette paysage 16:9)', format: [1600, 900] });
  const seulePage = arg('page');   // --page /chemin/ : ne contrôler que cette page (relance rapide après une correction)
  if (seulePage) { for (let i = parcours.length - 1; i >= 0; i--) if (parcours[i].u !== seulePage) parcours.splice(i, 1); if (!parcours.length) { console.error('page inconnue : ' + seulePage); process.exit(2); } }

  // ÉCRANS IDENTIQUES = UN SEUL CONTRÔLE. Deux modèles qui ont exactement la même largeur, la même hauteur et le même système affichent
  // exactement la même chose : on contrôle l'écran une fois et le résultat vaut pour chacun d'eux (≈ 45 modèles = ≈ 31 écrans différents).
  const ecrans = new Map();
  for (const m of modeles) { const k = m[1] + '×' + m[2] + ' ' + m[4]; if (!ecrans.has(k)) ecrans.set(k, { w: m[1], h: m[2], os: m[4], dpr: m[3], modeles: [] }); ecrans.get(k).modeles.push(m[0]); }
  const UA = { ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', android: 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36' };
  const pause = ms => new Promise(r => setTimeout(r, ms));

  // contrôle complet de la page telle qu'elle est affichée maintenant (pochettes d'essai comprises)
  const mesurer = async (p, x, recouverts) => {
    const out = await p.evaluate(controler, {});
    if (x.format) {   // pochettes d'essai (data:) : contrôle dédié
      const e = await p.evaluate(() => [...document.querySelectorAll('img[data-essai]')].filter(i => i.getBoundingClientRect().width > 0 && getComputedStyle(i).visibility !== 'hidden').map(i => { const c = getComputedStyle(i), r = i.getBoundingClientRect(); const plein = i.closest('.plein'); return { cls: (i.closest('[class]') || i).className, of: c.objectFit, nr: i.naturalWidth / i.naturalHeight, br: r.width / r.height, r: [r.left, r.top, r.right, r.bottom], vw: innerWidth, vh: innerHeight, plein: !!plein, clip: (() => { for (let x = i.parentElement; x && x !== document.documentElement; x = x.parentElement) { const cx = getComputedStyle(x), rx = x.getBoundingClientRect(); if (/(hidden|clip)/.test(cx.overflowX + cx.overflowY) && (r.left < rx.left - 1 || r.right > rx.right + 1 || r.top < rx.top - 1 || r.bottom > rx.bottom + 1)) return x.className || x.tagName; } return ''; })() }; }));
      for (const i of e) {
        if (i.of === 'cover') out.ko.push('pochette ' + x.format.join('×') + ' rognée (object-fit: cover) dans ' + i.cls);
        else if (i.of !== 'contain' && i.of !== 'scale-down' && Math.abs(i.br / i.nr - 1) > 0.015) out.ko.push('pochette ' + x.format.join('×') + ' déformée (ratio ' + i.br.toFixed(3) + ' au lieu de ' + i.nr.toFixed(3) + ') dans ' + i.cls);
        if (i.clip) out.ko.push('pochette ' + x.format.join('×') + ' rognée par ' + i.clip);
        if (i.plein && (i.r[3] > i.vh + 1 || i.r[1] < -1)) out.ko.push('pochette ' + x.format.join('×') + ' sort de l\'écran (lecteur)');
        if (i.r[2] > i.vw + 1 || i.r[0] < -1) out.ko.push('pochette ' + x.format.join('×') + ' coupée par le bord');
      }
      out.pochettes = e.length;
    }
    const ko = [...out.ko, ...(x.ouvrir || x.format ? [] : recouverts)];
    if (/^\/musique\//.test(x.u) && !out.pochettes) ko.push('aucune pochette contrôlée sur une page musique : le contrôle ne voit plus les pochettes (un contrôle qui ne tourne pas est un échec)');
    return { ko: [...new Set(ko)], pochettes: out.pochettes };
  };

  // Un écran : chaque page est chargée UNE fois à la hauteur utile (barres du navigateur visibles, comme à l'arrivée sur la page), contrôlée,
  // puis l'écran passe à sa hauteur entière (les barres se replient quand on fait défiler) et la page est contrôlée de nouveau.
  const passe = async (b, E) => {
    const lignes = [], utile = E.h - BARRES[E.os], dsf = captures === 'toutes' ? Math.min(E.dpr, 2) : 1;
    const p = await b.newPage();
    await p.setUserAgent(UA[E.os]);
    await p.setRequestInterception(true);
    p.on('request', r => { const u = r.url(); if (u.startsWith(base) || u.startsWith('data:') || /fonts\.(googleapis|gstatic)|hebcal|ytimg/.test(u)) r.continue(); else r.abort(); });
    p.on('dialog', d => d.dismiss());
    // erreurs JavaScript de la page (un script qui plante = un bouton ou un bandeau qui ne s'affiche pas) : KO
    let erreursJs = []; p.on('pageerror', e => erreursJs.push(String(e && e.message || e).split('\n')[0].slice(0, 120)));
    for (const x of parcours) {
      erreursJs = [];
      const lecteur = !!(x.ouvrir || x.format) || /^\/musique\/[a-z0-9-]+\/$/.test(x.u);
      const capturer = async (ko, pleine) => {
        if (!(captures === 'toutes' || (captures === 'ko' && ko.length))) return;
        const f = path.join(sortie, (E.modeles[0] + ' ' + x.nom + (pleine ? '' : ' hauteur utile')).replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') + '.png');
        await p.screenshot({ path: f, fullPage: pleine && !lecteur });
      };
      let r1 = { ko: [], pochettes: 0 }, r2 = { ko: [], pochettes: 0 };
      try {
        await p.setViewport({ width: E.w, height: utile, deviceScaleFactor: dsf, isMobile: true, hasTouch: true });
        await p.goto(base + x.u, { waitUntil: 'load', timeout: 20000 }).catch(() => {});
        await p.evaluate(() => { try { localStorage.setItem('em_ok', '1'); } catch (e) {} });
        await pause(250);
        // blocs qui apparaissent au défilement : on parcourt toute la page (défilement instantané), puis on attend la fin réelle des animations (au plus 2,5 s)
        await p.evaluate(async () => { const h = () => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight); for (let y = 0; y < h(); y += innerHeight * 0.85) { scrollTo({ top: y, behavior: 'instant' }); await new Promise(r => setTimeout(r, 70)); } scrollTo({ top: h(), behavior: 'instant' }); await new Promise(r => setTimeout(r, 150)); });
        await p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter(a => { try { const t = a.effect && a.effect.getComputedTiming(); return t && isFinite(t.endTime) && a.playState !== 'finished'; } catch (e) { return false; } }).map(a => a.finished.catch(() => {}))), new Promise(r => setTimeout(r, 2500))]));
        const bas1 = await p.evaluate(recouvrement);
        await p.evaluate(() => { scrollTo({ top: 0, behavior: 'instant' }); const st = document.createElement('style'); st.textContent = '*,*::before,*::after{transition-duration:0s!important;transition-delay:0s!important;animation-delay:0s!important;animation-duration:0s!important}'; document.head.appendChild(st); });
        await pause(150);
        if (x.ouvrir) { await p.evaluate(() => document.querySelector('.piste[data-i="1"]')?.click()); await pause(450); await p.evaluate(() => document.getElementById('a')?.pause()); }
        if (x.format) {
          await p.evaluate(([fw, fh]) => new Promise(res => { const c = document.createElement('canvas'); c.width = fw; c.height = fh; const g = c.getContext('2d'); g.fillStyle = '#7a4'; g.fillRect(0, 0, fw, fh); g.strokeStyle = '#f00'; g.lineWidth = 20; g.strokeRect(10, 10, fw - 20, fh - 20); const u = c.toDataURL('image/jpeg');
            const im = [...document.querySelectorAll('img')].filter(i => /\/musique\/[^/]+\.(jpe?g|png|webp)/.test(i.currentSrc || i.src)); let n = im.length; if (!n) return res();
            // le contrôle reconnaît les pochettes par leur adresse : on garde une trace dans le dataset
            im.forEach(i => { i.onload = () => { if (--n === 0) res(); }; i.dataset.essai = '1'; i.src = u; }); setTimeout(res, 2000); }), x.format);
          await pause(250);
        }
        r1 = await mesurer(p, x, bas1);
        if (erreursJs.length) r1.ko.push('erreur JavaScript sur la page : ' + [...new Set(erreursJs)].slice(0, 3).join(' | '));
        await capturer(r1.ko, false);
        // même page, écran entier
        await p.setViewport({ width: E.w, height: E.h, deviceScaleFactor: dsf, isMobile: true, hasTouch: true });
        await pause(200);
        const bas2 = await p.evaluate(recouvrement);
        await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
        await pause(60);
        r2 = await mesurer(p, x, bas2);
        await capturer(r2.ko, true);
      } catch (e) { r1 = r2 = { ko: ['erreur du contrôle : ' + e.message], pochettes: 0 }; }
      for (const modele of E.modeles) {
        lignes.push({ modele, ecran: E.w + '×' + E.h, hauteur: utile, page: x.nom, ok: !r1.ko.length, ko: r1.ko, pochettes: r1.pochettes });
        lignes.push({ modele, ecran: E.w + '×' + E.h, hauteur: E.h, page: x.nom, ok: !r2.ko.length, ko: r2.ko, pochettes: r2.pochettes });
      }
    }
    await p.close();
    return lignes;
  };

  // plusieurs navigateurs en parallèle, un par file d'attente
  const taches = [...ecrans.values()], rendus = new Array(taches.length);
  let suivant = 0;
  await Promise.all(Array.from({ length: Math.min(N, taches.length) }, async () => {
    const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
    try {
      while (suivant < taches.length) {
        const i = suivant++, E = taches[i];
        try { rendus[i] = await passe(b, E); }
        catch (e) { rendus[i] = E.modeles.map(modele => ({ modele, ecran: E.w + '×' + E.h, hauteur: E.h, page: '(toutes les pages)', ok: false, ko: ['le contrôle a planté : ' + e.message], pochettes: 0 })); }
      }
    } finally { await b.close().catch(() => {}); }
  }));
  s.close();
  const res = rendus.flat(), ordre = new Map(modeles.map((m, i) => [m[0], i]));
  res.sort((a, b) => ordre.get(a.modele) - ordre.get(b.modele));
  fs.writeFileSync(path.join(sortie, 'resultats.json'), JSON.stringify(res, null, 1));
  const kos = res.filter(r => !r.ok);
  for (const m of modeles.map(x => x[0])) {
    const lm = res.filter(r => r.modele === m), k = lm.filter(r => !r.ok);
    console.log((k.length ? 'KO ' : 'ok ') + m + ' (' + lm[0].ecran + ') : ' + (lm.length - k.length) + '/' + lm.length + ' contrôles');
    for (const r of k) console.log('   ' + r.page + ' [hauteur ' + r.hauteur + '] → ' + r.ko.join(' | '));
  }
  const memes = taches.filter(E => E.modeles.length > 1);
  if (memes.length) console.log('\nÉcrans identiques, contrôlés une seule fois : ' + memes.map(E => E.w + '×' + E.h + ' = ' + E.modeles.join(' = ')).join(' ; '));
  console.log('\n' + (kos.length ? 'ÉCHEC : ' + kos.length + ' KO' : 'TOUT OK') + ' — ' + modeles.length + ' modèles (' + taches.length + ' écrans différents), ' + res.length + ' contrôles, captures dans ' + sortie);
  process.exit(kos.length ? 1 : 0);
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { GAMMES, pages };
