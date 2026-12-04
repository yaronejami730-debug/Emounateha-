// Horaires de Chabbat : l'heure affichée et envoyée est TOUJOURS l'entrée de Chabbat (« Allumage des bougies »),
// jamais une autre ligne du flux fr.chabad.org qui contient aussi « allumage » ou « bougies ».
// Panne du 4 déc 2026 (veille de Hanouka) : Chabad ajoutait « Plag Hamin'ha | Allumage des bougies de 'Hanouka au plus tôt » (16 h 07)
// avant « Allumage des bougies » (16 h 37) ; le site prenait la première ligne et affichait 16 h 07. Yarone : « ne doit plus jamais arriver ».
// Lecture du code seulement : aucun serveur, aucun appel extérieur.
const fs = require('fs'), path = require('path');
const RACINE = path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  ECHEC', m, c ? '' : JSON.stringify(x === undefined ? null : x).slice(0, 400)); };

// Tous les endroits qui choisissent l'heure d'allumage dans le flux Chabad
const FICHIERS = ['server.js', 'public/index.html', 'public/horaires/index.html', 'application-native/src/lib/api.ts'];

// Le flux Chabad réel de Paris du vendredi 4 déc 2026 (veille de Hanouka), plus des libellés possibles les autres semaines
const JOUR_HANOUKA = [
  ['Aube (Alot Hacha‘har)', '06:38'], ['Lever du soleil (Hanets Ha\'hama)', '08:26'], ['Min\'ha Ketanah (“Petite Min‘ha”)', '15:13'],
  ['Plag Hamin‘ha (“Moitié de Min‘ha”)  | Allumage des bougies de \'Hanouka au plus tôt', '16:07'],
  ['Allumage des bougies', '16:37'], ['Coucher du soleil (la Chkiah)', '16:55'], ['Tombée de la nuit (Tset Hakokhavim)', '17:32'],
].map(([label, time]) => ({ label, time }));
const PIEGES = ['Plag Hamin‘ha (“Moitié de Min‘ha”)  | Allumage des bougies de \'Hanouka au plus tôt', 'Allumage des bougies de \'Hanouka au plus tôt',
  'Plag Hamin‘ha | Allumage des bougies au plus tôt', 'Allumage des bougies au plus tot'];
const BONS = ['Allumage des bougies', 'Allumage des bougies de Chabbat', 'Allumage des bougies de Chabbat et de \'Hanouka', 'Allumage des bougies (Chabbat)'];

for (const f of FICHIERS) {
  const src = fs.readFileSync(path.join(RACINE, f), 'utf8');
  ok(!/\/Allumage\|bougies\/i/.test(src), f + ' : plus aucune recherche « première ligne qui contient Allumage ou bougies »');
  // chaque expression du code qui cherche l'allumage
  const res = [...src.matchAll(/\/(\^\(\?![^\n]*?\(\?:Allumage\|bougies\)[^\n]*?)\/i/g)].map(m => new RegExp(m[1], 'i'));
  ok(res.length > 0, f + ' : l\'allumage est cherché avec la règle « entrée de Chabbat »', res.length);
  res.forEach((re, i) => {
    const n = '#' + (i + 1);
    const pris = JOUR_HANOUKA.find(x => re.test(x.label));
    ok(pris && pris.time === '16:37', f + ' ' + n + ' : Paris, vendredi 4 déc 2026 (veille de Hanouka) → 16:37, l\'entrée de Chabbat', pris);
    ok(PIEGES.every(l => !re.test(l)), f + ' ' + n + ' : jamais la ligne Plag Hamin\'ha / « au plus tôt »', PIEGES.filter(l => re.test(l)));
    ok(BONS.every(l => re.test(l)), f + ' ' + n + ' : la vraie ligne d\'allumage est toujours reconnue', BONS.filter(l => !re.test(l)));
  });
}
// Calendrier du mail Chabbat (Yarone, 4 déc 2026) : jeudi soir dès 19 h ; rappel CHAQUE vendredi à midi (pas avant)
{ const src = fs.readFileSync(path.join(RACINE, 'server.js'), 'utf8');
  ok(/if \(wd === 4 && h >= 19\) jobs\.push\(\{ key: 'chabbat-' \+ today/.test(src), 'mail Chabbat : jeudi soir dès 19 h');
  ok(/if \(wd === 5 && h >= 12 && h < 15\) jobs\.push\(\{ key: 'chabbat-rappel-' \+ today/.test(src), 'mail Chabbat : rappel chaque vendredi à midi, jamais avant');
  const exc = (src.match(/const EXCUSES_CHABBAT = \{([\s\S]*?)\n\};/) || [])[1] || '';
  ok((exc.match(/'chabbat-[a-z-]*\d{4}-\d{2}-\d{2}'\s*:/g) || []).length === 1 && /'chabbat-rappel-2026-12-04'/.test(exc), 'mail d\'excuses : seulement le rappel du vendredi 4 déc 2026, aucun autre envoi', exc.slice(0, 200)); }
// 'Hanouka jamais mélangé avec Chabbat : une section à part « Nerot de 'Hanouka » dans le mail (Yarone, 4 déc 2026)
{ const src = fs.readFileSync(path.join(RACINE, 'server.js'), 'utf8');
  ok(/kind: 'nerot'/.test(src) && /Nerot de 'Hanouka/.test(src), 'mail Chabbat : allumage de \'Hanouka sur une ligne à part « Nerot de \'Hanouka », jamais à la place de l\'entrée de Chabbat');
  ok(/après la Havdala, on allume les bougies de \\'Hanouka/.test(src), 'mail Chabbat : samedi de \'Hanouka, « après la Havdala, on allume les bougies de \'Hanouka »'); }
console.log(pass + ' ok, ' + fail + ' échec');
process.exit(fail ? 1 : 0);
