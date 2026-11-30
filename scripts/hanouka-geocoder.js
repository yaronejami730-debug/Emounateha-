// Tournée de Hanouka — géocodage des allumages publics, UNE SEULE FOIS, ici (jamais dans le navigateur, jamais sur le serveur de production).
// Entrée  : contenu/hanouka-allumages-2026.jsonl (relevé de l'affiche, une ligne par allumage)
// Sortie  : contenu/hanouka-allumages-2026.json (avec lat/lon géocodés, commune trouvée, a_verifier)
// Service : Géoplateforme de l'IGN (ex-API Adresse) https://data.geopf.fr/geocodage/search — index « address » et « poi ».
// Les lieux sans numéro (places, parcs, parvis…) : le résultat doit tomber dans la commune attendue, sinon la ligne est marquée a_verifier.
// Corrections manuelles éventuelles : contenu/hanouka-allumages-corrections.json { id: { lat, lon, note } } (appliquées en dernier, a_verifier levé).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'contenu', 'hanouka-allumages-2026.jsonl'), OUT = path.join(ROOT, 'contenu', 'hanouka-allumages-2026.json'), CORR = path.join(ROOT, 'contenu', 'hanouka-allumages-corrections.json');
const URL_GEO = 'https://data.geopf.fr/geocodage/search';
const wait = ms => new Promise(r => setTimeout(r, ms));
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slug = s => norm(s).replace(/ /g, '-').slice(0, 48);

// commune attendue : « …, 75010 Paris » → { cp: '75010', ville: 'paris' } ; sinon la fin de l'adresse ou la précision
function attendue(a) {
  const m = a.adresse.match(/(\d{5})\s+([^,]+)$/);
  if (m) return { cp: m[1], ville: norm(m[2]) };
  const fin = a.adresse.split(',').pop();
  return { cp: null, ville: norm(fin) };
}
const memeVille = (props, att) => {
  const villes = [].concat(props.city || []).map(norm), cps = [].concat(props.postcode || []);
  if (att.cp && cps.includes(att.cp)) return true;
  return villes.some(v => v === att.ville || v.startsWith(att.ville) || att.ville.startsWith(v));
};
async function chercher(q, index, cp) {
  const u = URL_GEO + '?q=' + encodeURIComponent(q) + '&limit=5' + (index ? '&index=' + index : '') + (cp ? '&postcode=' + cp : '');
  for (let essai = 0; essai < 4; essai++) {
    try { const r = await fetch(u, { headers: { 'user-agent': 'emounateha-tournee-hanouka/1.0' } }); if (r.status === 429) { await wait(1500); continue; } if (!r.ok) throw new Error('HTTP ' + r.status); return (await r.json()).features || []; }
    catch (e) { if (essai === 3) throw e; await wait(800); }
  }
  return [];
}
// ressemblance du nom : part des mots importants de la recherche retrouvés dans le résultat (« Place Jean Lorrain » ≠ « Rue Claude Lorrain »)
const VIDES = new Set('de la le les du des l d a au aux et en sur sous place rue avenue av boulevard bd allee parvis esplanade square parc quai rond point face devant entree bis paris metro angle cote'.split(' '));
const mots = (s, ville) => { const v = new Set(norm(ville).split(' ')); return norm(s).replace(/hotel de ville/g, 'mairie').split(' ').filter(w => w && !VIDES.has(w) && !/^\d+[a-z]?$/.test(w) && !v.has(w)); };
const ressemblance = (ref, nom, ville) => { const r = mots(ref, ville); if (!r.length) return 1; const n = new Set(mots(nom, ville)); return r.filter(w => n.has(w)).length / r.length; };
const nomDe = p => p.label || [].concat(p.name || [])[0] || '';

async function geocoder(a) {
  const att = attendue(a), numero = /^\d/.test(a.adresse.trim());
  const ville = att.ville, premier = a.adresse.split(',')[0];
  const essais = [[a.adresse, 'address', att.cp]];
  if (!numero) essais.push([premier + ' ' + ville, 'poi', null]);
  if (norm(a.lieu) !== norm(premier)) { essais.push([a.lieu + ', ' + (att.cp || '') + ' ' + ville, 'address', att.cp]); if (!numero) essais.push([a.lieu + ' ' + ville, 'poi', null]); }
  if (/mairie|hotel de ville/.test(norm(a.adresse + ' ' + a.lieu))) essais.push(['Mairie ' + ville, 'poi', null]);
  const cands = [];
  for (const [q, idx, cp] of essais) for (const f of await chercher(q, idx, cp)) if (f.geometry && f.geometry.coordinates) cands.push({ f, src: idx === 'poi' ? 'poi' : 'adresse' });
  const notes = cands.map(c => {
    const p = c.f.properties, nom = nomDe(p);
    const sim = Math.max(ressemblance(premier, nom, ville), ressemblance(a.lieu, nom, ville));
    const ok = memeVille(p, att) && !(att.cp && [].concat(p.city || []).map(norm).some(v => v && v !== ville && !v.startsWith(ville) && !ville.startsWith(v) && !/^paris/.test(ville)));
    const num = p.type === 'housenumber';
    return { c, sim, ok, num, note: (ok ? 10 : 0) + sim * 4 + (numero && num ? 2 : 0) + (p.score || 0) };
  }).sort((x, y) => y.note - x.note);
  const b = notes[0], raisons = [];
  if (!b) return { lat: null, lon: null, commune: null, trouve: null, a_verifier: true, raisons: ['aucun résultat'] };
  if (!b.ok) raisons.push('hors de la commune attendue');
  if (b.sim < 0.6) raisons.push('nom différent');
  if (numero && !b.num) raisons.push('numéro introuvable');
  const p = b.c.f.properties, [lon, lat] = b.c.f.geometry.coordinates;
  return { lat: +lat.toFixed(6), lon: +lon.toFixed(6), commune: [].concat(p.city || [])[0] || null, trouve: nomDe(p) + ' [' + b.c.src + ']', a_verifier: raisons.length > 0, raisons };
}

(async () => {
  const lignes = fs.readFileSync(SRC, 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l));
  const corr = fs.existsSync(CORR) ? JSON.parse(fs.readFileSync(CORR, 'utf8')) : {};
  const vus = new Set(), sortie = [];
  for (const a of lignes) {
    let id = a.date + '-' + slug(a.lieu + ' ' + a.precision); while (vus.has(id)) id += '-b'; vus.add(id);
    const g = await geocoder(a);
    const o = { id, date: a.date, heure: a.heure, lieu: a.lieu, precision: a.precision, adresse: a.adresse, grand_allumage: !!a.grand_allumage, horaire_confirme: !!a.heure, lat: g.lat, lon: g.lon, commune: g.commune, a_verifier: g.a_verifier, geocode: g.trouve, raisons: g.raisons };
    if (corr[id]) {   // { accepter: true } garde le résultat trouvé ; { lat, lon } le remplace ; a_verifier: true le laisse dans la liste à vérifier
      const k = corr[id];
      if (k.lat != null) Object.assign(o, { lat: k.lat, lon: k.lon, geocode: 'correction manuelle : ' + (k.note || '') });
      o.a_verifier = !!k.a_verifier; o.raisons = o.a_verifier ? ['position relevée à la main'] : []; if (k.accepter) o.geocode += ' — accepté : ' + (k.note || '');
    }
    sortie.push(o);
    process.stdout.write('.');
    await wait(60);
  }
  fs.writeFileSync(OUT, JSON.stringify(sortie.map(({ raisons, ...o }) => o), null, 1) + '\n');
  const av = sortie.filter(o => o.a_verifier);
  console.log('\n' + sortie.length + ' allumages géocodés → ' + path.relative(ROOT, OUT));
  console.log(av.length + ' adresse(s) à vérifier :');
  for (const o of av) console.log('  - ' + o.id + ' | ' + o.adresse + ' → ' + (o.geocode || '—') + ' (' + o.raisons.join(', ') + ')');
  console.log('\nContrôle — tous les résultats :');
  for (const o of sortie) console.log('  ' + (o.a_verifier ? '!' : ' ') + ' ' + o.date + ' ' + (o.heure || '??:??') + ' ' + o.adresse.slice(0, 60).padEnd(60) + ' → ' + (o.geocode || '—').slice(0, 70) + ' ' + o.lat + ',' + o.lon);
})().catch(e => { console.error('ÉCHEC', e); process.exit(1); });
