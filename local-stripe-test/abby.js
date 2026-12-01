// Factures Abby de la commission du prestataire (YARONE JAMI EI — YJ SOLUTION) à l'association Émounatéha.
// RÈGLES (Yarone, 1er déc 2026 — « la facture doit être irréprochable ») :
//  1. UNE SEULE facture par prestation : celle d'Abby. Les commissions sont de simples paiements par carte (jamais de facture Stripe) ;
//     la facture Abby cite les identifiants de paiement Stripe (pi_…), jamais des numéros de factures Stripe.
//  2. Une facture ne couvre qu'un même mois civil (semaine lundi → dimanche, coupée à la fin du mois) ; émise le jour même de la fin
//     de période ou après, et au plus tard le dernier jour du mois (la dernière période du mois est facturée le soir du dernier jour).
//  3. En-tête : prestation technique, l'association encaisse elle-même sur son compte Stripe, le prestataire ne détient aucun fonds.
//  4. Deux lignes, chacune avec son taux et sa base : dons (7 % × base nette) ; cagnottes « Besoins » (règle de l'annexe du contrat).
//  5. Carte bancaire seulement ; « Payée » seulement si la somme des débits est égale au total, au centime ; sinon bloquée + alerte.
//  6. Jamais de remise pour corriger une facture passée : avoir (annulation dans Abby) + remboursement Stripe.
// Deux verrous : ABBY_API_KEY présente, et ABBY_FACTURES = « brouillon » (défaut : préparée dans Abby, rien n'est envoyé)
// ou « envoi » (finalisée, marquée payée par carte, envoyée par Abby). Toute autre valeur : rien n'est fait.
const API = 'https://api.abby.fr', JOUR = 86400;
const eur = c => (c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[  ]/g, ' ') + ' €';
const jourFr = j => j.split('-').reverse().join('/');
const centimes = s => Math.round(Number(String(s).replace(/[\s  €]/g, '').replace(',', '.')) * 100);
const pj = t => new Date(t * 1000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
const parisJour = ms => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
const heureParis = ms => { const [h, m] = new Date(ms).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hour12: false }).split(':').map(Number); return h + m / 60; };
const iso = d => d.toISOString().slice(0, 10);
const plusJours = (j, n) => { const d = new Date(j + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const finDeMois = j => plusJours(j, 1).slice(8, 10) === '01';
const SOIR = 20.5;   // le dernier jour du mois, la facture de la dernière période est faite à partir de 20 h 30 (aucun prélèvement après 20 h ce jour-là)
const TAUX = 7, PART_PERSONNE = 88;
const ANCIENNE = { id: '6b0d9b65320664e660838085', numero: 'FAC-2026-0026' };   // facture du 13 au 29/11/2026, non conforme : annulée par avoir et refaite
const NOVEMBRE = { du: '2026-11-13', au: '2026-11-30' };

// Périodes à facturer : semaines (lundi → dimanche) coupées à la fin de chaque mois, terminées (ou finissant ce soir, dernier jour du mois, après 20 h 30)
function periodes(ms, depuis = '2026-12-01') {
  const j = parisJour(ms), h = heureParis(ms), d = new Date(j + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - 42);   // lundi, six semaines avant (rattrapage si le serveur s'est arrêté)
  const out = [];
  for (let w = 0; w < 7; w++) {
    const lun = plusJours(iso(d), 7 * w); let du = lun;
    for (let k = 0; k < 7; k++) { const x = plusJours(lun, k); if (k === 6 || finDeMois(x)) { out.push({ du, au: x }); du = plusJours(x, 1); } }
  }
  return out.filter(p => p.du >= depuis && (p.au < j || (p.au === j && finDeMois(j) && h >= SOIR)));
}

// Parts et bases d'un prélèvement (métadonnées posées par commission.js au moment du paiement). Jamais d'approximation : incohérent = refusé.
function partager(x) {
  const m = x.metadata || {}, n = k => (m[k] == null || m[k] === '' ? null : Number(m[k]));
  if (n('dons') == null || n('cagnottes') == null) throw new Error('prélèvement ' + (x.number || x.id) + ' : parts « dons » / « cagnottes » absentes');
  const r = { dons: n('dons'), cagnottes: n('cagnottes'), deduit: n('deduit') || 0, baseDons: n('base_dons'), cagBrut: n('cag_brut'), cagNet: n('cag_net'), cag88: n('cag_88') };
  if (r.dons + r.cagnottes - r.deduit !== x.amount_paid) throw new Error('prélèvement ' + (x.number || x.id) + ' : partage incohérent');
  return r;
}

// Commissions prélevées (simples paiements par carte, succeeded) entre deux jours de Paris, bornes incluses
async function payees(stripe2, client, du, au, recalcul = null) {
  const debut = Math.floor(Date.parse(du + 'T00:00:00+01:00') / 1000) - JOUR, out = [];
  for await (const pi of stripe2.paymentIntents.list({ customer: client, created: { gte: debut - 60 * JOUR }, limit: 100, expand: ['data.latest_charge'] })) {
    const m = pi.metadata || {}; if (m.commission !== '1' || pi.status !== 'succeeded') continue;
    const ch = pi.latest_charge && typeof pi.latest_charge === 'object' ? pi.latest_charge : null, j = pj((ch && ch.created) || pi.created), montant = pi.amount_received || pi.amount;
    if (j < du || j > au || !(montant > 0)) continue;
    const virements = []; for (const [k, v] of Object.entries(m)) if (/^v\d+$/.test(k)) String(v).split(',').forEach(y => y && virements.push(y));
    out.push({ id: pi.id, paiement: true, numero: pi.id, payeLe: j, montant, virements, ...partager({ id: pi.id, number: pi.id, metadata: m, amount_paid: montant }), abby: m.abby || '', abbyEtat: m.abby_etat || '', abbyNumero: m.abby_numero || '', abbyAnnexe: m.abby_annexe || '' });
  }
  // Transition (1er déc 2026) : avant la mise en ligne du simple paiement, l'ancien code prélevait encore par FACTURE Stripe. Ces prélèvements
  // de décembre sont repris ici (identifiant pi_… du paiement de la facture), parts recalculées à partir de leurs virements, au centime.
  if (recalcul && au >= '2026-12-01') {
    for await (const inv of stripe2.invoices.list({ customer: client, status: 'paid', created: { gte: debut - 60 * JOUR }, limit: 100 })) {
      const mi = inv.metadata || {}; if (mi.commission !== '1') continue;
      const j = pj((inv.status_transitions && inv.status_transitions.paid_at) || inv.created);
      if (j < du || j > au || j < '2026-12-01' || !(inv.amount_paid > 0)) continue;
      const piId = typeof inv.payment_intent === 'string' ? inv.payment_intent : inv.payment_intent && inv.payment_intent.id;
      if (!piId) throw new Error('facture Stripe ' + (inv.number || inv.id) + ' : identifiant de paiement introuvable');
      if (out.some(x => x.id === piId)) continue;
      const pi = await stripe2.paymentIntents.retrieve(piId), m = pi.metadata || {};
      const virements = []; for (const [k, v] of Object.entries(mi)) if (/^v\d+$/.test(k)) String(v).split(',').forEach(y => y && virements.push(y));
      const r = await recalcul(virements);
      if (r.dons + r.cagnottes !== inv.amount_paid) throw new Error('prélèvement ' + piId + ' (ancienne facture Stripe) : ' + inv.amount_paid + ' prélevés, ' + (r.dons + r.cagnottes) + ' recalculés — à vérifier à la main');
      out.push({ id: piId, paiement: true, numero: piId, payeLe: j, montant: inv.amount_paid, virements, ...r, deduit: 0, abby: m.abby || '', abbyEtat: m.abby_etat || '', abbyNumero: m.abby_numero || '', abbyAnnexe: m.abby_annexe || '' });
    }
  }
  return out.sort((a, b) => a.payeLe.localeCompare(b.payeLe) || String(a.numero).localeCompare(String(b.numero)));
}

// ── Textes de la facture ──
const enTete = p => 'Prestation technique pour la collecte de dons en ligne : mise à disposition et maintenance du site de dons, intégration du module de paiement Stripe (paiements encaissés directement par l\'association sur son propre compte Stripe, le prestataire ne détenant aucun fonds), génération automatisée des reçus fiscaux émis par l\'association sous sa responsabilité. Période du ' + jourFr(p.du) + ' au ' + jourFr(p.au) + ', conformément au contrat de prestation conclu avec l\'association.';
const ligneDons = (p, base, montant) => ({ designation: 'Commission sur les dons collectés en ligne (hors cagnottes « Besoins »)',
  description: 'Commission de ' + TAUX + ' % sur le montant net des dons collectés en ligne du ' + jourFr(p.du) + ' au ' + jourFr(p.au) + ', hors cagnottes « Besoins » : ' + TAUX + ' % × ' + eur(base) + ' de base nette (dons encaissés, déduction faite des frais Stripe, remboursements et litiges), arrondi au centime virement par virement.', montant });
const ligneCagnottes = (p, b, montant) => ({ designation: 'Frais de collecte des cagnottes « Besoins »',
  description: 'Frais de collecte des cagnottes « Besoins » du ' + jourFr(p.du) + ' au ' + jourFr(p.au) + ', selon l\'annexe « Frais de collecte des cagnottes » du contrat : sur chaque don, ' + PART_PERSONNE + ' % vont à la personne aidée et Stripe garde ses frais ; ce qui reste est partagé en deux, une moitié pour l\'association, une moitié pour le prestataire. Dons reçus : ' + eur(b.cagBrut) + ' ; pour les personnes aidées (' + PART_PERSONNE + ' %) : ' + eur(b.cag88) + ' ; frais Stripe : ' + eur(b.cagBrut - b.cagNet) + ' ; reste à partager : ' + eur(b.cagNet - b.cag88) + ' ; moitié du prestataire, arrondie au centime inférieur don par don.', montant });
const versAbby = l => ({ designation: l.designation, description: l.description, quantity: 1, quantityUnit: 'unit', unitPrice: l.montant, type: 'service_delivery', vatCode: 'FR_00HT' });
const datesFr = L => L.map(j => jourFr(j)).filter((x, i, t) => t.indexOf(x) === i).join(', ');
// pied : carte bancaire, dates des débits, identifiants Stripe ; remboursement d'un trop-perçu s'il y a lieu (régularisation)
function piedDe(c) {
  const carte = String(process.env.ABBY_CARTE || '').trim();
  const r = c.rembourse;
  const remb = !r ? '' : r.id
    ? ' Trop-perçu de ' + eur(r.montant) + ' remboursé sur la carte de l\'association le ' + jourFr(r.le) + ' (remboursement Stripe ' + r.id + ' sur le paiement ' + r.sur + ')' + (r.avoir ? ', en complément de l\'avoir ' + r.avoir + ' annulant la facture ' + ANCIENNE.numero : '') + '.'
    : ' Trop-perçu de ' + eur(r.montant) + ' à rembourser sur la carte de l\'association (paiement ' + r.sur + ') avant l\'émission de cette facture.';
  const remplace = c.remplace && !(r && r.avoir) ? ' Cette facture annule et remplace la facture ' + ANCIENNE.numero + ' (avoir ' + c.remplace + ').' : '';
  return 'Facture réglée par carte bancaire' + (carte ? ' (' + carte + ')' : '') + ', débits des ' + datesFr(c.paiementsBruts.map(p => p.receivedAt)) + '.' + remb + remplace + ' Identifiants des paiements Stripe : ' + c.justificatifs.join(', ') + '. Références de paiement ne valant pas facture.';
}

// Contenu d'une facture (rien n'est envoyé) : deux lignes avec taux et base, total = somme des débits (nets d'un remboursement), contrôle au centime.
// liste : prélèvements { id, payeLe, montant, dons, cagnottes, deduit, baseDons, cagBrut, cagNet, cag88 } ; rembourse : { montant, sur, id?, le?, avoir? }
function contenu(periode, liste, rembourse = null, remplace = '') {
  const s = k => liste.reduce((t, x) => t + (x[k] || 0), 0), dons = s('dons'), cagnottes = s('cagnottes'), brut = s('montant');
  const raisons = [];
  if (liste.some(x => x.deduit)) raisons.push('un prélèvement porte une déduction : interdit (régulariser par avoir et remboursement)');
  if (dons && liste.some(x => x.dons && x.baseDons == null)) raisons.push('base nette des dons absente sur un prélèvement');
  if (cagnottes && liste.some(x => x.cagnottes && (x.cagBrut == null || x.cagNet == null || x.cag88 == null))) raisons.push('base des cagnottes absente sur un prélèvement');
  if (periode.du.slice(0, 7) !== periode.au.slice(0, 7)) raisons.push('la période chevauche deux mois');
  const lignes = [];
  if (dons) lignes.push(ligneDons(periode, s('baseDons'), dons));
  if (cagnottes) lignes.push(ligneCagnottes(periode, { cagBrut: s('cagBrut'), cagNet: s('cagNet'), cag88: s('cag88') }, cagnottes));
  const total = dons + cagnottes, rb = rembourse ? rembourse.montant : 0;
  // débits : chaque paiement à sa date ; un remboursement vient en moins sur le paiement remboursé
  const paiementsBruts = liste.map(x => ({ id: x.id, amount: x.montant, receivedAt: x.payeLe, method: 'credit_card' }));
  const paiements = paiementsBruts.map(p => ({ amount: p.amount - (rembourse && rembourse.sur === p.id ? rb : 0), receivedAt: p.receivedAt, method: 'credit_card' })).filter(p => p.amount > 0);
  if (rembourse && !paiementsBruts.some(p => p.id === rembourse.sur && p.amount >= rb)) raisons.push('remboursement sur un paiement inconnu ou trop petit');
  const debits = paiements.reduce((t, p) => t + p.amount, 0);
  if (debits !== total) raisons.push('les débits (' + eur(debits) + ') ne sont pas égaux au total de la facture (' + eur(total) + ')');
  if (!(total > 0)) raisons.push('total nul');
  const c = { periode, lignes, abby: lignes.map(versAbby), dons, cagnottes, total, brut, rembourse, remplace, paiementsBruts, paiements, justificatifs: liste.map(x => x.id), controle: !raisons.length, raisons };
  c.enTete = enTete(periode); c.pied = piedDe(c);
  return c;
}

// ── Appels Abby ──
function client(cle, f = fetch) {
  const appel = async (methode, chemin, corps) => {
    const r = await f(API + chemin, { method: methode, headers: { authorization: 'Bearer ' + cle, ...(corps ? { 'content-type': 'application/json' } : {}) }, body: corps ? JSON.stringify(corps) : undefined, signal: AbortSignal.timeout(30000) });
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
    if (!r.ok) throw new Error('Abby ' + methode + ' ' + chemin.replace(/[0-9a-f-]{20,}/g, '…') + ' : ' + r.status + ' ' + (j && (j.message || JSON.stringify(j.errors || '')) || t).toString().slice(0, 200));
    return j;
  };
  return { appel };
}
async function association(a) {
  if (process.env.ABBY_CLIENT_ID) return process.env.ABBY_CLIENT_ID;
  const j = await a.appel('GET', '/organizations?page=1&limit=100&search=' + encodeURIComponent('mounat')), L = (j && (j.data || j.docs || j.items)) || [];
  const o = L.filter(x => /^\s*[ée]mounat[ée]ha\s*$/i.test(String(x.name || x.commercialName || '')));
  if (o.length !== 1) throw new Error(o.length ? 'plusieurs clients « Émounatéha » dans Abby : renseigner ABBY_CLIENT_ID' : 'client « Émounatéha » introuvable dans Abby');
  return o[0].id;
}
const infos = c => ({ headerNote: c.enTete, footerNote: c.pied, paymentMethods: ['credit_card'], vatMention: 'not_subject',   // « TVA non applicable, art. 293 B du CGI »
  latePenalty: { value: 'three_time_legal_rate' }, lumpSumCompensation: { value: 'forty_euros' }, discountAdvancePayment: { value: 'none' } });
const totalAbby = lu => lu && lu.total && lu.total.amountWithTaxAfterDiscount;
// brouillon : créé (ou remis à jour) avec les lignes, les textes, AUCUNE remise ; total relu et comparé au centime
async function brouillon(a, id, c, periode, maintenant) {
  if (!id) { const inv = await a.appel('POST', '/v2/billing/invoice/' + await association(a)); id = inv.id; }
  await a.appel('PATCH', '/v2/billing/invoice/' + id + '/general-informations', infos(c));
  await a.appel('PATCH', '/v2/billing/invoice/' + id + '/timeline', { emittedAt: Math.floor(maintenant / 1000), paymentDelay: 'at_reception', deliveryDate: Math.floor(Date.parse(periode.au + 'T12:00:00Z') / 1000) });
  await a.appel('PATCH', '/v2/billing/' + id + '/lines', { lines: c.abby, discount: { mode: 'AMOUNT', amount: 0 } });
  const lu = await a.appel('GET', '/v2/billing/invoice/' + id), t = totalAbby(lu);
  if (t != null && t !== c.total) throw new Error('Abby calcule ' + t + ' au lieu de ' + c.total + ' : facture laissée en brouillon, à vérifier');
  return id;
}
// finaliser, marquer payée (seulement si les débits = total, au centime), envoyer si demandé
async function finaliser(a, id, c, envoyer, emailAsso) {
  let lu = await a.appel('GET', '/v2/billing/invoice/' + id), numero = lu && lu.number;
  if (lu && lu.state === 'draft') {
    if (lu.finalizable === false) throw new Error('facture non finalisable : ' + JSON.stringify(lu.finalizeRequirements || []).slice(0, 300));
    const fz = await a.appel('PATCH', '/v2/billing/' + id + '/finalize'); numero = (fz && fz.number) || numero;
    lu = await a.appel('GET', '/v2/billing/invoice/' + id); numero = (lu && lu.number) || numero;
  }
  const debits = c.paiements.reduce((t, p) => t + p.amount, 0), t = totalAbby(lu);
  if (debits !== c.total || (t != null && t !== debits)) throw new Error('débits ' + debits + ' ≠ total ' + (t != null ? t : c.total) + ' : facture ' + (numero || id) + ' NON marquée payée, à vérifier');
  if (lu && lu.state !== 'paid') await a.appel('POST', '/v2/accounting-billing/invoice/' + id + '/reconciliate', { payments: c.paiements });
  if (envoyer) await a.appel('POST', '/v2/billing/' + id + '/send-by-email', { emails: [emailAsso], subject: 'Facture ' + (numero || '') + ' — prestation technique de collecte de dons en ligne du ' + jourFr(c.periode.du) + ' au ' + jourFr(c.periode.au) + ' — YARONE JAMI EI (YJ SOLUTION)',
    content: '<p>Bonjour,</p><p>Veuillez trouver ci-joint la facture n° ' + (numero || '') + ' de la prestation technique de collecte de dons en ligne du ' + jourFr(c.periode.du) + ' au ' + jourFr(c.periode.au) + ', d\'un montant de ' + eur(c.total) + ' HT (TVA non applicable, art. 293 B du CGI).</p><p>Elle est déjà réglée par carte bancaire : aucun paiement n\'est à faire.</p><p>Cordialement,<br>Yarone Jami EI — YJ SOLUTION</p>' });
  return numero;
}

// Facture d'une période. Jamais deux fois : l'état est noté SUR les paiements Stripe (métadonnées abby, abby_etat, abby_numero).
// annexe (facultatif) : async ({ c, numero, liste, apercu }) → envoie le relevé des prélèvements (annexe-facture.js) ; apercu = au prestataire seulement
async function facturer({ stripe2, clientStripe, periode, mode = process.env.ABBY_FACTURES || 'brouillon', cle = process.env.ABBY_API_KEY, emailAsso, f = fetch, maintenant = Date.now(), annexe = null, recalcul = null }) {
  if (!cle) return { ok: true, fait: false, raison: 'ABBY_API_KEY absente : aucune facture Abby' };
  if (!['brouillon', 'envoi'].includes(mode)) return { ok: true, fait: false, raison: 'ABBY_FACTURES = « ' + mode + ' » : aucune facture Abby' };
  const auj = parisJour(maintenant);
  if (auj < periode.au || (auj === periode.au && heureParis(maintenant) < SOIR)) return { ok: true, fait: false, raison: 'période pas encore terminée' };
  const retard = auj.slice(0, 7) !== periode.au.slice(0, 7);   // émise après la fin du mois de la période : signalé (jamais antidatée)
  const liste = await payees(stripe2, clientStripe, periode.du, periode.au, recalcul);
  if (!liste.length) return { ok: true, fait: false, raison: 'aucune commission encaissée du ' + periode.du + ' au ' + periode.au };
  const ids = [...new Set(liste.map(x => x.abby).filter(Boolean))];
  if (ids.length > 1) return { ok: false, fait: false, raison: 'prélèvements de la période rattachés à plusieurs factures Abby (' + ids.length + ') : à vérifier à la main' };
  const avant = ids.length ? (() => { const x = liste.find(y => y.abby); return { id: x.abby, etat: x.abbyEtat, numero: x.abbyNumero }; })() : null;
  if (avant && liste.some(x => !x.abby)) return { ok: false, fait: false, raison: 'un prélèvement de la période n\'est pas dans la facture Abby déjà préparée : à vérifier à la main', facture: avant };
  const noterAnnexe = async () => { for (const x of liste) await stripe2.paymentIntents.update(x.id, { metadata: { abby_annexe: 'envoyee' } }); };
  if (avant && avant.etat === 'envoyee' && annexe && liste.some(x => x.abbyAnnexe !== 'envoyee')) {   // facture envoyée, annexe pas encore partie : seulement l'annexe
    const c0 = contenu(periode, liste); await annexe({ c: c0, numero: avant.numero, liste, apercu: false }); await noterAnnexe();
    return { ok: true, fait: true, etat: 'annexe', id: avant.id, numero: avant.numero };
  }
  if (avant && (avant.etat === 'envoyee' || (avant.etat === 'brouillon' && mode === 'brouillon'))) return { ok: true, fait: false, raison: 'facture déjà ' + (avant.etat === 'envoyee' ? 'envoyée' : 'préparée') + ' pour la période du ' + periode.du, facture: avant };
  const c = contenu(periode, liste);
  if (!c.controle) return { ok: false, fait: false, raison: 'facture bloquée : ' + c.raisons.join(' ; '), contenu: c };
  const noter = async v => { for (const x of liste) await stripe2.paymentIntents.update(x.id, { metadata: { abby: v.id, abby_etat: v.etat, abby_numero: v.numero || '' } }); };
  const a = client(cle, f);
  const id = await brouillon(a, avant && avant.id, c, periode, maintenant);
  if (!avant) { await noter({ id, etat: 'brouillon' }); if (annexe) await annexe({ c, numero: null, liste, apercu: true }).catch(e => console.error('annexe (aperçu)', e.message)); }
  if (mode === 'brouillon') return { ok: true, fait: true, etat: 'brouillon', id, retard, contenu: c };
  const numero = await finaliser(a, id, c, true, emailAsso);
  await noter({ id, numero, etat: 'envoyee' });
  let annexeEnvoyee = false;
  if (annexe) { try { await annexe({ c, numero, liste, apercu: false }); await noterAnnexe(); annexeEnvoyee = true; } catch (e) { return { ok: false, fait: true, etat: 'envoyee', id, numero, retard, raison: 'facture ' + numero + ' envoyée, mais annexe NON envoyée : ' + e.message + ' (nouvel essai au prochain passage)' }; } }
  return { ok: true, fait: true, etat: 'envoyee', id, numero, retard, annexe: annexeEnvoyee, contenu: c };
}

// ── Régularisation de novembre 2026 (Yarone, 1er déc 2026) ──
// FAC-2026-0026 citait des factures Stripe, portait une remise et facturait les cagnottes à 7 %. Elle est annulée PAR AVOIR (fait dans Abby,
// avec l'accord de Yarone) ; une nouvelle facture du 13 au 30/11 est faite au montant réellement dû (règle des cagnottes pour tous les dons),
// et le trop-perçu est REMBOURSÉ sur la carte de l'association. Étapes, une à chaque passage, jamais deux fois :
//   1. aperçu : brouillon Abby de la nouvelle facture (rien d'autre) ;
//   2. quand l'avoir sur FAC-2026-0026 existe (annulation faite dans Abby) : remboursement Stripe (clé d'idempotence), brouillon mis à jour,
//      finalisé, marqué payé (débits nets = total), envoyé seulement en mode « envoi ».
async function prelevementsNovembre({ stripe, stripe2, clientStripe, recus, C }) {
  const debut = Math.floor(Date.parse('2026-11-01T00:00:00+01:00') / 1000), pis = {};
  for await (const pi of stripe2.paymentIntents.list({ customer: clientStripe, created: { gte: debut }, limit: 100 })) pis[pi.id] = pi;
  const out = [];
  for await (const inv of stripe2.invoices.list({ customer: clientStripe, status: 'paid', created: { gte: debut }, limit: 100 })) {
    const m = inv.metadata || {}; if (m.commission !== '1') continue;
    const paye = (inv.status_transitions && inv.status_transitions.paid_at) || inv.created, j = pj(paye);
    if (j < NOVEMBRE.du || j > NOVEMBRE.au) continue;
    const piId = typeof inv.payment_intent === 'string' ? inv.payment_intent : inv.payment_intent && inv.payment_intent.id || (Object.values(pis).find(p => p.invoice === inv.id) || {}).id;
    if (!piId) throw new Error('facture Stripe ' + inv.number + ' : identifiant de paiement introuvable');
    const v = []; for (const [k, x] of Object.entries(m)) if (/^v\d+$/.test(k)) String(x).split(',').forEach(y => y && v.push(y));
    out.push({ id: piId, facture: inv.id, payeLe: j, paye, montant: inv.amount_paid, virements: v, meta: m });
  }
  for (const pi of Object.values(pis)) { const m = pi.metadata || {}; if (m.commission === '1' && pi.status === 'succeeded' && pj(pi.created) <= NOVEMBRE.au && !out.some(x => x.id === pi.id)) throw new Error('paiement simple ' + pi.id + ' en novembre : non prévu par la régularisation'); }
  out.sort((a, b) => a.paye - b.paye);
  // montant réellement dû, virement par virement, avec la règle des cagnottes pour TOUS les dons (décision du 27/11/2026)
  for (const x of out) {
    const r = { dons: 0, cagnottes: 0, baseDons: 0, cagBrut: 0, cagNet: 0, cag88: 0 };
    for (const id of x.virements) {
      const p = await stripe.payouts.retrieve(id), mv = [];
      for await (const m of stripe.balanceTransactions.list({ payout: id, limit: 100, expand: ['data.source'] })) mv.push(m);
      const l = C.ligneVirement(p, mv, C.TAUX, recus);
      if (!l.controle) throw new Error('virement ' + id + ' : contrôle au centime en échec');
      r.dons += l.commission - l.comBesoin; r.cagnottes += l.comBesoin; r.baseDons += l.net - l.netBesoin; r.cagBrut += l.brutBesoin; r.cagNet += l.netBesoin; r.cag88 += l.personneBesoin;
    }
    Object.assign(x, r, { deduit: 0, du: r.dons + r.cagnottes });
  }
  return out;
}
async function regulariser({ stripe, stripe2, clientStripe, recus = {}, C = require('./commission'), mode = process.env.ABBY_FACTURES || 'brouillon', cle = process.env.ABBY_API_KEY, emailAsso, f = fetch, maintenant = Date.now(), annexe = null }) {
  if (!cle || !stripe || !stripe2) return { ok: true, fait: false, raison: 'clés absentes : régularisation non faite' };
  if (!['brouillon', 'envoi'].includes(mode)) return { ok: true, fait: false, raison: 'ABBY_FACTURES = « ' + mode + ' »' };
  const L = await prelevementsNovembre({ stripe, stripe2, clientStripe, recus, C });
  if (!L.length) return { ok: true, fait: false, raison: 'aucun prélèvement en novembre' };
  const etat = L[0].meta.regul_etat || '', regulId = L[0].meta.regul_abby || '';
  const noter = async v => { for (const x of L) await stripe2.invoices.update(x.facture, { metadata: v }); };
  if (etat === 'faite') {
    const nonEnvoyee = L[0].meta.abby_etat !== 'envoyee', sansAnnexe = annexe && L[0].meta.regul_annexe !== 'envoyee';
    if (mode === 'envoi' && (nonEnvoyee || sansAnnexe)) {
      const re = L[0].meta.regul_rembourse ? await stripe2.refunds.retrieve(L[0].meta.regul_rembourse) : null;
      const c0 = contenu(NOVEMBRE, L, re ? { montant: re.amount, sur: re.payment_intent, id: re.id, le: pj(re.created) } : null);
      let numero = L[0].meta.regul_numero;
      if (nonEnvoyee) {   // finalisée et payée en mode « brouillon » : la facture elle-même part maintenant (jamais refinalisée ni re-payée)
        numero = await finaliser(client(cle, f), regulId, c0, true, emailAsso) || numero;
        await noter({ abby_etat: 'envoyee', abby_numero: numero || '', regul_numero: numero || '' });
      }
      if (sansAnnexe) {
        try { await annexe({ c: c0, numero, liste: L, apercu: false , regul: true }); await noter({ regul_annexe: 'envoyee' }); }
        catch (e) { return { ok: false, fait: true, etat: 'faite', id: regulId, numero, raison: 'facture ' + numero + ' envoyée, mais annexe NON envoyée : ' + e.message }; }
      }
      return { ok: true, fait: true, etat: nonEnvoyee ? 'envoyee' : 'annexe', id: regulId, numero };
    }
    return { ok: true, fait: false, raison: 'régularisation de novembre déjà faite', id: regulId, numero: L[0].meta.regul_numero };
  }
  const debite = L.reduce((t, x) => t + x.montant, 0), du = L.reduce((t, x) => t + x.du, 0), trop = debite - du;
  if (trop < 0) return { ok: false, fait: false, raison: 'novembre : moins prélevé (' + eur(debite) + ') que dû (' + eur(du) + ') — à voir avec Yarone, rien n\'est fait' };
  const sur = L.slice().sort((a, b) => b.montant - a.montant)[0];   // remboursé sur le plus gros paiement
  if (trop > sur.montant) return { ok: false, fait: false, raison: 'trop-perçu (' + eur(trop) + ') plus grand que le plus gros paiement : à faire à la main' };
  const a = client(cle, f);
  const brute = await a.appel('GET', '/v2/billing/invoice/' + ANCIENNE.id);
  const ancienne = brute && !brute.id && brute.data && typeof brute.data === 'object' ? brute.data : brute;   // réponse parfois emballée dans « data »
  // annulée par avoir : plusieurs signes possibles selon la réponse d'Abby (vu le 1er déc 2026 : l'avoir AV-2026-0004 existait mais n'était pas reconnu)
  const avoirFait = !!(ancienne && (ancienne.isCanceled === true || ancienne.canceledAt || Number(ancienne.cancelledAmountWithTax) > 0 || ancienne.state === 'canceled' || ancienne.state === 'cancelled' || (ancienne.assets || []).length));
  if (!avoirFait) console.log('[abby] FAC-2026-0026 lue sans avoir : ' + JSON.stringify({ cles: Object.keys(brute || {}).slice(0, 40), etat: ancienne && ancienne.state, annulee: ancienne && ancienne.isCanceled, avoirs: ancienne && (ancienne.assets || []).length }));
  let rembourse = trop ? { montant: trop, sur: sur.id } : null;
  if (!avoirFait) {   // étape 1 : aperçu (brouillon Abby), rien d'autre
    const c = contenu(NOVEMBRE, L, rembourse);
    if (!c.controle) return { ok: false, fait: false, raison: 'régularisation bloquée : ' + c.raisons.join(' ; '), contenu: c };
    const id = await brouillon(a, regulId, c, NOVEMBRE, maintenant);
    if (!regulId) { await noter({ regul_abby: id, regul_etat: 'apercu' }); if (annexe) await annexe({ c, numero: null, liste: L, apercu: true , regul: true }).catch(e => console.error('annexe (aperçu)', e.message)); }
    return { ok: true, fait: true, etat: 'apercu', id, debite, du, trop, contenu: c, attente: 'avoir sur ' + ANCIENNE.numero + ' à faire dans Abby, avec l\'accord de Yarone' };
  }
  if (!regulId) return { ok: false, fait: false, raison: ANCIENNE.numero + ' est annulée mais aucun brouillon de régularisation n\'a été montré : rien n\'est fait' };
  const avo = (ancienne.assets || [])[0], remplace = (avo && (avo.number || avo.id)) || 'émis dans Abby';
  // étape 2 : remboursement (une seule fois), puis facture finalisée et payée
  if (trop) {   // remboursement noté sur les factures Stripe dès qu'il existe : jamais refait, même des jours après (une clé d'idempotence ne dure que 24 h)
    const deja = L[0].meta.regul_rembourse;
    const re = deja ? await stripe2.refunds.retrieve(deja) : await stripe2.refunds.create({ payment_intent: sur.id, amount: trop, metadata: { commission: '1', regularisation: 'novembre-2026', avoir_sur: ANCIENNE.numero } }, { idempotencyKey: 'regul-novembre-2026-' + sur.id + '-' + trop });
    if (!deja) await noter({ regul_rembourse: re.id });
    if (re.status !== 'succeeded' && re.status !== 'pending') throw new Error('remboursement ' + re.id + ' : ' + re.status);
    const av = (ancienne.assets || [])[0];
    rembourse = { montant: trop, sur: sur.id, id: re.id, le: pj(re.created), avoir: (av && (av.number || av.id)) || 'émis dans Abby' };
  }
  const c = contenu(NOVEMBRE, L, rembourse, remplace);
  if (!c.controle) return { ok: false, fait: false, raison: 'régularisation bloquée : ' + c.raisons.join(' ; '), contenu: c };
  await brouillon(a, regulId, c, NOVEMBRE, maintenant);
  const numero = await finaliser(a, regulId, c, mode === 'envoi', emailAsso);
  await noter({ regul_etat: 'faite', regul_numero: numero || '', abby: regulId, abby_etat: mode === 'envoi' ? 'envoyee' : 'finalisee', abby_numero: numero || '' });
  if (annexe && mode === 'envoi') { try { await annexe({ c, numero, liste: L, apercu: false , regul: true }); await noter({ regul_annexe: 'envoyee' }); } catch (e) { return { ok: false, fait: true, etat: 'faite', id: regulId, numero, raison: 'facture ' + numero + ' faite, mais annexe NON envoyée : ' + e.message }; } }
  return { ok: true, fait: true, etat: 'faite', id: regulId, numero, debite, du, trop, rembourse, contenu: c };
}
module.exports = { partager, payees, contenu, facturer, regulariser, prelevementsNovembre, association, centimes, periodes, enTete, piedDe, finDeMois, heureParis, SOIR, ANCIENNE, NOVEMBRE };
