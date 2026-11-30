// Tournée de Hanouka — copie de secours servie avec le site (si l'API ne répond pas, la page lit ces fichiers).
// Source : contenu/hanouka-allumages-2026.json (géocodé) + contenu/hanouka-trajets-2026.json (OSRM).
// Sortie : public/tournee-de-hanouka/donnees/points.json et trajets-AAAA-MM-JJ.json (un fichier par soir).
// En production, la page lit d'abord /api/allumages (base Supabase : heures corrigées sans redéployer).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), DEST = path.join(ROOT, 'public', 'tournee-de-hanouka', 'donnees');
const H = require(path.join(ROOT, 'hanouka-allumages.js'));
const DEPARTS = path.join(ROOT, 'contenu', 'hanouka-departs-2026.json');
fs.mkdirSync(DEST, { recursive: true });
const pts = H.pointsSource(), t = H.trajetsSource();   // trajetsSource : durées avec trafic prévu (Mapbox) quand elles existent, sinon OSRM
fs.writeFileSync(path.join(DEST, 'points.json'), JSON.stringify({ points: pts.map(H.pointPublic) }));
const soirs = [...new Set(pts.map(p => p.date))].sort();
for (const d of soirs) {
  const ids = new Set(pts.filter(p => p.date === d).map(p => p.id)), o = {};
  for (const [k, v] of Object.entries(t)) { const [a, b] = k.split('>'); if (ids.has(a) && ids.has(b)) o[k] = v; }
  fs.writeFileSync(path.join(DEST, 'trajets-' + d + '.json'), JSON.stringify({ soir: d, trajets: o }));
  console.log(d + ' : ' + ids.size + ' allumages, ' + Object.keys(o).length + ' trajets, ' + Object.values(o).filter(v => v[2]).length + ' tracés, ' + Object.values(o).filter(v => v[3]).length + ' avec trafic, ' + Math.round(fs.statSync(path.join(DEST, 'trajets-' + d + '.json')).size / 1024) + ' Ko');
}
// trajets depuis les deux points de départ (141 av. Jean-Jaurès, 38 rue de Crimée) : fichier unique, quelques dizaines de Ko
if (fs.existsSync(DEPARTS)) {
  const d = JSON.parse(fs.readFileSync(DEPARTS, 'utf8')); d.trajets = H.lieuxSource();
  fs.writeFileSync(path.join(DEST, 'departs.json'), JSON.stringify({ departs: d.departs.map(({ id, nom, lat, lon, role, fin, ville }) => ({ id, nom, lat, lon, role: role || 'depart', fin: fin !== false, ville: ville || '' })), trajets: d.trajets }));
  console.log('départs : ' + d.departs.map(x => x.nom).join(', ') + ' — ' + Object.keys(d.trajets).length + ' trajets, ' + Object.values(d.trajets).filter(v => v[2]).length + ' tracés, ' + Object.values(d.trajets).filter(v => v[3]).length + ' avec trafic prévu');
} else console.log('départs : pas encore calculés (node scripts/hanouka-departs.js)');
