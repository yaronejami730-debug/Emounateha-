// FACTURES ABBY DE LA COMMISSION (Yarone, 30 nov 2026) — Abby et Stripe SIMULÉS : aucun appel réel, aucune facture créée, rien d'envoyé.
// Une facture par semaine, jamais deux ; deux lignes (dons 7 % HT, cagnottes selon les CGV, sans pourcentage) ; total au centime = prélevé ;
// brouillon par défaut (rien n'est envoyé) ; envoi seulement en mode « envoi ».
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), A = require(path.join(ROOT, 'abby.js'));
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  ECHEC', m, c ? '' : JSON.stringify(x === undefined ? null : x).slice(0, 500)); }; const T = t => console.log('\n— ' + t);
const ts = (j, h = 13) => Math.floor(Date.parse(j + 'T' + String(h).padStart(2, '0') + ':00:00+01:00') / 1000);
// faux compte Stripe du prestataire : factures internes de commission
function fauxStripe(factures, paiements = []) { return { maj: [], paymentIntents: { list: () => ({ [Symbol.asyncIterator]: async function* () { for (const p of paiements) yield p; } }), update: async function (id, o) { this._s.maj.push([id, o]); const p = paiements.find(x => x.id === id); p.metadata = { ...(p.metadata || {}), ...o.metadata }; return p; } }, invoices: { list: () => ({ [Symbol.asyncIterator]: async function* () { for (const f of factures) yield f; } }), update: async function (id, o) { this._s.maj.push([id, o]); const f = factures.find(x => x.id === id); f.metadata = { ...(f.metadata || {}), ...o.metadata }; return f; } }, init() { this.invoices._s = this; this.paymentIntents._s = this; return this; } }.init(); }
// simple paiement par carte (depuis le 1er déc 2026 : plus de facture Stripe)
const paiement = (id, jour, montant, meta) => ({ id, object: 'payment_intent', status: 'succeeded', amount: montant, amount_received: montant, created: ts(jour), latest_charge: { created: ts(jour) }, metadata: { commission: '1', ...(meta || {}) } });
const facture = (id, numero, jour, montant, meta, lignes) => ({ id, number: numero, status: 'paid', amount_paid: montant, status_transitions: { paid_at: ts(jour) }, metadata: meta || {}, lines: { data: lignes || [] } });
// faux Abby : garde les appels, calcule le total des lignes
function fauxAbby(opts = {}) { const appels = [], factures = {}; let n = 0;
  const f = async (url, o) => { const u = url.replace('https://api.abby.fr', ''), corps = o.body ? JSON.parse(o.body) : null; appels.push([o.method, u, corps]);
    const rep = (st, j) => ({ ok: st < 400, status: st, text: async () => (j == null ? '' : JSON.stringify(j)) });
    if (o.method === 'GET' && u.startsWith('/organizations')) return rep(200, { data: [{ id: 'org-asso', name: 'EMOUNATEHA' }] });
    let m;
    if (o.method === 'POST' && (m = u.match(/^\/v2\/billing\/invoice\/(.+)$/))) { const id = 'inv-' + ++n; factures[id] = { id, customer: m[1], state: 'draft', lines: [] }; return rep(201, { id, state: 'draft' }); }
    if ((m = u.match(/^\/v2\/billing\/invoice\/([^/]+)$/)) && o.method === 'GET') { const x = factures[m[1]]; const tot = x.lines.reduce((t, l) => t + l.unitPrice * l.quantity, 0) - ((x.discount && x.discount.amount) || 0) + (opts.ecart || 0); const neg = x.lines.some(l => l.unitPrice < 0); return rep(200, { ...x, finalizable: !neg, finalizeRequirements: neg ? [{ name: 'HasValidLineDiscountAmount', message: 'Le montant de la remise ne peut pas être supérieur au montant HT avant remise.' }] : [], total: { amountWithTaxAfterDiscount: tot, remainingAmountWithTax: x.state === 'paid' ? 0 : tot } }); }
    if ((m = u.match(/^\/v2\/billing\/([^/]+)\/lines$/))) { factures[m[1]].lines = corps.lines; factures[m[1]].discount = corps.discount || null; return rep(200, {}); }
    if ((m = u.match(/^\/v2\/billing\/([^/]+)\/finalize$/))) { if (factures[m[1]].lines.some(l => l.unitPrice < 0)) return rep(400, { message: 'HasValidLineDiscountAmount' }); factures[m[1]].state = 'finalized'; factures[m[1]].number = 'F-2026-0' + n; return rep(200, { state: 'finalized', number: factures[m[1]].number }); }
    if ((m = u.match(/^\/v2\/accounting-billing\/invoice\/([^/]+)\/reconciliate$/))) { factures[m[1]].state = 'paid'; factures[m[1]].paiements = corps.payments; return rep(200, null); }
    if ((m = u.match(/^\/v2\/billing\/([^/]+)\/send-by-email$/))) { factures[m[1]].envoi = corps; return rep(204, null); }
    if (/general-informations|timeline/.test(u)) { const id = u.split('/')[4]; factures[id][u.endsWith('timeline') ? 'timeline' : 'infos'] = corps; return rep(200, {}); }
    return rep(404, { message: 'route inconnue ' + u }); };
  return { f, appels, factures };
}
const P = { du: '2026-11-30', au: '2026-12-06' }, CLE = 'cle-essai';
(async () => {
  T('Partage dons / cagnottes de chaque prélèvement (virements mélangés)');
  ok(JSON.stringify(A.partager(facture('a', 'X1', '2026-12-01', 20540, { dons: '10290', cagnottes: '10250', deduit: '0' }))) === JSON.stringify({ dons: 10290, cagnottes: 10250, deduit: 0 }), 'facture récente : parts lues dans ses métadonnées (102,90 € dons + 102,50 € cagnottes)');
  const ancienne = facture('b', 'X2', '2026-11-20', 20340, {}, [{ amount: 20540, description: 'Virement arrivé le 20/11/2026 — dons 1 470,00 € × 7 % + cagnottes 102,50 € (moitié de ce qui reste après 88 % à la personne et frais Stripe)' }, { amount: -200, description: 'Remboursement du trop-perçu : dons des cagnottes facturés à 7 % jusqu\'au 26/11/2026' }]);
  const pa = A.partager(ancienne); ok(pa.dons === 10290 && pa.cagnottes === 10250 && pa.deduit === 200, 'facture ancienne : parts relues dans le texte de ses lignes, trop-perçu à part', pa);
  ok(JSON.stringify(A.partager(facture('c', 'X3', '2026-11-14', 688, {}, [{ amount: 688, description: 'Virement arrivé le 14/11/2026 — net des dons 98,25 € × 7 %' }]))) === JSON.stringify({ dons: 688, cagnottes: 0, deduit: 0 }), 'sans cagnotte : tout en « dons »');
  let e = null; try { A.partager(facture('d', 'X4', '2026-12-01', 999, {}, [{ amount: 500, description: 'net des dons 10,00 € × 7 %' }])); } catch (x) { e = x; } ok(e && /ne retombe pas/.test(e.message), 'parts qui ne retombent pas sur le montant payé : refusé (jamais d\'approximation)');

  T('Contenu de la facture : libellé légal, deux lignes, total au centime');
  const L = [{ id: 'a', numero: 'X1', payeLe: '2026-12-01', montant: 20540, dons: 10290, cagnottes: 10250, deduit: 0 }, { id: 'e', numero: 'X5', payeLe: '2026-12-03', montant: 900, dons: 1100, cagnottes: 0, deduit: 200 }];
  const c = A.contenu(P, L);
  ok(c.lignes.length === 2 && c.remise && c.remise.mode === 'AMOUNT' && c.remise.amount === 200 && c.lignes.every(l => l.unitPrice > 0) && c.total === 21440 && c.controle, '2 lignes (dons, cagnottes) + remise globale de 2,00 € (jamais de ligne négative, refusée par Abby), total 214,40 € = somme des prélèvements', c);
  ok(/Prestation de services techniques de collecte de dons en ligne/.test(c.lignes[0].designation) && /7 % HT/.test(c.lignes[0].description) && /du 30\/11\/2026 au 06\/12\/2026/.test(c.lignes[0].description), 'ligne « dons » : prestation désignée précisément, 7 % HT, période');
  ok(/cagnottes « Besoins »/.test(c.lignes[1].designation) && !/%/.test(c.lignes[1].designation + c.lignes[1].description) && /conditions générales/.test(c.lignes[1].description), 'ligne « cagnottes » : aucun pourcentage, renvoi aux conditions générales');
  ok(c.lignes.every(l => l.vatCode === 'FR_00HT' && l.type === 'service_delivery' && l.quantity === 1), 'sans TVA (HT), prestation de service');
  ok(A.contenu(P, [L[0]]).lignes.length === 2 && A.contenu(P, [{ ...L[0], dons: 20540, cagnottes: 0 }]).lignes.length === 1, 'pas de ligne vide (semaine sans cagnotte : une seule ligne)');

  T('Brouillon (défaut) : préparée dans Abby, rien d\'envoyé, jamais deux fois');
  let S = fauxStripe([facture('a', 'X1', '2026-12-01', 20540, { dons: '10290', cagnottes: '10250', deduit: '0' }), facture('z', 'X9', '2026-11-28', 5000, { dons: '5000', cagnottes: '0', deduit: '0' })]), Ab = fauxAbby();
  let r = await A.facturer({ stripe2: S, clientStripe: 'cus', periode: P, mode: 'brouillon', cle: CLE, emailAsso: 'asso@exemple.org', f: Ab.f });
  const fa = Ab.factures['inv-1'];
  ok(r.ok && r.fait && r.etat === 'brouillon' && fa && fa.customer === 'org-asso' && fa.lines.length === 2 && fa.state === 'draft', 'facture créée en brouillon pour l\'association (EMOUNATEHA), 2 lignes', r);
  ok(!Ab.appels.some(([, u]) => /finalize|send-by-email|reconciliate/.test(u)), 'brouillon : ni finalisée, ni envoyée, ni marquée payée');
  ok(fa.infos && fa.infos.vatMention === 'not_subject' && /collecte de dons en ligne/.test(fa.infos.headerNote) && fa.infos.lumpSumCompensation.value === 'forty_euros' && fa.infos.latePenalty, 'mentions : « TVA non applicable, art. 293 B du CGI » (réglage not_subject d\'Abby), pénalités de retard, indemnité de 40 €, désignation précise');
  ok(S.maj.length === 1 && S.maj[0][0] === 'a' && S.maj[0][1].metadata.abby === 'inv-1', 'seul le prélèvement de la semaine est marqué « facturé » (celui de la semaine d\'avant n\'est pas pris)', S.maj);
  r = await A.facturer({ stripe2: S, clientStripe: 'cus', periode: P, mode: 'brouillon', cle: CLE, emailAsso: 'asso@exemple.org', f: Ab.f });
  ok(!r.fait && /déjà préparée/.test(r.raison) && Object.keys(Ab.factures).length === 1, '2e passage : aucune nouvelle facture', r);

  T('Envoi (après accord) : finalisée, marquée payée par carte, envoyée par Abby, une seule fois');
  r = await A.facturer({ stripe2: S, clientStripe: 'cus', periode: P, mode: 'envoi', cle: CLE, emailAsso: 'asso@exemple.org', f: Ab.f });
  ok(r.ok && r.etat === 'envoyee' && fa.state === 'paid' && fa.number && Object.keys(Ab.factures).length === 1, 'le brouillon existant est finalisé (numéro ' + fa.number + '), pas de nouvelle facture', r);
  ok(fa.paiements && fa.paiements.reduce((t, p) => t + p.amount, 0) === 20540 && fa.paiements.every(p => p.method === 'credit_card'), 'marquée payée par carte, au centime (205,40 €)', fa.paiements);
  ok(fa.envoi && fa.envoi.emails[0] === 'asso@exemple.org' && /déjà réglée par carte/.test(fa.envoi.content) && /205,40/.test(fa.envoi.content), 'envoyée par Abby à l\'association, « déjà réglée, aucun paiement à faire »');
  const avant = Ab.appels.length; r = await A.facturer({ stripe2: S, clientStripe: 'cus', periode: P, mode: 'envoi', cle: CLE, emailAsso: 'asso@exemple.org', f: Ab.f });
  ok(!r.fait && /déjà envoyée/.test(r.raison) && Ab.appels.length === avant, '3e passage : rien (jamais deux envois)');

  T('Cas réel du 30/11/2026 : brouillon fait avec une ligne négative → remis à jour (remise globale), puis finalisé et envoyé');
  { const Sx = fauxStripe([facture('a', 'X1', '2026-11-27', 118, { dons: '118', cagnottes: '60', deduit: '60' })]), Ax = fauxAbby();
    const r0 = await Ax.f('https://api.abby.fr/v2/billing/invoice/org-asso', { method: 'POST' }); const idx = JSON.parse(await r0.text()).id;
    Ax.factures[idx].lines = [{ unitPrice: 118, quantity: 1 }, { unitPrice: 60, quantity: 1 }, { unitPrice: -60, quantity: 1 }];
    Sx.invoices.update('a', { metadata: { abby: idx, abby_etat: 'brouillon' } }); Sx.maj.length = 0;
    const rx = await A.facturer({ stripe2: Sx, clientStripe: 'cus', periode: { du: '2026-11-13', au: '2026-11-29' }, mode: 'envoi', cle: CLE, emailAsso: 'asso@exemple.org', f: Ax.f });
    const fx = Ax.factures[idx];
    ok(rx.ok && rx.etat === 'envoyee' && fx.lines.every(l => l.unitPrice > 0) && fx.discount && fx.discount.amount === 60 && fx.state === 'paid' && fx.envoi && Object.keys(Ax.factures).length === 1, 'même brouillon remis à jour (plus de ligne négative, remise de 0,60 €), finalisé, payé, envoyé ; aucune autre facture', rx);
    ok(fx.paiements && fx.paiements.reduce((t, p) => t + p.amount, 0) === 118, 'payée au centime : 1,18 € (montant réellement prélevé)', fx.paiements); }

  T('Depuis le 1er déc 2026 : simples paiements Stripe (aucune facture Stripe) — la facture Abby est la seule facture et porte leurs identifiants');
  { const Sp = fauxStripe([facture('a', 'X1', '2026-11-30', 688, { dons: '688', cagnottes: '0', deduit: '0' })], [paiement('pi_3Abc', '2026-12-02', 1050, { dons: '700', cagnottes: '350', deduit: '0' }), paiement('pi_hors', '2026-12-09', 500, { dons: '500', cagnottes: '0', deduit: '0' }), { ...paiement('pi_refuse', '2026-12-03', 900, { dons: '900', cagnottes: '0', deduit: '0' }), status: 'requires_payment_method', amount_received: 0 }, { ...paiement('pi_autre', '2026-12-03', 4200, {}), metadata: {} }]), Ap = fauxAbby();
    const L2 = await A.payees(Sp, 'cus', P.du, P.au);
    ok(L2.length === 2 && L2.some(x => x.id === 'pi_3Abc' && x.paiement && x.montant === 1050 && x.dons === 700 && x.cagnottes === 350) && L2.some(x => x.id === 'a'), 'semaine de transition : l\'ancienne facture Stripe ET le paiement de la semaine ; ni le paiement refusé, ni celui d\'une autre semaine, ni un paiement étranger à la commission', L2);
    const rp = await A.facturer({ stripe2: Sp, clientStripe: 'cus', periode: P, mode: 'envoi', cle: CLE, emailAsso: 'asso@exemple.org', f: Ap.f });
    const fp = Ap.factures['inv-1'];
    ok(rp.ok && rp.etat === 'envoyee' && fp && fp.state === 'paid' && fp.paiements.reduce((t, x) => t + x.amount, 0) === 688 + 1050, 'UNE facture Abby pour la semaine, payée au centime (17,38 €), envoyée à l\'association', rp);
    ok(/Identifiants des paiements Stripe : X1, pi_3Abc\./.test(fp.infos.footerNote), 'la facture porte l\'identifiant de chaque paiement Stripe (pi_…)', fp.infos.footerNote);
    ok(Sp.maj.some(([id, o]) => id === 'pi_3Abc' && o.metadata.abby === 'inv-1' && o.metadata.abby_etat === 'envoyee') && Sp.maj.some(([id]) => id === 'a'), 'chaque paiement est marqué « facturé dans Abby » (jamais deux factures)', Sp.maj);
    let ep = null; try { A.partager({ id: 'pi_x', number: 'pi_x', metadata: { dons: '100', cagnottes: '0', deduit: '0' }, amount_paid: 999 }); } catch (x) { ep = x; } ok(ep && /incohérent/.test(ep.message), 'paiement dont les parts ne retombent pas sur le montant : refusé (jamais d\'approximation)'); }

  T('Garde-fous');
  r = await A.facturer({ stripe2: S, clientStripe: 'cus', periode: P, cle: '', f: Ab.f }); ok(!r.fait && /ABBY_API_KEY/.test(r.raison), 'sans clé Abby : rien');
  r = await A.facturer({ stripe2: S, clientStripe: 'cus', periode: P, mode: 'oui', cle: CLE, f: Ab.f }); ok(!r.fait && /ABBY_FACTURES/.test(r.raison), 'mode inconnu : rien');
  r = await A.facturer({ stripe2: fauxStripe([]), clientStripe: 'cus', periode: P, mode: 'envoi', cle: CLE, f: fauxAbby().f }); ok(!r.fait && /aucune commission/.test(r.raison), 'semaine sans encaissement : aucune facture');
  const Ab2 = fauxAbby({ ecart: 1 }); let err = null; try { await A.facturer({ stripe2: fauxStripe([facture('a', 'X1', '2026-12-01', 20540, { dons: '10290', cagnottes: '10250', deduit: '0' })]), clientStripe: 'cus', periode: P, mode: 'envoi', cle: CLE, emailAsso: 'a@b.fr', f: Ab2.f }); } catch (x) { err = x; }
  ok(err && /Abby calcule/.test(err.message) && !Ab2.appels.some(([, u]) => /finalize|send-by-email/.test(u)), 'Abby calcule un autre total : laissée en brouillon, rien d\'envoyé');
  const S3 = fauxStripe([facture('a', 'X1', '2026-12-01', 20540, { dons: '10290', cagnottes: '10250', deduit: '0', abby: 'inv-old', abby_etat: 'brouillon' }), facture('b', 'X2', '2026-12-02', 1000, { dons: '1000', cagnottes: '0', deduit: '0' })]);
  r = await A.facturer({ stripe2: S3, clientStripe: 'cus', periode: P, mode: 'envoi', cle: CLE, emailAsso: 'a@b.fr', f: fauxAbby().f }); ok(r.ok === false && /n'est pas dans la facture/.test(r.raison), 'prélèvement manquant dans le brouillon déjà fait : arrêt, à vérifier à la main (pas d\'envoi incomplet)', r);

  T('Branchement');
  const com = fs.readFileSync(path.join(ROOT, 'commission.js'), 'utf8'), st = fs.readFileSync(path.join(ROOT, 'store.js'), 'utf8'), site = fs.readFileSync(path.join(ROOT, '..', 'server.js'), 'utf8');
  ok(/dons: String\(total - cagnottesTot\), cagnottes: String\(cagnottesTot\), deduit: String\(deduit\)/.test(com) && /paymentIntents\.create\(/.test(com) && !/invoices\.create\(|invoiceItems\.create\(/.test(com), 'chaque prélèvement est un simple paiement (aucune facture Stripe créée) qui enregistre sa part « dons » et « cagnottes »');
  ok(/'\/api\/admin\/abby\/facturer'/.test(com) && /du: '2026-11-13', au: '2026-11-29'/.test(com) && /p\.du >= '2026-11-30'/.test(com), 'régularisation du 13 au 29/11/2026, puis une facture par semaine à partir du 30/11/2026');
  ok(/admin\\\/abby\\\/facturer/.test(st), 'la facturation Abby ne bloque jamais la base des dons (pas de verrou pendant les appels)');
  ok(/await factureAbby\(\);/.test(site) && /parisHour\(\) < 10/.test(site), 'serveur du site : un passage par jour à partir de 10 h');
  console.log('\n' + pass + ' ok, ' + fail + ' échec'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  ECHEC erreur du test', e.stack); process.exit(1); });
