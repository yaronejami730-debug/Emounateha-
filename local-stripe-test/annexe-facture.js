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
function construire({ numero, c, prelevements, regul = false }) {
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
  // 1. un prélèvement par ligne, lisible sur téléphone
  const t1 = `<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">` +
    P.map(p => `<tr><td style="padding:8px 0;border-bottom:1px solid ${G.TRAIT};font-size:13px;line-height:1.45;color:${G.ENCRE}"><b>${esc(jourFr(p.payeLe))}</b> — prélèvement de <b>${eur(p.montant)}</b><br><span style="font-size:11.5px;color:${G.GRIS}">Paiement Stripe ${esc(p.id)} · ${p.virements.length} virement${p.virements.length > 1 ? 's' : ''} couvert${p.virements.length > 1 ? 's' : ''} · commission calculée ${eur(comP(p))}</span></td></tr>`).join('') +
    (rb ? `<tr><td style="padding:8px 0;border-bottom:1px solid ${G.TRAIT};font-size:13px;color:${G.ENCRE}">Trop-perçu remboursé sur la carte de l'association${c.rembourse.id ? ' (' + esc(c.rembourse.id) + ')' : ''} : <b>− ${eur(rb)}</b></td></tr>` : '') +
    `<tr><td style="padding:10px 0 0;border-top:2px solid ${G.TEAL};font-size:14px;color:${G.ENCRE}"><b>Total prélevé = total de la facture : ${eur(preleve - rb)}</b></td></tr></table>`;
  // 2. calcul par virement
  const V = P.flatMap(p => p.virements.map(l => ({ p, l })));
  // 2. un bloc par virement, qui se lit de haut en bas (avant le 1er déc 2026 : tableau de 7 colonnes, illisible sur téléphone)
  const lig = (k, v, fort) => `<tr><td style="padding:4px 0;font-size:13px;color:${G.GRIS};line-height:1.45">${k}</td><td style="padding:4px 0 4px 10px;font-size:13px;text-align:right;white-space:nowrap;${fort ? 'font-weight:bold;color:' + G.ENCRE : 'color:' + G.ENCRE}">${v}</td></tr>`;
  const t2 = V.map(({ l }) => {
    const baseDons = l.net - l.netBesoin, comDons = l.commission - l.comBesoin, solde = l.netBesoin - l.personneBesoin;
    return `<div style="border:1px solid ${G.TRAIT};border-radius:8px;padding:10px 12px;margin:0 0 10px;background:#fff">
      <div style="font-size:14px;font-weight:bold;color:${G.ENCRE};margin:0 0 6px">Virement du ${esc(jourT(l.arrivee))} — ${eur(l.montantVire)} reçus par l'association<br><span style="font-weight:normal;font-size:11px;color:${G.GRIS}">Référence Stripe ${esc(l.id)}</span></div>
      <table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">
      ${baseDons ? `<tr><td colspan="2" style="padding:6px 0 4px;font-size:13px;font-weight:bold;color:${G.ENCRE}">Dons généraux</td></tr>` + lig('Montant net reçu (après frais Stripe)', eur(baseDons)) + lig('Commission 7 % sur ce montant', eur(comDons)) : ''}
      ${l.netBesoin ? `<tr><td colspan="2" style="padding:10px 0 4px;font-size:13px;font-weight:bold;color:${G.ENCRE}">Cagnottes « Besoins »</td></tr><tr><td colspan="2" style="padding:0 0 6px;font-size:12px;color:${G.GRIS};line-height:1.5">Sur chaque don à une cagnotte : 88 % vont à la personne aidée, Stripe garde ses frais, et ce qui reste est partagé en deux — une moitié pour l'association, une moitié pour le prestataire.</td></tr>` +
        lig('Dons reçus pour les cagnottes', eur(l.brutBesoin)) + lig('Pour la personne aidée (88 % des dons)', '− ' + eur(l.personneBesoin)) + lig('Frais bancaires gardés par Stripe', '− ' + eur(l.brutBesoin - l.netBesoin)) + lig('Reste à partager', eur(solde), true) +
        lig('→ moitié pour l\'association', eur(solde - l.comBesoin)) + lig('→ moitié pour le prestataire (frais de collecte)', eur(l.comBesoin)) +
        `<tr><td colspan="2" style="padding:0 0 6px;font-size:11px;color:${G.GRIS}">Calcul fait don par don ; la moitié du prestataire est arrondie au centime inférieur, le centime restant va à l'association.</td></tr>` : ''}
      ${baseDons && l.netBesoin ? lig('Commission sur les dons généraux (ci-dessus)', eur(comDons)) + lig('Frais de collecte des cagnottes (ci-dessus)', eur(l.comBesoin)) : ''}
      <tr><td colspan="2" style="border-top:2px solid ${G.TEAL};padding:0"></td></tr>
      ${lig('Commission de ce virement', eur(l.commission), true)}
      </table></div>`;
  }).join('');
  // 3. détail des dons
  const D = V.flatMap(({ p, l }) => (l.detail || []).map(d => ({ p, l, d })));
  // 3. un don par ligne : date, nature, reçu, montant − frais Stripe = net
  const t3 = `<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">` +
    D.map(({ d }) => `<tr><td style="padding:7px 0;border-bottom:1px solid ${G.TRAIT};font-size:12.5px;line-height:1.45;color:${G.ENCRE}"><b>${esc(jourT(d.t))}</b> · ${esc(d.cagnotte ? 'Cagnotte « ' + d.cagnotte + ' »' : d.libelle)}<br><span style="color:${G.GRIS};font-size:11.5px">${esc(d.genre)} · reçu ${esc(d.recu || '—')}</span></td><td style="padding:7px 0 7px 10px;border-bottom:1px solid ${G.TRAIT};font-size:12.5px;text-align:right;white-space:nowrap;color:${G.ENCRE}"><b>${eur(d.net)}</b><br><span style="color:${G.GRIS};font-size:11px">${eur(d.brut)} − ${eur(d.frais)} frais</span></td></tr>`).join('') + '</table>';
  const ctrl = G.note([...(regul ? ['Régularisation de novembre 2026 : les prélèvements de novembre ont été calculés avec l\'ancienne règle (cagnottes « Besoins » à 7 %, remise de régularisation). Ligne par ligne, « Commission calculée » (nouvelle règle) et « Prélevé » peuvent donc différer ; le total, lui, est identique au centime. Cette facture annule et remplace la facture ' + 'FAC-2026-0026.'] : []), controle ? 'Contrôle au centime : OK. La somme des commissions calculées sur les virements est égale ' + (rb ? 'au total prélevé moins le remboursement, et ' : '') + 'au total de la facture (' + eur(c.total) + ').' : 'Contrôle au centime : ÉCHEC — ce relevé n\'est pas envoyé.',
    'Dons généraux : 7 % de la base nette (dons encaissés, moins les frais Stripe, remboursements et litiges), arrondi au centime par virement.',
    'Cagnottes « Besoins » : 88 % du don reversés au bénéficiaire ; le solde après frais Stripe est partagé par moitié entre le prestataire et l\'association (annexe « Frais de collecte des cagnottes » du contrat).']);
  const corps = tete + intro + G.partie(1, 'Prélèvements sur la carte de l\'association') + t1 + G.partie(2, 'Calcul de la commission, virement par virement') + t2 + G.partie(3, 'Détail des dons (' + D.length + ' mouvement' + (D.length > 1 ? 's' : '') + ')') + t3 + ctrl +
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
