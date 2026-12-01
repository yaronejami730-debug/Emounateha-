// Encaissement de la commission par carte, virement par virement : essais avec deux FAUX comptes Stripe (aucun appel réseau, aucun paiement).
// Depuis le 1er déc 2026 (Yarone) : la commission est un SIMPLE PAIEMENT par carte, sans aucune facture Stripe ; la seule facture est celle
// de la semaine, émise par Abby (tests/abby-factures.js), qui reprend l'identifiant de chaque paiement.
process.env.STRIPE_SECRET_KEY = 'sk_test_faux'; process.env.STRIPE_COMMISSION_KEY = 'sk_test_faux2'; process.env.COMMISSION_ENCAISSER = 'oui'; delete process.env.COMMISSION_DEPUIS;
const C = require('../commission.js'); let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  ECHEC', m, c ? '' : JSON.stringify(x === undefined ? null : x).slice(0, 400)); };
const J = j => Math.floor(Date.parse(j + 'T00:00:00Z') / 1000), H = (j, h) => Date.parse(j + 'T' + h + ':00+01:00');
const gen = a => (async function* () { for (const x of a) yield x; })();
const copie = x => JSON.parse(JSON.stringify(x));
let n = 0; const don = (amount, fee) => ({ id: 'txn_' + (++n), type: 'charge', amount, fee, net: amount - fee, currency: 'eur', created: J('2026-11-10') });
const remb = amount => ({ id: 'txn_' + (++n), type: 'refund', amount: -amount, fee: 0, net: -amount, currency: 'eur', created: J('2026-11-10') });
function monde() {
  const W = { payouts: [], mv: {}, factures: [], paiements: [], carte: true, refuse: false, appels: [], idem: {} };
  W.virement = (id, arrivee, mouvements, o = {}) => { const net = mouvements.reduce((a, m) => a + m.net, 0); W.payouts.push({ id, amount: net, currency: 'eur', status: 'paid', arrival_date: J(arrivee), ...o }); W.mv[id] = [{ id: 'txn_p' + id, type: 'payout', amount: -net, fee: 0, net: -net }, ...mouvements]; };
  W.asso = { payouts: { list: o => gen(W.payouts.filter(p => !o.status || p.status === o.status)) }, balanceTransactions: { list: o => gen(W.mv[o.payout] || []) } };
  const refus = pi => { const e = new Error('Votre carte a été refusée.'); e.raw = { payment_intent: copie(pi) }; return e; };
  W.moi = {
    customers: { retrieve: async id => ({ id, email: 'emounateha770@exemple.fr', invoice_settings: { default_payment_method: W.carte ? { id: 'pm_defaut', card: { brand: 'visa', last4: '4242', exp_month: 3, exp_year: 2029 } } : null } }) },
    paymentMethods: { list: async () => ({ data: (W.autres || []).map((x, i) => ({ id: 'pm_' + i, card: { brand: 'mastercard', last4: x, exp_month: 1, exp_year: 2030 } })) }) },
    // anciennes factures Stripe (avant le 1er déc 2026) : seulement lues, réessayées ou supprimées — JAMAIS créées
    invoices: {
      list: () => gen(W.factures.filter(f => !f.supprimee).map(f => ({ ...f }))),
      create: async () => { W.appels.push('FACTURE STRIPE CRÉÉE'); throw new Error('aucune facture Stripe ne doit être créée'); },
      pay: async id => { W.appels.push('pay ' + id); const f = W.factures.find(x => x.id === id); if (W.refuse) throw new Error('Votre carte a été refusée.'); f.status = 'paid'; f.amount_paid = f.total; return { ...f }; },
      del: async id => { const f = W.factures.find(x => x.id === id); f.supprimee = true; return { deleted: true }; },
    },
    invoiceItems: { create: async () => { W.appels.push('LIGNE DE FACTURE STRIPE'); throw new Error('aucune ligne de facture Stripe'); } },
    paymentIntents: {
      list: o => gen(W.paiements.filter(p => !o.customer || p.customer === o.customer).map(copie)),
      create: async (p, o) => {
        W.appels.push('paiement'); if (W.panne) throw new Error('Stripe en panne');
        if (W.idem[o.idempotencyKey]) { const d = W.paiements.find(x => x.id === W.idem[o.idempotencyKey]); if (d.status !== 'succeeded') throw refus(d); return copie(d); }
        const pi = { id: 'pi_' + (W.paiements.length + 1), object: 'payment_intent', customer: p.customer, amount: p.amount, currency: p.currency, created: Math.floor(W.maintenant / 1000), description: p.description, metadata: { ...p.metadata }, payment_method: p.payment_method, off_session: p.off_session, confirm: p.confirm, receipt_email: p.receipt_email, status: W.refuse ? 'requires_payment_method' : 'succeeded', amount_received: W.refuse ? 0 : p.amount };
        W.paiements.push(pi); W.idem[o.idempotencyKey] = pi.id;
        if (W.refuse) throw refus(pi);
        return copie(pi);
      },
      confirm: async (id, p) => { W.appels.push('nouvel essai ' + id); const pi = W.paiements.find(x => x.id === id); pi.payment_method = p.payment_method; if (W.refuse) throw refus(pi); pi.status = 'succeeded'; pi.amount_received = pi.amount; return copie(pi); },
    },
  };
  W.run = (quand, o = {}) => { W.maintenant = quand; return C.encaisser({ stripe: W.asso, stripe2: o.sansCle ? null : W.moi, simuler: o.simuler, maintenant: quand }); };
  W.encaisse = () => W.paiements.filter(p => p.status === 'succeeded').reduce((a, p) => a + p.amount_received, 0) + W.factures.filter(f => f.status === 'paid' && !f.supprimee).reduce((a, f) => a + (f.total || 0), 0);
  W.vus = () => [...W.factures, ...W.paiements.map(p => ({ status: p.status === 'succeeded' ? 'paid' : 'open', metadata: p.metadata, created: p.created }))];
  W.sansFacture = () => !W.appels.some(a => /FACTURE STRIPE|LIGNE DE FACTURE/.test(a));
  return W;
}
(async () => {
  // ── l'exemple : virement qui arrive le 16 → rien le 16 avant 12 h 30, paiement simple ensuite
  let W = monde(); W.virement('po_A', '2026-11-16', [don(10000, 175)]);
  let r = await W.run(H('2026-11-15', '18:00')); ok(r.rien && !W.paiements.length, 'virement qui arrive le 16 : rien la veille à 18 h', r);
  r = await W.run(H('2026-11-16', '09:00')); ok(r.rien && !W.paiements.length, '… rien le 16 à 9 h');
  r = await W.run(H('2026-11-16', '12:29')); ok(r.rien && !W.paiements.length, '… rien le 16 à 12 h 29');
  r = await W.run(H('2026-11-16', '12:30'));
  ok(r.facture && r.facture.paye && r.facture.montant === 688 && r.total === 688 && r.net === 9825 && /^pi_/.test(r.facture.id), 'le 16 à 12 h 30 : don de 100 €, net 98,25 €, commission 6,88 € payée par carte (paiement pi_…)', r);
  { const p = { status: 'paid', currency: 'eur', arrival_date: J('2026-07-06') }; ok(!C.echu(p, Date.parse('2026-07-06T10:29:00Z')) && C.echu(p, Date.parse('2026-07-06T10:30:00Z')), 'heure d\'été : 12 h 30 de Paris = 10 h 30 UTC'); }
  { const pi = W.paiements[0];
    ok(W.sansFacture() && !W.factures.length, 'AUCUNE facture Stripe créée : c\'est un simple paiement (la facture de la semaine est faite par Abby)', W.appels);
    ok(pi.off_session && pi.confirm && pi.payment_method === 'pm_defaut' && !pi.receipt_email, 'paiement : carte enregistrée, hors session, AUCUN reçu envoyé (il reste dans Stripe ; l\'association reçoit la facture Abby)', pi);
    ok(/16\/11\/2026/.test(pi.description) && /7 %/.test(pi.description) && /Abby/.test(pi.description), 'libellé du paiement : date du virement, taux, facture émise par Abby', pi.description);
    ok(pi.metadata.commission === '1' && pi.metadata.v0 === 'po_A' && pi.metadata.dons === '688' && pi.metadata.cagnottes === '0' && pi.metadata.deduit === '0', 'le paiement garde le virement couvert et le partage dons / cagnottes (relus par la facture Abby)', pi.metadata); }
  r = await W.run(H('2026-11-18', '09:00')); ok(r.rien && W.paiements.length === 1 && W.encaisse() === 688, 'le lendemain : rien de plus (pas de double encaissement)', r);
  for (let i = 0; i < 5; i++) await W.run(H('2026-11-19', '09:00') + i * 3600000); ok(W.paiements.length === 1 && W.encaisse() === 688, '5 passages de plus : toujours un seul paiement');
  // ── virement pas encore parti / en cours / refusé par la banque : jamais prélevé
  W = monde(); W.virement('po_T', '2026-11-10', [don(5000, 100)], { status: 'in_transit' }); W.virement('po_F', '2026-11-10', [don(5000, 100)], { status: 'failed' }); W.virement('po_P', '2026-11-10', [don(5000, 100)], { status: 'pending' });
  r = await W.run(H('2026-11-20', '09:00')); ok(r.rien && !W.paiements.length, 'virement en cours, en attente ou refusé par la banque : rien', r);
  // ── rattrapage : plusieurs virements anciens, un seul paiement, chacun compté une fois
  W = monde(); W.virement('po_1', '2026-10-05', [don(10000, 175), don(5200, 103)]); W.virement('po_2', '2026-10-12', [don(100000, 1525)]); W.virement('po_3', '2026-11-02', [don(2600, 64)]); W.virement('po_futur', '2026-11-20', [don(900000, 13000)]);
  r = await W.run(H('2026-11-13', '09:00'));
  const att = Math.round(14922 * 0.07) + Math.round(98475 * 0.07) + Math.round(2536 * 0.07);
  ok(r.facture && r.facture.paye && r.total === att && r.virements.length === 3 && W.paiements.length === 1 && W.paiements[0].amount === att, 'rattrapage : 3 virements passés sur un seul paiement (' + att / 100 + ' €), celui du 20 attend', r);
  ok(JSON.stringify([...C.dejaPris(W.vus())].sort()) === JSON.stringify(['po_1', 'po_2', 'po_3']), 'le paiement garde la liste des virements qu\'il couvre');
  r = await W.run(H('2026-11-20', '12:35')); ok(r.facture && r.virements.length === 1 && r.virements[0].id === 'po_futur' && r.total === Math.round(887000 * 0.07), 'le 20 à 12 h 35 : seul le virement du 20 est prélevé', r);
  // ── simulation et absence de clé : rien n'est créé
  W = monde(); W.virement('po_1', '2026-11-02', [don(10000, 175)]);
  r = await W.run(H('2026-11-13', '09:00'), { simuler: true }); ok(r.mode === 'simulation' && r.total === 688 && r.carte.fin === '4242' && !W.paiements.length && !W.appels.length, 'simulation : montant et carte affichés, rien créé', r);
  r = await W.run(H('2026-11-13', '09:00'), { sansCle: true }); ok(r.mode === 'simulation' && r.total === 688 && !W.paiements.length, 'sans la clé du prestataire : simulation, rien créé', r);
  // ── carte refusée : le paiement reste en attente, nouvel essai sur le MÊME paiement, jamais un second, jamais payé deux fois
  W.refuse = true; r = await W.run(H('2026-11-13', '09:00')); ok(r.facture && r.facture.paye === false && /refusée/.test(r.facture.raison) && W.paiements.length === 1 && W.encaisse() === 0, 'carte refusée : paiement en attente, rien encaissé', r);
  W.virement('po_2', '2026-11-12', [don(20000, 300)]);
  r = await W.run(H('2026-11-14', '09:00')); ok(r.attente && r.reessais.length === 1 && !r.reessais[0].paye && W.paiements.length === 1 && W.appels.includes('nouvel essai pi_1'), 'le lendemain, toujours refusée : nouvel essai du même paiement, aucun nouveau prélèvement', r);
  let m = C.mailEncaissement(r, true); ok(/PAIEMENT REFUSÉ/.test(m.subject) && /refusée/.test(m.text), 'e-mail d\'alerte : carte refusée', m.subject);
  W.refuse = false; r = await W.run(H('2026-11-15', '09:00'));
  ok(r.reessais[0].paye && r.facture && r.facture.paye && W.paiements.length === 2 && W.encaisse() === 688 + Math.round(19700 * 0.07) && W.sansFacture(), 'carte de nouveau bonne : l\'ancien paiement passe, puis le virement suivant est prélevé', r);
  m = C.mailEncaissement(r, true); ok(/encaissée/.test(m.subject) && /nouvel essai/.test(m.text) && /pi_2/.test(m.text) && /Abby/.test(m.text) && m.csv && /po_2/.test(m.csv), 'e-mail de confirmation : identifiant du paiement, facture émise par Abby, détail en pièce jointe', m.text);
  // ── pas de carte enregistrée : rien
  W = monde(); W.carte = false; W.virement('po_1', '2026-11-02', [don(10000, 175)]); r = await W.run(H('2026-11-13', '09:00')); ok(r.ok === false && /carte/.test(r.error) && !W.paiements.length, 'aucune carte par défaut : refus net, rien créé', r);
  W.autres = ['1111', '2222']; r = await W.run(H('2026-11-13', '09:00')); ok(r.ok === false && /Plusieurs cartes/.test(r.error) && !W.paiements.length, 'plusieurs cartes et aucune par défaut : on ne choisit pas, rien créé', r);
  r = await W.run(H('2026-11-13', '09:00'), { simuler: true }); ok(r.total === 688 && r.carte.ok === false && r.carte.cartesEnregistrees === 2 && !W.paiements.length, 'sans carte, la simulation donne quand même le montant', r);
  W.autres = ['1111']; r = await W.run(H('2026-11-13', '09:00')); ok(r.facture && r.facture.paye && r.carte.fin === '1111' && r.carte.parDefaut === false && W.paiements[0].payment_method === 'pm_0', 'une seule carte enregistrée, pas marquée par défaut : c\'est elle qui paie', r);
  // ── second verrou : sans COMMISSION_ENCAISSER=oui, simulation même avec la clé
  W = monde(); W.virement('po_1', '2026-11-02', [don(10000, 175)]); W.maintenant = H('2026-11-13', '09:00'); r = await C.encaisser({ stripe: W.asso, stripe2: W.moi, maintenant: W.maintenant, actif: false }); ok(r.mode === 'simulation' && r.total === 688 && !W.paiements.length, 'second verrou : sans COMMISSION_ENCAISSER=oui, simulation', r);
  delete process.env.COMMISSION_ENCAISSER; r = await W.run(H('2026-11-13', '09:00')); ok(r.mode === 'simulation' && !W.paiements.length, 'interrupteur absent : simulation', r); process.env.COMMISSION_ENCAISSER = 'oui';
  // ── panne Stripe pendant le prélèvement : rien encaissé, repris plus tard une seule fois
  W = monde(); W.virement('po_1', '2026-11-02', [don(10000, 175)]); W.panne = true; let err = null; try { await W.run(H('2026-11-13', '09:00')); } catch (e) { err = e; }
  ok(err && !W.paiements.length && W.encaisse() === 0, 'panne Stripe pendant le prélèvement : rien encaissé');
  W.panne = false; r = await W.run(H('2026-11-13', '10:00')); ok(r.facture && r.facture.paye && W.encaisse() === 688 && W.paiements.length === 1, 'une heure après : repris, encaissé une seule fois', r);
  // ── transition : les anciennes factures Stripe comptent encore (déjà prélevé = jamais reprélevé ; annulée = reprise ; brouillon resté = supprimé ; ouverte = réessayée)
  W = monde(); W.virement('po_1', '2026-11-02', [don(10000, 175)]); W.factures.push({ id: 'in_old', status: 'paid', total: 688, created: J('2026-11-13'), metadata: { commission: '1', v0: 'po_1' } });
  r = await W.run(H('2026-11-14', '09:00')); ok(r.rien && !W.paiements.length, 'virement déjà couvert par une ancienne facture Stripe : jamais reprélevé', r);
  W = monde(); W.virement('po_1', '2026-11-02', [don(10000, 175)]); W.factures.push({ id: 'in_v', status: 'void', created: 1, metadata: { commission: '1', v0: 'po_1' } }, { id: 'in_autre', status: 'open', created: 1, metadata: {} });
  r = await W.run(H('2026-11-13', '09:00')); ok(r.facture && r.facture.paye && W.paiements.length === 1 && !W.appels.includes('pay in_autre'), 'ancienne facture annulée : virement prélevé ; facture étrangère à la commission : pas touchée', r);
  W = monde(); W.virement('po_1', '2026-11-02', [don(10000, 175)]); W.factures.push({ id: 'in_orph', status: 'draft', created: Math.floor(H('2026-11-12', '09:00') / 1000), metadata: { commission: '1', v0: 'po_1' } });
  r = await W.run(H('2026-11-13', '09:00')); ok(W.factures[0].supprimee && r.facture && r.facture.paye && W.encaisse() === 688, 'ancien brouillon de facture Stripe : supprimé, virement prélevé', r);
  W = monde(); W.virement('po_1', '2026-11-02', [don(10000, 175)]); W.factures.push({ id: 'in_ouv', status: 'open', total: 500, amount_due: 500, created: J('2026-11-12'), metadata: { commission: '1', v0: 'po_x' } });
  r = await W.run(H('2026-11-13', '09:00')); ok(W.appels.includes('pay in_ouv') && r.reessais[0].paye && r.facture && r.facture.paye && W.sansFacture(), 'ancienne facture Stripe restée impayée : réglée, puis le nouveau virement prélevé par simple paiement', r);
  // ── remboursement dans un virement négatif : vient en déduction
  W = monde(); W.virement('po_1', '2026-11-02', [don(10000, 175)]); W.virement('po_neg', '2026-11-03', [remb(4000)]);
  r = await W.run(H('2026-11-13', '09:00')); ok(r.total === 688 - 280 && r.facture.paye && W.paiements[0].amount === 408, 'virement de régularisation (remboursement de 40 €) : 2,80 € déduits', r);
  // ── moins de 0,50 € : reporté, puis prélevé avec le virement suivant
  W = monde(); W.virement('po_1', '2026-11-02', [don(500, 30)]); r = await W.run(H('2026-11-13', '09:00')); ok(r.rien && /0,50/.test(r.rien) && !W.paiements.length, 'commission de 0,33 € : reportée', r);
  W.virement('po_2', '2026-11-12', [don(10000, 175)]); r = await W.run(H('2026-11-14', '09:00')); ok(r.facture && r.total === 33 + 688 && r.virements.length === 2, '… puis prélevée avec le virement suivant (7,21 €)', r);
  // ── gros rattrapage : par lots de 60, tout est prélevé une seule fois
  W = monde(); let somme = 0; for (let i = 0; i < 130; i++) { const d = new Date(Date.UTC(2026, 4, 1 + i)).toISOString().slice(0, 10); W.virement('po_' + i, d, [don(10000 + i * 100, 175)]); somme += Math.round((10000 + i * 100 - 175) * 0.07); }
  r = await W.run(H('2026-11-13', '09:00')); ok(r.reste === 70 && r.virements.length === 60 && W.paiements.length === 1, 'rattrapage de 130 virements : 60 au premier passage, 70 restent', [r.reste, W.paiements.length]);
  await W.run(H('2026-11-13', '10:00')); r = await W.run(H('2026-11-13', '11:00')); const r4 = await W.run(H('2026-11-13', '12:00'));
  ok(r.reste === 0 && r4.rien && W.paiements.length === 3 && W.encaisse() === somme && C.dejaPris(W.vus()).size === 130, '3 passages : 130 virements, total exact au centime (' + somme / 100 + ' €), puis plus rien', [W.encaisse(), somme]);
  ok(W.paiements.every(p => Object.values(p.metadata).every(v => String(v).length <= 500) && Object.keys(p.metadata).length <= 50), 'liste des virements découpée pour tenir dans les limites de Stripe');
  // ── deux passages au même moment : un seul paiement
  W = monde(); W.virement('po_1', '2026-11-02', [don(10000, 175)]); await Promise.all([W.run(H('2026-11-13', '09:00')), C.encaisser({ stripe: W.asso, stripe2: W.moi, maintenant: H('2026-11-13', '09:00') + 500 })]);
  ok(W.paiements.length === 1 && W.encaisse() === 688, 'deux passages simultanés : un seul paiement', W.paiements.length);
  // ── trop-perçu (décision du 27 nov 2026) : rendu par déduction sur les prélèvements suivants, jamais deux fois
  { const besoin = (amount, fee) => ({ ...don(amount, fee), description: 'Don — Besoin : Famille X (famille-x)' });
    W = monde(); W.virement('po_old', '2026-11-12', [besoin(10000, 175)]); W.virement('po_gen', '2026-11-12', [don(5000, 100)]);
    W.factures.push({ id: 'in_old', status: 'paid', created: J('2026-11-13'), metadata: { commission: '1', v0: 'po_old,po_gen' } });
    W.virement('po_new', '2026-11-27', [don(10000, 175)]);
    r = await W.run(H('2026-11-28', '09:00'));
    const du = Math.round(9825 * 0.07) - C.partsBesoin(10000, 9825).prestataire;
    ok(r.facture && r.facture.paye && r.total === 688 && r.avoir && r.avoir.du === du && r.avoir.deduit === du && r.facture.montant === 688 - du && W.paiements[0].metadata.avoir === String(du), 'trop-perçu : ' + du / 100 + ' € déduits du prélèvement, notés sur le paiement', r);
    const m2 = C.mailEncaissement(r, true); ok(/Trop-perçu rendu/.test(m2.text) && /tout est rendu/.test(m2.text), 'e-mail : trop-perçu rendu, tout est rendu', m2.text);
    W.virement('po_new2', '2026-11-28', [don(10000, 175)]);
    r = await W.run(H('2026-11-29', '09:00'));
    ok(r.facture && r.facture.montant === 688 && r.avoir.reste === 0 && r.avoir.deduit === 0, 'prélèvement suivant : rien de plus à déduire (jamais rendu deux fois)', r.avoir);
    W = monde(); W.virement('po_old', '2026-11-12', [besoin(1000000, 15000)]);
    W.factures.push({ id: 'in_old', status: 'paid', created: J('2026-11-13'), metadata: { commission: '1', v0: 'po_old' } });
    W.virement('po_new', '2026-11-27', [don(10000, 175)]);
    r = await W.run(H('2026-11-28', '09:00'));
    const du2 = Math.round(985000 * 0.07) - C.partsBesoin(1000000, 985000).prestataire;
    ok(r.facture && r.facture.paye && r.facture.montant === 50 && r.avoir.deduit === 638 && r.avoir.resteApres === du2 - 638, 'gros trop-perçu : le prélèvement garde le minimum de 0,50 € (un paiement de 0 € n\'existe pas), le reste sera déduit des suivants', r.avoir);
    const a2 = await C.tropPercu(W.asso, W.vus()); ok(a2.deja === 638 && a2.reste === du2 - 638, 'le déjà déduit est relu sur les paiements (metadata avoir)', a2);
    W = monde(); W.virement('po_rec', '2026-11-28', [{ ...don(10000, 175), created: J('2026-11-27'), description: 'Don — Besoin : Famille X (famille-x)' }]);
    W.factures.push({ id: 'in_x', status: 'paid', created: J('2026-11-13'), metadata: { commission: '1', v0: 'po_rec' } });
    ok((await C.tropPercu(W.asso, W.factures)).du === 0, 'don de cagnotte fait après le 26/11 21 h 53 : jamais compté dans le trop-perçu');
  }
  // ── clés de modes différents : refus
  process.env.STRIPE_COMMISSION_KEY = 'rk_live_x'; W = monde(); W.virement('po_1', '2026-11-02', [don(10000, 175)]); r = await W.run(H('2026-11-13', '09:00')); ok(r.ok === false && /même mode/.test(r.error) && !W.paiements.length, 'une clé de test et une clé réelle : refus, rien créé', r);
  console.log(pass + ' ok, ' + fail + ' échec'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('ERREUR', e); process.exit(1); });
