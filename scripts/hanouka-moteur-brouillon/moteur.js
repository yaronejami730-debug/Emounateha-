/* Tournée de Hanouka — LE moteur de tournée. Il n'y en a qu'un : ce fichier (page et tests utilisent le même).
 *
 * Trois règles, dans cet ordre :
 *  1. L'HEURE. Un arrêt est soit un ALLUMAGE (on arrive avant le début : 15 min avant, obligatoire pour un grand allumage ; on repart
 *     15 min après le début), soit un PASSAGE (l'allumage a déjà commencé quand on arrive, au plus tard `passageMax` min après le début ;
 *     on reste `passageSejour` min). Un grand allumage n'est jamais un passage. Conséquence : deux allumages de la même heure ne peuvent
 *     pas être tous les deux « à l'heure » dans la même tournée.
 *  2. LA CARTE. On avance de proche en proche, sans jamais revenir en arrière :
 *     a. jamais plus de `sautKm` entre deux arrêts qui se suivent ;
 *     b. aucun arrêt ne fait faire un aller-retour (détour de plus de `detourKm` par rapport à la ligne directe entre l'arrêt d'avant
 *        et celui d'après) ;
 *     c. le trajet ne se recoupe jamais lui-même ;
 *     d. on ne se rapproche pas d'un arrêt déjà fait (plus de `reculKm`), sauf pour un arrêt placé sur le chemin du retour.
 *  3. LE CHOIX. Parmi TOUTES les suites d'arrêts qui respectent 1 et 2 (elles sont toutes passées en revue), on garde celle qui a le
 *     plus d'arrêts ; à égalité celle qui a le grand allumage, puis le plus d'allumages à l'heure, puis le moins de kilomètres.
 */
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique(); else racine.Tournee = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var REGLES = {
    avance: 15,          // minutes d'avance visées (obligatoires pour un grand allumage)
    sejour: 15,          // on reste jusqu'à 15 min après le début de l'allumage
    passageMax: 60,      // passage : arrivée au plus tard 60 min après le début (l'allumage est encore en cours)
    passageSejour: 10,   // durée d'un passage
    sautKm: 5,           // deux arrêts qui se suivent : au plus 5 km à vol d'oiseau
    detourKm: 2.5,       // aller-retour maximal toléré pour un arrêt
    reculKm: 1,          // on ne revient pas de plus de 1 km vers un arrêt déjà fait (sauf sur le chemin du retour)
    maxSuites: 2000000   // garde-fou du passage en revue
  };

  function volKm(a, b) { return Math.hypot((a.lat - b.lat) * 111.2, (a.lon - b.lon) * 73.3); }

  /* o.points : [{ id, debut (minutes depuis minuit), grand, lat, lon, auber }]
   * o.duree(a, b) : minutes de porte à porte entre deux allumages (stationnement compris), ou null si inconnu
   * o.dureeDepart(id), o.dureeRetour(id) : pareil depuis la prise en charge / vers la fin de tournée
   * o.metres(a, b), o.metresDepart(id), o.metresRetour(id) : distance par la route (facultatif, pour l'affichage)
   * o.depart, o.fin : { lat, lon } ; o.departMin : heure avant laquelle la voiture ne roule pas (samedi), ou null
   * o.regles : pour changer une règle (tests) */
  function creer(o) {
    var R = {}, k;
    for (k in REGLES) R[k] = REGLES[k];
    for (k in (o.regles || {})) R[k] = o.regles[k];
    var P = o.points.slice(), N = P.length, IDX = {};
    P.forEach(function (p, i) { IDX[p.id] = i; });
    var departMin = o.departMin == null ? null : o.departMin;

    // tables : durées (minutes) et distances à vol d'oiseau (km), calculées une fois
    var D = [], V = [], D0 = [], DF = [], V0 = [], VF = [];
    var xy = function (p) { return { x: p.lon * 73.3, y: p.lat * 111.2 }; }, XY = P.map(xy), XY0 = o.depart ? xy(o.depart) : null;
    for (var i = 0; i < N; i++) {
      D.push([]); V.push([]);
      for (var j = 0; j < N; j++) { D[i].push(i === j ? 0 : o.duree(P[i].id, P[j].id)); V[i].push(volKm(P[i], P[j])); }
      D0.push(o.dureeDepart(P[i].id)); DF.push(o.dureeRetour(P[i].id));
      V0.push(o.depart ? volKm(o.depart, P[i]) : 0); VF.push(o.fin ? volKm(P[i], o.fin) : 0);
    }

    // l'heure d'arrivée au plus tôt décide de tout : allumage (à l'heure), passage (en cours) ou impossible
    function arriver(i, tot) {
      var p = P[i];
      if (tot <= p.debut - (p.grand ? R.avance : 0)) { var a = Math.max(tot, p.debut - R.avance); return { type: 'allumage', arrivee: a, depart: p.debut + R.sejour }; }
      if (!p.grand && tot <= p.debut + R.passageMax) return { type: 'passage', arrivee: tot, depart: tot + R.passageSejour };
      return null;
    }
    var premier = function (i) { return D0[i] == null ? null : arriver(i, departMin == null ? -Infinity : departMin + D0[i]); };

    /* Déroule une suite d'arrêts (liste d'identifiants, dans l'ordre) : heures d'arrivée et de départ de chacun.
     * → { ok, arrets, priseEnCharge, retour, conduite, attente } ou { ok: false, raison, id, ... } au premier arrêt intenable. */
    function simuler(ids) {
      var arrets = [], t = null, prec = -1, conduite = 0;
      for (var n = 0; n < ids.length; n++) {
        var i = IDX[ids[n]]; if (i == null) return { ok: false, raison: 'inconnu', id: ids[n] };
        var p = P[i], d = prec < 0 ? D0[i] : D[prec][i]; if (d == null) return { ok: false, raison: 'trajet', id: p.id };
        var tot = prec < 0 ? (departMin == null ? -Infinity : departMin + d) : t + d, a = arriver(i, tot);
        if (!a) return { ok: false, raison: p.grand && tot <= p.debut + R.passageMax ? 'grand' : 'tard', id: p.id, avant: prec < 0 ? null : P[prec].id, auPlusTot: tot, limite: p.grand ? p.debut - R.avance : p.debut + R.passageMax, arrets: arrets };
        arrets.push({ id: p.id, type: a.type, debut: p.debut, grand: !!p.grand, arrivee: a.arrivee, depart: a.depart, trajet: d,
          avance: Math.max(0, p.debut - a.arrivee), retard: Math.max(0, a.arrivee - p.debut), attente: isFinite(tot) ? a.arrivee - tot : 0 });
        conduite += d; t = a.depart; prec = i;
      }
      if (!arrets.length) return { ok: true, arrets: [], priseEnCharge: null, retour: null, conduite: 0 };
      // heure réelle de départ de chaque arrêt : on ne part que pour arriver à l'heure voulue au suivant (l'attente se passe sur place, pas dans la voiture)
      for (n = 0; n < arrets.length - 1; n++) arrets[n].repartir = arrets[n + 1].arrivee - arrets[n + 1].trajet;
      var dernier = arrets[arrets.length - 1], ret = DF[prec];
      dernier.repartir = dernier.depart;
      return { ok: true, arrets: arrets, priseEnCharge: arrets[0].arrivee - arrets[0].trajet, retour: ret == null ? null : dernier.depart + ret,
        dureeRetour: ret, conduite: conduite + (ret || 0) };
    }

    function croise(a, b, c, d) {   // les segments ab et cd se coupent-ils ?
      var o = function (p, q, r) { return (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); };
      return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
    }
    /* Règle 2 : peut-on ajouter l'arrêt j au bout de la suite s (indices) ? `retour` = la tournée est déjà sur le chemin du retour.
     * → { defaut: null | { type: 'saut' | 'detour' | 'croise' | 'recul', km, id (arrêt en cause) }, retour } */
    function ajout(s, j, retour) {
      var n = s.length; if (!n) return { defaut: null, retour: false };
      var i = s[n - 1], k, m;
      if (V[i][j] > R.sautKm) return { defaut: { type: 'saut', km: V[i][j], id: P[j].id, de: P[i].id } };
      if (n > 1) { var dt = V[s[n - 2]][i] + V[i][j] - V[s[n - 2]][j]; if (dt > R.detourKm) return { defaut: { type: 'detour', km: dt, id: P[i].id, de: P[s[n - 2]].id, vers: P[j].id } }; }
      for (k = 0; k < n - 1; k++) { var a = k ? XY[s[k - 1]] : XY0; if (a && croise(a, XY[s[k]], XY[i], XY[j])) return { defaut: { type: 'croise', km: V[i][j], id: P[j].id, de: P[i].id } }; }
      var surLeRetour = V[i][j] + VF[j] - VF[i] <= R.detourKm;
      if (retour) return surLeRetour ? { defaut: null, retour: true } : { defaut: { type: 'recul', km: V[i][j] + VF[j] - VF[i], id: P[j].id } };
      var recul = 0, vers = null;
      for (k = 0; k < n - 1; k++) { var loin = 0; for (m = k + 1; m < n; m++) loin = Math.max(loin, V[s[k]][s[m]]); if (loin - V[s[k]][j] > recul) { recul = loin - V[s[k]][j]; vers = P[s[k]].id; } }
      if (recul > R.reculKm) return surLeRetour ? { defaut: null, retour: true } : { defaut: { type: 'recul', km: recul, id: P[j].id, vers: vers } };
      return { defaut: null, retour: false };
    }
    /* La carte : la suite avance-t-elle de proche en proche ? `coupes` = positions où un saut est voulu (liaison entre deux tournées enchaînées).
     * → { ok, defauts: [{ type, id, km… }], km (à vol d'oiseau, prise en charge → arrêts → fin), approche (km de la prise en charge au 1er arrêt) } */
    function carte(ids, coupes) {
      var x = ids.map(function (id) { return IDX[id]; }), defauts = [], km = x.length ? V0[x[0]] : 0, s = [], retour = false;
      for (var n = 0; n < x.length; n++) {
        if (n) km += V[x[n - 1]][x[n]];
        if (coupes && coupes.indexOf(n) >= 0) { s = []; retour = false; }   // une liaison : la tournée suivante est jugée pour elle-même
        var r = ajout(s, x[n], retour); if (r.defaut) defauts.push(r.defaut); else retour = r.retour;
        s.push(x[n]);
      }
      if (x.length) km += VF[x[x.length - 1]];
      return { ok: !defauts.length, defauts: defauts, km: km, approche: x.length ? V0[x[0]] : 0 };
    }

    /* Passe en revue TOUTES les suites d'arrêts tenables (règles 1 et 2). Pour un même ensemble d'arrêts, garde le meilleur ordre.
     * → liste triée de { ids, n, allumages, passages, grand, auber, retard, vol } (règle 3) */
    var cache = null;
    function catalogue() {
      if (cache) return cache;
      var garde = new Map(), suites = 0, complet = true, suite = [], pris = new Array(N).fill(false);
      function noter(nA, grand, auber, retard, vol) {
        var loin = V0[suite[0]] > R.sautKm;
        var cle = suite.slice().sort(function (a, b) { return a - b; }).join(','), v = garde.get(cle), volT = vol + VF[suite[suite.length - 1]];
        if (!v || nA > v.allumages || (nA === v.allumages && (retard < v.retard || (retard === v.retard && volT < v.vol))))
          garde.set(cle, { x: suite.slice(), n: suite.length, allumages: nA, passages: suite.length - nA, grand: grand, auber: auber, retard: retard, vol: volT, loin: loin });
      }
      function suivre(i, a, nA, grand, auber, retard, vol, retour) {
        if (++suites > R.maxSuites) { complet = false; return; }
        suite.push(i); pris[i] = true;
        nA += a.type === 'allumage' ? 1 : 0; grand = grand || !!P[i].grand; auber = auber || !!P[i].auber; retard += Math.max(0, a.arrivee - P[i].debut);
        noter(nA, grand, auber, retard, vol);
        for (var j = 0; j < N && complet; j++) {
          if (pris[j] || D[i][j] == null) continue;
          var b = arriver(j, a.depart + D[i][j]); if (!b) continue;
          var g = ajout(suite, j, retour); if (!g.defaut) suivre(j, b, nA, grand, auber, retard, vol + V[i][j], g.retour);
        }
        suite.pop(); pris[i] = false;
      }
      for (var i = 0; i < N && complet; i++) { var a = premier(i); if (a) suivre(i, a, 0, false, false, 0, V0[i], false); }
      var tours = Array.from(garde.values());
      tours.forEach(function (t) { t.ids = t.x.map(function (i) { return P[i].id; }); delete t.x; });
      tours.sort(ordre);
      return (cache = { tours: tours, suites: suites, complet: complet });
    }
    // règle 3
    function ordre(a, b) { return b.n - a.n || (b.grand ? 1 : 0) - (a.grand ? 1 : 0) || b.allumages - a.allumages || a.retard - b.retard || a.vol - b.vol; }

    /* Les tournées du catalogue qui répondent à une demande : f.avec (tous présents), f.sans (aucun présent), f.parmi (seulement ceux-là), f.auber (au moins un à Aubervilliers), f.proche (1er arrêt à moins de `sautKm` de la prise en charge) */
    function chercher(f) {
      f = f || {};
      var avec = f.avec || [], sans = {}, parmi = f.parmi ? {} : null;
      (f.sans || []).forEach(function (id) { sans[id] = 1; }); if (parmi) f.parmi.forEach(function (id) { parmi[id] = 1; });
      return catalogue().tours.filter(function (t) {
        if (f.auber && !t.auber) return false;
        if (f.proche && t.loin) return false;
        for (var n = 0; n < avec.length; n++) if (t.ids.indexOf(avec[n]) < 0) return false;
        for (n = 0; n < t.ids.length; n++) { if (sans[t.ids[n]]) return false; if (parmi && !parmi[t.ids[n]]) return false; }
        return true;
      });
    }
    function meilleure(f) { var l = chercher(f); return l.length ? l[0] : null; }

    /* Découpe une suite en tronçons de proche en proche (coupure à chaque saut de plus de `sautKm`) */
    function troncons(ids) {
      var res = [], cur = [];
      ids.forEach(function (id, n) { if (n && V[IDX[ids[n - 1]]][IDX[id]] > R.sautKm) { res.push(cur); cur = []; } cur.push(id); });
      if (cur.length) res.push(cur);
      return res;
    }

    return { regles: R, points: P, simuler: simuler, carte: carte, catalogue: catalogue, chercher: chercher, meilleure: meilleure, troncons: troncons, ordre: ordre,
      vol: function (a, b) { return V[IDX[a]][IDX[b]]; } };
  }

  var versMin = function (h) { var m = /^(\d{1,2}):(\d{2})/.exec(h || ''); return m ? +m[1] * 60 + +m[2] : null; };
  var heure = function (min) { if (min == null || !isFinite(min)) return ''; min = Math.round(min); return Math.floor(min / 60) + 'h' + ('0' + ((min % 60 + 60) % 60)).slice(-2); };
  // durée d'un trajet enregistré [secondes, mètres, tracé, trafic ?] → minutes de porte à porte : trafic prévu (ou +30 % sans trafic), minute supérieure, + 5 min pour se garer
  var GARER = 5;
  var minutes = function (t) { return t ? Math.ceil(t[0] * (t[3] ? 1 : 1.3) / 60) + GARER : null; };

  return { REGLES: REGLES, GARER: GARER, creer: creer, volKm: volKm, versMin: versMin, heure: heure, minutes: minutes };
});
