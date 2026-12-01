// FACTURES ABBY DE LA COMMISSION — règles du 1er déc 2026 (Yarone : « la facture doit être irréprochable »).
// Abby et Stripe SIMULÉS : aucun appel réel, aucune facture créée, aucun remboursement, rien d'envoyé.
// Une seule facture par prestation (Abby, jamais de facture Stripe) ; un mois civil au plus ; en-tête « prestation technique, aucun fonds détenu » ;
// deux lignes avec taux et base ; carte bancaire seule ; « payée » seulement si débits = total ; jamais de remise : avoir + remboursement.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), A = require(path.join(ROOT, 'abby.js'));
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  ECHEC', m, c ? '' : JSON.stringify(x === undefined ? null : x).slice(0, 600)); }; const T = t => console.log('\n— ' + t);
const ts = (j, h = 13) => Math.floor(Date.parse(j + 'T' + String(h).padStart(2, '0') + ':00:00+01:00') / 1000);
const H = (j, h) => Date.parse(j + 'T' + h + ':00+01:00');
const gen = a => ({ [Symbol.asyncIterator]: async function* () { for (const x of a) yield x; } });
// faux compte Stripe du prestataire
function fauxStripe({ paiements = [], factures = [] } = {}) {
  const S = { maj: [], remboursements: [], paiements, factures };
  S.paymentIntents = { list: () => gen(paiements), retrieve: async id => paiements.find(x => x.id === id), update: async (id, o) => { S.maj.push([id, o]); const p = paiements.find(x => x.id === id); p.metadata = { ...p.metadata, ...o.metadata }; return p; } };
  S.invoices = { list: () => gen(factures), update: async (id, o) => { S.maj.push([id, o]); const f = factures.find(x => x.id === id); f.metadata = { ...f.metadata, ...o.metadata }; return f; } };
  S.refunds = { create: async (p, o) => { const r = { id: 're_' + (S.remboursements.length + 1), status: 'succeeded', created: ts('2026-12-02'), ...p, cle: o.idempotencyKey }; S.remboursements.push(r); return r; }, retrieve: async id => S.remboursements.find(r => r.id === id) };
  return S;
}
// prélèvement simple, avec ses parts et ses bases (posées par commission.js)
const paiement = (id, jour, { dons = 0, cagnottes = 0, baseDons = 0, cagBrut = 0, cagNet = 0, cag88 = 0, deduit = 0 } = {}) => ({ id, object: 'payment_intent', status: 'succeeded', amount: dons + cagnottes - deduit, amount_received: dons + cagnottes - deduit, created: ts(jour), latest_charge: { created: ts(jour) },
  metadata: { commission: '1', dons: String(dons), cagnottes: String(cagnottes), deduit: String(deduit), base_dons: String(baseDons), cag_brut: String(cagBrut), cag_net: String(cagNet), cag_88: String(cag88) } });
// faux Abby
function fauxAbby(opts = {}) { const appels = [], factures = {}; let n = 0;
  factures[A.ANCIENNE.id] = { id: A.ANCIENNE.id, number: A.ANCIENNE.numero, state: 'paid', lines: [{ unitPrice: 6819, quantity: 1 }], discount: { amount: 60 }, isCanceled: !!opts.avoir, assets: opts.avoir ? [{ id: 'av1', number: 'AV-2026-0004' }] : [] };
  const f = async (url, o) => { const u = url.replace('https://api.abby.fr', ''), corps = o.body ? JSON.parse(o.body) : null; appels.push([o.method, u, corps]);
    const rep = (st, j) => ({ ok: st < 400, status: st, text: async () => (j == null ? '' : JSON.stringify(j)) });
    if (o.method === 'GET' && u.startsWith('/organizations')) return rep(200, { data: [{ id: 'org-asso', name: 'EMOUNATEHA' }] });
    let m;
    if (o.method === 'POST' && (m = u.match(/^\/v2\/billing\/invoice\/(.+)$/))) { const id = 'inv-' + ++n; factures[id] = { id, customer: m[1], state: 'draft', lines: [] }; return rep(201, { id, state: 'draft' }); }
    if ((m = u.match(/^\/v2\/billing\/invoice\/([^/]+)$/)) && o.method === 'GET') { const x = factures[m[1]]; const tot = x.lines.reduce((t, l) => t + l.unitPrice * l.quantity, 0) - ((x.discount && x.discount.amount) || 0) + (opts.ecart || 0); return rep(200, { ...x, finalizable: true, total: { amountWithTaxAfterDiscount: tot } }); }
    if ((m = u.match(/^\/v2\/billing\/([^/]+)\/lines$/))) { factures[m[1]].lines = corps.lines; factures[m[1]].discount = corps.discount || null; return rep(200, {}); }
    if ((m = u.match(/^\/v2\/billing\/([^/]+)\/finalize$/))) { factures[m[1]].state = 'finalized'; factures[m[1]].number = 'FAC-2026-00' + (30 + n); return rep(200, { state: 'finalized', number: factures[m[1]].number }); }
    if ((m = u.match(/^\/v2\/accounting-billing\/invoice\/([^/]+)\/reconciliate$/))) { factures[m[1]].state = 'paid'; factures[m[1]].paiements = corps.payments; return rep(200, null); }
    if ((m = u.match(/^\/v2\/billing\/([^/]+)\/send-by-email$/))) { factures[m[1]].envoi = corps; return rep(204, null); }
    if (/general-informations|timeline/.test(u)) { const id = u.split('/')[4]; factures[id][u.endsWith('timeline') ? 'timeline' : 'infos'] = corps; return rep(200, {}); }
    return rep(404, { message: 'route inconnue ' + u }); };
  return { f, appels, factures };
}
const CLE = 'cle-essai', P = { du: '2026-12-07', au: '2026-12-13' }, APRES = H('2026-12-14', '10:00');
(async () => {
  T('Règle 2 : périodes d\'un même mois civil, émission après la fin de la période et au plus tard le dernier jour du mois');
  const per = ms => A.periodes(ms).map(p => p.du + '>' + p.au).join(' ');
  ok(per(H('2026-12-08', '10:00')) === '2026-12-01>2026-12-06', 'le 8/12 : semaine du 30/11 coupée → seule la partie de décembre (1er au 6) ; novembre est régularisé à part', per(H('2026-12-08', '10:00')));
  ok(per(H('2026-12-31', '15:00')) === '2026-12-01>2026-12-06 2026-12-07>2026-12-13 2026-12-14>2026-12-20 2026-12-21>2026-12-27', 'le 31/12 à 15 h : la période du 28 au 31 n\'est pas encore facturée', per(H('2026-12-31', '15:00')));
  ok(per(H('2026-12-31', '21:00')).endsWith('2026-12-28>2026-12-31'), 'le 31/12 à 21 h : période du 28 au 31 facturée le soir même (dernier jour du mois)', per(H('2026-12-31', '21:00')));
  ok(per(H('2027-01-04', '10:00')).endsWith('2026-12-28>2026-12-31 2027-01-01>2027-01-03'), 'le 4/01 : semaine du 28/12 coupée en deux factures (décembre / janvier)', per(H('2027-01-04', '10:00')));
  ok(A.periodes(H('2027-03-05', '10:00')).every(p => p.du.slice(0, 7) === p.au.slice(0, 7)), 'aucune période ne chevauche deux mois');

  T('Règles 3, 4, 5 : textes de la facture');
  const L = [{ id: 'pi_A', payeLe: '2026-12-08', montant: 1688, dons: 1338, cagnottes: 350, deduit: 0, baseDons: 19114, cagBrut: 7000, cagNet: 6870, cag88: 6160 }, { id: 'pi_B', payeLe: '2026-12-10', montant: 2450, dons: 2450, cagnottes: 0, deduit: 0, baseDons: 35000 }];
  const c = A.contenu(P, L);
  ok(c.controle && c.total === 4138 && c.lignes.length === 2 && !c.remise, 'deux lignes, total = débits (41,38 €), aucune remise', c);
  ok(/^Prestation technique pour la collecte de dons en ligne : mise à disposition et maintenance du site de dons, intégration du module de paiement Stripe \(paiements encaissés directement par l'association sur son propre compte Stripe, le prestataire ne détenant aucun fonds\), génération automatisée des reçus fiscaux émis par l'association sous sa responsabilité\. Période du 07\/12\/2026 au 13\/12\/2026, conformément au contrat de prestation conclu avec l'association\.$/.test(c.enTete), 'en-tête exact (règle 3)', c.enTete);
  ok(!/traitement des paiements|émission des reçus fiscaux/.test(c.enTete + c.pied + JSON.stringify(c.lignes)), 'jamais « traitement des paiements » ni « émission des reçus fiscaux »');
  ok(/7 % × 541,14 € de base nette/.test(c.lignes[0].description) && /frais Stripe, remboursements et litiges/.test(c.lignes[0].description) && c.lignes[0].montant === 3788, 'ligne 1 : taux et base (7 % × 541,14 €)', c.lignes[0]);
  ok(/annexe « Frais de collecte des cagnottes » du contrat/.test(c.lignes[1].description) && /88 %/.test(c.lignes[1].description) && /Dons reçus : 70,00 €/.test(c.lignes[1].description) && /pour les personnes aidées \(88 %\) : 61,60 €/.test(c.lignes[1].description) && /frais Stripe : 1,30 €/.test(c.lignes[1].description) && /reste à partager : 7,10 €/.test(c.lignes[1].description) && /une moitié pour l'association, une moitié pour le prestataire/.test(c.lignes[1].description) && !/solde/.test(c.lignes[1].description), 'ligne 2 : partage des cagnottes dit en clair (dons reçus, 88 % personne aidée, frais Stripe, reste partagé en deux), sans « 50 % du solde »', c.lignes[1].description);
  ok(c.pied === 'Facture réglée par carte bancaire, débits des 08/12/2026, 10/12/2026. Identifiants des paiements Stripe : pi_A, pi_B. Références de paiement ne valant pas facture.', 'pied : carte, dates des débits, identifiants Stripe, « ne valant pas facture »', c.pied);
  ok(c.abby.every(l => l.vatCode === 'FR_00HT' && l.type === 'service_delivery' && l.quantity === 1 && l.unitPrice > 0), 'lignes HT (franchise de TVA), prestation de service');
  process.env.ABBY_CARTE = 'Revolut'; ok(/^Facture réglée par carte bancaire \(Revolut\), débits/.test(A.contenu(P, L).pied), 'banque de la carte écrite si ABBY_CARTE est renseigné'); delete process.env.ABBY_CARTE;
  { const x = A.contenu(P, [{ ...L[0], deduit: 60, montant: 1628 }]); ok(!x.controle && /déduction : interdit/.test(x.raisons.join()), 'prélèvement avec une déduction : facture BLOQUÉE (règle 6 : avoir, jamais remise)', x.raisons); }
  { const x = A.contenu(P, [{ ...L[1], baseDons: null }]); ok(!x.controle && /base nette/.test(x.raisons.join()), 'base absente : facture bloquée (chaque ligne doit montrer sa base)', x.raisons); }
  { const x = A.contenu({ du: '2026-11-30', au: '2026-12-06' }, L); ok(!x.controle && /chevauche deux mois/.test(x.raisons.join()), 'période à cheval sur deux mois : bloquée', x.raisons); }

  T('Facture de la semaine : brouillon (défaut), puis envoi');
  let S = fauxStripe({ paiements: [paiement('pi_A', '2026-12-08', { dons: 1338, cagnottes: 350, baseDons: 19114, cagBrut: 7000, cagNet: 6870, cag88: 6160 }), paiement('pi_B', '2026-12-10', { dons: 2450, baseDons: 35000 }), paiement('pi_avant', '2026-12-05', { dons: 500, baseDons: 7143 }), { ...paiement('pi_refuse', '2026-12-09', { dons: 900, baseDons: 12857 }), status: 'requires_payment_method' }] }), Ab = fauxAbby();
  let r = await A.facturer({ stripe2: S, clientStripe: 'cus', periode: P, mode: 'brouillon', cle: CLE, emailAsso: 'asso@exemple.org', f: Ab.f, maintenant: APRES });
  const fa = Ab.factures['inv-1'];
  ok(r.ok && r.etat === 'brouillon' && fa.state === 'draft' && fa.lines.length === 2 && fa.discount.amount === 0 && fa.lines.reduce((t, l) => t + l.unitPrice, 0) === 4138, 'brouillon : 2 lignes, remise 0, 41,38 € (ni le paiement refusé, ni celui de la semaine d\'avant)', r);
  ok(fa.infos.paymentMethods.join() === 'credit_card' && fa.infos.vatMention === 'not_subject' && fa.infos.latePenalty.value === 'three_time_legal_rate' && fa.infos.lumpSumCompensation.value === 'forty_euros' && fa.infos.discountAdvancePayment.value === 'none', 'mentions : carte bancaire seule, art. 293 B, pénalités ×3, 40 €, pas d\'escompte');
  ok(fa.timeline.deliveryDate === Math.floor(Date.parse('2026-12-13T12:00:00Z') / 1000) && fa.timeline.emittedAt === Math.floor(APRES / 1000) && fa.timeline.paymentDelay === 'at_reception', 'date de livraison = fin de période, émise le jour du passage, payable à réception');
  ok(!Ab.appels.some(([, u]) => /finalize|send-by-email|reconciliate/.test(u)), 'brouillon : ni finalisée, ni payée, ni envoyée');
  ok(S.maj.filter(([, o]) => o.metadata.abby === 'inv-1').map(([id]) => id).sort().join() === 'pi_A,pi_B', 'les deux paiements de la semaine sont marqués « dans la facture inv-1 »');
  r = await A.facturer({ stripe2: S, clientStripe: 'cus', periode: P, mode: 'brouillon', cle: CLE, f: Ab.f, maintenant: APRES }); ok(!r.fait && /déjà préparée/.test(r.raison), '2e passage : rien de nouveau');
  r = await A.facturer({ stripe2: S, clientStripe: 'cus', periode: P, mode: 'envoi', cle: CLE, emailAsso: 'asso@exemple.org', f: Ab.f, maintenant: APRES });
  ok(r.ok && r.etat === 'envoyee' && fa.state === 'paid' && fa.paiements.reduce((t, p) => t + p.amount, 0) === 4138 && fa.paiements.every(p => p.method === 'credit_card') && Object.keys(Ab.factures).length === 2, 'envoi : même brouillon finalisé, payé par carte au centime (41,38 €)', r);
  ok(/YARONE JAMI EI/.test(fa.envoi.subject) && /293 B/.test(fa.envoi.content) && /déjà réglée par carte/.test(fa.envoi.content) && fa.envoi.emails[0] === 'asso@exemple.org', 'envoyée par Abby à l\'association : « déjà réglée, aucun paiement à faire »');
  const n0 = Ab.appels.length; r = await A.facturer({ stripe2: S, clientStripe: 'cus', periode: P, mode: 'envoi', cle: CLE, f: Ab.f, maintenant: APRES }); ok(!r.fait && Ab.appels.length === n0, '3e passage : jamais deux envois');

  T('Règle 5 : « payée » seulement si les débits = le total, au centime');
  { const S2 = fauxStripe({ paiements: [paiement('pi_A', '2026-12-08', { dons: 1338, cagnottes: 350, baseDons: 19114, cagBrut: 7000, cagNet: 6870, cag88: 6160 })] }), A2 = fauxAbby({ ecart: 1 }); let e = null;
    try { await A.facturer({ stripe2: S2, clientStripe: 'cus', periode: P, mode: 'envoi', cle: CLE, emailAsso: 'a@b.fr', f: A2.f, maintenant: APRES }); } catch (x) { e = x; }
    ok(e && /Abby calcule/.test(e.message) && !A2.appels.some(([, u]) => /finalize|reconciliate|send-by-email/.test(u)), 'Abby trouve 1 centime de plus : bloquée en brouillon, ni payée ni envoyée'); }
  { const S3 = fauxStripe({ paiements: [paiement('pi_D', '2026-12-08', { dons: 600, baseDons: 8571, deduit: 60 })] }), A3 = fauxAbby();
    const x = await A.facturer({ stripe2: S3, clientStripe: 'cus', periode: P, mode: 'envoi', cle: CLE, f: A3.f, maintenant: APRES });
    ok(x.ok === false && /bloquée/.test(x.raison) && !A3.appels.length, 'prélèvement avec déduction : facture refusée avant tout appel à Abby (alerte)', x); }

  T('Règle 2 : jamais avant la fin de la période');
  { const S4 = fauxStripe({ paiements: [paiement('pi_E', '2026-12-29', { dons: 700, baseDons: 10000 })] }), A4 = fauxAbby(), Q = { du: '2026-12-28', au: '2026-12-31' };
    let x = await A.facturer({ stripe2: S4, clientStripe: 'cus', periode: Q, mode: 'brouillon', cle: CLE, f: A4.f, maintenant: H('2026-12-31', '15:00') }); ok(!x.fait && /pas encore terminée/.test(x.raison) && !A4.appels.length, 'le 31/12 à 15 h : pas encore');
    x = await A.facturer({ stripe2: S4, clientStripe: 'cus', periode: Q, mode: 'brouillon', cle: CLE, f: A4.f, maintenant: H('2026-12-31', '21:00') }); ok(x.fait && !x.retard, 'le 31/12 à 21 h : faite, dans le mois');
    const A5 = fauxAbby(), S5 = fauxStripe({ paiements: [paiement('pi_F', '2026-12-29', { dons: 700, baseDons: 10000 })] });
    x = await A.facturer({ stripe2: S5, clientStripe: 'cus', periode: Q, mode: 'brouillon', cle: CLE, f: A5.f, maintenant: H('2027-01-02', '10:00') }); ok(x.fait && x.retard === true, 'serveur arrêté le 31 : faite le 2/01, signalée « en retard » (jamais antidatée)', x); }

  T('Régularisation de novembre : avoir sur FAC-2026-0026, nouvelle facture au montant dû, remboursement du trop-perçu');
  { // deux anciennes factures Stripe : 50,00 € et 17,59 € prélevés (dont cagnottes à 7 %) ; dû selon la règle des cagnottes : 66,00 € → 1,59 € à rendre
    const nouv = () => [{ id: 'in_1', number: 'DE669C05-0001', status: 'paid', amount_paid: 5000, payment_intent: 'pi_n1', created: ts('2026-11-16'), status_transitions: { paid_at: ts('2026-11-16') }, metadata: { commission: '1', v0: 'po_1' } },
      { id: 'in_2', number: 'DE669C05-0002', status: 'paid', amount_paid: 1759, payment_intent: 'pi_n2', created: ts('2026-11-27'), status_transitions: { paid_at: ts('2026-11-27') }, metadata: { commission: '1', v0: 'po_2', deduit: '60' } }];
    const S6 = fauxStripe({ factures: nouv(), paiements: [] });
    const asso = { payouts: { retrieve: async id => ({ id }) }, balanceTransactions: { list: () => gen([]) } };
    const C = { TAUX: 7, ligneVirement: p => p.id === 'po_1' ? { controle: true, commission: 4900, comBesoin: 400, net: 70000, netBesoin: 7600, brutBesoin: 8000, personneBesoin: 7040 } : { controle: true, commission: 1700, comBesoin: 0, net: 24286, netBesoin: 0, brutBesoin: 0, personneBesoin: 0 } };
    let A6 = fauxAbby();
    let x = await A.regulariser({ stripe: asso, stripe2: S6, clientStripe: 'cus', C, mode: 'brouillon', cle: CLE, f: A6.f, maintenant: H('2026-12-02', '10:00') });
    const nv = A6.factures['inv-1'];
    ok(x.ok && x.etat === 'apercu' && x.debite === 6759 && x.du === 6600 && x.trop === 159 && nv.state === 'draft' && !S6.remboursements.length, 'aperçu : 67,59 € prélevés, 66,00 € dus, 1,59 € à rendre — brouillon seulement, AUCUN remboursement', x);
    ok(nv.lines.length === 2 && nv.lines[0].unitPrice === 6200 && nv.lines[1].unitPrice === 400 && nv.discount.amount === 0 && /du 13\/11\/2026 au 30\/11\/2026/.test(nv.infos.headerNote), 'nouvelle facture 13 → 30/11 : dons 62,00 € + cagnottes 4,00 €, aucune remise', nv.lines);
    ok(/pi_n1, pi_n2/.test(nv.infos.footerNote) && !/DE669C05/.test(JSON.stringify(nv)) && /1,59 € à rembourser/.test(nv.infos.footerNote), 'cite les paiements pi_…, jamais les factures Stripe ; annonce le remboursement', nv.infos.footerNote);
    x = await A.regulariser({ stripe: asso, stripe2: S6, clientStripe: 'cus', C, mode: 'brouillon', cle: CLE, f: A6.f, maintenant: H('2026-12-02', '11:00') });
    ok(x.etat === 'apercu' && Object.keys(A6.factures).length === 2 && !S6.remboursements.length, 'tant que l\'avoir n\'est pas fait dans Abby : rien de plus (même brouillon, pas de remboursement)');
    A6.factures[A.ANCIENNE.id].isCanceled = true; A6.factures[A.ANCIENNE.id].assets = [{ id: 'av1', number: 'AV-2026-0004' }];
    x = await A.regulariser({ stripe: asso, stripe2: S6, clientStripe: 'cus', C, mode: 'brouillon', cle: CLE, f: A6.f, maintenant: H('2026-12-02', '12:00') });
    const rb = S6.remboursements[0];
    ok(x.ok && x.etat === 'faite' && S6.remboursements.length === 1 && rb.payment_intent === 'pi_n1' && rb.amount === 159, 'avoir fait : 1,59 € remboursés sur le paiement pi_n1, une seule fois', x);
    ok(nv.state === 'paid' && nv.paiements.reduce((t, p) => t + p.amount, 0) === 6600 && !nv.envoi, 'facture finalisée et payée au centime (débits 67,59 € − 1,59 € remboursés = 66,00 €) ; pas envoyée en mode brouillon', nv.paiements);
    ok(/remboursé sur la carte de l'association le 02\/12\/2026 \(remboursement Stripe re_1 sur le paiement pi_n1\), en complément de l'avoir AV-2026-0004 annulant la facture FAC-2026-0026/.test(nv.infos.footerNote), 'pied : remboursement, son identifiant et l\'avoir cité', nv.infos.footerNote);
    x = await A.regulariser({ stripe: asso, stripe2: S6, clientStripe: 'cus', C, mode: 'brouillon', cle: CLE, f: A6.f, maintenant: H('2026-12-05', '12:00') });
    ok(!x.fait && /déjà faite/.test(x.raison) && S6.remboursements.length === 1, 'les jours suivants : rien (jamais deux remboursements)', x);
    x = await A.regulariser({ stripe: asso, stripe2: S6, clientStripe: 'cus', C, mode: 'envoi', cle: CLE, emailAsso: 'a@b.fr', f: A6.f, maintenant: H('2026-12-06', '12:00') });
    ok(x.ok && x.etat === 'envoyee' && nv.envoi && S6.remboursements.length === 1 && nv.paiements.reduce((t, p) => t + p.amount, 0) === 6600, 'passage en mode envoi : la facture finalisée en brouillon part enfin (sans nouveau remboursement ni paiement)', x);
    const envoiAvant = JSON.stringify(nv.envoi);
    x = await A.regulariser({ stripe: asso, stripe2: S6, clientStripe: 'cus', C, mode: 'envoi', cle: CLE, emailAsso: 'a@b.fr', f: A6.f, maintenant: H('2026-12-06', '13:00') });
    ok(!x.fait && /déjà faite/.test(x.raison) && JSON.stringify(nv.envoi) === envoiAvant, 'ensuite : jamais renvoyée', x);
    // annulée sans brouillon montré : rien
    const S7 = fauxStripe({ factures: nouv() }), A7 = fauxAbby({ avoir: true });
    x = await A.regulariser({ stripe: asso, stripe2: S7, clientStripe: 'cus', C, mode: 'brouillon', cle: CLE, f: A7.f, maintenant: H('2026-12-02', '10:00') });
    ok(x.ok === false && !S7.remboursements.length, 'FAC-2026-0026 annulée sans brouillon montré à Yarone : rien n\'est fait', x);
    // réponse d'Abby emballée dans « data », ou annulation vue seulement par canceledAt / montant annulé : l'avoir est quand même reconnu
    for (const [nom, forme] of [['réponse emballée dans « data »', f => ({ data: f })], ['seulement canceledAt', f => ({ ...f, isCanceled: undefined, assets: undefined, canceledAt: 1796144591 })], ['seulement le montant annulé', f => ({ ...f, isCanceled: undefined, assets: undefined, cancelledAmountWithTax: 6759 })]]) {
      const S9b = fauxStripe({ factures: nouv() }), A9b = fauxAbby();
      await A.regulariser({ stripe: asso, stripe2: S9b, clientStripe: 'cus', C, mode: 'brouillon', cle: CLE, f: A9b.f, maintenant: H('2026-12-02', '10:00') });
      const vraie = A9b.f; A9b.factures[A.ANCIENNE.id].isCanceled = true; A9b.factures[A.ANCIENNE.id].assets = [{ id: 'av1', number: 'AV-2026-0004' }];
      const f2 = async (u, o) => { if (/\/v2\/billing\/invoice\//.test(u) && u.endsWith(A.ANCIENNE.id) && (!o || !o.method || o.method === 'GET')) { const r = await vraie(u, o), j = JSON.parse(await r.text()); return new Response(JSON.stringify(forme(j)), { status: 200, headers: { 'content-type': 'application/json' } }); } return vraie(u, o); };
      const y = await A.regulariser({ stripe: asso, stripe2: S9b, clientStripe: 'cus', C, mode: 'brouillon', cle: CLE, f: f2, maintenant: H('2026-12-02', '12:00') });
      ok(y.ok && y.etat === 'faite', 'avoir reconnu même avec ' + nom, y);
    }
    // moins prélevé que dû : rien
    const S8 = fauxStripe({ factures: nouv() }), C8 = { ...C, ligneVirement: p => ({ ...C.ligneVirement(p), commission: C.ligneVirement(p).commission + 500 }) };
    x = await A.regulariser({ stripe: asso, stripe2: S8, clientStripe: 'cus', C: C8, mode: 'brouillon', cle: CLE, f: fauxAbby().f, maintenant: H('2026-12-02', '10:00') });
    ok(x.ok === false && /moins prélevé/.test(x.raison) && !S8.remboursements.length, 'si le dû dépassait le prélevé : rien, à voir avec Yarone', x); }

  T('Annexe : relevé des prélèvements envoyé avec chaque facture (aperçu au prestataire en brouillon, puis à l\'association avec la facture)');
  { const S9 = fauxStripe({ paiements: [{ ...paiement('pi_A', '2026-12-08', { dons: 1338, cagnottes: 350, baseDons: 19114, cagBrut: 7000, cagNet: 6870, cag88: 6160 }), metadata: { ...paiement('pi_A', '2026-12-08', { dons: 1338, cagnottes: 350, baseDons: 19114, cagBrut: 7000, cagNet: 6870, cag88: 6160 }).metadata, v0: 'po_1,po_2' } }] }), A9 = fauxAbby(), envois = [];
    let panne = false; const annexe = async x => { if (panne) throw new Error('mail en panne'); envois.push({ apercu: x.apercu, numero: x.numero, virements: x.liste[0].virements.join(), total: x.c.total }); };
    await A.facturer({ stripe2: S9, clientStripe: 'cus', periode: P, mode: 'brouillon', cle: CLE, f: A9.f, maintenant: APRES, annexe });
    ok(envois.length === 1 && envois[0].apercu === true && envois[0].numero === null && envois[0].virements === 'po_1,po_2', 'brouillon : aperçu de l\'annexe au prestataire seulement (virements du prélèvement relus)', envois);
    await A.facturer({ stripe2: S9, clientStripe: 'cus', periode: P, mode: 'brouillon', cle: CLE, f: A9.f, maintenant: APRES, annexe }); ok(envois.length === 1, 'pas d\'aperçu en double');
    panne = true; let x = await A.facturer({ stripe2: S9, clientStripe: 'cus', periode: P, mode: 'envoi', cle: CLE, emailAsso: 'a@b.fr', f: A9.f, maintenant: APRES, annexe });
    ok(x.ok === false && /annexe NON envoyée/.test(x.raison) && x.numero, 'envoi : facture partie, annexe en panne → signalé (alerte), nouvel essai ensuite', x);
    panne = false; const nA = A9.appels.length; x = await A.facturer({ stripe2: S9, clientStripe: 'cus', periode: P, mode: 'envoi', cle: CLE, emailAsso: 'a@b.fr', f: A9.f, maintenant: APRES, annexe });
    ok(x.etat === 'annexe' && envois.length === 2 && envois[1].apercu === false && envois[1].numero === x.numero && A9.appels.length === nA, 'passage suivant : SEULEMENT l\'annexe part (la facture n\'est pas renvoyée)', x);
    x = await A.facturer({ stripe2: S9, clientStripe: 'cus', periode: P, mode: 'envoi', cle: CLE, emailAsso: 'a@b.fr', f: A9.f, maintenant: APRES, annexe }); ok(!x.fait && envois.length === 2, 'ensuite : plus rien (jamais deux annexes)'); }
  { const AN = require(path.join(ROOT, 'annexe-facture.js'));
    const l1 = { id: 'po_1', arrivee: ts('2026-12-07'), montantVire: 19114 + 6870, net: 19114 + 6870, netBesoin: 6870, comBesoin: 350, brutBesoin: 7000, personneBesoin: 6160, commission: 1338 + 350, detail: [{ t: ts('2026-12-04'), genre: 'Don', libelle: 'Colis de Chabbat', cagnotte: '', recu: 'R-1', brut: 20000, frais: 886, net: 19114 }, { t: ts('2026-12-05'), genre: 'Don', libelle: 'Don — Besoin : Famille X', cagnotte: 'Famille X', recu: 'R-2', brut: 7000, frais: 130, net: 6870 }] };
    const cA = A.contenu(P, [L[0]]), m = AN.construire({ numero: 'FAC-2026-0031', c: cA, prelevements: [{ id: 'pi_A', payeLe: '2026-12-08', montant: 1688, virements: [l1] }] });
    ok(m.controle && /Annexe à la facture n° FAC-2026-0031/.test(m.subject) && /pi_A/.test(m.html) && /Cagnotte « Famille X »/.test(m.html) && /R-2/.test(m.csv) && /16,88/.test(m.csv), 'annexe : prélèvement pi_…, virement, calcul, chaque don (reçu, cagnotte), CSV ; contrôle au centime OK', m.text);
    ok(/YARONE JAMI EI — YJ SOLUTION/.test(m.html) && !/logo-asso/.test(m.html) && /ne détient aucun fonds/.test(m.html), 'document du prestataire (pas le logo de l\'association), « ne détient aucun fonds »');
    const faux = AN.construire({ numero: 'X', c: cA, prelevements: [{ id: 'pi_A', payeLe: '2026-12-08', montant: 1688, virements: [{ ...l1, commission: 1700 }] }] });
    ok(!faux.controle && /ÉCHEC/.test(faux.html), 'commissions ≠ prélevé : contrôle en échec (la route n\'envoie rien)');
    const cN = A.contenu(A.NOVEMBRE, [{ id: 'pi_1', payeLe: '2026-11-16', montant: 5000, dons: 4600, cagnottes: 400, baseDons: 1, cagBrut: 1, cagNet: 1, cag88: 0 }, { id: 'pi_2', payeLe: '2026-11-27', montant: 1759, dons: 1759, cagnottes: 0, baseDons: 1 }]);
    const PN = [{ id: 'pi_1', payeLe: '2026-11-16', montant: 5000, virements: [{ ...l1, commission: 4900 }] }, { id: 'pi_2', payeLe: '2026-11-27', montant: 1759, virements: [{ ...l1, commission: 1859 }] }];
    const rN = AN.construire({ numero: 'FAC-N', c: cN, prelevements: PN, regul: true });
    { const asso = AN.construire({ numero: 'F', c: cA, prelevements: [{ id: 'pi_A', payeLe: '2026-12-08', montant: 1688, virements: [l1] }] }), moi = AN.construire({ numero: 'F', c: cA, prelevements: [{ id: 'pi_A', payeLe: '2026-12-08', montant: 1688, virements: [l1] }], prestataire: true });
      ok(!/Comment fonctionne une cagnotte/.test(asso.html) && /Comment fonctionne une cagnotte/.test(moi.html) && /moitié pour l'association/.test(moi.pdfHtml) && moi.controle && asso.controle, 'explication du partage des cagnottes : dans la copie du prestataire seulement, pas dans l\'annexe de l\'association'); }
    ok(rN.controle && /ancienne règle/.test(rN.html) && !AN.construire({ numero: 'FAC-N', c: cN, prelevements: PN }).controle, 'novembre (régularisation) : total juste au centime suffit, écart ligne à ligne expliqué ; ailleurs chaque prélèvement doit tomber juste'); }

  T('Transition : prélèvements de décembre faits par l\'ancien code (factures Stripe)');
  { const PD = { du: '2026-12-01', au: '2026-12-06' }, ancienPI = { id: 'pi_old', object: 'payment_intent', status: 'succeeded', amount: 1688, amount_received: 1688, created: ts('2026-12-01'), metadata: {} };
    const inv = { id: 'in_old', number: 'DE669C05-0009', status: 'paid', amount_paid: 1688, payment_intent: 'pi_old', created: ts('2026-12-01'), status_transitions: { paid_at: ts('2026-12-01') }, metadata: { commission: '1', v0: 'po_9' } };
    const invNov = { ...inv, id: 'in_nov', payment_intent: 'pi_nov', created: ts('2026-11-28'), status_transitions: { paid_at: ts('2026-11-28') } };
    const recalcul = async ids => (ids.join() === 'po_9' ? { dons: 1338, cagnottes: 350, baseDons: 19114, cagBrut: 7000, cagNet: 6870, cag88: 6160 } : null);
    const SD = fauxStripe({ paiements: [ancienPI, paiement('pi_new', '2026-12-04', { dons: 700, baseDons: 10000 })], factures: [inv, invNov] }), AD = fauxAbby();
    let x = await A.facturer({ stripe2: SD, clientStripe: 'cus', periode: PD, mode: 'brouillon', cle: CLE, f: AD.f, maintenant: H('2026-12-07', '10:00'), recalcul });
    const fd = AD.factures[x.id];
    ok(x.ok && x.fait && x.contenu.total === 2388 && x.contenu.justificatifs.join() === 'pi_old,pi_new' && fd.lines[0].unitPrice === 2038 && fd.lines[1].unitPrice === 350, 'ancienne facture Stripe du 1er déc reprise (pi_old) avec le nouveau paiement : 23,88 € au centime ; novembre laissé à la régularisation', x.contenu && x.contenu.justificatifs);
    ok(ancienPI.metadata.abby === x.id && !/DE669C05/.test(JSON.stringify(fd)), 'état noté sur le paiement pi_old ; jamais le numéro de la facture Stripe sur la facture Abby');
    const SE = fauxStripe({ paiements: [{ ...ancienPI, metadata: {} }], factures: [{ ...inv, amount_paid: 1600 }] });
    x = await A.facturer({ stripe2: SE, clientStripe: 'cus', periode: PD, mode: 'brouillon', cle: CLE, f: fauxAbby().f, maintenant: H('2026-12-07', '10:00'), recalcul }).catch(e => ({ ok: false, raison: e.message }));
    ok(x.ok === false && /à vérifier à la main/.test(x.raison), 'prélevé ≠ recalculé : bloqué (alerte), rien créé', x.raison); }

  T('Branchement');
  const com = fs.readFileSync(path.join(ROOT, 'commission.js'), 'utf8'), st = fs.readFileSync(path.join(ROOT, 'store.js'), 'utf8'), site = fs.readFileSync(path.join(ROOT, '..', 'server.js'), 'utf8');
  ok(/base_dons:/.test(com) && /cag_brut: S\('brutBesoin'\)/.test(com) && /cag_88: S\('personneBesoin'\)/.test(com) && /paymentIntents\.create\(/.test(com) && !/invoices\.create\(|invoiceItems\.create\(/.test(com), 'chaque prélèvement est un simple paiement qui enregistre parts ET bases (aucune facture Stripe)');
  ok(/const deduit = 0;/.test(com) && !/await tropPercu\(/.test(com), 'plus aucune déduction sur un prélèvement');
  ok(/require\('\.\/annexe-facture'\), m = AN\.construire/.test(com) && /ABBY\.facturer\(\{ stripe2, clientStripe: CLIENT, periode, emailAsso, annexe, recalcul \}\)/.test(com) && /\[emailAsso, moi\]/.test(com) && /construire\(\{ numero, c, prelevements: P, regul \}\)/.test(com) && /prestataire: true \}\)/.test(com) && /asso \? pj : pjMoi/.test(com), 'route : annexe envoyée à l\'association avec copie au prestataire');
  ok(/ABBY\.regulariser\(/.test(com) && /ABBY\.periodes\(Date\.now\(\)\)/.test(com) && /Facture Abby bloquée/.test(com), 'route : régularisation de novembre, périodes coupées au mois, alerte si bloquée');
  ok(/admin\\\/abby\\\/facturer/.test(st) && !/save\(d\)/.test(com.slice(com.indexOf("'/api/admin/abby/facturer'"), com.indexOf("'/api/admin/commission/envoyer'"))), 'la facturation Abby ne bloque ni n\'écrit la base des dons');
  ok(/await factureAbby\(\);/.test(site) && /parisHour\(\) \+ ' r3'/.test(site), 'serveur du site : un passage par heure à partir de 10 h');
  console.log('\n' + pass + ' ok, ' + fail + ' échec'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  ECHEC erreur du test', e.stack); process.exit(1); });
