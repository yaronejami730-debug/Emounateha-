// Tournée de Hanouka — lieux de FIN de tournée (choisis par Yarone le 30 nov 2026) : 141 et 180 av. Jean-Jaurès (Paris 19e), 38 rue de Crimée (Paris 19e),
// 3 rue Eugénie-Ringuet (94160 Saint-Mandé). Les deux premiers points de prise en charge (141 Jean-Jaurès, 38 Crimée) servent aussi de fin.
// Géocodage Géoplateforme, puis retour de chaque allumage vers chaque fin avec le trafic prévu (Mapbox driving-traffic, départ = allumage + 10 min).
// Écrit : contenu/hanouka-departs-2026.json (liste des lieux, rôle « depart »/« fin ») et contenu/hanouka-trafic-2026.json (trajets « allumage>fin »).
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
const DEP = path.join(ROOT, 'contenu', 'hanouka-departs-2026.json'), TRAF = path.join(ROOT, 'contenu', 'hanouka-trafic-2026.json'), SRC = path.join(ROOT, 'contenu', 'hanouka-allumages-2026.json');
const FINS = [
  { id: 'jaures180', nom: '180 avenue Jean-Jaurès', adresse: '180 avenue Jean Jaurès, 75019 Paris', cp: '75019', ville: 'Paris 19e' },
  { id: 'ringuet', nom: '3 rue Eugénie-Ringuet', adresse: '3 rue Eugénie Ringuet, 94160 Saint-Mandé', cp: '94160', ville: 'Saint-Mandé' },
];
function jeton() {
  if (process.env.MAPBOX_TOKEN) return process.env.MAPBOX_TOKEN.trim();
  const m = fs.readFileSync(path.join(os.homedir(), 'Express parebrise', '.env.production'), 'utf8').match(/^VITE_MAPBOX_TOKEN=["']?([^"'\n]+)/m); return m[1].trim();
}
const T = jeton(), wait = ms => new Promise(r => setTimeout(r, ms)), minutes = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const quand = (date, min) => date + 'T' + String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
(async () => {
  const dep = JSON.parse(fs.readFileSync(DEP, 'utf8')), t = JSON.parse(fs.readFileSync(TRAF, 'utf8'));
  for (const d of dep.departs) { d.role = 'depart'; d.fin = true; d.ville = d.ville || 'Paris 19e'; }
  for (const f of FINS) {
    if (dep.departs.some(x => x.id === f.id)) continue;
    const g = (await (await fetch('https://data.geopf.fr/geocodage/search?q=' + encodeURIComponent(f.adresse) + '&limit=1&index=address&postcode=' + f.cp)).json()).features[0];
    if (!g || g.properties.type !== 'housenumber') throw new Error('adresse introuvable : ' + f.adresse);
    [f.lon, f.lat] = g.geometry.coordinates; console.log(f.nom + ' → ' + g.properties.label);
    dep.departs.push({ id: f.id, nom: f.nom, adresse: f.adresse, ville: f.ville, lat: f.lat, lon: f.lon, role: 'fin', fin: true });
  }
  fs.writeFileSync(DEP, JSON.stringify(dep));
  const pts = JSON.parse(fs.readFileSync(SRC, 'utf8')).filter(p => p.lat != null && p.heure), fins = dep.departs.filter(d => d.fin);
  const aFaire = []; for (const f of fins) for (const p of pts) { const k = p.id + '>' + f.id; if (!t[k]) aFaire.push([p, f, k]); }
  console.log(aFaire.length + ' retours à demander à Mapbox');
  let i = 0, n = 0;
  const ouvrier = async () => { while (i < aFaire.length) { const [p, f, k] = aFaire[i++];
    for (let e = 0; e < 5; e++) { try {
      const r = await fetch('https://api.mapbox.com/directions/v5/mapbox/driving-traffic/' + p.lon + ',' + p.lat + ';' + f.lon + ',' + f.lat + '?overview=simplified&geometries=polyline&depart_at=' + quand(p.date, minutes(p.heure) + 10) + '&access_token=' + T);
      if (r.status === 429) { await wait(15000); continue; } const j = await r.json(); if (j.code !== 'Ok') throw new Error(j.code || j.message);
      t[k] = [Math.round(j.routes[0].duration), Math.round(j.routes[0].distance), j.routes[0].geometry, quand(p.date, minutes(p.heure) + 10)]; break;
    } catch (x) { if (e === 4) throw x; await wait(1500); } }
    if (++n % 50 === 0) { fs.writeFileSync(TRAF, JSON.stringify(t)); console.log('  ' + n + '/' + aFaire.length); } await wait(900); } };
  await Promise.all([ouvrier(), ouvrier(), ouvrier(), ouvrier()]);
  fs.writeFileSync(TRAF, JSON.stringify(t)); console.log('terminé');
})().catch(e => { console.error('ÉCHEC', e.message); process.exit(1); });
