// Virements côté prestataire : essais avec un faux Stripe (aucun appel réseau).
process.env.STRIPE_COMMISSION_CLIENT = 'cus_x'; const C = require('../commission.js');
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  ECHEC', m, c ? '' : JSON.stringify(x === undefined ? null : x).slice(0, 500)); };
const T = (d, h) => Date.parse(d + 'T' + h + ':00+01:00'), gen = a => (async function* () { for (const x of a) yield x; })();
const J = (d, h) => C.jourUrssaf(T(d, h || '10:00'));
ok(!J('2026-11-29') && J('2026-11-30').mois === '2026-11' && !J('2026-12-30') && J('2026-12-31').mois === '2026-12' && J('2027-02-28').mois === '2027-02' && !J('2027-02-27') && J('2028-02-29').mois === '2028-02' && !J('2028-02-28'), 'dernier jour du mois : 30 nov., 31 déc., 28 févr. 2027, 29 févr. 2028 — pas la veille');
ok(J('2026-12-01').mois === '2026-11' && J('2027-01-03').mois === '2026-12' && !J('2027-01-04') && !J('2026-12-15'), 'rattrapage les 1er, 2 et 3 pour le mois écoulé, plus rien ensuite');
function monde(interval = 'manual') {
  const W = { F: [], PI: [], P: [], solde: 0, n: 0 };
  // commission prélevée par simple paiement (depuis le 1er déc 2026, plus de facture Stripe)
  W.paiement = (brut, frais, paye, o = {}) => { const id = 'pi_' + (++W.n); W.PI.push({ id, status: o.statut || 'succeeded', metadata: { commission: '1' }, created: Math.floor(paye / 1000), latest_charge: { created: Math.floor(paye / 1000), amount_refunded: 0, ...o.charge, balance_transaction: { amount: brut, fee: frais, net: brut - frais, currency: 'eur', status: o.attente ? 'pending' : 'available' } } }); W.solde += o.attente || (o.statut && o.statut !== 'succeeded') ? 0 : brut - frais; return id; };
  W.facture = (brut, frais, paye, o = {}) => { const id = 'in_' + (++W.n); W.F.push({ id, number: 'F' + W.n, metadata: { commission: '1' }, status_transitions: { paid_at: Math.floor(paye / 1000) }, charge: { amount_refunded: 0, ...o.charge, balance_transaction: { amount: brut, fee: frais, net: brut - frais, currency: 'eur', status: o.attente ? 'pending' : 'available' } } }); if (!o.attente) W.solde += brut - frais; return id; };
  W.s = { accounts: { retrieve: async () => ({ settings: { payouts: { schedule: { interval } } } }) }, invoices: { list: () => gen(W.F) }, paymentIntents: { list: () => gen(W.PI) }, payouts: { list: () => gen(W.P), create: async p => { if (p.amount > W.solde) throw new Error('fonds insuffisants'); W.solde -= p.amount; const x = { id: 'po_' + (W.P.length + 1), status: 'pending', arrival_date: 1, ...p }; W.P.push(x); return x; } }, balance: { retrieve: async () => ({ available: [{ currency: 'eur', amount: W.solde }] }) } };
  W.run = (quand, actif = true) => C.virer({ stripe2: W.s, maintenant: quand, actif }); return W;
}
(async () => {
  let W = monde(); W.facture(10000, 175, T('2026-11-17', '17:00'));
  let v = await W.run(T('2026-11-18', '09:00')); ok(v.partNette.virement.montant === 6825 && W.solde === 3000 && !v.urssaf.virement, '100 € de commission, 1,75 € de frais : 68,25 € virés, 30 € restent sur Stripe', v);
  W.facture(20000, 300, T('2026-11-24', '17:00')); v = await W.run(T('2026-11-25', '09:00')); ok(v.partNette.virement.montant === 13700 && W.solde === 9000, 'deuxième commission de 200 € : 137 € virés, réserve à 90 €', [v.partNette, W.solde]);
  W.solde += 50000; v = await W.run(T('2026-11-26', '09:00')); ok(v.partNette.virement.montant === 50000 && W.solde === 9000, 'autre argent reçu sur le compte (500 €) : viré en entier au passage suivant, la réserve ne bouge pas', [v.partNette, W.solde]);
  v = await W.run(T('2026-11-26', '17:00')); ok(!v.partNette.virement && W.solde === 9000, 'passage suivant sans rien de nouveau : aucun virement');
  v = await W.run(T('2026-11-29', '17:00')); ok(!v.urssaf.virement && W.solde === 9000, 'le 29 : la réserve ne bouge pas');
  v = await W.run(T('2026-11-30', '09:00')); ok(v.urssaf.virement.montant === 9000 && v.urssaf.virement.libelle === 'URSSAF 11/2026' && v.urssaf.encaisse === 30000 && W.solde === 0, 'le 30 novembre : 90 € virés, libellé « URSSAF 11/2026 », pour 300 € encaissés', v.urssaf);
  v = await W.run(T('2026-11-30', '17:00')); ok(!v.urssaf.virement && !v.partNette.virement && W.P.length === 4, 'second passage du 30 : rien');
  W.facture(5000, 100, T('2026-12-10', '17:00')); v = await W.run(T('2026-12-30', '17:00')); ok(!v.urssaf.virement && W.solde === 1500, 'décembre a 31 jours : rien le 30', v.urssaf);
  v = await W.run(T('2026-12-31', '09:00')); ok(v.urssaf.virement.montant === 1500 && v.urssaf.virement.libelle === 'URSSAF 12/2026', 'le 31 décembre : 15 € virés, libellé « URSSAF 12/2026 »', v.urssaf);
  // dernier jour manqué : rattrapage le 1er, sans prendre les commissions du nouveau mois
  W = monde(); W.facture(10000, 175, T('2027-01-20', '17:00')); await W.run(T('2027-01-21', '09:00')); W.facture(4000, 80, T('2027-02-01', '08:00'));
  v = await W.run(T('2027-02-01', '09:00')); ok(v.urssaf.virement && v.urssaf.virement.montant === 3000 && v.urssaf.virement.libelle === 'URSSAF 01/2027' && W.solde === 1200, 'fin janvier manquée : rattrapée le 1er février (30 €, libellé de janvier), la commission de février reste en réserve', [v.urssaf, W.solde]);
  v = await W.run(T('2027-02-28', '09:00')); ok(v.urssaf.virement.montant === 1200 && v.urssaf.virement.libelle === 'URSSAF 02/2027' && W.solde === 0, 'le 28 février : réserve de février virée');
  // fonds pas encore disponibles, virement refusé par la banque, compte automatique, interrupteur éteint
  W = monde(); W.facture(10000, 175, T('2026-11-17', '17:00'), { attente: true }); v = await W.run(T('2026-11-30', '09:00')); ok(!v.partNette.virement && !v.urssaf.virement && v.enAttente === 1, 'fonds pas encore disponibles chez Stripe : rien, on attend', v);
  W = monde(); W.facture(10000, 175, T('2026-11-17', '17:00')); await W.run(T('2026-11-18', '09:00')); W.P[0].status = 'failed'; W.solde += 6825; v = await W.run(T('2026-11-19', '09:00')); ok(v.partNette.virement && v.partNette.virement.montant === 6825 && W.solde === 3000, 'virement refusé par votre banque : refait au passage suivant, une seule fois');
  W = monde(); W.facture(10000, 175, T('2026-11-17', '17:00')); v = await W.run(T('2026-11-30', '09:00'), false); ok(v.mode === 'simulation' && v.partNette.montant === 6825 && v.urssaf.montant === 3000 && !W.P.length && W.solde === 9825, 'interrupteur éteint : montants annoncés, rien viré', v);
  W = monde('daily'); W.facture(10000, 175, T('2026-11-17', '17:00')); v = await W.run(T('2026-11-30', '09:00')); ok(v.ok === false && /manuel/.test(v.error) && !W.P.length, 'compte en virements automatiques : refus, rien viré', v);
  W = monde(); W.facture(10000, 175, T('2026-11-17', '17:00'), { charge: { amount_refunded: 10000 } }); W.solde = 0; v = await W.run(T('2026-11-30', '09:00')); ok(!W.P.length && v.ecartes.length === 1 && v.urssaf.montant === 0, 'commission remboursée à l\'association : pas de réserve dessus, signalée', v);
  W = monde(); W.facture(10000, 175, T('2026-11-17', '17:00')); W.solde = 2000; v = await W.run(T('2026-11-18', '09:00')); ok(!W.P.length && v.partNette.montant === 0, 'solde inférieur à la réserve : rien ne part, la réserve n\'est jamais entamée', v.partNette);
  v = await W.run(T('2026-11-30', '09:00')); ok(!W.P.length && /insuffisant/.test(v.urssaf.attente), '… et le virement URSSAF attend que le solde suffise', v.urssaf);
  W = monde(); W.solde = 12345; v = await W.run(T('2026-11-18', '09:00')); ok(v.partNette.virement.montant === 12345 && W.solde === 0 && !v.urssaf.virement, 'aucune commission, seulement de l\'autre argent : viré en entier, comme le faisait Stripe');
  W = monde(); W.solde = 60; v = await W.run(T('2026-11-18', '09:00')); ok(!W.P.length, 'moins de 1 € disponible : pas de virement');
  // ── depuis le 1er déc 2026 : commissions par simple paiement (sans facture Stripe), mêlées aux anciennes factures
  W = monde(); W.facture(10000, 175, T('2026-11-28', '17:00')); W.paiement(20000, 300, T('2026-12-02', '17:00'));
  v = await W.run(T('2026-12-04', '09:00')); ok(v.partNette.virement.montant === 9825 + 19700 - 3000 - 6000 && W.solde === 9000, 'paiement simple + ancienne facture : réserve de 30 % gardée sur les deux, le reste viré', [v.partNette, W.solde]);
  v = await W.run(T('2026-12-31', '09:00')); ok(v.urssaf.virement && v.urssaf.virement.montant === 9000 && v.urssaf.encaisse === 30000 && W.solde === 0, 'le 31 décembre : réserve URSSAF des deux virée', v.urssaf);
  W = monde(); W.paiement(10000, 175, T('2026-12-02', '17:00'), { statut: 'requires_payment_method' }); v = await W.run(T('2026-12-03', '09:00')); ok(!v.partNette.virement && v.urssaf.enReserve === 0, 'paiement refusé : jamais compté', v);
  W = monde(); W.paiement(10000, 175, T('2026-12-02', '17:00'), { charge: { amount_refunded: 10000 } }); W.solde = 0; v = await W.run(T('2026-12-31', '09:00')); ok(!W.P.length && v.ecartes.length === 1 && /pi_/.test(v.ecartes[0].facture), 'paiement remboursé : écarté, signalé', v.ecartes);
  console.log(pass + ' ok, ' + fail + ' échec');
})().catch(e => console.error('ERREUR', e));
