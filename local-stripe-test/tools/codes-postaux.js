// Fabrique codes-postaux-fr.json (code postal → noms de communes normalisés) à partir de la liste officielle
// des communes (geo.api.gouv.fr, Etalab). Sert à repérer un donateur domicilié hors de France (voir adresse-fr.js).
// Usage : node tools/codes-postaux.js   (à relancer une fois par an : fusions de communes)
const fs = require('fs'), path = require('path'), https = require('https');
const { normaliser } = require('../adresse-fr');
https.get('https://geo.api.gouv.fr/communes?fields=nom,codesPostaux&format=json', r => {
  let t = ''; r.on('data', c => t += c); r.on('end', () => {
    const L = JSON.parse(t), m = {};
    if (L.length < 30000) throw new Error('liste des communes incomplète : ' + L.length);
    for (const c of L) for (const cp of c.codesPostaux) { const n = normaliser(c.nom); (m[cp] = m[cp] || []).includes(n) || m[cp].push(n); }
    fs.writeFileSync(path.join(__dirname, '..', 'codes-postaux-fr.json'), JSON.stringify({ source: 'geo.api.gouv.fr (Etalab)', date: new Date().toISOString().slice(0, 10), cp: m }));
    console.log(Object.keys(m).length + ' codes postaux, ' + L.length + ' communes');
  });
}).on('error', e => { console.error(e.message); process.exit(1); });
