// RACHI EN FRANÇAIS (Yarone, 29 nov 2026) — page Torah, sous l'hébreu de Rachi : traduction française, écriture du site, même taille que le Rachi hébreu.
// Le modèle de traduction est SIMULÉ (aucun appel à AI Gateway) ; la page est la vraie, servie par un serveur statique jetable, dans un vrai navigateur.
// Jamais le server.js de la racine (base de production).
const fs = require('fs'), path = require('path'), http = require('http');
const RACINE = path.join(__dirname, '..', '..'), R = require(path.join(RACINE, 'rachi-fr.js'));
const puppeteer = require(path.join(__dirname, '..', 'node_modules', 'puppeteer-core'));
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  ECHEC', m, c ? '' : JSON.stringify(x === undefined ? null : x).slice(0, 400)); }; const T = t => console.log('\n— ' + t);

(async () => {
  T('Traductions livrées avec le site (contenu/rachi-fr) : aucun service payant, aucun appel extérieur');
  const src = fs.readFileSync(path.join(RACINE, 'server.js'), 'utf8'), mod = fs.readFileSync(path.join(RACINE, 'rachi-fr.js'), 'utf8');
  ok(!/ai-gateway|fetch\(/.test(mod) && !/rachiFrancais|envoyeurGateway/.test(src), 'aucune traduction par service payant (AI Gateway) pour Rachi');
  let versets = 0, coms = 0, pb = [];
  for (const l of R.LIVRES) { const f = path.join(R.DOSSIER, l + '.json'); if (!fs.existsSync(f)) continue; let J; try { J = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { pb.push(l + ' : JSON invalide'); continue; }
    for (const [k, v] of Object.entries(J)) { versets++; if (!/^\d+:\d+$/.test(k) || !Array.isArray(v) || !v.length) { pb.push(l + ' ' + k + ' : forme invalide'); continue; }
      v.forEach((x, n) => { coms++; if (!x || typeof x.fr !== 'string' || x.fr.trim().length < 2) pb.push(l + ' ' + k + ' n°' + (n + 1) + ' : vide'); else if (/[א-ת]{3,}/.test(x.fr)) pb.push(l + ' ' + k + ' n°' + (n + 1) + ' : hébreu dans le français'); }); } }
  console.log('       (' + versets + ' versets, ' + coms + ' commentaires traduits sur 7 816)');
  ok(versets > 0 && !pb.length, 'fichiers de traduction valides : chaque commentaire traduit, aucun hébreu laissé dans le français', pb.slice(0, 10));
  T('Jamais de traduction décalée');
  const L0 = R.LIVRES.find(l => fs.existsSync(path.join(R.DOSSIER, l + '.json'))), J0 = L0 && JSON.parse(fs.readFileSync(path.join(R.DOSSIER, L0 + '.json'), 'utf8')), k0 = J0 && Object.keys(J0)[0], [c0, v0] = k0 ? k0.split(':').map(Number) : [0, 0];
  ok(k0 && R.rachiVerset(L0, c0, v0, J0[k0].length) && R.rachiVerset(L0, c0, v0, J0[k0].length).length === J0[k0].length, 'verset traduit, même nombre de commentaires que l\'hébreu : traduction affichée');
  ok(k0 && R.rachiVerset(L0, c0, v0, J0[k0].length + 1) === null, 'nombre de commentaires différent (texte de Sefaria modifié) : rien d\'affiché pour ce verset');
  ok(R.rachiVerset('Genesis', 999, 1, 1) === null && R.rachiVerset('Inconnu', 1, 1, 1) === null, 'verset non traduit ou livre inconnu : rien d\'affiché, aucune erreur');
  T('Serveur : branchement');
  ok(/rachiFr\.rachiVerset\(bk, c1 \+ ci, i\.n, i\.rachi\.length\)/.test(src) && /lang === 'fr' && v\.rachi/.test(src), 'version française du site : chaque Rachi affiché reçoit sa traduction (chapitre, verset, nombre de commentaires)');
  ok(/contenu\/\*\*/.test(fs.readFileSync(path.join(RACINE, 'vercel.json'), 'utf8')), 'fichiers de traduction embarqués en ligne (contenu/** dans vercel.json)');

  T('Page Torah, vrai navigateur : Rachi français sous l\'hébreu, écriture du site, petit et discret');
  const P = path.join(RACINE, 'public'), TY = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
  const srv = http.createServer((q, r) => { let f = path.join(P, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!f.startsWith(P) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TY[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1');
  await new Promise(r => srv.on('listening', r));
  const ESSAI = { title: 'Houmach', ref: 'Béréchit 1:1', trLang: 'fr', rachi: true, rachiTrLang: 'fr', rachiNote: 'Rachi : traduction française d\'Émounatéha, faite depuis l\'hébreu.', sections: [{ head: 'Chapitre 1', items: [{ n: 1, he: 'בְּרֵאשִׁית בָּרָא אֱלֹהִים', tr: 'Au commencement, Dieu créa.', rachi: [{ dh: 'בְּרֵאשִׁית', he: 'אָמַר רַבִּי יִצְחָק', dhTr: 'Au commencement', tr: 'Rabbi Its\'hak a dit : la Torah aurait dû commencer par « Ce mois-ci ».' }] }] }] };
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  for (const [nom, w, h] of [['téléphone', 390, 844], ['ordinateur', 1280, 800]]) {
    const g = await b.newPage(); const errs = []; g.on('pageerror', e => errs.push(e.message)); await g.setViewport({ width: w, height: h, isMobile: w < 600 });
    await g.setRequestInterception(true); g.on('request', r => { if (/\/api\/etude-texte/.test(r.url())) return r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(ESSAI) }); if (r.url().startsWith('http://127.0.0.1')) return r.continue(); r.abort(); });
    await g.goto('http://127.0.0.1:' + srv.address().port + '/torah/', { waitUntil: 'load' }).catch(() => {});
    await g.evaluate(() => { const t = document.querySelector('.stab[data-p="houmach"]'); if (t) t.click(); });
    for (let k = 0; k < 20 && !(await g.evaluate(() => !!document.querySelector('.erachi .ert'))); k++) await new Promise(r => setTimeout(r, 250));
    await g.evaluate(async () => { await document.fonts.ready; });
    const x = await g.evaluate(() => { const fr = document.querySelector('.eil .erachi .ert'), he = fr && fr.parentElement.querySelector('p:not(.ert)'), note = document.querySelector('.erachi-note');
      return fr && { texte: fr.textContent, gras: fr.querySelector('b') && fr.querySelector('b').textContent, lang: fr.getAttribute('lang'), dir: getComputedStyle(fr).direction, tailleFr: getComputedStyle(fr).fontSize, tailleHe: getComputedStyle(he).fontSize, police: getComputedStyle(fr).fontFamily, apres: !!(he.compareDocumentPosition(fr) & Node.DOCUMENT_POSITION_FOLLOWING), note: note && note.textContent, deborde: document.documentElement.scrollWidth > innerWidth + 1 }; });
    ok(x && /Its'hak/.test(x.texte) && x.gras === 'Au commencement' && x.lang === 'fr' && x.dir === 'ltr' && x.apres, nom + ' : Rachi en français sous l\'hébreu de Rachi (mots commentés en gras, de gauche à droite)', x);
    ok(x && parseFloat(x.tailleFr) < parseFloat(x.tailleHe) && parseFloat(x.tailleFr) <= 13, nom + ' : plus petit que le Rachi hébreu, discret (' + (x && x.tailleFr) + ' sous ' + (x && x.tailleHe) + ')', x && [x.tailleFr, x.tailleHe]);
    ok(x && /^"?EmouFr/.test(x.police), nom + ' : écriture du site (celle de « Émounatéha »)', x && x.police);
    ok(x && /traduction française d'Émounatéha/.test(x.note || '') && !x.deborde && !errs.length, nom + ' : mention de la traduction, rien ne déborde, aucune erreur JavaScript', x && [x.note, x.deborde, errs]);
    await g.close();
  }
  await b.close(); srv.close();
  console.log('\n' + pass + ' ok, ' + fail + ' échec'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  ECHEC erreur du test', e.message); console.log('\n' + pass + ' ok, ' + (fail + 1) + ' échec'); process.exit(1); });
