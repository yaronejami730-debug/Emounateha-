// ANNEXE À LA FACTURE ABBY (Yarone, 1er déc 2026) : envoyée à l'association avec chaque facture de la semaine. C'est le relevé de ce qui a été
// prélevé et pourquoi : chaque prélèvement (identifiant Stripe pi_…), chaque virement de dons qu'il couvre, le calcul de la commission, et le
// détail des dons. Contrôle au centime : la somme des commissions des virements = la somme des prélèvements (moins un remboursement) = le total
// de la facture. Document du prestataire (YARONE JAMI EI — YJ SOLUTION), sans logo de l'association. PDF + CSV.
const G = require('./gabarit.js');
const esc = G.esc;
const eur = c => (c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[  ]/g, ' ') + ' €';
const jourFr = j => String(j).split('-').reverse().join('/');
const jourT = t => new Date(t * 1000).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' });
const th = 'padding:6px 5px;border-bottom:2px solid ' + G.TEAL + ';font-size:10px;text-transform:uppercase;letter-spacing:.03em;color:' + G.GRIS + ';text-align:right';
const td = 'padding:5px;border-bottom:1px solid ' + G.TRAIT + ';font-size:11px;text-align:right;white-space:nowrap';

// prelevements : [{ id, payeLe, montant, virements: [ligneVirement…] }] ; c : contenu de la facture (abby.js) ; numero : n° Abby
function construire({ numero, c, prelevements, regul = false, prestataire = false }) {   // prestataire : copie du prestataire, avec l'explication du partage des cagnottes
  const P = prelevements, tot = (L, f) => L.reduce((t, x) => t + f(x), 0);
  const comV = l => l.commission, comP = p => tot(p.virements, comV);
  const preleve = tot(P, p => p.montant), rb = (c.rembourse && c.rembourse.montant) || 0, calcule = tot(P, comP);
  // régularisation (novembre 2026) : les prélèvements d'origine suivaient l'ancienne règle (cagnottes à 7 %, remise), seul le TOTAL doit tomber juste ;
  // ailleurs : chaque prélèvement = la commission de ses virements, au centime
  const controle = calcule === c.total && preleve - rb === c.total && (rb || regul ? true : P.every(p => comP(p) === p.montant));
  const titre = 'Annexe à la facture n° ' + (numero || '(brouillon)');
  const per = 'du ' + jourFr(c.periode.du) + ' au ' + jourFr(c.periode.au);
  const tete = `<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:0 0 18px;border-bottom:3px solid ${G.TEAL}"><tr><td style="padding:0 0 10px"><b style="font-size:15px;color:${G.ENCRE}">YARONE JAMI EI — YJ SOLUTION</b><br><span style="font-size:12px;color:${G.GRIS}">Prestation technique pour la collecte de dons en ligne</span></td><td style="padding:0 0 10px;text-align:right"><b style="font-size:18px;color:${G.TEAL}">${esc(titre)}</b><br><span style="font-size:12px;color:${G.GRIS}">Relevé des prélèvements — période ${esc(per)}</span></td></tr></table>`;
  const intro = `<p style="font-size:13px;line-height:1.55;margin:0 0 6px">Destinataire : association EMOUNATEHA. Ce relevé détaille, prélèvement par prélèvement, la commission facturée ${esc(per)} : les virements de dons reçus par l'association sur son propre compte Stripe, la base de calcul et la commission.</p><p style="font-size:13px;line-height:1.55;margin:0 0 6px">Ni le prestataire ni l'association ne gèrent eux-mêmes les paiements : c'est Stripe. Il y a deux comptes Stripe distincts : celui de l'association, où arrivent directement tous les dons, et celui du prestataire, sur lequel Stripe prélève la commission par la carte bancaire de l'association. Le serveur du site relie les deux : à chaque virement de dons reçu par l'association, il calcule la commission au centime et la fait prélever par Stripe. Le prestataire ne détient aucun fonds de l'association ni des donateurs.</p>`;
  // 1. prélèvements
  const t1 = `<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse"><tr><th style="${th};text-align:left">Date</th><th style="${th};text-align:left">Identifiant du paiement Stripe</th><th style="${th}">Virements couverts</th><th style="${th}">Commission calculée</th><th style="${th}">Prélevé</th></tr>` +
    P.map(p => `<tr><td style="${td};text-align:left">${esc(jourFr(p.payeLe))}</td><td style="${td};text-align:left">${esc(p.id)}</td><td style="${td}">${p.virements.length}</td><td style="${td}">${eur(comP(p))}</td><td style="${td}">${eur(p.montant)}</td></tr>`).join('') +
    (rb ? `<tr><td colspan="4" style="${td};text-align:left">Trop-perçu remboursé sur la carte de l'association${c.rembourse.id ? ' (' + esc(c.rembourse.id) + ')' : ''}</td><td style="${td}">− ${eur(rb)}</td></tr>` : '') +
    `<tr><td colspan="3" style="${td};text-align:left;font-weight:bold;border-top:2px solid ${G.TEAL}">Total = total de la facture</td><td style="${td};font-weight:bold;border-top:2px solid ${G.TEAL}">${eur(calcule)}</td><td style="${td};font-weight:bold;border-top:2px solid ${G.TEAL}">${eur(preleve - rb)}</td></tr></table>`;
  // 2. calcul par virement
  const V = P.flatMap(p => p.virements.map(l => ({ p, l })));
  const t2 = `<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse"><tr><th style="${th};text-align:left">Virement</th><th style="${th}">Viré à l'asso.</th><th style="${th}">Base nette dons</th><th style="${th}">7 %</th><th style="${th}">Cagnottes : dons reçus / après frais Stripe / pour la personne aidée (88 %)</th><th style="${th}">Cagnottes : frais de collecte (moitié de ce qui reste)</th><th style="${th}">Commission</th></tr>` +
    V.map(({ l }) => `<tr><td style="${td};text-align:left">${esc(jourT(l.arrivee))}<br><span style="color:${G.GRIS};font-size:9.5px">${esc(l.id)}</span></td><td style="${td}">${eur(l.montantVire)}</td><td style="${td}">${eur(l.net - l.netBesoin)}</td><td style="${td}">${eur(l.commission - l.comBesoin)}</td><td style="${td}">${l.netBesoin ? eur(l.brutBesoin) + ' / ' + eur(l.netBesoin) + ' / ' + eur(l.personneBesoin) : '—'}</td><td style="${td}">${l.netBesoin ? eur(l.comBesoin) : '—'}</td><td style="${td};font-weight:bold">${eur(l.commission)}</td></tr>`).join('') + '</table>';
  // 3. détail des dons
  const D = V.flatMap(({ p, l }) => (l.detail || []).map(d => ({ p, l, d })));
  const t3 = `<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse"><tr><th style="${th};text-align:left">Date</th><th style="${th};text-align:left">Type</th><th style="${th};text-align:left">Libellé / cagnotte</th><th style="${th};text-align:left">N° de reçu</th><th style="${th}">Montant</th><th style="${th}">Frais Stripe</th><th style="${th}">Net</th></tr>` +
    D.map(({ d }) => `<tr><td style="${td};text-align:left">${esc(jourT(d.t))}</td><td style="${td};text-align:left">${esc(d.genre)}</td><td style="${td};text-align:left;white-space:normal">${esc(d.cagnotte ? 'Cagnotte « ' + d.cagnotte + ' »' : d.libelle)}</td><td style="${td};text-align:left">${esc(d.recu)}</td><td style="${td}">${eur(d.brut)}</td><td style="${td}">${eur(d.frais)}</td><td style="${td}">${eur(d.net)}</td></tr>`).join('') + '</table>';
  const ctrl = G.note([...(regul ? ['Régularisation de novembre 2026 : les prélèvements de novembre ont été calculés avec l\'ancienne règle (cagnottes « Besoins » à 7 %, remise de régularisation). Ligne par ligne, « Commission calculée » (nouvelle règle) et « Prélevé » peuvent donc différer ; le total, lui, est identique au centime. Cette facture annule et remplace la facture ' + 'FAC-2026-0026.'] : []), controle ? 'Contrôle au centime : OK. La somme des commissions calculées sur les virements est égale ' + (rb ? 'au total prélevé moins le remboursement, et ' : '') + 'au total de la facture (' + eur(c.total) + ').' : 'Contrôle au centime : ÉCHEC — ce relevé n\'est pas envoyé.',
    'Dons généraux : 7 % de la base nette (dons encaissés, moins les frais Stripe, remboursements et litiges), arrondi au centime par virement.',
    'Cagnottes « Besoins » : sur chaque don, 88 % vont à la personne aidée et Stripe garde ses frais ; ce qui reste est partagé en deux, une moitié pour l\'association, une moitié pour le prestataire (frais de collecte, annexe « Frais de collecte des cagnottes » du contrat).']);
  // EN PLUS des tableaux (Yarone, 1er déc 2026) : comment fonctionne une cagnotte, pas à pas, avec les montants de chaque virement
  const VB = prestataire ? V.filter(({ l }) => l.netBesoin) : [];   // l'association reçoit l'annexe détaillée seule ; l'explication du partage est pour le prestataire
  const lg = (k, v, fort) => `<tr><td style="padding:4px 0;font-size:12.5px;color:${G.GRIS};line-height:1.45">${k}</td><td style="padding:4px 0 4px 10px;font-size:12.5px;text-align:right;white-space:nowrap;color:${G.ENCRE}${fort ? ';font-weight:bold' : ''}">${v}</td></tr>`;
  const cag = !VB.length ? '' : `<div style="border:1px solid ${G.TRAIT};border-radius:8px;padding:12px 14px;margin:12px 0 4px;background:#fbf8ef">
    <div style="font-size:14px;font-weight:bold;color:${G.ENCRE};margin:0 0 4px">Comment fonctionne une cagnotte « Besoins »</div>
    <div style="font-size:12.5px;color:${G.ENCRE};line-height:1.55;margin:0 0 8px">Sur chaque don à une cagnotte : <b>88 % du don vont à la personne aidée</b>. Stripe garde ses frais bancaires. <b>Ce qui reste est partagé en deux</b> : une moitié pour l'association, une moitié pour le prestataire (frais de collecte). Le calcul est fait don par don ; la moitié du prestataire est arrondie au centime inférieur, le centime restant va à l'association.</div>` +
    VB.map(({ l }) => { const fr = l.brutBesoin - l.netBesoin, reste = l.netBesoin - l.personneBesoin;
      return `<div style="font-size:12.5px;font-weight:bold;color:${G.TEAL};margin:8px 0 2px">Virement du ${esc(jourT(l.arrivee))}</div><table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">` +
        lg('Dons reçus pour les cagnottes', eur(l.brutBesoin)) + lg('Pour la personne aidée (88 % des dons)', '− ' + eur(l.personneBesoin)) + lg('Frais bancaires gardés par Stripe', '− ' + eur(fr)) +
        lg('Reste à partager', eur(reste), true) + lg('→ moitié pour l\'association', eur(reste - l.comBesoin)) + lg('→ moitié pour le prestataire (frais de collecte, sur la facture)', eur(l.comBesoin), true) + '</table>'; }).join('') + '</div>';
  const corps = tete + intro + G.partie(1, 'Prélèvements sur la carte de l\'association') + t1 + G.partie(2, 'Calcul de la commission, virement par virement') + t2 + cag + G.partie(3, 'Détail des dons (' + D.length + ' mouvement' + (D.length > 1 ? 's' : '') + ')') + t3 + ctrl +
    G.references([['Facture', numero || '(brouillon)'], ['Période', per], ['Identifiants des paiements Stripe', P.map(p => p.id).join(', ')]]);
  const q = s => { let x = String(s == null ? '' : s); if (/^[=+\-@\t\r]/.test(x)) x = "'" + x; return '"' + x.replace(/"/g, '""') + '"'; }, n = v => (v / 100).toFixed(2).replace('.', ',');
  const csv = '﻿' + ['Paiement Stripe;Date du prélèvement;Virement;Arrivée du virement;Date du don;Type;Libellé;Cagnotte;N° de reçu;Montant;Frais Stripe;Net']
    .concat(D.map(({ p, l, d }) => [p.id, jourFr(p.payeLe), l.id, jourT(l.arrivee), jourT(d.t), d.genre, q(d.libelle), q(d.cagnotte), q(d.recu), n(d.brut), n(d.frais), n(d.net)].join(';')))
    .concat(['', ';;;;;;' + q('Commission calculée') + ';;;' + n(calcule), ';;;;;;' + q('Prélevé') + ';;;' + n(preleve)].concat(rb ? [';;;;;;' + q('Remboursé') + ';;;' + n(rb)] : []).concat([';;;;;;' + q('Total de la facture ' + (numero || '')) + ';;;' + n(c.total)])).join('\r\n');
  const fichier = 'annexe-' + String(numero || 'brouillon').replace(/[^\w-]/g, '') + '-' + c.periode.du + '_' + c.periode.au;
  const text = titre + ' — relevé des prélèvements ' + per + '\n\n' + P.map(p => '• ' + jourFr(p.payeLe) + ' — ' + p.id + ' — ' + eur(p.montant) + ' (' + p.virements.length + ' virement(s))').join('\n') + (rb ? '\n• Trop-perçu remboursé : − ' + eur(rb) : '') + '\n\nTotal de la facture : ' + eur(c.total) + '\nDétail complet dans le PDF et le fichier CSV joints.';
  return { controle, subject: titre + ' — relevé des prélèvements de la commission ' + per, html: G.enMail(corps), pdfHtml: G.enPdf(corps), text, csv, fichier: fichier + '.csv', calcule, preleve };
}
module.exports = { construire };
