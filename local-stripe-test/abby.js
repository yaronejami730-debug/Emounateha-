// Factures Abby de la commission du prestataire (YJ SOLUTION) à l'association Émounatéha — Yarone, 30 nov 2026.
// UNE facture par semaine (lundi → dimanche), jamais deux pour la même semaine, aucune pour une semaine sans encaissement.
// Elle reprend AU CENTIME les commissions réellement prélevées sur la carte de l'association pendant la semaine (simples paiements par carte
// sur le compte Stripe du prestataire, sans facture Stripe depuis le 1er déc 2026 ; anciennes factures Stripe avant), C'EST LA SEULE FACTURE, séparées en deux lignes : dons en ligne (7 % HT) et cagnottes « Besoins » (selon les CGV),
// plus la déduction du trop-perçu s'il y en a. Sans TVA (HT, mention légale « TVA non applicable »).
// Deux verrous : ABBY_API_KEY présente, et ABBY_FACTURES = « brouillon » (défaut : la facture est préparée dans Abby, rien n'est envoyé)
// ou « envoi » (finalisée, marquée payée par carte, envoyée par Abby à l'association). Toute autre valeur : rien n'est fait.
const API = 'https://api.abby.fr', JOUR = 86400;
const eur = c => (c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const jourFr = j => j.split('-').reverse().join('/');
// « 1 234,56 € » → 123456 centimes
const centimes = s => Math.round(Number(String(s).replace(/[\s  €]/g, '').replace(',', '.')) * 100);

// Partage d'une facture interne Stripe entre « dons » et « cagnottes » : par ses métadonnées (factures récentes), sinon par le texte de
// ses lignes (factures d'avant le 30 nov 2026). Le total doit retomber exactement sur le montant payé, sinon on refuse (jamais d'approximation).
function partager(inv) {
  const m = inv.metadata || {};
  if (m.dons != null && m.cagnottes != null) {
    const r = { dons: +m.dons, cagnottes: +m.cagnottes, deduit: +(m.deduit || 0) };
    if (r.dons + r.cagnottes - r.deduit !== inv.amount_paid) throw new Error('facture ' + (inv.number || inv.id) + ' : partage incohérent');
    return r;
  }
  const r = { dons: 0, cagnottes: 0, deduit: 0 };
  for (const l of (inv.lines && inv.lines.data) || []) {
    const d = String(l.description || ''), a = l.amount;
    if (a < 0 || /trop-perçu/i.test(d)) { r.deduit += -a; continue; }
    const cb = d.match(/cagnottes\s+([\d\s  .,]+)\s*€/);
    const c = cb ? centimes(cb[1]) : 0;
    if (!(c >= 0 && c <= a)) throw new Error('facture ' + (inv.number || inv.id) + ' : ligne illisible « ' + d.slice(0, 80) + ' »');
    r.cagnottes += c; r.dons += a - c;
  }
  if (r.dons + r.cagnottes - r.deduit !== inv.amount_paid) throw new Error('facture ' + (inv.number || inv.id) + ' : le partage (' + (r.dons + r.cagnottes - r.deduit) + ') ne retombe pas sur le montant payé (' + inv.amount_paid + ')');
  return r;
}

// Commissions payées (factures internes du compte Stripe du prestataire) entre deux jours, bornes incluses, heure de Paris
async function payees(stripe2, client, du, au) {
  const debut = Math.floor(Date.parse(du + 'T00:00:00+01:00') / 1000) - JOUR, fin = Math.floor(Date.parse(au + 'T23:59:59+01:00') / 1000) + JOUR, out = [];
  const pj = t => new Date(t * 1000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  for await (const inv of stripe2.invoices.list({ customer: client, status: 'paid', created: { gte: debut - 60 * JOUR }, limit: 100, expand: ['data.lines'] })) {
    const paye = inv.status_transitions && inv.status_transitions.paid_at; if (!paye) continue;
    const j = pj(paye); if (j < du || j > au || !(inv.amount_paid > 0)) continue;
    const m = inv.metadata || {};
    out.push({ id: inv.id, numero: inv.number, payeLe: j, montant: inv.amount_paid, ...partager(inv), abby: m.abby || '', abbyEtat: m.abby_etat || '', abbyNumero: m.abby_numero || '' });
  }
  // depuis le 1er déc 2026 : la commission est un SIMPLE PAIEMENT par carte (aucune facture Stripe) ; cette facture Abby est la seule facture
  for await (const pi of stripe2.paymentIntents.list({ customer: client, created: { gte: debut - 60 * JOUR }, limit: 100, expand: ['data.latest_charge'] })) {
    const m = pi.metadata || {}; if (m.commission !== '1' || pi.status !== 'succeeded') continue;
    const ch = pi.latest_charge && typeof pi.latest_charge === 'object' ? pi.latest_charge : null, j = pj((ch && ch.created) || pi.created), montant = pi.amount_received || pi.amount;
    if (j < du || j > au || !(montant > 0)) continue;
    out.push({ id: pi.id, paiement: true, numero: pi.id, payeLe: j, montant, ...partager({ id: pi.id, number: pi.id, metadata: m, amount_paid: montant }), abby: m.abby || '', abbyEtat: m.abby_etat || '', abbyNumero: m.abby_numero || '' });
  }
  return out.sort((a, b) => a.payeLe.localeCompare(b.payeLe) || String(a.numero).localeCompare(String(b.numero)));
}

// Contenu de la facture d'une période (sans rien envoyer) : lignes, total, contrôle
function contenu(periode, liste) {
  const s = k => liste.reduce((t, x) => t + x[k], 0), dons = s('dons'), cagnottes = s('cagnottes'), deduit = s('deduit'), total = s('montant');
  const p = 'du ' + jourFr(periode.du) + ' au ' + jourFr(periode.au), lignes = [];
  const L = (designation, description, montant) => lignes.push({ designation, description, quantity: 1, quantityUnit: 'unit', unitPrice: montant, type: 'service_delivery', vatCode: 'FR_00HT' });
  if (dons) L('Prestation de services techniques de collecte de dons en ligne — commission sur les dons', 'Commission de 7 % HT sur le montant net des dons collectés en ligne ' + p + ' (dons encaissés, déduction faite des frais bancaires, remboursements et litiges), hors cagnottes « Besoins ».', dons);
  if (cagnottes) L('Prestation de services techniques de collecte de dons en ligne — commission sur les cagnottes « Besoins »', 'Commission sur les dons collectés par les cagnottes « Besoins » ' + p + ', selon les conditions générales (annexe « Frais de collecte des cagnottes »).', cagnottes);
  // déduction de régularisation : remise globale en euros (Abby refuse une ligne négative à la finalisation : « HasValidLineDiscountAmount », 30/11/2026)
  const remise = deduit ? { mode: 'AMOUNT', amount: deduit } : null;
  const somme = lignes.reduce((t, l) => t + l.unitPrice, 0) - deduit;
  return { periode, lignes, remise, dons, cagnottes, deduit, total, controle: somme === total && deduit <= lignes.reduce((t, l) => t + l.unitPrice, 0), paiements: liste.map(x => ({ amount: x.montant, receivedAt: x.payeLe, method: 'credit_card' })), justificatifs: liste.map(x => x.numero || x.id) };
}

// pied de facture : réglée par carte (dates des prélèvements, identifiant de chaque paiement Stripe) et, s'il y a lieu, la remise de régularisation expliquée
const piedDe = c => (c.deduit ? 'Remise de ' + eur(c.deduit) + ' : régularisation du trop-perçu sur les commissions des cagnottes facturées avant le 26/11/2026. ' : '') + 'Facture réglée par carte bancaire (prélèvements des ' + c.paiements.map(p => jourFr(p.receivedAt)).filter((x, i, t) => t.indexOf(x) === i).join(', ') + '). Identifiants des paiements Stripe : ' + c.justificatifs.join(', ') + '.';

// Appels Abby
function client(cle, f = fetch) {
  const appel = async (methode, chemin, corps) => {
    const r = await f(API + chemin, { method: methode, headers: { authorization: 'Bearer ' + cle, ...(corps ? { 'content-type': 'application/json' } : {}) }, body: corps ? JSON.stringify(corps) : undefined, signal: AbortSignal.timeout(30000) });
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
    if (!r.ok) throw new Error('Abby ' + methode + ' ' + chemin.replace(/[0-9a-f-]{20,}/g, '…') + ' : ' + r.status + ' ' + (j && (j.message || JSON.stringify(j.errors || '')) || t).toString().slice(0, 200));
    return j;
  };
  return { appel };
}
// l'association dans Abby : son identifiant (ABBY_CLIENT_ID), sinon recherche par nom
async function association(a) {
  if (process.env.ABBY_CLIENT_ID) return process.env.ABBY_CLIENT_ID;
  const j = await a.appel('GET', '/organizations?page=1&limit=100&search=' + encodeURIComponent('mounat')), L = (j && (j.data || j.docs || j.items)) || [];
  const o = L.filter(x => /^\s*[ée]mounat[ée]ha\s*$/i.test(String(x.name || x.commercialName || '')));
  if (o.length !== 1) throw new Error(o.length ? 'plusieurs clients « Émounatéha » dans Abby : renseigner ABBY_CLIENT_ID' : 'client « Émounatéha » introuvable dans Abby');
  return o[0].id;
}

// Prépare (et, en mode « envoi », finalise, marque payée et envoie) la facture d'une période. Jamais deux fois : ce qui est déjà facturé est noté
// SUR les prélèvements Stripe eux-mêmes (métadonnées abby, abby_etat, abby_numero) — pas dans la base des dons, qu'on ne bloque jamais pendant les appels à Abby.
async function facturer({ stripe2, clientStripe, periode, mode = process.env.ABBY_FACTURES || 'brouillon', cle = process.env.ABBY_API_KEY, emailAsso, f = fetch, maintenant = Date.now() }) {
  if (!cle) return { ok: true, fait: false, raison: 'ABBY_API_KEY absente : aucune facture Abby' };
  if (!['brouillon', 'envoi'].includes(mode)) return { ok: true, fait: false, raison: 'ABBY_FACTURES = « ' + mode + ' » : aucune facture Abby' };
  const liste = await payees(stripe2, clientStripe, periode.du, periode.au);
  if (!liste.length) return { ok: true, fait: false, raison: 'aucune commission encaissée du ' + periode.du + ' au ' + periode.au };
  const ids = [...new Set(liste.map(x => x.abby).filter(Boolean))];
  if (ids.length > 1) return { ok: false, fait: false, raison: 'prélèvements de la période rattachés à plusieurs factures Abby (' + ids.length + ') : à vérifier à la main' };
  const avant = ids.length ? (() => { const x = liste.find(y => y.abby); return { id: x.abby, etat: x.abbyEtat, numero: x.abbyNumero }; })() : null;
  if (avant && liste.some(x => !x.abby)) return { ok: false, fait: false, raison: 'un prélèvement de la période n\'est pas dans la facture Abby déjà préparée : à vérifier à la main', facture: avant };
  if (avant && (avant.etat === 'envoyee' || (avant.etat === 'brouillon' && mode === 'brouillon'))) return { ok: true, fait: false, raison: 'facture déjà ' + (avant.etat === 'envoyee' ? 'envoyée' : 'préparée') + ' pour la période du ' + periode.du, facture: avant };
  const noter = async (v) => { for (const x of liste) await (x.paiement ? stripe2.paymentIntents : stripe2.invoices).update(x.id, { metadata: { abby: v.id, abby_etat: v.etat, abby_numero: v.numero || '' } }); };
  const c = contenu(periode, liste);
  if (!c.controle || c.total <= 0) return { ok: false, fait: false, raison: 'contrôle au centime en échec : facture non créée', contenu: c };
  const a = client(cle, f);
  let id = avant && avant.id, numero = avant && avant.numero;
  if (!id) {
    const asso = await association(a);
    const inv = await a.appel('POST', '/v2/billing/invoice/' + asso); id = inv.id;
    await a.appel('PATCH', '/v2/billing/invoice/' + id + '/general-informations', {
      headerNote: 'Prestation de services techniques de collecte de dons en ligne (plateforme de dons, traitement des paiements, émission des reçus fiscaux) — période ' + 'du ' + jourFr(periode.du) + ' au ' + jourFr(periode.au) + ', conformément aux conditions générales et à l\'accord conclu avec l\'association.',
      footerNote: piedDe(c),
      paymentMethods: ['credit_card'], vatMention: 'not_subject',   // imprime « TVA non applicable, art. 293 B du CGI » (franchise de TVA) ; « vat_not_applicable » imprimait à tort l'art. 259-1 (vérifié sur le PDF d'Abby le 30/11/2026)
      latePenalty: { value: 'three_time_legal_rate' }, lumpSumCompensation: { value: 'forty_euros' } });
    await a.appel('PATCH', '/v2/billing/invoice/' + id + '/timeline', { emittedAt: Math.floor(maintenant / 1000), paymentDelay: 'at_reception', deliveryDate: Math.floor(Date.parse(periode.au + 'T12:00:00Z') / 1000) });
    await a.appel('PATCH', '/v2/billing/' + id + '/lines', { lines: c.lignes, ...(c.remise ? { discount: c.remise } : {}) });
    const lu = await a.appel('GET', '/v2/billing/invoice/' + id);
    const ht = lu && lu.total && lu.total.amountWithTaxAfterDiscount;   // sans TVA : montant TTC = montant HT
    if (ht != null && ht !== c.total) throw new Error('Abby calcule ' + ht + ' au lieu de ' + c.total + ' : facture laissée en brouillon, à vérifier');
    await noter({ id, etat: 'brouillon' });
    if (mode === 'brouillon') return { ok: true, fait: true, etat: 'brouillon', id, contenu: c };
  }
  // mode « envoi » : finaliser, marquer payée (par carte, aux dates des prélèvements), envoyer par Abby à l'association
  let lu = await a.appel('GET', '/v2/billing/invoice/' + id);
  if (lu && lu.state === 'draft') {   // brouillon : lignes, remise et notes remises à jour d'après Stripe, puis total revérifié
    await a.appel('PATCH', '/v2/billing/' + id + '/lines', { lines: c.lignes, ...(c.remise ? { discount: c.remise } : {}) });
    await a.appel('PATCH', '/v2/billing/invoice/' + id + '/general-informations', { vatMention: 'not_subject', footerNote: piedDe(c) });
    lu = await a.appel('GET', '/v2/billing/invoice/' + id);
    const tot = lu && lu.total && lu.total.amountWithTaxAfterDiscount;
    if (tot != null && tot !== c.total) throw new Error('Abby calcule ' + tot + ' au lieu de ' + c.total + ' : facture laissée en brouillon, à vérifier');
  }
  if (lu && lu.finalizable === false && lu.state === 'draft') throw new Error('facture non finalisable : ' + JSON.stringify(lu.finalizeRequirements || []).slice(0, 300));
  if (!lu || lu.state === 'draft') { const fz = await a.appel('PATCH', '/v2/billing/' + id + '/finalize'); numero = (fz && fz.number) || numero; }
  const lu2 = await a.appel('GET', '/v2/billing/invoice/' + id); numero = (lu2 && lu2.number) || numero;
  if (lu2 && lu2.state !== 'paid') await a.appel('POST', '/v2/accounting-billing/invoice/' + id + '/reconciliate', { payments: c.paiements });
  await a.appel('POST', '/v2/billing/' + id + '/send-by-email', { emails: [emailAsso], subject: 'Facture ' + (numero || '') + ' — commission de la semaine du ' + jourFr(periode.du) + ' au ' + jourFr(periode.au) + ' — YJ SOLUTION',
    content: '<p>Bonjour,</p><p>Veuillez trouver ci-joint la facture n° ' + (numero || '') + ' de la commission sur les dons collectés en ligne du ' + jourFr(periode.du) + ' au ' + jourFr(periode.au) + ', d\'un montant de ' + eur(c.total) + ' HT.</p><p>Elle est déjà réglée par carte bancaire : aucun paiement n\'est à faire.</p><p>Cordialement,<br>YJ SOLUTION</p>' });
  await noter({ id, numero, etat: 'envoyee' });
  return { ok: true, fait: true, etat: 'envoyee', id, numero, contenu: c };
}

module.exports = { partager, payees, contenu, facturer, association, centimes };
