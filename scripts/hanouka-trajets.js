// Tournée de Hanouka — trajets en voiture entre les allumages d'un même soir (calcul fait à l'avance, jamais dans le navigateur).
// Service : OSRM (serveur public router.project-osrm.org, profil voiture). Règle d'usage du serveur public : 1 requête par seconde au plus.
//   1) /table : durées et distances entre tous les points du soir (une requête par soir) ;
//   2) /route : le tracé sur les rues pour chaque paire A → B où B commence à la même heure ou après A (reprise possible : le fichier est complété au fur et à mesure).
// Les durées sont BRUTES (sans trafic). La majoration (+30 % trafic du soir, +5 min par trajet) est appliquée par la règle de calcul (public/tournee-de-hanouka/circuit.js).
// Entrée : contenu/hanouka-allumages-2026.json — Sortie : contenu/hanouka-trajets-2026.json { "A>B": [secondes, mètres, tracé polyline|null] }
// Options : --sans-traces (matrice seule), --soir=2026-12-07
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'contenu', 'hanouka-allumages-2026.json'), OUT = path.join(ROOT, 'contenu', 'hanouka-trajets-2026.json');
const OSRM = process.env.OSRM_URL || 'https://router.project-osrm.org';
const wait = ms => new Promise(r => setTimeout(r, ms));
const arg = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').split('=')[1];
const SANS_TRACES = process.argv.includes('--sans-traces'), SOIR = arg('soir');
const minutes = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
let dernier = 0;
async function osrm(chemin) {
  for (let essai = 0; essai < 5; essai++) {
    const att = dernier + 1100 - Date.now(); if (att > 0) await wait(att); dernier = Date.now();
    try {
      const r = await fetch(OSRM + chemin, { headers: { 'user-agent': 'emounateha-tournee-hanouka/1.0' }, signal: AbortSignal.timeout(20000) });
      if (r.status === 429) { await wait(5000); continue; }
      const j = await r.json(); if (j.code !== 'Ok') throw new Error(j.code + ' ' + (j.message || '')); return j;
    } catch (e) { if (essai === 4) throw e; await wait(2000 * (essai + 1)); }
  }
}
const enregistrer = t => { const tmp = OUT + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(t)); fs.renameSync(tmp, OUT); };

(async () => {
  const pts = JSON.parse(fs.readFileSync(SRC, 'utf8')).filter(p => p.lat != null);
  const t = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  const soirs = [...new Set(pts.map(p => p.date))].filter(d => !SOIR || d === SOIR).sort();
  for (const d of soirs) {   // 1) matrices
    const P = pts.filter(p => p.date === d);
    const j = await osrm('/table/v1/driving/' + P.map(p => p.lon + ',' + p.lat).join(';') + '?annotations=duration,distance');
    let n = 0;
    P.forEach((a, i) => P.forEach((b, k) => { if (i === k) return; const cle = a.id + '>' + b.id, old = t[cle]; t[cle] = [Math.round(j.durations[i][k]), Math.round(j.distances[i][k]), old && old[2] || null]; n++; }));
    enregistrer(t); console.log(d + ' : matrice ' + P.length + ' points, ' + n + ' paires');
  }
  if (SANS_TRACES) return;
  const aFaire = [];   // 2) tracés : seulement les paires utiles (B à la même heure ou après A ; horaires connus)
  for (const d of soirs) { const P = pts.filter(p => p.date === d && p.heure); for (const a of P) for (const b of P) if (a !== b && minutes(b.heure) >= minutes(a.heure) && !(t[a.id + '>' + b.id] || [])[2]) aFaire.push([a, b]); }
  console.log(aFaire.length + ' tracés à calculer (~' + Math.ceil(aFaire.length * 1.1 / 60) + ' min)');
  let k = 0;
  for (const [a, b] of aFaire) {
    const j = await osrm('/route/v1/driving/' + a.lon + ',' + a.lat + ';' + b.lon + ',' + b.lat + '?overview=simplified&geometries=polyline');
    const r = j.routes[0], cle = a.id + '>' + b.id, old = t[cle] || [];
    t[cle] = [old[0] != null ? old[0] : Math.round(r.duration), old[1] != null ? old[1] : Math.round(r.distance), r.geometry];
    if (++k % 20 === 0 || k === aFaire.length) { enregistrer(t); console.log('  ' + k + '/' + aFaire.length); }
  }
  enregistrer(t); console.log('terminé');
})().catch(e => { console.error('ÉCHEC', e.message); process.exit(1); });
