// Tests unitaires de la règle de calcul de la tournée de Hanouka (public/tournee-de-hanouka/circuit.js). Aucun réseau.
// Cas : deux allumages à la même heure, trajet trop long, arrivée en avance, ajout simulé, horaire à confirmer,
// circuit optimal (jamais d'arrêt en retard, grand allumage, Aubervilliers obligatoire) comparé à une recherche brute sur tous les sous-ensembles.
const path = require('path'), C = require(path.join(__dirname, '..', 'public', 'tournee-de-hanouka', 'circuit.js'));
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  ECHEC', m, c ? '' : JSON.stringify(x === undefined ? null : x)); };
const m = h => C.versMin(h);
// durées brutes en secondes ; retenue = ceil(brute × 1,3 / 60) + 5
const s = min => Math.floor((min - 5) * 60 / 1.3);   // brute donnant exactement « min » minutes retenues (min ≥ 6)
function monde(pts, mat) { return C.creer({ points: pts, trajet: (a, b) => (mat[a + '>' + b] != null ? mat[a + '>' + b] : null) }); }

console.log('— Durée retenue');
ok(C.dureeRetenue(600) === 18, '10 min brutes → 13 min (×1,3) + 5 = 18 min', C.dureeRetenue(600));
ok(C.dureeRetenue(null) === null, 'trajet inconnu → null');
ok(C.dureeRetenue(s(20)) === 20, 'aller-retour de la fonction d\'essai', C.dureeRetenue(s(20)));
ok(C.dureeRetenue({ s: 1200, trafic: true }) === 25, 'durée avec trafic prévu (Mapbox) : pas de majoration, 20 + 5 = 25 min', C.dureeRetenue({ s: 1200, trafic: true }));

console.log('— Deux allumages à la même heure');
{
  const W = monde([{ id: 'A', min: m('19:00') }, { id: 'B', min: m('19:00') }], { 'A>B': s(6), 'B>A': s(6) });
  const r = W.evaluer(['B', 'A'], 10);
  ok(r.arrets[0].id === 'A' && r.arrets[1].id === 'B', 'triés par heure (ordre de l\'affiche à égalité)', r.arrets.map(a => a.id));
  ok(r.arrets[1].retard === 16 && !r.aLHeure, 'le second est en retard de 10 + 6 = 16 min', r.arrets[1]);
  ok(!W.ajoutable(['A'], 'B', 10), 'B n\'est pas « ajoutable à l\'heure » quand A est déjà dans le circuit');
  ok(W.optimal(10).length === 1, 'circuit optimal : un seul des deux', W.optimal(10));
}

console.log('— Trajet trop long');
{
  const W = monde([{ id: 'A', min: m('18:00') }, { id: 'B', min: m('18:30') }], { 'A>B': s(25) });
  const r = W.evaluer(['A', 'B'], 10);
  ok(r.arrets[1].arrivee === m('18:35') && r.arrets[1].retard === 5, '18h00 + 10 sur place + 25 trajet = 18h35 : 5 min de retard', r.arrets[1]);
  ok(r.arrets[0].departAuPlusTard === m('18:05'), 'repartir au plus tard à 18h05 (18h30 − 25 min)', C.hhmm(r.arrets[0].departAuPlusTard));
  ok(W.evaluer(['A', 'B'], 5).aLHeure, 'avec 5 min sur place : à l\'heure (18h30 pile)');
  ok(JSON.stringify(W.optimal(10)) === '["A"]' || JSON.stringify(W.optimal(10)) === '["B"]', 'optimal avec 10 min sur place : un seul arrêt', W.optimal(10));
  ok(W.optimal(5).length === 2, 'optimal avec 5 min sur place : les deux', W.optimal(5));
}

console.log('— Arrivée en avance');
{
  const W = monde([{ id: 'A', min: m('18:00') }, { id: 'B', min: m('19:00') }, { id: 'C', min: m('19:20') }], { 'A>B': s(10), 'B>C': s(10), 'A>C': s(10) });
  const r = W.evaluer(['A', 'B', 'C'], 10);
  ok(r.arrets[1].arrivee === m('18:20') && r.arrets[1].marge === 40, 'B : arrivée 18h20, 40 min d\'avance', r.arrets[1]);
  ok(r.arrets[2].arrivee === m('19:20') && r.arrets[2].retard === 0, 'C : on attend l\'allumage de B (19h00) avant de repartir → 19h20, à l\'heure', r.arrets[2]);
}

console.log('— Horaire à confirmer');
{
  const W = monde([{ id: 'A', min: m('18:00') }, { id: 'X', min: null }], { 'A>X': s(6), 'X>A': s(6) });
  ok(W.evaluer(['A', 'X'], 10).arrets.length === 1, 'jamais dans un circuit');
  ok(!W.ajoutable(['A'], 'X', 10), 'jamais « ajoutable »');
  ok(W.optimal(10).indexOf('X') < 0, 'jamais dans le circuit optimal');
}

console.log('— Départ conseillé');
{
  const W = monde([{ id: 'A', min: m('18:00') }], {});
  const r = W.evaluer(['A'], 10, () => s(30));
  ok(r.departConseille === m('17:30'), 'partir à 17h30 pour 30 min de trajet', C.hhmm(r.departConseille));
}

console.log('— Grand allumage et Aubervilliers');
{
  // G (grand) et X : même place dans le temps ; deux circuits de 2 arrêts possibles
  const P = [{ id: 'A', min: m('18:00') }, { id: 'X', min: m('19:00') }, { id: 'G', min: m('19:00'), grand: true }, { id: 'AU', min: m('18:00'), aubervilliers: true }, { id: 'Z', min: m('20:00') }];
  const M = { 'A>X': s(10), 'A>G': s(40), 'X>Z': s(10), 'G>Z': s(40), 'AU>X': s(48), 'AU>G': s(48), 'AU>Z': s(10), 'A>Z': s(10) };
  const W = monde(P, M);
  const o = W.optimal(10);
  ok(o.length === 3 && o.includes('G'), 'à nombre égal, le circuit qui contient le grand allumage', o);
  const oa = W.optimal(10, { aubervilliers: true });
  ok(oa.includes('AU') && W.evaluer(oa, 10).aLHeure, 'option Aubervilliers : le circuit contient l\'allumage d\'Aubervilliers', oa);
}

console.log('— Vraie tournée : départ, sortie de Chabbat, retour');
{
  const W = monde([{ id: 'A', min: m('18:30') }, { id: 'B', min: m('19:30') }], { 'A>B': s(20) });
  const dep = id => ({ A: s(25), B: s(15) })[id], ret = id => ({ A: s(25), B: s(30) })[id];
  let r = W.evaluer(['A', 'B'], 10, { depart: dep, departMin: m('17:48'), retour: ret });
  ok(r.departConseille === m('18:05') && r.aLHeure, 'départ conseillé 18h05 (18h30 − 25 min), après la sortie de Chabbat', C.hhmm(r.departConseille));
  ok(r.retour === m('20:10'), 'retour à la maison : 19h30 + 10 sur place + 30 min = 20h10', C.hhmm(r.retour));
  r = W.evaluer(['A'], 10, { depart: dep, departMin: m('18:20') });
  ok(r.arrets[0].retard === 15 && !r.aLHeure && r.departConseille === m('18:20'), 'départ pas avant 18h20 : premier arrêt 15 min en retard', r.arrets[0]);
  ok(JSON.stringify(W.optimal(10, { depart: dep, departMin: m('18:20') })) === '["B"]', 'tournée optimale : on ne commence pas par un allumage impossible à joindre après la sortie de Chabbat', W.optimal(10, { depart: dep, departMin: m('18:20') }));
}

console.log('— Ajouter / retirer : la tournée se recalcule');
{
  const P = [{ id: 'A', min: m('18:00') }, { id: 'B', min: m('18:30') }, { id: 'C', min: m('18:30') }, { id: 'D', min: m('19:00') }, { id: 'X', min: m('19:00') }];
  const M = { 'A>B': s(10), 'A>C': s(10), 'B>D': s(10), 'C>D': s(10), 'A>D': s(10), 'A>X': s(10), 'B>X': s(25), 'C>X': s(10) };
  const W = monde(P, M);
  ok(W.optimal(10).length === 3, 'sans choix : 3 arrêts', W.optimal(10));
  const o = W.optimal(10, { exiges: ['X'] });
  ok(o.includes('X') && o.length === 3 && W.evaluer(o, 10).aLHeure, 'on ajoute X : la tournée est recalculée autour de X (A, C, X), toujours à l\'heure', o);
  ok(W.optimal(10, { exclus: ['C', 'B'] }).indexOf('C') < 0 && W.optimal(10, { exclus: ['C', 'B'] }).length === 2, 'on retire B et C : jamais repris, la tournée se reforme sans eux', W.optimal(10, { exclus: ['C', 'B'] }));
}

console.log('— Tournée optimale = recherche brute sur tous les sous-ensembles (allumages contre km, prise en charge et fin comprises ; 300 soirs au hasard)');
{
  let graine = 11; const alea = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
  let bons = 0, retards = 0, manque = 0;
  for (let n = 0; n < 300; n++) {
    const k = 4 + Math.floor(alea() * 7), P = [], M = {}, D = {}, KD = {}, KF = {};
    for (let i = 0; i < k; i++) P.push({ id: 'p' + i, min: 17 * 60 + Math.floor(alea() * 12) * 15, grand: alea() < 0.12, aubervilliers: alea() < 0.15, x: alea() * 40, y: alea() * 40 });
    const d = (a, b) => Math.round(Math.hypot(a.x - b.x, a.y - b.y) * 1000);
    for (const a of P) { KD[a.id] = Math.round(Math.hypot(a.x - 20, a.y - 20) * 1000); KF[a.id] = Math.round(Math.hypot(a.x - 25, a.y - 15) * 1000); for (const b of P) if (a !== b && alea() < 0.92) { M[a.id + '>' + b.id] = s(6 + Math.floor(alea() * 45)); D[a.id + '>' + b.id] = d(a, b); } }
    const W = C.creer({ points: P, trajet: (a, b) => M[a + '>' + b] != null ? M[a + '>' + b] : null, distance: (a, b) => D[a + '>' + b] });
    const sp = [5, 10, 15][n % 3], auber = n % 2 === 0;
    const exclus = P.filter(() => alea() < 0.15).map(p => p.id), libres = P.filter(p => !exclus.includes(p.id));
    const exiges = libres.length && alea() < 0.5 ? [libres[Math.floor(alea() * libres.length)].id] : [];
    const opts = { exiges, exclus, aubervilliers: auber, kmDepart: id => KD[id], kmFin: id => KF[id] };
    const o = W.optimal(sp, opts);
    if (o.length && !W.evaluer(o, sp).aLHeure) retards++;
    if (exiges.some(id => !o.includes(id))) manque++;
    const note = ids => { const e = W.evaluer(ids, sp); if (!e.aLHeure) return null; const A = e.arrets; let sc = 0;
      A.forEach((a, i) => { const p = P.find(x => x.id === a.id); sc += 15 + (p.grand ? 40 : 0); if (i === 0) sc -= C.cout(KD[a.id] / 1000); else sc += -C.cout(D[A[i - 1].id + '>' + a.id] / 1000); });
      return sc - C.cout(KF[A[A.length - 1].id] / 1000); };
    const exigeAu = auber && libres.some(p => p.aubervilliers);
    let meilleur = null;
    for (let msk = 1; msk < (1 << k); msk++) {
      const ids = P.filter((_, i) => msk & (1 << i)).map(p => p.id);
      if (ids.some(id => exclus.includes(id)) || exiges.some(id => !ids.includes(id)) || (exigeAu && !ids.some(id => P.find(p => p.id === id).aubervilliers))) continue;
      const v = note(ids); if (v != null && (meilleur == null || v > meilleur)) meilleur = v;
    }
    const vo = o.length ? note(o) : null;
    if (meilleur == null || (vo != null && Math.abs(vo - meilleur) < 1e-9)) bons++;
    else if (!ok.vu3) { ok.vu3 = 1; console.log('    écart', JSON.stringify({ o, vo, meilleur, exiges, exclus })); }
  }
  ok(retards === 0, 'aucun arrêt en retard (300 essais)', retards);
  ok(manque === 0, 'les allumages choisis à la main sont toujours dans la tournée', manque);
  ok(bons === 300, 'même tournée (même score) que la recherche brute : ' + bons + '/300', bons);
}

console.log('— Fenêtres de passage : ordre de visite libre, comparé à TOUTES les permutations (200 soirs au hasard)');
{
  let graine = 23; const alea = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
  const perms = a => a.length <= 1 ? [a] : a.flatMap((x, i) => perms(a.slice(0, i).concat(a.slice(i + 1))).map(r => [x].concat(r)));
  let bons = 0, retards = 0;
  for (let n = 0; n < 200; n++) {
    const k = 3 + Math.floor(alea() * 4), P = [], M = {}, D = {};
    for (let i = 0; i < k; i++) { const d = 17 * 60 + Math.floor(alea() * 12) * 15; P.push({ id: 'p' + i, min: d, fin: d + [0, 30, 60, 120, 240][Math.floor(alea() * 5)], grand: alea() < 0.15, x: alea() * 30, y: alea() * 30 }); }
    for (const a of P) for (const b of P) if (a !== b) { M[a.id + '>' + b.id] = s(6 + Math.floor(alea() * 35)); D[a.id + '>' + b.id] = Math.round(Math.hypot(a.x - b.x, a.y - b.y) * 1000); }
    const W = C.creer({ points: P, trajet: (a, b) => M[a + '>' + b], distance: (a, b) => D[a + '>' + b] }), sp = [5, 10, 15][n % 3];
    const o = W.optimal(sp), eo = W.evaluer(o, sp, { ordre: true });
    if (o.length && !eo.aLHeure) retards++;
    const note = t => { const e = W.evaluer(t, sp, { ordre: true }); if (!e.aLHeure) return null; let v = 0; t.forEach((id, i) => { v += 15 + (P.find(p => p.id === id).grand ? 40 : 0); if (i) v -= C.cout(D[t[i - 1] + '>' + id] / 1000); }); return v; };
    let meilleur = null;
    for (let msk = 1; msk < (1 << k); msk++) for (const t of perms(P.filter((_, i) => msk & (1 << i)).map(p => p.id))) { const v = note(t); if (v != null && (meilleur == null || v > meilleur + 1e-9)) meilleur = v; }
    const vo = o.length ? note(o) : null;
    if ((meilleur == null && !o.length) || (vo != null && Math.abs(vo - meilleur) < 1e-9)) bons++;
    else if (!ok.vu4) { ok.vu4 = 1; console.log('    écart', JSON.stringify({ o, vo, meilleur })); }
  }
  ok(retards === 0, 'chaque arrêt pendant son allumage (200 essais)', retards);
  ok(bons === 200, 'même score que la recherche de toutes les permutations : ' + bons + '/200', bons);
}

console.log('— Ton exemple : Asnières, 7e, 20e, 19e (allumages qu\'on peut visiter toute la soirée) → ordre géographique, pas l\'ordre des heures');
{
  // positions (km) d'ouest en est ; heures de début : Neuilly 16h, Asnières 17h, 20e 17h45, 7e 20h00, 19e 19h30 ; visite possible jusqu'à 23h
  const P = [{ id: 'neuilly', min: m('16:00'), x: 0, y: 4 }, { id: 'asnieres', min: m('17:00'), x: 1, y: 8 }, { id: 'p20', min: m('17:45'), x: 14, y: 4 }, { id: 'p7', min: m('20:00'), x: 4, y: 0 }, { id: 'p19', min: m('19:30'), x: 12, y: 7 }]
    .map(p => Object.assign(p, { fin: m('23:00') }));
  const D = {}, M = {}; for (const a of P) for (const b of P) if (a !== b) { const d = Math.hypot(a.x - b.x, a.y - b.y); D[a.id + '>' + b.id] = Math.round(d * 1000); M[a.id + '>' + b.id] = { s: Math.round(d * 150), trafic: true }; }
  const W = C.creer({ points: P, trajet: (a, b) => M[a + '>' + b], distance: (a, b) => D[a + '>' + b] });
  const maison = { x: 13, y: 6 }, kmM = id => { const p = P.find(x => x.id === id); return Math.round(Math.hypot(p.x - maison.x, p.y - maison.y) * 1000); };   // prise en charge et fin : Paris 19e
  const opts = { departMin: m('19:00'), depart: id => ({ s: kmM(id) * 0.15, trafic: true }), retour: id => ({ s: kmM(id) * 0.15, trafic: true }), retourMax: m('23:30'), kmDepart: kmM, kmFin: kmM };
  const o = W.optimal(10, opts), toi = ['neuilly', 'asnieres', 'p7', 'p20', 'p19'];
  const kmT = t => W.kmDe(t, opts);
  ok(o.length === 5 && W.evaluer(o, 10, Object.assign({ ordre: true }, opts)).aLHeure && kmT(o) <= kmT(toi) + 1e-6, 'les 5 allumages, en une boucle sans zigzag : ' + o.join(' → ') + ' (' + kmT(o).toFixed(1) + ' km ; ton ordre : ' + kmT(toi).toFixed(1) + ' km)', [o, kmT(o), kmT(toi)]);
}

console.log('— Économie de route : un allumage lointain n\'entre que s\'il vaut le détour');
{
  // A (Paris) 18h, B (Paris) 19h, X (Essonne, 40 km) 18h30 : faisable à l'heure, mais 80 km aller-retour pour un allumage de plus
  const P = [{ id: 'A', min: m('18:00') }, { id: 'X', min: m('18:30') }, { id: 'B', min: m('19:30') }];
  const M = { 'A>X': s(25), 'X>B': s(50), 'A>B': s(10) }, D = { 'A>X': 40000, 'X>B': 40000, 'A>B': 3000 };
  const W = C.creer({ points: P, trajet: (a, b) => M[a + '>' + b] != null ? M[a + '>' + b] : null, distance: (a, b) => D[a + '>' + b] });
  ok(JSON.stringify(W.optimal(10)) === '["A","B"]', 'pas de crochet de 80 km par l\'Essonne pour un seul allumage', W.optimal(10));
  const P2 = P.map(p => p.id === 'X' ? Object.assign({}, p, { grand: true }) : p), D2 = { 'A>X': 15000, 'X>B': 15000, 'A>B': 3000 };
  const W2 = C.creer({ points: P2, trajet: (a, b) => M[a + '>' + b] != null ? M[a + '>' + b] : null, distance: (a, b) => D2[a + '>' + b] });
  const W3 = C.creer({ points: P, trajet: (a, b) => M[a + '>' + b] != null ? M[a + '>' + b] : null, distance: (a, b) => D2[a + '>' + b] });
  ok(W2.optimal(10).includes('X') && !W3.optimal(10).includes('X'), 'grand allumage privilégié : 30 km de détour acceptés pour lui, pas pour un allumage ordinaire', [W2.optimal(10), W3.optimal(10)]);
  ok(JSON.stringify(W.incompatibles('X', ['A', 'B'], 5)) === '[]' && JSON.stringify(W.incompatibles('B', ['X'], 15)) === '["X"]', 'explication d\'un ajout impossible : X et B ne tiennent pas ensemble (50 min de route pour 1 h)', W.incompatibles('B', ['X'], 10));
}

console.log('— Règle de Yarone : sur place 15 min AVANT chaque allumage, quoi qu\'il arrive');
{
  const P = [{ id: 'A', min: m('18:00') }, { id: 'B', min: m('19:00') }, { id: 'C', min: m('19:00') }];
  const M = { 'A>B': s(20), 'A>C': s(35) };   // A → B : 20 min ; A → C : 35 min
  const W = C.creer({ points: P, avanceMin: 15, trajet: (a, b) => M[a + '>' + b] != null ? M[a + '>' + b] : null });
  // A 18h00, on repart à 18h15 : B arrivée 18h35 (25 min d'avance, ok) ; C arrivée 18h50 (10 min d'avance : refusé)
  ok(W.evaluer(['A', 'B'], 15, { ordre: true }).aLHeure && !W.evaluer(['A', 'C'], 15, { ordre: true }).aLHeure, '10 min d\'avance ne suffit pas : il en faut 15');
  const e = W.evaluer(['A', 'B'], 15, { ordre: true, avance: 15 });
  ok(e.arrets[1].arriveePrevue === m('18:45') && e.arrets[0].departPrevu === m('18:25'), 'on vise d\'arriver 15 min avant (18h45 pour 19h00) : repartir de A à 18h25, pas 1 h d\'attente devant B', e.arrets);
  ok(JSON.stringify(W.optimal(15)) === '["A","B"]', 'la tournée ne garde que les allumages tenus avec 15 min d\'avance', W.optimal(15));
}

console.log('— Grands pile (15 min avant), petits souples (jusqu\'à 45 min après le début)');
{
  const P = [{ id: 'G', min: m('19:00'), grand: true, avanceMin: 15 }, { id: 'p', min: m('19:00'), fin: m('19:00') + 45 + 15, avanceMin: 0 }];
  const W = C.creer({ points: P, avanceMin: 15, trajet: () => s(10) });
  const e = W.evaluer(['G', 'p'], 15, { ordre: true, avance: 15 });
  ok(e.aLHeure && e.arrets[0].arriveePrevue === m('18:45') && e.arrets[1].arrivee === m('19:25'), 'grand à 18h45 pour 19h00, puis le petit de 19h00 à 19h25 (pendant son allumage)', e.arrets);
  ok(!W.evaluer(['p', 'G'], 15, { ordre: true }).aLHeure, 'mais jamais le grand en retard : petit puis grand à la même heure refusé');
}

console.log('— Catalogue du soir : toutes les tournées, comparé à la force brute (tous les sous-ensembles × toutes les permutations, 150 soirs au hasard)');
{
  let graine = 31; const alea = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
  const perms = a => a.length <= 1 ? [a] : a.flatMap((x, i) => perms(a.slice(0, i).concat(a.slice(i + 1))).map(r => [x].concat(r)));
  let memesEnsembles = 0, memeOrdre = 0, memeVerdict = 0, total = 0, verdicts = 0;
  for (let n = 0; n < 150; n++) {
    const k = 3 + Math.floor(alea() * 4), P = [], M = {};
    for (let i = 0; i < k; i++) { const d = 17 * 60 + Math.floor(alea() * 10) * 15, g = alea() < 0.2; P.push({ id: 'p' + i, min: d, fin: g ? d : d + 60, avanceMin: g ? 15 : 0, grand: g, x: alea() * 14, y: alea() * 10 }); }
    for (const a of P) for (const b of P) if (a !== b && alea() < 0.9) M[a.id + '>' + b.id] = { s: Math.round((4 + Math.hypot(a.x - b.x, a.y - b.y) * 3 + alea() * 6) * 60), trafic: true };
    const H0 = { x: 12, y: 8 }, vol = (a, b) => { const A = P.find(p => p.id === a), B = P.find(p => p.id === b); return Math.hypot(A.x - B.x, A.y - B.y); }, vh = id => { const A = P.find(p => p.id === id); return Math.hypot(A.x - H0.x, A.y - H0.y); };
    const W = C.creer({ points: P, avanceMin: 15, trajet: (a, b) => M[a + '>' + b] != null ? M[a + '>' + b] : null });
    const dep = id => ({ s: Math.round(vh(id) * 3 * 60), trafic: true }), o = { ordre: true, depart: dep, departMin: 16 * 60 + 30 };
    const cat = W.catalogue(15, { depart: dep, departMin: 16 * 60 + 30, vol, volDepart: vh, volFin: vh });
    const Lg = t => vh(t[0]) + t.slice(1).reduce((a, id, i) => a + vol(t[i], id), 0) + vh(t[t.length - 1]);
    // force brute
    const brut = new Map();
    for (let msk = 1; msk < (1 << k); msk++) { const ids = P.filter((_, i) => msk & (1 << i)).map(p => p.id); let bF = null, bL = Infinity;
      for (const t of perms(ids)) { const l = Lg(t); if (l < bL) bL = l; if (W.evaluer(t, 15, o).aLHeure && (!bF || l < bF.L - 1e-9)) bF = { L: l, t }; }
      if (bF) brut.set(ids.slice().sort().join(','), { L: bF.L, opt: bL }); }
    const vus = new Map(cat.tours.map(t => [t.ids.slice().sort().join(','), t]));
    total++; if (vus.size === brut.size && [...brut.keys()].every(c => vus.has(c))) memesEnsembles++;
    let okO = true, okV = true;
    for (const [c, b] of brut) { const t = vus.get(c); if (!t) continue; if (Math.abs(t.L - b.L) > 1e-6 || !W.evaluer(t.ids, 15, o).aLHeure) okO = false; cat.juger(t); verdicts++; if (Math.abs(t.opt - b.opt) > 1e-6 || t.logique !== (b.L - b.opt <= Math.max(2, 0.12 * b.opt) + 1e-9)) okV = false; }
    if (okO) memeOrdre++; if (okV) memeVerdict++;
  }
  ok(memesEnsembles === total, 'exactement les mêmes ensembles d\'arrêts possibles que la force brute : ' + memesEnsembles + '/' + total, memesEnsembles);
  ok(memeOrdre === total, 'pour chaque ensemble, l\'ordre gardé est tenable à l\'heure et c\'est le plus court sur la carte : ' + memeOrdre + '/' + total, memeOrdre);
  ok(memeVerdict === total, 'verdict « logique / zigzag » identique à la force brute (' + verdicts + ' tournées jugées)', memeVerdict);
}

console.log('— Tournée logique sur la carte : les exemples de Yarone');
{
  // Paris vu de haut (km) : maison 19e (NE), Neuilly (O), Villette (NE), Étoile (O), Pré-Saint-Gervais (NE), 7e (SO), Asnières (NO), 20e (E)
  const X = { neuilly: [0, 5], villette: [10, 8], etoile: [2.5, 4.5], psg: [11, 5.5], p7: [3, 2], asnieres: [1.5, 8], p20: [11, 4] }, M0 = [9.5, 6];
  const mk = (id, h, fenetre) => ({ id, min: m(h), fin: m(h) + fenetre, avanceMin: 0 });
  const vol = (a, b) => Math.hypot(X[a][0] - X[b][0], X[a][1] - X[b][1]), vh = id => Math.hypot(X[id][0] - M0[0], X[id][1] - M0[1]);
  const W = C.creer({ points: Object.keys(X).map(id => mk(id, '17:00', 600)), trajet: (a, b) => ({ s: 60, trafic: true }) });   // heures très larges : seul l'ordre sur la carte compte
  const cat = W.catalogue(1, { vol, volDepart: vh, volFin: vh, maxSuites: 4000000 });
  const juge = ids => { const t = cat.tours.find(x => x.ids.slice().sort().join() === ids.slice().sort().join()); return t ? cat.juger(t) : null; };
  const pp = juge(['neuilly', 'villette', 'etoile', 'psg', 'p7']);
  ok(pp && pp.logique, 'parmi les ordres possibles, le catalogue garde le plus court : ' + (pp ? pp.ids.join(' → ') + ' (' + pp.L.toFixed(1) + ' km à vol d\'oiseau)' : ''), pp);
  ok(pp && pp.ids.join() !== 'neuilly,villette,etoile,psg,p7', 'et ce n\'est pas l\'ordre en zigzag Neuilly → Villette → Étoile → Pré-Saint-Gervais → 7e');
  // mêmes arrêts, mais les heures imposent le zigzag : la tournée existe, elle est jugée ZIGZAG
  const Wz = C.creer({ points: [mk('neuilly', '16:00', 0), mk('villette', '16:30', 0), mk('etoile', '17:00', 0), mk('psg', '17:30', 0), mk('p7', '18:00', 0)], trajet: () => ({ s: 300, trafic: true }) });
  const cz = Wz.catalogue(5, { vol, volDepart: vh, volFin: vh }), z = cz.tours.find(t => t.n === 5);
  ok(z && cz.juger(z).logique === false && z.exces > 15, 'quand les heures imposent Neuilly → Villette → Étoile → Pré-Saint-Gervais → 7e : jugée zigzag (' + (z ? z.exces.toFixed(0) : '?') + ' km de trop)', z);
  ok(cz.meilleure({ logique: true }) && cz.meilleure({ logique: true }).n < 5, 'la meilleure tournée LOGIQUE en fait moins, mais sans retour en arrière : ' + (cz.meilleure({ logique: true }) || { ids: [] }).ids.join(' → '));
  const boucle = juge(['asnieres', 'p7', 'p20']);
  ok(boucle && boucle.logique, 'l\'ordre voulu par Yarone (Asnières, 7e, 20e, retour 19e) est une tournée logique : ' + (boucle ? boucle.ids.join(' → ') : ''));
  ok(cat.meilleure({ exiges: ['neuilly'], exclus: ['villette'], logique: true }).ids.indexOf('villette') < 0 && cat.meilleure({ parmi: ['neuilly', 'etoile', 'p7'] }).n === 3, 'filtres : allumages exigés, retirés, « seulement parmi »');
}

console.log('\n' + pass + ' ok, ' + fail + ' échec');
process.exit(fail ? 1 : 0);
