// Contrôle de SYNTAXE de tout le JavaScript servi aux visiteurs (site et page de don) : fichiers .js et scripts écrits dans les pages.
// Une seule erreur = le script entier ne tourne pas (bouton, bandeau ou formulaire absent) = KO = pas de déploiement.
// Ajouté le 29 nov 2026 : une correction de police avait mis des apostrophes dans un texte entre apostrophes et cassé 6 scripts.
// Usage : node scripts/verifier-syntaxe.js     Sortie 1 au moindre KO.
const fs = require('fs'), path = require('path'), vm = require('vm');
const RACINES = [path.join(__dirname, '..', 'public'), path.join(__dirname, '..', 'local-stripe-test', 'public')];
const fichiers = [];
(function parcours(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (/node_modules|\/demo$|\/polices$/.test(p)) continue; if (fs.statSync(p).isDirectory()) parcours(p); else if (/\.(js|html)$/.test(f)) fichiers.push(p); } })(RACINES[0]);
(function parcours(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (/node_modules|\/polices$/.test(p)) continue; if (fs.statSync(p).isDirectory()) parcours(p); else if (/\.(js|html)$/.test(f)) fichiers.push(p); } })(RACINES[1]);
let nb = 0; const ko = [];
for (const f of fichiers) {
  const t = fs.readFileSync(f, 'utf8'), court = path.relative(path.join(__dirname, '..'), f);
  const morceaux = f.endsWith('.js') ? [[t, '']] : [...t.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="(?:application\/ld\+json|application\/json|text\/template)")[^>]*>([\s\S]*?)<\/script>/g)].map((m, i) => [m[1], ' (script n° ' + (i + 1) + ')']);
  for (const [code, ou] of morceaux) { nb++; try { new vm.Script(code, { filename: court }); } catch (e) { ko.push(court + ou + ' : ' + e.message); } }
}
for (const k of ko) console.log('KO ' + k);
console.log((ko.length ? 'ÉCHEC : ' + ko.length + ' script(s) cassé(s)' : 'TOUT OK') + ' — ' + nb + ' scripts dans ' + fichiers.length + ' fichiers');
process.exit(ko.length ? 1 : 0);
