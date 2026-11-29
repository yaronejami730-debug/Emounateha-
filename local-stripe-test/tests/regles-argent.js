// RÈGLES D'ARGENT FIGÉES (Yarone, 29 nov 2026 : « tu vérifies tout le temps que la règle est toujours là, elle ne bouge pas »).
// Si l'une de ces règles change dans le code, la porte de déploiement se ferme : on ne la change qu'avec l'accord écrit de Yarone,
// et on met à jour ce test dans le même commit.
//  - dons généraux (colis, fêtes, Club, Hanouka…) : 7 % du net pour le prestataire ;
//  - cagnottes (besoins) : 88 % du don entier à la personne, le reste après frais Stripe moitié prestataire / moitié association
//    (100 € donnés, 1,50 € de frais → 88 € / 5,25 € / 5,25 €) ;
//  - commission encaissée automatiquement par carte après l'arrivée du virement Stripe en banque, relevé chaque semaine (lundi → dimanche) ;
//  - virements du compte du prestataire : tout le solde disponible part dès qu'il est disponible, sauf 30 % du brut des commissions
//    (réserve URSSAF), virée le dernier jour du mois avec le libellé « URSSAF mm/aaaa ».
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  ECHEC', m, c ? '' : JSON.stringify(x === undefined ? null : x).slice(0, 300)); };
for (const k of ['COMMISSION_TAUX', 'COMMISSION_TAUX_BESOIN', 'COMMISSION_RESERVE']) delete process.env[k];   // on teste les valeurs du code
const src = fs.readFileSync(path.join(ROOT, 'commission.js'), 'utf8'), C = require(path.join(ROOT, 'commission.js'));
console.log('\n— Dons généraux');
ok(/const TAUX = [^\n]*process\.env\.COMMISSION_TAUX \|\| 7\)/.test(src), 'commission des dons généraux : 7 % du net');
console.log('\n— Cagnottes (besoins)');
ok(C.PART_PERSONNE === 88, '88 % du don entier à la personne', C.PART_PERSONNE);
const p = C.partsBesoin(10000, 9850);
ok(p.personne === 8800 && p.prestataire === 525 && p.association === 525, '100 € donnés, 1,50 € de frais : 88 € / 5,25 € / 5,25 €', p);
const q = C.partsBesoin(10000, 9851);
ok(q.personne === 8800 && q.prestataire === 525 && q.association === 526, 'centime impair à l\'association', q);
console.log('\n— Encaissement et relevé');
ok(/Appelé chaque lundi/.test(src) && /du lundi au dimanche/.test(src), 'relevé de commission chaque semaine (lundi → dimanche)');
ok(/LE JOUR D'ARRIVÉE/.test(src), 'commission encaissée seulement après l\'arrivée du virement Stripe en banque');
ok(typeof C.encaisser === 'function' && typeof C.virer === 'function', 'encaissement et virements automatiques présents');
console.log('\n— Virements du prestataire');
ok(/const RESERVE = [^\n]*process\.env\.COMMISSION_RESERVE \|\| 30\)/.test(src), 'réserve URSSAF : 30 % du brut des commissions');
ok(/'URSSAF ' \+ mois\.slice\(5\) \+ '\/' \+ mois\.slice\(0, 4\)/.test(src) && /DERNIER JOUR du mois/.test(src), 'réserve virée le dernier jour du mois, libellé « URSSAF mm/aaaa »');
ok(/process\.env\.COMMISSION_VIREMENTS === 'oui'/.test(src), 'verrou des virements réels (COMMISSION_VIREMENTS=oui) toujours en place');
console.log('\n' + pass + ' ok, ' + fail + ' échec'); process.exit(fail ? 1 : 0);
