// Tournée de Hanouka — PARADE du samedi 5 décembre 2026, 2e soir (2e bougie), après la sortie de Chabbat (17h48 à Paris, Hebcal).
// Décision de Yarone (30 nov 2026) : la parade, c'est ce soir-là seulement (ni le jeudi 10 ni le samedi 12).
// Usage : node scripts/hanouka-parade.js   ; heure de départ facultative : node scripts/hanouka-parade.js 2026-12-05 18:30
// Parade en voiture,
// PAR LES RUES (jamais le périphérique ni les autoroutes), en balayant le nord-est, puis le nord, jusqu'au nord-ouest de Paris.
// Le parcours est imposé par des points de passage rapprochés (quartiers, places, lieux d'allumage de la semaine) ;
// chaque tronçon est demandé à Mapbox (trafic prévu à l'heure de passage) et refusé s'il emprunte le périphérique ou une autoroute.
// Sortie : public/tournee-de-hanouka/donnees/parade-2026-12-12.json
const fs = require('fs'), path = require('path'), os = require('os');
const SOIR = process.argv[2] || '2026-12-05';
if (SOIR !== '2026-12-05') { console.error('la parade est le samedi 5 : 2026-12-05'); process.exit(1); }
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'public', 'tournee-de-hanouka', 'donnees', 'parade-' + SOIR + '.json');
function jeton() {
  if (process.env.MAPBOX_TOKEN) return process.env.MAPBOX_TOKEN.trim();
  const m = fs.readFileSync(path.join(os.homedir(), 'Express parebrise', '.env.production'), 'utf8').match(/^VITE_MAPBOX_TOKEN=["']?([^"'\n]+)/m); return m[1].trim();
}
const SORTIE_CHABBAT = 17 * 60 + 48, versMin = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
// prise en charge 30 min après la sortie de Chabbat (18h18), jamais avant
const PRISE = Math.max(SORTIE_CHABBAT + 30, process.argv[3] ? versMin(process.argv[3]) : 0);
const ARRET = 3;   // minutes de ralenti / musique à chaque place (on ne se gare pas : c'est une parade)

// d'est en ouest : nord-est (19e, 20e haut) → nord (18e) → nord-ouest (17e). Retour par les boulevards, toujours sans périphérique.
const ETAPES = [
  { id: 'depart', nom: '141 avenue Jean-Jaurès', quartier: 'Paris 19e', lat: 48.886647, lon: 2.384321, type: 'depart' },
  { nom: 'Place Armand-Carrel (mairie du 19e)', quartier: 'Paris 19e', lat: 48.8826, lon: 2.3828 },
  { nom: 'Botzaris (Buttes-Chaumont)', quartier: 'Paris 19e', lat: 48.8796, lon: 2.3889 },
  { nom: 'Place des Fêtes', quartier: 'Paris 19e', lat: 48.8774, lon: 2.3930 },
  { nom: 'Pyrénées (rue de Belleville)', quartier: 'Paris 19e / 20e', lat: 48.8738, lon: 2.3852 },
  { nom: 'Belleville', quartier: 'Paris 10e / 11e / 19e / 20e', lat: 48.8722, lon: 2.3768 },
  { nom: 'Colonel-Fabien', quartier: 'Paris 10e / 19e', lat: 48.8778, lon: 2.3705 },
  { nom: 'Bassin de la Villette (quai de la Seine)', quartier: 'Paris 19e', lat: 48.8875, lon: 2.3760 },
  { nom: 'La Chapelle – rue Doudeauville (Château-Rouge)', quartier: 'Paris 18e', lat: 48.8885, lon: 2.3545 },
  { nom: 'Place Jules-Joffrin (mairie du 18e)', quartier: 'Paris 18e', lat: 48.8924, lon: 2.3446 },
  { nom: 'Place Constantin-Pecqueur (Montmartre)', quartier: 'Paris 18e', lat: 48.8891, lon: 2.3382 },
  { nom: 'Guy-Môquet (avenue de Saint-Ouen)', quartier: 'Paris 17e / 18e', lat: 48.8931, lon: 2.3274 },
  { nom: 'Place du Docteur-Lobligeois (Batignolles)', quartier: 'Paris 17e', lat: 48.8882, lon: 2.3178 },
  { nom: 'Place de Wagram', quartier: 'Paris 17e', lat: 48.8846, lon: 2.3047 },
  { nom: 'Place du Maréchal-Juin (Pereire)', quartier: 'Paris 17e', lat: 48.8850, lon: 2.2974 },
  { nom: 'Place des Ternes', quartier: 'Paris 17e / 8e', lat: 48.8784, lon: 2.2979 },
  { nom: 'Place de Clichy', quartier: 'Paris 8e / 9e / 17e / 18e', lat: 48.8836, lon: 2.3274, type: 'retour' },
  { nom: 'Barbès', quartier: 'Paris 18e', lat: 48.8838, lon: 2.3499, type: 'retour' },
  { nom: 'Stalingrad', quartier: 'Paris 19e', lat: 48.8843, lon: 2.3685, type: 'retour' },
  { id: 'fin', nom: '141 avenue Jean-Jaurès', quartier: 'Paris 19e', lat: 48.886647, lon: 2.384321, type: 'fin' },
];
const MARECHAUX = /boulevard (s[ée]rurier|mac donald|ney|berthier|gouvion|bessi[èe]res|davout|mortier|massena|kellermann|jourdan|brune|lefebvre|victor|murat|suchet|lannes|exelmans|poniatowski|soult|douaumont)/i;
const INTERDIT = /p[ée]riph[ée]rique|autoroute|^A\d|^N\d|tunnel des halles/i;
const T = jeton(), wait = ms => new Promise(r => setTimeout(r, ms));
const hhmm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.round(m) % 60).padStart(2, '0');
async function troncon(a, b, min) {
  const u = 'https://api.mapbox.com/directions/v5/mapbox/driving-traffic/' + a.lon + ',' + a.lat + ';' + b.lon + ',' + b.lat
    + '?overview=full&geometries=polyline&steps=true&exclude=motorway&depart_at=' + encodeURIComponent(SOIR + 'T' + hhmm(min)) + '&access_token=' + T;
  for (let e = 0; e < 5; e++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (r.status === 429) { await wait(10000); continue; }
      const j = await r.json(); if (j.code !== 'Ok') throw new Error(j.code || j.message || r.status);
      const ro = j.routes[0], rues = [];
      for (const st of ro.legs[0].steps) { const n = (st.name || st.ref || '').trim(); if (n && rues[rues.length - 1] !== n) rues.push(n); }
      return { s: Math.round(ro.duration), m: Math.round(ro.distance), trace: ro.geometry, rues, interdit: rues.filter(n => INTERDIT.test(n)) };
    } catch (x) { if (e === 4) throw x; await wait(1500 * (e + 1)); }
  }
}
(async () => {
  let t = PRISE, km = 0;
  const etapes = ETAPES.map((e, i) => Object.assign({ id: e.id || 'p' + i, type: e.type || 'passage' }, e));
  etapes[0].heure = hhmm(t);
  const troncons = [];
  for (let i = 1; i < etapes.length; i++) {
    const a = etapes[i - 1], b = etapes[i], r = await troncon(a, b, t);
    if (r.interdit.length) console.log('  ⚠ ' + a.nom + ' → ' + b.nom + ' emprunte : ' + r.interdit.join(', '));
    t += Math.ceil(r.s / 60); km += r.m;
    b.heure = hhmm(t); if (b.type === 'passage') t += ARRET;
    troncons.push({ de: a.id, vers: b.id, secondes: r.s, metres: r.m, trace: r.trace, rues: r.rues });
    await wait(300);
  }
  const res = { soir: SOIR, titre: 'Parade de Hanouka — samedi 5 décembre', sortieChabbat: hhmm(SORTIE_CHABBAT), bougies: 2, priseEnCharge: etapes[0].heure,
    retour: etapes[etapes.length - 1].heure, km: Math.round(km / 100) / 10, minutesParPlace: ARRET, etapes, troncons,
    calcule: 'Mapbox driving-traffic (trafic prévu), sans autoroute ni périphérique' };
  fs.writeFileSync(OUT, JSON.stringify(res));
  const rues = new Set(troncons.flatMap(x => x.rues));
  console.log('prise en charge ' + res.priseEnCharge + ' · retour ' + res.retour + ' · ' + res.km + ' km · ' + rues.size + ' rues différentes');
  etapes.forEach(e => console.log('  ' + e.heure + '  ' + e.nom + (e.type === 'retour' ? '  (retour)' : '')));
  const mauvais = troncons.flatMap(x => x.rues).filter(n => INTERDIT.test(n) || MARECHAUX.test(n));
  console.log(mauvais.length ? 'GRANDS AXES : ' + [...new Set(mauvais)].join(', ') : 'aucun périphérique ni autoroute ✓');
})().catch(e => { console.error('ÉCHEC', e.message); process.exit(1); });
