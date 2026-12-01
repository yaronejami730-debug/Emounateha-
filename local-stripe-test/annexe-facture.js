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
  const intro = `<p style="font-size:13px;line-height:1.6;margin:0 0 6px">Destinataire : association EMOUNATEHA. Ce document explique la facture de la période ${esc(per)} : ce qui a été prélevé, comment le montant est calculé, et la liste des dons concernés.</p><p style="font-size:13px;line-height:1.6;margin:0 0 6px"><b>Comment ça marche.</b> Les dons arrivent directement sur le compte Stripe de l'association. Plusieurs fois par semaine, Stripe vire ces dons sur le compte bancaire de l'association. À chaque virement, la commission du prestataire est calculée sur ce virement, puis prélevée par Stripe sur la carte bancaire de l'association. Le prestataire ne détient aucun fonds : il ne touche jamais l'argent des dons.</p>`;
  // 1. prélèvements
  const t1 = `<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse"><tr><th style="${th};text-align:left">Date du prélèvement</th><th style="${th};text-align:left">Référence Stripe du prélèvement</th><th style="${th}">Nombre de virements concernés</th><th style="${th}">Commission calculée</th><th style="${th}">Montant prélevé</th></tr>` +
    P.map(p => `<tr><td style="${td};text-align:left">${esc(jourFr(p.payeLe))}</td><td style="${td};text-align:left">${esc(p.id)}</td><td style="${td}">${p.virements.length}</td><td style="${td}">${eur(comP(p))}</td><td style="${td}">${eur(p.montant)}</td></tr>`).join('') +
    (rb ? `<tr><td colspan="4" style="${td};text-align:left">Trop-perçu remboursé sur la carte de l'association${c.rembourse.id ? ' (' + esc(c.rembourse.id) + ')' : ''}</td><td style="${td}">− ${eur(rb)}</td></tr>` : '') +
    `<tr><td colspan="3" style="${td};text-align:left;font-weight:bold;border-top:2px solid ${G.TEAL}">Total prélevé = total de la facture</td><td style="${td};font-weight:bold;border-top:2px solid ${G.TEAL}">${eur(calcule)}</td><td style="${td};font-weight:bold;border-top:2px solid ${G.TEAL}">${eur(preleve - rb)}</td></tr></table>`;
  // 2. DONS GÉNÉRAUX et 3. CAGNOTTES, chacun son calcul et sa liste (Yarone, 1er déc 2026), puis 4. le total par virement
  const V = P.flatMap(p => p.virements.map(l => ({ p, l })));
  const D = V.flatMap(({ p, l }) => (l.detail || []).map(d => ({ p, l, d })));
  const DG = D.filter(({ d }) => !d.cagnotte), DC = D.filter(({ d }) => d.cagnotte);
  const VG = V.filter(({ l }) => l.net - l.netBesoin), VC = V.filter(({ l }) => l.netBesoin);
  const tab = (tetes, lignes) => `<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse"><tr>${tetes.map((t, k) => `<th style="${th}${k === 0 ? ';text-align:left' : ''}">${t}</th>`).join('')}</tr>${lignes.join('')}</table>`;
  const sousTitre = t => `<div style="font-size:12px;font-weight:bold;color:${G.GRIS};text-transform:uppercase;letter-spacing:.04em;margin:12px 0 4px">${t}</div>`;
  const listeDons = L => tab(['Date du don', 'Pour quoi', 'N° de reçu', 'Don', 'Frais Stripe', 'Reste'], L.map(({ d }) => `<tr><td style="${td};text-align:left">${esc(jourT(d.t))}</td><td style="${td};text-align:left;white-space:normal">${esc(d.cagnotte ? 'Cagnotte « ' + d.cagnotte + ' »' : d.libelle)}</td><td style="${td};text-align:left">${esc(d.recu)}</td><td style="${td}">${eur(d.brut)}</td><td style="${td}">${eur(d.frais)}</td><td style="${td}">${eur(d.net)}</td></tr>`));
  const dateV = l => `${esc(jourT(l.arrivee))}<br><span style="color:${G.GRIS};font-size:9.5px">réf. ${esc(l.id)}</span>`;
  const t2 = !VG.length ? `<p style="font-size:13px;color:${G.GRIS}">Aucun don général sur cette période.</p>` :
    `<p style="font-size:12.5px;line-height:1.55;margin:0 0 6px">Sur les dons généraux, la commission est de <b>7 % de ce qui reste une fois les frais Stripe retirés</b>.</p>` +
    tab(['Date du virement', 'Dons généraux reçus (après frais Stripe)', 'Commission 7 %'], VG.map(({ l }) => `<tr><td style="${td};text-align:left">${dateV(l)}</td><td style="${td}">${eur(l.net - l.netBesoin)}</td><td style="${td};font-weight:bold">${eur(l.commission - l.comBesoin)}</td></tr>`)) +
    (DG.length ? sousTitre('Liste des dons généraux (' + DG.length + ')') + listeDons(DG) : '');
  const t3 = !VC.length ? `<p style="font-size:13px;color:${G.GRIS}">Aucun don aux cagnottes sur cette période.</p>` :
    `<p style="font-size:12.5px;line-height:1.55;margin:0 0 6px">Sur chaque don à une cagnotte : <b>88 % vont à la personne aidée</b>, Stripe garde ses frais, et <b>ce qui reste est partagé en deux</b> : une moitié pour l'association, une moitié pour le prestataire.</p>` +
    tab(['Date du virement', 'Dons reçus', 'Pour la personne aidée (88 %)', 'Frais Stripe', 'Reste à partager', 'Moitié pour l\'association', 'Moitié pour le prestataire'],
      VC.map(({ l }) => { const r = l.netBesoin - l.personneBesoin; return `<tr><td style="${td};text-align:left">${dateV(l)}</td><td style="${td}">${eur(l.brutBesoin)}</td><td style="${td}">${eur(l.personneBesoin)}</td><td style="${td}">${eur(l.brutBesoin - l.netBesoin)}</td><td style="${td}">${eur(r)}</td><td style="${td}">${eur(r - l.comBesoin)}</td><td style="${td};font-weight:bold">${eur(l.comBesoin)}</td></tr>`; })) +
    (DC.length ? sousTitre('Liste des dons aux cagnottes (' + DC.length + ')') + listeDons(DC) : '');
  const t4 = tab(['Date du virement', 'Somme virée à l\'association', 'Commission sur les dons (7 %)', 'Part du prestataire sur les cagnottes', 'Commission totale'],
    V.map(({ l }) => `<tr><td style="${td};text-align:left">${dateV(l)}</td><td style="${td}">${eur(l.montantVire)}</td><td style="${td}">${eur(l.commission - l.comBesoin)}</td><td style="${td}">${l.netBesoin ? eur(l.comBesoin) : '—'}</td><td style="${td};font-weight:bold">${eur(l.commission)}</td></tr>`)) +
    `<p style="font-size:13px;font-weight:bold;margin:8px 0 0">Total des commissions = ${eur(calcule)} = total de la facture</p>`;
  const ctrl = G.note([...(regul ? ['Régularisation de novembre 2026 : les prélèvements de novembre ont été calculés avec l\'ancienne règle (cagnottes « Besoins » à 7 %, remise de régularisation). Ligne par ligne, « Commission calculée » (nouvelle règle) et « Prélevé » peuvent donc différer ; le total, lui, est identique au centime. Cette facture annule et remplace la facture ' + 'FAC-2026-0026.'] : []), controle ? 'Contrôle au centime : OK. La somme des commissions calculées sur les virements est égale ' + (rb ? 'au total prélevé moins le remboursement, et ' : '') + 'au total de la facture (' + eur(c.total) + ').' : 'Contrôle au centime : ÉCHEC — ce relevé n\'est pas envoyé.',
    'Dons généraux : la commission est de 7 % de ce qui reste des dons une fois les frais Stripe, remboursements et litiges retirés, arrondie au centime à chaque virement.',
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
  const corps = tete + intro + G.partie(1, 'Ce qui a été prélevé sur la carte de l\'association') + t1 + G.partie(2, 'Dons généraux') + t2 + G.partie(3, 'Cagnottes « Besoins »') + t3 + cag + G.partie(4, 'Total de la commission, virement par virement') + t4 + ctrl +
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
