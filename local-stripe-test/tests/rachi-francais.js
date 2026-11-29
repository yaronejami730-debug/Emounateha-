// RACHI EN FRANÇAIS (Yarone, 29 nov 2026) — page Torah, sous l'hébreu de Rachi : traduction française, écriture du site, même taille que le Rachi hébreu.
// Le modèle de traduction est SIMULÉ (aucun appel à AI Gateway) ; la page est la vraie, servie par un serveur statique jetable, dans un vrai navigateur.
// Jamais le server.js de la racine (base de production).
const fs = require('fs'), path = require('path'), http = require('http');
const RACINE = path.join(__dirname, '..', '..'), R = require(path.join(RACINE, 'rachi-fr.js'));
const puppeteer = require(path.join(__dirname, '..', 'node_modules', 'puppeteer-core'));
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  ECHEC', m, c ? '' : JSON.stringify(x === undefined ? null : x).slice(0, 400)); }; const T = t => console.log('\n— ' + t);
// modèle simulé : renvoie « FR: <hébreu> » pour chaque commentaire, et garde trace des envois
const simule = (opts = {}) => { const envois = []; return { envois, envoyer: async corps => { envois.push(corps); if (opts.refus) { const e = new Error('AI Gateway 403 carte'); e.refus = true; throw e; } const lot = JSON.parse(corps.messages[1].content); const out = (opts.manque ? lot.slice(1) : lot).map(c => ({ dh: 'FR ' + c.dh, fr: 'FR: ' + c.he })); return { choices: [{ message: { content: 'Voici :\n' + JSON.stringify(out) } }] }; } }; };
const coms = n => Array.from({ length: n }, (_, k) => ({ dh: 'דבור' + k, he: 'פירוש ' + k }));

(async () => {
  T('Traduction : ordre, lots, consignes');
  R._reinitialiser(); let m = simule(), fr = await R.traduireRachi(coms(45), m.envoyer);
  ok(fr.length === 45 && fr[0].fr === 'FR: פירוש 0' && fr[44].fr === 'FR: פירוש 44' && fr[44].dh === 'FR דבור44', '45 commentaires traduits, dans l\'ordre (début et fin vérifiés)', fr.slice(-1));
  ok(m.envois.length === 3, 'découpés en lots de 20 (3 envois pour 45)', m.envois.length);
  const consigne = m.envois[0].messages[0].content;
  ok(/français/.test(consigne) && /Hachem/.test(consigne) && /sans rien ajouter/.test(consigne) && /même longueur/.test(consigne), 'consignes : traduction fidèle depuis l\'hébreu, « Hachem », rien d\'ajouté, même nombre de commentaires');
  ok(JSON.parse(m.envois[0].messages[1].content).every(c => c.he && 'dh' in c && !('fr' in c)), 'seul l\'hébreu est envoyé au modèle');
  T('Erreurs : jamais de traduction partielle ou décalée');
  let err = null; try { await R.traduireRachi(coms(5), simule({ manque: true }).envoyer); } catch (e) { err = e; }
  ok(err && /incomplète/.test(err.message), 'un commentaire manquant : refusé (aucune traduction décalée d\'un verset)', err && err.message);
  T('Mémoire : une seule traduction par portion');
  R._reinitialiser(); const base = {}; m = simule();
  const opts = { envoyer: m.envoyer, lire: async k => base[k] || null, ecrire: async (k, v) => { base[k] = v; } };
  await R.rachiFrancais('rachi:fr:Genesis:1:1-1:5', coms(8), opts); await R.rachiFrancais('rachi:fr:Genesis:1:1-1:5', coms(8), opts);
  ok(m.envois.length === 1 && base['rachi:fr:Genesis:1:1-1:5'] && base['rachi:fr:Genesis:1:1-1:5'].length === 8, '2e lecture : relue en base, pas retraduite', m.envois.length);
  T('Service refusé (pas de carte sur AI Gateway) : Rachi en hébreu seul, pas de nouvel essai pendant 15 min');
  R._reinitialiser(); let t = 1e12; const horloge = () => t; m = simule({ refus: true });
  let e1 = null; try { await R.rachiFrancais('k1', coms(3), { envoyer: m.envoyer, maintenant: horloge }); } catch (e) { e1 = e; }
  let e2 = null; try { await R.rachiFrancais('k2', coms(3), { envoyer: m.envoyer, maintenant: horloge }); } catch (e) { e2 = e; }
  ok(e1 && e2 && /pause/.test(e2.message) && m.envois.length === 1, 'refus : une seule tentative, puis pause (aucun ralentissement pour les visiteurs)', [e2 && e2.message, m.envois.length]);
  t += 16 * 60000; const m2 = simule(); const fr2 = await R.rachiFrancais('k2', coms(3), { envoyer: m2.envoyer, maintenant: horloge });
  ok(fr2.length === 3, 'après 15 minutes : nouvel essai, qui réussit (dès que la carte est ajoutée)');
  T('Serveur : branchement');
  const src = fs.readFileSync(path.join(RACINE, 'server.js'), 'utf8');
  ok(/require\('\.\/rachi-fr'\)/.test(src) && /rachiFr\.rachiFrancais\('rachi:fr:'/.test(src) && /lang === 'fr' && v\.rachi/.test(src), 'version française du site : Rachi traduit, gardé en base par portion');
  ok(/catch \(e\) \{ console\.error\('\[houmach\] Rachi en français'/.test(src), 'échec de traduction : la page garde le Rachi hébreu (aucune erreur pour le visiteur)');
  ok(/v\.rachiTrLang !== 'fr'\)\) texteCache\.set/.test(src), 'échec : la portion n\'est pas gardée en mémoire sans traduction (nouvel essai plus tard)');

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
