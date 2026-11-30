// Tournée de Hanouka — durées avec le TRAFIC PRÉVU (Mapbox Directions, profil driving-traffic, paramètre depart_at).
// Chaque trajet est demandé à son heure réelle de départ : fin de l'allumage précédent (heure + 10 min) ; aller depuis le point de départ 40 min avant l'allumage ;
// retour 10 min après. Mapbox prédit la durée avec l'historique du trafic à cette heure-là (et le trafic en direct quand l'heure est proche).
// Jeton : variable MAPBOX_TOKEN, sinon celui du projet Express Pare-Brise (même compte Mapbox de Yarone), lu sur le disque — jamais écrit dans ce dépôt.
// Sortie : contenu/hanouka-trafic-2026.json { "A>B": [secondes, mètres, tracé, "2026-12-06T17:10"] } (aller-retour depuis les départs compris).
// Limites Mapbox : 300 requêtes/min (Directions), 100 000 requêtes/mois gratuites ; ce calcul en fait environ 1 800.
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'contenu', 'hanouka-allumages-2026.json'), DEP = path.join(ROOT, 'contenu', 'hanouka-departs-2026.json'), OUT = path.join(ROOT, 'contenu', 'hanouka-trafic-2026.json');
function jeton() {
  if (process.env.MAPBOX_TOKEN) return process.env.MAPBOX_TOKEN.trim();
  try { const m = fs.readFileSync(path.join(os.homedir(), 'Express parebrise', '.env.production'), 'utf8').match(/^VITE_MAPBOX_TOKEN=["']?([^"'\n]+)/m); if (m) return m[1].trim(); } catch (e) {}
  throw new Error('jeton Mapbox introuvable (MAPBOX_TOKEN)');
}
const TOKEN = jeton(), wait = ms => new Promise(r => setTimeout(r, ms));
const minutes = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const quand = (date, min) => { min = Math.max(0, Math.min(23 * 60 + 59, Math.round(min))); return date + 'T' + String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); };
async function route(a, b, depart) {
  const u = 'https://api.mapbox.com/directions/v5/mapbox/driving-traffic/' + a.lon + ',' + a.lat + ';' + b.lon + ',' + b.lat + '?overview=simplified&geometries=polyline&depart_at=' + encodeURIComponent(depart) + '&access_token=' + TOKEN;
  for (let essai = 0; essai < 5; essai++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(20000) });
      if (r.status === 429) { await wait(15000); continue; }
      const j = await r.json(); if (j.code !== 'Ok' || !j.routes || !j.routes[0]) throw new Error(j.code || j.message || r.status);
      return [Math.round(j.routes[0].duration), Math.round(j.routes[0].distance), j.routes[0].geometry, depart];
    } catch (e) { if (essai === 4) throw e; await wait(1500 * (essai + 1)); }
  }
}
(async () => {
  const pts = JSON.parse(fs.readFileSync(SRC, 'utf8')).filter(p => p.lat != null && p.heure);
  const deps = fs.existsSync(DEP) ? JSON.parse(fs.readFileSync(DEP, 'utf8')).departs : [];
  const t = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  const aFaire = [];
  for (const a of pts) for (const b of pts) if (a !== b && a.date === b.date && minutes(b.heure) >= minutes(a.heure)) aFaire.push([a, b, a.id + '>' + b.id, quand(a.date, minutes(a.heure) + 10)]);
  for (const d of deps) for (const p of pts) {
    aFaire.push([d, p, d.id + '>' + p.id, quand(p.date, Math.max(minutes(p.heure) - 40, p.date === '2026-12-05' ? 17 * 60 + 48 : 0))]);
    aFaire.push([p, d, p.id + '>' + d.id, quand(p.date, minutes(p.heure) + 10)]);
  }
  const reste = aFaire.filter(x => !(t[x[2]] && t[x[2]][3] === x[3]));
  console.log(reste.length + ' trajets à demander à Mapbox (sur ' + aFaire.length + ')');
  let n = 0, i = 0;
  const ouvrier = async () => { while (i < reste.length) { const [a, b, cle, dep] = reste[i++]; t[cle] = await route(a, b, dep); if (++n % 50 === 0) { fs.writeFileSync(OUT, JSON.stringify(t)); console.log('  ' + n + '/' + reste.length); } await wait(900); } };
  await Promise.all([ouvrier(), ouvrier(), ouvrier(), ouvrier()]);   // ≈ 4 requêtes/s, sous la limite de 300/min
  fs.writeFileSync(OUT, JSON.stringify(t));
  console.log('terminé : ' + Object.keys(t).length + ' trajets avec trafic prévu');
})().catch(e => { console.error('ÉCHEC', e.message); process.exit(1); });
