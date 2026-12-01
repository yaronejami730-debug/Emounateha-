// Donateur domicilié hors de France ? (demande de Yarone, 29 nov 2026)
// On envoie TOUJOURS le reçu fiscal (Cerfa), à tout le monde. Mais si le code postal n'est pas français, est inconnu en France,
// ou ne correspond pas à la ville indiquée, le mail du reçu ajoute un avertissement, dans la langue du donateur :
// « ce reçu peut ne pas être valable : vous semblez domicilié hors de France ». En cas d'erreur, le donateur appelle
// et l'association refait un reçu depuis le CRM.
// Données : codes-postaux-fr.json (liste officielle des communes, geo.api.gouv.fr), refait par tools/codes-postaux.js.
const path = require('path');
// require STATIQUE (chemin écrit en dur) : l'empaqueteur de Vercel le suit et embarque le fichier avec la fonction.
let CP = null;
const table = () => CP || (CP = require('./codes-postaux-fr.json').cp);

function normaliser(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\bcedex\b.*$/, '').replace(/[''`’.,\-_/()]/g, ' ')
    .replace(/\b(\d+)\s*(e|er|eme|ème)?\s*(arrondissement|arr)?\b/g, ' ')   // « Paris 11e », « Lyon 3 »
    .replace(/\bste\b/g, 'sainte').replace(/\bst\b/g, 'saint')
    .replace(/\s+/g, ' ').trim();
}
const MOTS_VIDES = new Set(['le', 'la', 'les', 'de', 'des', 'du', 'sur', 'sous', 'en', 'et', 'aux', 'au', 'saint', 'sainte', 'l', 'd']);
const mots = s => s.split(' ').filter(m => m.length >= 3 && !MOTS_VIDES.has(m));

const correspond = (v, noms) => { if (noms.some(n => n === v || n.includes(v) || v.includes(n))) return true; const mv = mots(v); return mv.length > 0 && noms.some(n => mots(n).some(m => mv.includes(m))); };
// département d'un code postal : 2 chiffres, 3 pour l'outre-mer (971…, 987…)
const dept = c => (/^9[78]/.test(c) ? c.slice(0, 3) : c.slice(0, 2));
let DEPTS = null;
const communesDuDept = d => { if (!DEPTS) { DEPTS = {}; const T = table(); for (const c in T) (DEPTS[dept(c)] = DEPTS[dept(c)] || []).push(...T[c]); } return DEPTS[d] || []; };

// → { france: true } ou { france: false, raison: 'cp-etranger' | 'cp-inconnu' }
// RÈGLE : ne JAMAIS avertir un donateur français à tort. Au moindre doute, on considère qu'il est en France (pas d'avertissement).
//  - code postal français connu → France, quelle que soit la façon d'écrire la ville (lieu-dit, quartier, commune déléguée, faute de frappe,
//    ville en hébreu…). Limite assumée : un donateur étranger dont le code postal existe aussi en France (« 20000 Casablanca ») n'est pas averti ;
//  - outre-mer (971 à 978, 984 à 989) → France ;
//  - code à 5 chiffres absent de la liste des communes (CEDEX, « 75000 Paris », « 69000 Lyon ») → France si la ville est une commune du même
//    département ou si l'adresse mentionne « CEDEX » ; sinon avertissement (« 10001 New York », « 98000 Monaco ») ;
//  - code qui n'a pas 5 chiffres (lettres, 4, 6 ou 7 chiffres, vide) → avertissement.
function domicile({ cp, ville } = {}) {
  const c = String(cp || '').replace(/\s/g, '');
  if (!/^\d{5}$/.test(c)) return { france: false, raison: 'cp-etranger' };
  if (table()[c] || /^(97[1-8]|98[4-9])/.test(c)) return { france: true };
  if (/\bcedex\b/i.test(String(ville || ''))) return { france: true };
  const v = normaliser(ville);
  if (v && correspond(v, communesDuDept(dept(c)))) return { france: true };
  return { france: false, raison: 'cp-inconnu' };
}

// Langue du donateur : lettres hébraïques dans ce qu'il a tapé → hébreu ; sinon la langue choisie sur le site (cookie em_lang) ; sinon français.
function langue(form, cookie) {
  const tape = form ? [form.prenom, form.nom, form.raisonSociale, form.adresse, form.ville].join(' ') : '';
  if (/[֐-׿]/.test(tape)) return 'he';
  const m = String(cookie || '').match(/(?:^|;\s*)em_lang=(fr|en|he)\b/);
  return m ? m[1] : 'fr';
}

const RAISONS = {
  fr: { 'cp-etranger': 'le code postal indiqué n\'est pas un code postal français', 'cp-inconnu': 'le code postal indiqué n\'existe pas en France' },
  en: { 'cp-etranger': 'the postal code you entered is not a French postal code', 'cp-inconnu': 'the postal code you entered does not exist in France' },
  he: { 'cp-etranger': 'המיקוד שמסרתם אינו מיקוד צרפתי', 'cp-inconnu': 'המיקוד שמסרתם אינו קיים בצרפת' },
};
// Texte de l'avertissement (null si le donateur est en France). asso = nom de l'association, contact = « téléphone · e-mail ».
// SÉCURITÉ : l'envoi du reçu ne doit JAMAIS échouer à cause de cet avertissement. À la moindre erreur (liste des codes postaux
// absente, don mal formé…), on n'ajoute pas d'avertissement et le reçu part normalement.
function avertissement(don, opt) {
  try { return avertissementBrut(don, opt); } catch (e) { console.error('[hors-france] avertissement ignoré :', e && e.message); return null; }
}
// Où habite le donateur, d'après ce qu'on sait du don. null = aucune adresse connue : on ne conclut rien (pas d'avertissement).
function lieu(don) {
  if (don.domicile && typeof don.domicile === 'object') {   // mensualité : adresse du client Stripe
    const cp = String(don.domicile.cp || '').trim(), ville = String(don.domicile.ville || '').trim();
    return cp || ville ? { cp, ville } : null;
  }
  const f = don.form;
  if (f && f.cp !== undefined) return { cp: f.cp, ville: f.ville || don.ville || '' };   // fiche du formulaire
  // reçu enregistré sans fiche (mensualité renvoyée depuis le CRM) : adresse imprimée « rue, code postal ville »
  const adr = String(don.adresse || (don.impr && don.impr.adresse) || '').trim();
  if (!adr) return null;
  const ms = [...adr.matchAll(/(?:^|,)\s*(\d{2}\s?\d{3})\s+([^,]+)/g)], m = ms[ms.length - 1];   // dernier « 5 chiffres + ville » (la rue peut contenir des virgules et des nombres)
  return m ? { cp: m[1], ville: m[2].trim() } : { cp: '', ville: adr.split(',').pop().trim() };
}
// RÈGLE (Yarone, 1er déc 2026) : donateur domicilié hors de France (outre-mer = France) → ATTESTATION DE PAIEMENT, pas de reçu fiscal.
// C'est la réponse du donateur qui décide : adresse choisie dans les suggestions de la Base Adresse Nationale (« ban ») = France ;
// adresse tapée à la main → le formulaire demande « Votre adresse est-elle en France ? » (« oui » / « non »). Sans réponse (anciens dons,
// reçus du CRM) : reçu fiscal, comme avant. Don professionnel : SIREN obligatoire, entreprise française → toujours le reçu fiscal.
const horsFrance = don => !!don && don.type !== 'entreprise' && don.enFrance === 'non';
function avertissementBrut(don, { asso, contact } = {}) {
  if (!horsFrance(don)) return null;
  const l = ['fr', 'en', 'he'].includes(don.langue) ? don.langue : 'fr';
  // en hébreu (droite à gauche), le téléphone et l'e-mail restent écrits de gauche à droite (sinon « 06 69 67 07 70 » s'afficherait à l'envers)
  const c = contact ? ' (' + (l === 'he' ? '‪' + contact + '‬' : contact) + ')' : '';
  const T = {
    fr: { titre: 'Attestation de paiement : ce n\'est pas un reçu fiscal', texte: `Vous avez indiqué que votre adresse n'est pas en France. Vous recevez donc une attestation de paiement de votre don, et non un reçu fiscal (Cerfa) : elle n'ouvre droit à aucune réduction d'impôt en France. En cas d'erreur, contactez ${asso || 'l\'association'}${c} : nous établirons votre reçu fiscal.` },
    en: { titre: 'Payment certificate: this is not a tax receipt', texte: `You stated that your address is not in France. You therefore receive a certificate of payment for your donation, not a French tax receipt (Cerfa): it gives no right to a French tax reduction. If this is a mistake, please contact ${asso || 'the association'}${c} and we will issue your tax receipt.` },
    he: { titre: 'אישור תשלום: זו אינה קבלה לצורכי מס', texte: `ציינתם שכתובתכם אינה בצרפת. לכן תקבלו אישור תשלום על תרומתכם, ולא קבלה צרפתית לצורכי מס (Cerfa): היא אינה מזכה בהטבת מס בצרפת. אם נפלה טעות, צרו קשר עם ${asso || 'העמותה'}${c} ונפיק עבורכם קבלה לצורכי מס.` },
  };
  return { langue: l, raison: 'hors-france', attestation: true, dir: l === 'he' ? 'rtl' : 'ltr', ...T[l] };
}

module.exports = { normaliser, domicile, langue, avertissement, horsFrance };
