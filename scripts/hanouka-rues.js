// Tournée de Hanouka — trajets « par les rues » (demande de Yarone, 30 nov 2026 : la voiture doit se montrer dans Paris, pas tourner sur le périphérique).
// Mapbox prend toujours le plus rapide, donc le périphérique. Ici, chaque trajet est redemandé avec un point de passage au MILIEU du trajet
// (à vol d'oiseau), ce qui force le passage par l'intérieur. Le trajet « par les rues » sera retenu seulement s'il ne coûte presque rien
// en temps (voir trajetsSource dans hanouka-allumages.js) ; sinon on garde le plus rapide.
// Complète aussi les paires « dans l'autre sens » (B avant A quand leurs heures sont proches) que le premier calcul n'avait pas demandées.
// Sorties : contenu/hanouka-rues-2026.json { "A>B": [secondes, mètres, tracé, départ] } et compléments dans contenu/hanouka-trafic-2026.json.
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'contenu', 'hanouka-allumages-2026.json'), DEP = path.join(ROOT, 'contenu', 'hanouka-departs-2026.json');
const TRAF = path.join(ROOT, 'contenu', 'hanouka-trafic-2026.json'), RUES = path.join(ROOT, 'contenu', 'hanouka-rues-2026.json');
function jeton() {
  if (process.env.MAPBOX_TOKEN) return process.env.MAPBOX_TOKEN.trim();
  const m = fs.readFileSync(path.join(os.homedir(), 'Express parebrise', '.env.production'), 'utf8').match(/^VITE_MAPBOX_TOKEN=["']?([^"'\n]+)/m); return m[1].trim();
}
const T = jeton(), wait = ms => new Promise(r => setTimeout(r, ms)), minutes = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const quand = (date, min) => { min = Math.max(0, Math.min(23 * 60 + 59, Math.round(min))); return date + 'T' + String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); };
const km = (a, b) => Math.hypot((a.lat - b.lat) * 111.2, (a.lon - b.lon) * 73.3), CENTRE = { lat: 48.8566, lon: 2.3522 };
async function route(pts, depart) {
  const u = 'https://api.mapbox.com/directions/v5/mapbox/driving-traffic/' + pts.map(p => p.lon + ',' + p.lat).join(';') + '?overview=simplified&geometries=polyline' + (pts.length === 3 ? '&waypoints=0;2' : '') + '&depart_at=' + encodeURIComponent(depart) + '&access_token=' + T;
  for (let e = 0; e < 5; e++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (r.status === 429) { await wait(15000); continue; }
      const j = await r.json(); if (j.code !== 'Ok' || !j.routes || !j.routes[0]) { if (j.code === 'NoRoute' || j.code === 'NoSegment') return null; throw new Error(j.code || j.message || r.status); }
      return [Math.round(j.routes[0].duration), Math.round(j.routes[0].distance), j.routes[0].geometry, depart];
    } catch (x) { if (e === 4) throw x; await wait(1500 * (e + 1)); }
  }
  return null;
}
(async () => {
  const pts = JSON.parse(fs.readFileSync(SRC, 'utf8')).filter(p => p.lat != null && p.heure), lieux = JSON.parse(fs.readFileSync(DEP, 'utf8')).departs;
  const traf = JSON.parse(fs.readFileSync(TRAF, 'utf8')), rues = fs.existsSync(RUES) ? JSON.parse(fs.readFileSync(RUES, 'utf8')) : {};
  const paires = [];   // [a, b, clé, heure de départ]
  for (const a of pts) for (const b of pts) if (a !== b && a.date === b.date && minutes(b.heure) >= minutes(a.heure) - 30) paires.push([a, b, a.id + '>' + b.id, quand(a.date, minutes(a.heure) + 15)]);
  for (const d of lieux) for (const p of pts) {
    if (d.role === 'depart') paires.push([d, p, d.id + '>' + p.id, quand(p.date, Math.max(minutes(p.heure) - 40, p.date === '2026-12-05' ? 17 * 60 + 48 : 0))]);
    paires.push([p, d, p.id + '>' + d.id, quand(p.date, minutes(p.heure) + 15)]);
  }
  const aFaire = [];
  for (const [a, b, k, dep] of paires) {
    if (!traf[k]) aFaire.push(['rapide', a, b, k, dep]);
    if (!(k in rues) && km(a, b) >= 2.5 && km(a, CENTRE) <= 12 && km(b, CENTRE) <= 12) aFaire.push(['rues', a, b, k, dep]);
  }
  console.log(paires.length + ' paires ; à demander à Mapbox : ' + aFaire.filter(x => x[0] === 'rapide').length + ' trajets rapides manquants, ' + aFaire.filter(x => x[0] === 'rues').length + ' trajets par les rues');
  let i = 0, n = 0;
  const sauver = () => { fs.writeFileSync(TRAF, JSON.stringify(traf)); fs.writeFileSync(RUES, JSON.stringify(rues)); };
  const ouvrier = async () => {
    while (i < aFaire.length) {
      const [type, a, b, k, dep] = aFaire[i++];
      if (type === 'rapide') { const r = await route([a, b], dep); if (r) traf[k] = r; }
      else rues[k] = await route([a, { lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 }, b], dep);   // null = pas de passage par le milieu
      if (++n % 100 === 0) { sauver(); console.log('  ' + n + '/' + aFaire.length); }
      await wait(850);
    }
  };
  await Promise.all([ouvrier(), ouvrier(), ouvrier(), ouvrier()]);
  sauver(); console.log('terminé : ' + Object.keys(rues).length + ' trajets par les rues, ' + Object.keys(traf).length + ' trajets rapides');
})().catch(e => { console.error('ÉCHEC', e.message); process.exit(1); });
