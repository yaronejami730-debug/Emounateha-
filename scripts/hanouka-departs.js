// Tournée de Hanouka — trajets depuis les deux points de départ de l'équipe (choisis par Yarone le 30 nov 2026) vers chaque allumage.
// Géocodage Géoplateforme (IGN) + OSRM (1 requête par seconde au plus). Calcul fait UNE fois ici, jamais dans le navigateur.
// Sortie : contenu/hanouka-departs-2026.json { departs: [{ id, nom, adresse, lat, lon }], trajets: { "jaures>idAllumage": aller, "idAllumage>jaures": retour — [secondes, mètres, tracé] } }
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'contenu', 'hanouka-allumages-2026.json'), OUT = path.join(ROOT, 'contenu', 'hanouka-departs-2026.json');
const OSRM = process.env.OSRM_URL || 'https://router.project-osrm.org', UA = { 'user-agent': 'emounateha-tournee-hanouka/1.0' };
const DEPARTS = [
  { id: 'jaures', nom: '141 avenue Jean-Jaurès', adresse: '141 avenue Jean Jaurès, 75019 Paris' },
  { id: 'crimee', nom: '38 rue de Crimée', adresse: '38 rue de Crimée, 75019 Paris' },
];
const wait = ms => new Promise(r => setTimeout(r, ms));
let dernier = 0;
async function osrm(chemin) {
  for (let essai = 0; essai < 5; essai++) {
    const att = dernier + 1100 - Date.now(); if (att > 0) await wait(att); dernier = Date.now();
    try { const r = await fetch(OSRM + chemin, { headers: UA, signal: AbortSignal.timeout(20000) }); if (r.status === 429) { await wait(5000); continue; } const j = await r.json(); if (j.code !== 'Ok') throw new Error(j.code); return j; }
    catch (e) { if (essai === 4) throw e; await wait(2000 * (essai + 1)); }
  }
}
(async () => {
  const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { trajets: {} };
  for (const d of DEPARTS) {
    const r = await fetch('https://data.geopf.fr/geocodage/search?q=' + encodeURIComponent(d.adresse) + '&limit=1&index=address&postcode=75019', { headers: UA });
    const f = (await r.json()).features[0];
    if (!f || f.properties.type !== 'housenumber') throw new Error('adresse introuvable : ' + d.adresse);
    [d.lon, d.lat] = f.geometry.coordinates; d.trouve = f.properties.label;
    console.log(d.nom + ' → ' + d.trouve + ' (' + d.lat + ', ' + d.lon + ')');
  }
  const pts = JSON.parse(fs.readFileSync(SRC, 'utf8')).filter(p => p.lat != null), t = old.trajets || {};
  for (const soir of [...new Set(pts.map(p => p.date))].sort()) {
    const P = pts.filter(p => p.date === soir);
    const j = await osrm('/table/v1/driving/' + DEPARTS.concat(P).map(p => p.lon + ',' + p.lat).join(';') + '?sources=0;1&annotations=duration,distance');
    DEPARTS.forEach((d, i) => P.forEach((p, k) => { const c = d.id + '>' + p.id, o = t[c]; t[c] = [Math.round(j.durations[i][k + 2]), Math.round(j.distances[i][k + 2]), o && o[2] || null]; }));
    console.log(soir + ' : durées depuis les deux départs');
    const r = await osrm('/table/v1/driving/' + DEPARTS.concat(P).map(p => p.lon + ',' + p.lat).join(';') + '?destinations=0;1&annotations=duration,distance');   // retour : de chaque allumage vers chaque départ
    DEPARTS.forEach((d, i) => P.forEach((p, k) => { const c = p.id + '>' + d.id, o = t[c]; t[c] = [Math.round(r.durations[k + 2][i]), Math.round(r.distances[k + 2][i]), o && o[2] || null]; }));
  }
  fs.writeFileSync(OUT, JSON.stringify({ departs: DEPARTS, trajets: t }));   // durées disponibles tout de suite, les tracés suivent
  const aFaire = [];
  for (const d of DEPARTS) for (const p of pts) if (p.heure) { if (!(t[d.id + '>' + p.id] || [])[2]) aFaire.push([d, p, d.id + '>' + p.id]); if (!(t[p.id + '>' + d.id] || [])[2]) aFaire.push([p, d, p.id + '>' + d.id]); }
  console.log(aFaire.length + ' tracés à calculer');
  let n = 0;
  for (const [a, b, cle] of aFaire) {
    const j = await osrm('/route/v1/driving/' + a.lon + ',' + a.lat + ';' + b.lon + ',' + b.lat + '?overview=simplified&geometries=polyline');
    t[cle][2] = j.routes[0].geometry;
    if (++n % 25 === 0) { fs.writeFileSync(OUT, JSON.stringify({ departs: DEPARTS, trajets: t })); console.log('  ' + n + '/' + aFaire.length); }
  }
  fs.writeFileSync(OUT, JSON.stringify({ departs: DEPARTS, trajets: t }));
  console.log('terminé');
})().catch(e => { console.error('ÉCHEC', e.message); process.exit(1); });
