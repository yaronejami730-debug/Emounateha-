// Rachi en français (Yarone, 29 nov 2026) : page Torah, sous l'hébreu de Rachi, pour chaque lecture du Houmach.
// Il n'existe aucune traduction française de Rachi gratuite et libre de droits (Sefaria n'en a pas ; Chabad.org et les livres sont protégés).
// Les traductions sont donc faites UNE FOIS, à l'avance, et livrées avec le site : contenu/rachi-fr/<Livre>.json
//   { "chapitre:verset": [ { "dh": mots commentés, "fr": commentaire }, … ] }, dans l'ordre exact du Rachi hébreu de Sefaria.
// Aucun service payant, aucun appel extérieur. Si un verset n'est pas (encore) traduit, ou si le nombre de commentaires ne correspond pas
// exactement à l'hébreu affiché (texte de Sefaria modifié), on n'affiche rien pour ce verset : jamais de traduction décalée.
const fs = require('fs'), path = require('path');
const DOSSIER = path.join(__dirname, 'contenu', 'rachi-fr'), LIVRES = ['Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy'];
const cache = {};
function livre(nom) {
  if (!LIVRES.includes(nom)) return null;
  if (!(nom in cache)) { try { cache[nom] = JSON.parse(fs.readFileSync(path.join(DOSSIER, nom + '.json'), 'utf8')); } catch (e) { cache[nom] = null; } }
  return cache[nom];
}
// traductions d'un verset, seulement si elles correspondent une à une aux commentaires hébreux affichés
function rachiVerset(nomLivre, chapitre, verset, nbCommentaires) {
  const L = livre(nomLivre), v = L && L[chapitre + ':' + verset];
  return Array.isArray(v) && v.length === nbCommentaires && v.every(x => x && typeof x.fr === 'string' && x.fr.trim()) ? v : null;
}
module.exports = { rachiVerset, DOSSIER, LIVRES, _vider: () => { for (const k of Object.keys(cache)) delete cache[k]; } };
