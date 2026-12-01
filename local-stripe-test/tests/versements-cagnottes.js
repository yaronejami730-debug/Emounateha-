// VERSEMENTS DES CAGNOTTES (CRM) — règle de Yarone du 1er déc 2026 : quand l'association NOTE un versement (avant de faire le virement),
// une référence facultative est créée (EMOV2026-0001…) pour le libellé du virement, et l'e-mail du bénéficiaire peut être noté
// (pour lui envoyer plus tard le reçu de versement). Le serveur du site travaille sur la base de production : on ne le lance JAMAIS ici,
// on vérifie le code (lecture seule) et le calcul de la référence.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  ECHEC', m, c ? '' : JSON.stringify(x === undefined ? null : x).slice(0, 300)); };
const src = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8'), crm = fs.readFileSync(path.join(ROOT, 'crm-app', 'app.js'), 'utf8');
console.log('\n— Serveur du site');
ok(/if \(body\.reference !== false\)/.test(src), 'référence créée par défaut, sauf si l\'association la décoche (facultative)');
ok(/v\.ref = 'EMOV' \+ an \+ '-' \+ String\(Number\(q\.rows\[0\]\.n\) \+ 1\)\.padStart\(4, '0'\)/.test(src), 'format EMOV<année>-<numéro sur 4 chiffres>');
ok(/max\(substring\(v->>'ref' from '\(\[0-9\]\+\)\$'\)::int\)/.test(src) && /like \$1", \['EMOV' \+ an \+ '-%'\]/.test(src), 'numéro suivant = plus grand numéro déjà donné cette année + 1 (jamais réutilisé, même si un versement est retiré)');
ok(/E-mail du bénéficiaire invalide/.test(src) && /v\.email = em/.test(src), 'e-mail du bénéficiaire facultatif, vérifié s\'il est donné');
console.log('\n— Calcul de la référence (même règle que la requête)');
const suivante = (refs, an) => 'EMOV' + an + '-' + String(Math.max(0, ...refs.filter(r => r.startsWith('EMOV' + an + '-')).map(r => Number(r.match(/(\d+)$/)[1]))) + 1).padStart(4, '0');
ok(suivante([], '2026') === 'EMOV2026-0001', 'première référence de l\'année : EMOV2026-0001');
ok(suivante(['EMOV2026-0001', 'EMOV2026-0003'], '2026') === 'EMOV2026-0004', 'après un versement retiré (0002) : 0004, jamais un doublon');
ok(suivante(['EMOV2026-0042'], '2027') === 'EMOV2027-0001', 'nouvelle année : la suite repart à 0001');
ok(suivante(['EMOV2026-0001'], '2026').length <= 18, 'référence courte (tient dans le libellé d\'un virement)');
console.log('\n— CRM');
ok(/Notez le versement ici, puis faites le virement/.test(crm), 'le CRM dit : noter d\'abord, virer ensuite');
ok(/id="v_r" type="checkbox" checked/.test(crm) && /reference: \$\('#v_r'\)\.checked/.test(crm), 'case « Créer une référence de virement » cochée par défaut, décochable');
ok(/id="v_e" type="email"/.test(crm) && /email: \$\('#v_e'\)\.value\.trim\(\)/.test(crm), 'champ « E-mail du bénéficiaire » (facultatif)');
ok(/référence à mettre dans le libellé du virement : ' \+ r\.versement\.ref/.test(crm) && /v\.ref \? '<code>'/.test(crm), 'la référence est affichée après l\'enregistrement et dans la liste des versements');
console.log('\n' + pass + ' ok, ' + fail + ' échec'); process.exit(fail ? 1 : 0);
