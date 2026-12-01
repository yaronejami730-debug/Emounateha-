// REÇU DE VERSEMENT d'une aide à un bénéficiaire de cagnotte (Yarone, 1er déc 2026). Ce n'est pas un reçu fiscal.
// Le PDF n'est jamais stocké : remplir() reconstruit toujours le même document à partir du versement noté dans le CRM.
// v = { ref, montant (centimes), date (AAAA-MM-JJ), mode, cagnotte, nature: 'financiere'|'alimentaire'|'scolaire'|'autre', precision,
//       beneficiaire: { prenom, nom, adresse, cp, ville, tel, email }, emisLe (ISO) }
const fs = require('fs'), path = require('path');
const { montantEnLettres } = require('./nombreEnLettres');
const ASSO = JSON.parse(fs.readFileSync(path.join(__dirname, 'asso.config.json'), 'utf8'));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NATURES = { financiere: 'Aide financière', alimentaire: 'Aide alimentaire', scolaire: 'Soutien scolaire', autre: 'Autre aide' };
const NATURE_TXT = { financiere: 'financière', alimentaire: 'alimentaire', scolaire: 'de soutien scolaire', autre: 'sociale' };
const fmt = d => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });
function remplir(v, { test = false, signaturePng = process.env.SIGNATURE_PNG_B64 } = {}) {
  const img = f => `data:${/\.png$/i.test(f) ? 'image/png' : 'image/jpeg'};base64,${fs.readFileSync(path.join(__dirname, f)).toString('base64')}`;
  const logo = ['logo-recu.jpg', 'logo-recu.png'].find(f => fs.existsSync(path.join(__dirname, f)));
  const sigSrc = signaturePng ? 'data:image/png;base64,' + String(signaturePng).replace(/\s/g, '') : (ASSO.signatureImage && fs.existsSync(path.join(__dirname, ASSO.signatureImage)) ? img(ASSO.signatureImage) : '');
  const nat = NATURES[v.nature] ? v.nature : 'autre', b = v.beneficiaire || {};
  const vals = {
    numero: esc(v.ref || '—'), dateEmission: fmt(v.emisLe || Date.now()), assoLogo: logo ? img(logo) : '',
    assoNom: esc(ASSO.nom), assoForme: esc(ASSO.forme || ''), assoAdresse: esc(ASSO.adresse), assoSiret: esc(ASSO.siret || ASSO.siren), assoRna: esc(ASSO.rna || ''),
    assoContact: esc(`${ASSO.email} · ${ASSO.telephone}`), assoEmail: esc(ASSO.email), assoObjet: esc(ASSO.objet), conservation: esc(ASSO.conservation || '6 ans'),
    assoSignataire: esc(ASSO.signataire || ''), blocSignature: sigSrc ? `<img src="${sigSrc}" alt="signature">` : '',
    benefNom: esc([b.prenom, String(b.nom || '').toUpperCase()].filter(Boolean).join(' ') || '—'), benefAdresse: esc([b.adresse, [b.cp, b.ville].filter(Boolean).join(' ')].filter(Boolean).join(', ') || '—'),
    benefTel: esc(b.tel || '—'), benefEmail: esc(b.email || '—'),
    montantFigures: (v.montant / 100).toFixed(2).replace('.', ','), montantLettres: esc(montantEnLettres(v.montant)),
    natureCases: Object.entries(NATURES).map(([k, l]) => `<span><i>${k === nat ? '✓' : ''}</i>${esc(l)}</span>`).join(''),
    naturePrecision: esc(v.precision || '—'), natureTexte: esc(NATURE_TXT[nat] + (v.precision ? ' (' + v.precision + ')' : '')),
    cagnotte: esc(v.cagnotte || '—'), dateVersement: fmt(v.date + 'T12:00:00Z'), mode: esc(v.mode || 'Virement bancaire'),
    testDisplay: test ? '' : 'display:none',
  };
  let html = fs.readFileSync(path.join(__dirname, 'templates', 'recu-versement.html'), 'utf8');
  for (const [k, x] of Object.entries(vals)) html = html.split(`{{${k}}}`).join(x);
  return html;
}
module.exports = { remplir, NATURES };
