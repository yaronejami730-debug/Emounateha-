/* Tournée de Hanouka — moteur de calcul de la tournée (aucun appel réseau : tout se calcule dans la page).
   Utilisé par la page (window.Circuit) et par les tests (require).

   Points : { id, min (début de l'allumage, minutes depuis minuit, heure de Paris) ou null si horaire à confirmer,
   fin (jusqu'à quand on peut passer, minutes ; absent = début : il faut alors y être à l'heure pile), grand, aubervilliers }.
   On passe pendant la fenêtre [début, fin] : arrivée au plus tard à « fin − temps sur place » ; arrivé avant le début, on attend le début.

   trajet(a, b) : durée en secondes (null si inconnue). Un nombre = durée SANS trafic (OSRM) → × 1,3 pour le trafic du soir ;
   { s, trafic: true } = durée AVEC le trafic prévu à l'heure du trajet (Mapbox) → gardée telle quelle. Puis + 5 min (rejoindre la voiture, se garer).
   distance(a, b) : mètres (pour économiser la route). */
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else racine.Circuit = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var MAJORATION = 1.3, FIXE = 5;
  var dureeRetenue = function (x) {
    if (x == null) return null;
    var s = typeof x === 'object' ? x.s : x, m = typeof x === 'object' && x.trafic ? 1 : MAJORATION;
    return s == null || !isFinite(s) ? null : Math.ceil(s * m / 60) + FIXE;
  };
  var hhmm = function (m) { m = Math.round(m); var h = Math.floor(m / 60), x = ((m % 60) + 60) % 60; return (h < 10 ? '0' : '') + (h % 24) + 'h' + (x < 10 ? '0' : '') + x; };
  var versMin = function (h) { if (!h) return null; var p = String(h).split(':'); return +p[0] * 60 + +p[1]; };
  // coût d'un trajet en « km » : au-delà de 8 km, chaque km compte double (une traversée de Paris pour un seul allumage ne vaut pas le coup)
  var cout = function (km) { return km + Math.max(0, km - 8); };
  var copie = function (o, x) { var r = {}, k; for (k in (o || {})) r[k] = o[k]; for (k in (x || {})) r[k] = x[k]; return r; };

  function creer(options) {
    var points = options.points, trajet = options.trajet, parId = {}, rang = {};
    points.forEach(function (p, i) { parId[p.id] = p; rang[p.id] = i; });
    var duree = function (a, b) { return dureeRetenue(trajet(a, b)); };
    var dist = options.distance || function () { return null; };
    var finDe = function (p) { return p.fin != null && p.fin >= p.min ? p.fin : p.min; };
    var AV = options.avanceMin || 0;   // arriver au moins AV min avant le début (règle de Yarone : 15 min)
    var spDe = function (p, surPlace) { return p.surPlace != null ? p.surPlace : surPlace; };   // temps sur place propre à l'allumage, sinon celui de la tournée
    var limite = function (p, surPlace) { return Math.max(p.min, finDe(p) - spDe(p, surPlace)) - (p.avanceMin != null ? p.avanceMin : AV); };   // chaque allumage peut avoir sa propre avance   // arrivée au plus tard : au début, ou assez tôt pour rester « sur place » avant la fin
    var trier = function (ids) {
      return ids.filter(function (id) { return parId[id] && parId[id].min != null; })
        .sort(function (a, b) { return parId[a].min - parId[b].min || rang[a] - rang[b]; });
    };

    // une tournée, dans l'ORDRE DE VISITE si o.ordre (sinon triée par heure de début) → pour chaque arrêt : arrivée, début de la visite
    // (attente si en avance), retard, marge, heure limite pour repartir ; départ de la prise en charge, retour, minutes de conduite.
    // o : { depart: fn(id) → durée, departMin: minutes (sortie de Chabbat, heure de départ choisie), retour: fn(id) → durée, ordre: true }
    function evaluer(ids, surPlace, o) {
      if (typeof o === 'function') o = { depart: o }; o = o || {};
      var L = o.ordre ? ids.filter(function (id) { return parId[id] && parId[id].min != null; }) : trier(ids), arrets = [], ok = true;
      var td0 = o.depart && L.length ? dureeRetenue(o.depart(L[0])) : null, t = null, conduite = td0 || 0;
      for (var i = 0; i < L.length; i++) {
        var p = parId[L[i]], f = finDe(p), lim = limite(p, surPlace), a = { id: p.id, heure: p.min, fin: f, arrivee: p.min, debut: p.min, retard: 0, marge: null, versSuivant: null, departAuPlusTard: null, trajetInconnu: false };
        if (i === 0) { a.arrivee = Math.min(p.min - (o.avance != null ? o.avance : 0), lim); if (td0 != null && o.departMin != null && a.arrivee - td0 < o.departMin) a.arrivee = o.departMin + td0; }
        else {
          var prec = arrets[i - 1], d = duree(prec.id, p.id);
          if (d == null) { a.trajetInconnu = true; a.arrivee = Infinity; } else { a.arrivee = t + d; conduite += d; }
          prec.versSuivant = d;
          prec.departAuPlusTard = d == null ? null : lim - d;
        }
        a.debut = Math.max(a.arrivee, p.min);
        a.marge = lim - a.arrivee;
        if (a.arrivee > lim) { a.retard = Math.ceil(a.arrivee - lim); ok = false; }
        a.surPlace = spDe(p, surPlace); a.departAuPlusTot = a.debut + a.surPlace;
        t = a.departAuPlusTot;
        arrets.push(a);
      }
      // horaire PRÉVU : on vise d'arriver « o.avance » min avant le début (10 par défaut), jamais plus tôt ; s'il y a du temps libre,
      // on reste plus longtemps à l'allumage précédent (on ne poireaute pas 1 h devant le suivant). Au plus tôt, on repart à début + temps sur place.
      var av = o.avance != null ? o.avance : 10;
      arrets.forEach(function (a, i) {
        a.arriveePrevue = isFinite(a.arrivee) ? Math.max(a.arrivee, Math.min(a.heure - av, a.fin - a.surPlace)) : a.arrivee;
        a.avance = Math.max(0, Math.round(a.heure - a.arriveePrevue));
        if (i > 0) { var pr = arrets[i - 1]; pr.departPrevu = pr.versSuivant == null ? null : a.arriveePrevue - pr.versSuivant; }
      });
      var res = { arrets: arrets, aLHeure: ok, departConseille: null, trajetDepart: null, trajetRetour: null, retour: null, conduite: conduite };
      if (o.depart && arrets.length) { res.trajetDepart = td0; res.departConseille = td0 == null ? null : arrets[0].arriveePrevue - td0; }
      if (o.retour && arrets.length) { var z = arrets[arrets.length - 1], tr = dureeRetenue(o.retour(z.id)); res.trajetRetour = tr; if (tr != null) res.conduite += tr; res.retour = tr == null || !isFinite(z.arrivee) ? null : z.departAuPlusTot + tr; }
      return res;
    }
    var valide = function (e, o) { return e.aLHeure && (o.retourMax == null || e.retour == null || e.retour <= o.retourMax) && (o.conduiteMax == null || e.conduite <= o.conduiteMax); };

    // l'ajouter sans rien retirer, à la meilleure place (toutes les places essayées) → la nouvelle tournée, ou null
    function inserer(ids, id, surPlace, o) {
      var p = parId[id]; if (!p || p.min == null || ids.indexOf(id) >= 0) return null;
      var oo = copie(o, { ordre: true }), best = null;
      for (var i = 0; i <= ids.length; i++) {
        var t = ids.slice(0, i).concat([id], ids.slice(i)), e = evaluer(t, surPlace, oo);
        if (valide(e, oo)) { var k = kmDe(t, oo); if (!best || k < best.k) best = { t: t, k: k }; }
      }
      return best ? best.t : null;
    }
    function ajoutable(ids, id, surPlace, o) { return !!inserer(ids, id, surPlace, o); }
    var kmM = function (m) { return m == null || !isFinite(m) ? 0 : m / 1000; };
    function kmDe(t, o) {   // km de la tournée, prise en charge et fin comprises
      if (!t.length) return 0;
      var k = (o.kmDepart ? kmM(o.kmDepart(t[0])) : 0) + (o.kmFin ? kmM(o.kmFin(t[t.length - 1])) : 0);
      for (var i = 1; i < t.length; i++) k += kmM(dist(t[i - 1], t[i]));
      return k;
    }

    // TOURNÉE OPTIMALE. Contraintes : chaque arrêt pendant son allumage ; contient les allumages choisis à la main (opts.exiges) et,
    // si l'option est cochée, un allumage d'Aubervilliers ; jamais un allumage retiré (opts.exclus) ; départ de la prise en charge après
    // opts.departMin ; retour avant opts.retourMax ; au plus opts.conduiteMax minutes de conduite (prise en charge et retour compris).
    // Objectif : le plus d'allumages pour le moins de route. Chaque allumage « vaut » opts.valeur km (15 par défaut), un grand allumage
    // opts.bonusGrand km de plus (40) ; on retire le coût des trajets (km, et double au-delà de 8 km par trajet), prise en charge et fin comprises.
    // 1) recherche EXACTE par étiquettes (toutes les tournées, dans tous les ordres de visite, en ne gardant que les étiquettes non dominées) ;
    // 2) si les fenêtres sont si larges que l'exploration devient énorme : recherche par améliorations successives (insertion, retrait,
    //    déplacement, inversion de segments), relancée plusieurs fois au hasard ; la meilleure tournée trouvée est gardée.
    function optimal(surPlace, opts) {
      opts = opts || {};
      var V = opts.valeur != null ? opts.valeur : 15, BG = opts.bonusGrand != null ? opts.bonusGrand : 40;
      var exclus = opts.exclus || [];
      var N = points.filter(function (p) { return p.min != null && exclus.indexOf(p.id) < 0; }).sort(function (a, b) { return a.min - b.min || rang[a.id] - rang[b.id]; });
      if (N.length > 30) N = N.slice(0, 30);
      var idx = {}; N.forEach(function (p, i) { idx[p.id] = i; });
      var exiges = (opts.exiges || []).filter(function (id) { return idx[id] != null; });
      var D = N.map(function (a) { return N.map(function (b) { return a === b ? null : duree(a.id, b.id); }); });
      var K = N.map(function (a) { return N.map(function (b) { return a === b ? 0 : cout(kmM(dist(a.id, b.id))); }); });
      var GAIN = N.map(function (p) { return V + (p.grand ? BG : 0); }), LIM = N.map(function (p) { return limite(p, surPlace); });
      var TD = N.map(function (p) { return opts.depart ? dureeRetenue(opts.depart(p.id)) : 0; }), TR = N.map(function (p) { return opts.retour ? dureeRetenue(opts.retour(p.id)) : 0; });
      var KD = N.map(function (p) { return opts.kmDepart ? cout(kmM(opts.kmDepart(p.id))) : 0; }), KF = N.map(function (p) { return opts.kmFin ? cout(kmM(opts.kmFin(p.id))) : 0; });
      var auberIdx = []; N.forEach(function (p, i) { if (p.aubervilliers) auberIdx.push(i); });

      function score(seq) {   // seq : indices dans N
        if (!seq.length) return 0;
        var s = KD[seq[0]] * -1 - KF[seq[seq.length - 1]];
        for (var i = 0; i < seq.length; i++) { s += GAIN[seq[i]]; if (i) s -= K[seq[i - 1]][seq[i]]; }
        return s;
      }
      function faisable(seq, c) {   // c : { departMin, retourMax, conduiteMax }
        if (!seq.length) return true;
        var j = seq[0], arr = Math.min(N[j].min, LIM[j]), cond = 0;
        if (c.departMin != null && opts.depart) { if (TD[j] == null) return false; arr = Math.max(arr, c.departMin + TD[j]); }
        if (opts.depart && TD[j] != null) cond += TD[j];
        if (arr > LIM[j]) return false;
        var t = Math.max(arr, N[j].min) + surPlace;
        for (var i = 1; i < seq.length; i++) {
          var a = seq[i - 1], b = seq[i], d = D[a][b]; if (d == null) return false;
          cond += d; var x = t + d; if (x > LIM[b]) return false;
          t = Math.max(x, N[b].min) + surPlace;
        }
        var z = seq[seq.length - 1];
        if (opts.retour && TR[z] != null) { cond += TR[z]; if (c.retourMax != null && t + TR[z] > c.retourMax) return false; }
        if (c.conduiteMax != null && cond > c.conduiteMax) return false;
        return true;
      }
      var contientExiges = function (seq) { return exiges.every(function (id) { return seq.indexOf(idx[id]) >= 0; }); };
      var aAuber = function (seq) { return !auberIdx.length || seq.some(function (i) { return auberIdx.indexOf(i) >= 0; }); };

      // 1) exacte
      function exacte(c, exigerAuber) {
        var tas = {}, file = [], n = 0, LIMITE = 60000, masqueEx = 0;
        exiges.forEach(function (id) { masqueEx |= 1 << idx[id]; });
        var ajouter = function (lab) {
          var cle = lab.j + ':' + lab.m, L = tas[cle] || (tas[cle] = []);
          for (var i = 0; i < L.length; i++) if (L[i].sc >= lab.sc - 1e-9 && L[i].t <= lab.t && L[i].c <= lab.c) return;
          tas[cle] = L.filter(function (x) { return !(lab.sc >= x.sc - 1e-9 && lab.t <= x.t && lab.c <= x.c); }); tas[cle].push(lab); file.push(lab); n++;
        };
        for (var j = 0; j < N.length; j++) {
          var arr = Math.min(N[j].min, LIM[j]);
          if (c.departMin != null && opts.depart) { if (TD[j] == null) continue; arr = Math.max(arr, c.departMin + TD[j]); }
          if (arr > LIM[j]) continue;
          ajouter({ j: j, m: 1 << j, t: Math.max(arr, N[j].min) + surPlace, c: TD[j] || 0, sc: GAIN[j] - KD[j], prec: null });
        }
        for (var q = 0; q < file.length; q++) {
          if (n > LIMITE) return { trop: true };
          var L0 = file[q]; if ((tas[L0.j + ':' + L0.m] || []).indexOf(L0) < 0) continue;
          for (var k = 0; k < N.length; k++) {
            if (L0.m & (1 << k)) continue;
            var d = D[L0.j][k]; if (d == null) continue;
            var a = L0.t + d; if (a > LIM[k]) continue;
            var cc = L0.c + d; if (c.conduiteMax != null && cc > c.conduiteMax) continue;
            ajouter({ j: k, m: L0.m | (1 << k), t: Math.max(a, N[k].min) + surPlace, c: cc, sc: L0.sc + GAIN[k] - K[L0.j][k], prec: L0 });
          }
        }
        var best = null;
        for (var cl in tas) tas[cl].forEach(function (lab) {
          if ((lab.m & masqueEx) !== masqueEx) return;
          if (exigerAuber && auberIdx.length && !auberIdx.some(function (i) { return lab.m & (1 << i); })) return;
          var z = lab.j, cond = lab.c;
          if (opts.retour && TR[z] != null) { cond += TR[z]; if (c.retourMax != null && lab.t + TR[z] > c.retourMax) return; }
          if (c.conduiteMax != null && cond > c.conduiteMax) return;
          var sc = lab.sc - KF[z];
          if (!best || sc > best.sc + 1e-9 || (Math.abs(sc - best.sc) <= 1e-9 && lab.t < best.lab.t)) best = { sc: sc, lab: lab };
        });
        if (!best) return { seq: null };
        var seq = []; for (var x = best.lab; x; x = x.prec) seq.unshift(x.j);
        return { seq: seq };
      }

      // 2) améliorations successives (fenêtres larges)
      function heuristique(c, exigerAuber) {
        var graine = 12345 + N.length * 7 + exiges.length;
        var alea = function () { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
        var ok = function (s) { return faisable(s, c); };
        function insererMeilleur(seq, j) { var b = null; for (var i = 0; i <= seq.length; i++) { var t = seq.slice(0, i).concat([j], seq.slice(i)); if (ok(t)) { var v = score(t); if (!b || v > b.v) b = { t: t, v: v }; } } return b; }
        function remplir(seq) {   // ajoute tant qu'un allumage rapporte plus qu'il ne coûte en route
          for (;;) {
            var b = null;
            for (var j = 0; j < N.length; j++) { if (seq.indexOf(j) >= 0) continue; var r = insererMeilleur(seq, j); if (r && r.v > score(seq) + 1e-9 && (!b || r.v > b.v)) b = r; }
            if (!b) return seq; seq = b.t;
          }
        }
        function ameliorer(seq) {
          for (var tour = 0; tour < 50; tour++) {
            var base = score(seq), mieux = null;
            for (var i = 0; i < seq.length; i++) {   // déplacer un arrêt
              var sans = seq.slice(0, i).concat(seq.slice(i + 1));
              for (var p = 0; p <= sans.length; p++) { if (p === i) continue; var t = sans.slice(0, p).concat([seq[i]], sans.slice(p)); if (ok(t) && score(t) > base + 1e-9 && (!mieux || score(t) > score(mieux))) mieux = t; }
              if (exiges.indexOf(N[seq[i]].id) < 0 && ok(sans) && (!exigerAuber || aAuber(sans)) && score(sans) > base + 1e-9 && (!mieux || score(sans) > score(mieux))) mieux = sans;   // retirer un arrêt qui coûte plus qu'il ne rapporte
            }
            for (var a = 0; a < seq.length - 1; a++) for (var b2 = a + 1; b2 < seq.length; b2++) {   // inverser un segment
              var t2 = seq.slice(0, a).concat(seq.slice(a, b2 + 1).reverse(), seq.slice(b2 + 1));
              if (ok(t2) && score(t2) > base + 1e-9 && (!mieux || score(t2) > score(mieux))) mieux = t2;
            }
            for (var u = 0; u < seq.length; u++) for (var w = 0; w < N.length; w++) {   // échanger un arrêt contre un autre
              if (seq.indexOf(w) >= 0 || exiges.indexOf(N[seq[u]].id) >= 0) continue;
              var t3 = seq.slice(); t3[u] = w; if (exigerAuber && !aAuber(t3)) continue;
              if (ok(t3) && score(t3) > base + 1e-9 && (!mieux || score(t3) > score(mieux))) mieux = t3;
            }
            if (!mieux) return seq; seq = remplir(mieux);
          }
          return seq;
        }
        // départ : les allumages exigés (et Aubervilliers), insérés un par un à la meilleure place
        var debut = [];
        var aPlacer = exiges.map(function (id) { return idx[id]; });
        if (exigerAuber && auberIdx.length && !aPlacer.some(function (i) { return auberIdx.indexOf(i) >= 0; })) aPlacer.push(-1);
        for (var e = 0; e < aPlacer.length; e++) {
          if (aPlacer[e] === -1) { var meil = null; auberIdx.forEach(function (j) { var r = insererMeilleur(debut, j); if (r && (!meil || r.v > meil.v)) meil = r; }); if (!meil) return null; debut = meil.t; continue; }
          var r0 = insererMeilleur(debut, aPlacer[e]); if (!r0) return null; debut = r0.t;
        }
        var best = ameliorer(remplir(debut.slice()));
        for (var essai = 0; essai < 25; essai++) {   // relances au hasard : on retire quelques arrêts, on reconstruit, on améliore
          var s = best.slice();
          for (var x = 0; x < 1 + Math.floor(alea() * 3) && s.length; x++) { var i2 = Math.floor(alea() * s.length); if (exiges.indexOf(N[s[i2]].id) < 0) s.splice(i2, 1); }
          if (!ok(s) || (exigerAuber && !aAuber(s))) continue;
          s = ameliorer(remplir(s));
          if (score(s) > score(best) + 1e-9 && contientExiges(s) && (!exigerAuber || aAuber(s))) best = s;
        }
        return contientExiges(best) && (!exigerAuber || aAuber(best)) ? best : null;
      }

      function chercher(c, exigerAuber) {
        var r = exacte(c, exigerAuber);
        var seq = r.trop ? heuristique(c, exigerAuber) : r.seq;
        return seq ? seq.map(function (j) { return N[j].id; }) : null;
      }
      var c0 = { departMin: opts.departMin, retourMax: opts.retourMax, conduiteMax: opts.conduiteMax };
      // exigences impossibles ensemble : d'abord sans Aubervilliers, puis sans la durée de conduite, sans l'heure de retour, sans l'heure de départ
      return chercher(c0, !!opts.aubervilliers) || chercher(c0, false) || chercher(copie(c0, { conduiteMax: null }), false)
        || chercher(copie(c0, { conduiteMax: null, retourMax: null }), false) || chercher({}, false) || [];
    }
    // TOUTES les tournées possibles du soir (à l'heure, mêmes contraintes que la tournée optimale), puis les meilleures, toutes différentes :
    // on écarte une tournée qui n'est qu'un morceau d'une tournée déjà proposée. → [{ ids, score, km }] (au plus k)
    function propositions(surPlace, opts, k) {
      opts = opts || {}; k = k || 6;
      var V = opts.valeur != null ? opts.valeur : 15, BG = opts.bonusGrand != null ? opts.bonusGrand : 40, exclus = opts.exclus || [];
      var N = points.filter(function (p) { return p.min != null && exclus.indexOf(p.id) < 0; }).sort(function (a, b) { return a.min - b.min || rang[a.id] - rang[b.id]; });
      var LIM = N.map(function (p) { return limite(p, surPlace); }), TD = N.map(function (p) { return opts.depart ? dureeRetenue(opts.depart(p.id)) : 0; });
      var c = function (m) { return cout(kmM(m)); }, toutes = [], MAX = 20000;
      function dfs(seq, t, sc) {
        if (toutes.length >= MAX) return;
        var der = seq[seq.length - 1], ids = seq.map(function (i) { return N[i].id; });
        var fin = sc - (opts.kmFin ? c(opts.kmFin(N[der].id)) : 0);
        var exigerAuber = opts.aubervilliers && N.some(function (p) { return p.aubervilliers; });
        if (!exigerAuber || seq.some(function (i) { return N[i].aubervilliers; })) toutes.push({ ids: ids, score: fin });
        for (var j = 0; j < N.length; j++) {
          if (seq.indexOf(j) >= 0) continue;
          var d = duree(N[der].id, N[j].id); if (d == null) continue;
          var a = t + d; if (a > LIM[j]) continue;
          dfs(seq.concat([j]), Math.max(a, N[j].min) + surPlace, sc + V + (N[j].grand ? BG : 0) - c(dist(N[der].id, N[j].id)));
        }
      }
      for (var j = 0; j < N.length; j++) {
        var arr = Math.min(N[j].min, LIM[j]);
        if (opts.departMin != null && opts.depart) { if (TD[j] == null) continue; arr = Math.max(arr, opts.departMin + TD[j]); }
        if (arr > LIM[j]) continue;
        dfs([j], Math.max(arr, N[j].min) + surPlace, V + (N[j].grand ? BG : 0) - (opts.kmDepart ? c(opts.kmDepart(N[j].id)) : 0));
      }
      toutes.sort(function (x, y) { return y.score - x.score || y.ids.length - x.ids.length; });
      var choisies = [];
      for (var i = 0; i < toutes.length && choisies.length < k; i++) {
        var t = toutes[i]; if (t.ids.length < 2 && toutes.some(function (u) { return u.ids.length >= 2; })) continue;
        var morceau = choisies.some(function (ch) { return t.ids.every(function (id) { return ch.ids.indexOf(id) >= 0; }); });
        var presque = choisies.some(function (ch) { return ch.ids.length === t.ids.length && t.ids.filter(function (id) { return ch.ids.indexOf(id) < 0; }).length <= 1 && ch.ids.length > 2; });
        if (!morceau && !presque) choisies.push({ ids: t.ids, score: t.score, km: kmDe(t.ids, opts) });
      }
      return choisies;
    }
    // ===== CATALOGUE DU SOIR : TOUTES les tournées possibles, passées en revue une à une =====
    // Parcours complet de toutes les suites d'allumages tenables à l'heure (quelques milliers à quelques millions selon les règles). Pour chaque
    // ENSEMBLE d'arrêts, on garde l'ordre le plus court sur la carte parmi les ordres tenables à l'heure. Puis chaque tournée est jugée :
    //   LOGIQUE si son parcours (prise en charge → arrêts dans l'ordre → fin, à vol d'oiseau) ne dépasse pas de plus de tolPart (12 %) ou tolKm (2 km)
    //   le plus court parcours possible par les mêmes arrêts (ordre libre, sans les heures) — autrement dit : aucun arrêt ne serait mieux placé
    //   ailleurs dans l'ordre. Sinon c'est un ZIGZAG (« le 4 devrait être le 3 », « le 5 est à l'opposé du 6 »).
    // opts : { depart: fn(id) → durée, departMin, vol: fn(a, b) → km à vol d'oiseau, volDepart: fn(id), volFin: fn(id), paris: fn(id) → bool, tolPart, tolKm, maxSuites }
    // → { tours (classées : le plus d'allumages, grand allumage d'abord), complet, suites, juger(t), meilleure(filtre), toutes(filtre) }
    function catalogue(surPlace, opts) {
      opts = opts || {};
      var N = points.filter(function (p) { return p.min != null; }).sort(function (a, b) { return a.min - b.min || rang[a.id] - rang[b.id]; });
      if (N.length > 30) N = N.slice(0, 30);
      var n = N.length, bit = {}; N.forEach(function (p, i) { bit[p.id] = i; });
      var LIM = N.map(function (p) { return limite(p, surPlace); });
      var D = N.map(function (a) { return N.map(function (b) { return a === b ? null : duree(a.id, b.id); }); });
      var vol = opts.vol || function () { return 0; };
      var G = N.map(function (a) { return N.map(function (b) { return a === b ? 0 : vol(a.id, b.id); }); });
      var GD = N.map(function (p) { return opts.volDepart ? opts.volDepart(p.id) : 0; }), GF = N.map(function (p) { return opts.volFin ? opts.volFin(p.id) : 0; });
      var TD = N.map(function (p) { return opts.depart ? dureeRetenue(opts.depart(p.id)) : 0; }), TR = N.map(function (p) { return opts.retour ? dureeRetenue(opts.retour(p.id)) : 0; });
      var SP = N.map(function (p) { return spDe(p, surPlace); });
      var masqueLoin = 0; N.forEach(function (p, i) { if (opts.loin && opts.loin(p.id)) masqueLoin |= 1 << i; });   // allumages hors de la zone (loin de Paris)
      var MAXS = opts.maxSuites || 3000000, suites = 0, complet = true, meilleur = new Map(), seq = [];
      (function () {
        function dfs(k, j, t, m, L) {
          if (suites >= MAXS) { complet = false; return; }
          suites++;
          var tot = L + GF[j], e = meilleur.get(m);
          if (!e || tot < e.L - 1e-9) meilleur.set(m, { L: tot, seq: seq.slice(0, k) });
          for (var x = 0; x < n; x++) {
            if (m & (1 << x)) continue;
            var d = D[j][x]; if (d == null) continue;
            var a = t + d; if (a > LIM[x]) continue;
            seq[k] = x; dfs(k + 1, x, Math.max(a, N[x].min) + SP[x], m | (1 << x), L + G[j][x]);
          }
        }
        for (var j = 0; j < n; j++) {
          var t0 = N[j].min;
          if (opts.depart) { if (TD[j] == null) continue; if (opts.departMin != null) { if (opts.departMin + TD[j] > LIM[j]) continue; t0 = Math.max(t0, opts.departMin + TD[j]); } }
          seq[0] = j; dfs(1, j, t0 + SP[j], 1 << j, GD[j]);
        }
      })();
      var tours = [];
      meilleur.forEach(function (e, m) {
        var g = 0, au = 0, np = 0;
        for (var i = 0; i < e.seq.length; i++) { var p = N[e.seq[i]]; if (p.grand) g = 1; if (p.aubervilliers) au = 1; if (opts.paris && opts.paris(p.id)) np++; }
        var cond = (TD[e.seq[0]] || 0) + (TR[e.seq[e.seq.length - 1]] || 0); for (i = 1; i < e.seq.length; i++) cond += D[e.seq[i - 1]][e.seq[i]];   // minutes de voiture, prise en charge et retour compris
        tours.push({ m: m, seq: e.seq, ids: e.seq.map(function (i) { return N[i].id; }), n: e.seq.length, L: e.L, conduite: cond, grand: g, auber: au, paris: np });
      });
      // classement : le plus d'allumages ; à nombre égal, la tournée qui a le grand allumage ; puis le plus d'arrêts dans Paris ; puis le parcours le plus court
      tours.sort(function (x, y) { return y.n - x.n || y.grand - x.grand || y.paris - x.paris || x.L - y.L; });
      var tolPart = opts.tolPart != null ? opts.tolPart : 0.12, tolKm = opts.tolKm != null ? opts.tolKm : 2;
      function plusCourt(idx) {   // plus court parcours prise en charge → tous ces arrêts (ordre libre) → fin : programmation dynamique exacte
        var k = idx.length; if (k === 1) return GD[idx[0]] + GF[idx[0]];
        if (k > 12) return null;
        var S = 1 << k, dp = new Float64Array(S * k), i, x, m; for (i = 0; i < S * k; i++) dp[i] = Infinity;
        for (i = 0; i < k; i++) dp[(1 << i) * k + i] = GD[idx[i]];
        for (m = 1; m < S; m++) for (i = 0; i < k; i++) { var v = dp[m * k + i]; if (v === Infinity) continue; for (x = 0; x < k; x++) { if (m & (1 << x)) continue; var nm = m | (1 << x), c = v + G[idx[i]][idx[x]]; if (c < dp[nm * k + x]) dp[nm * k + x] = c; } }
        var b = Infinity; for (i = 0; i < k; i++) b = Math.min(b, dp[(S - 1) * k + i] + GF[idx[i]]); return b;
      }
      function juger(t) {   // calculé à la demande, une seule fois par tournée
        if (t.logique === undefined) { var o = plusCourt(t.seq); t.opt = o == null ? t.L : o; t.exces = Math.max(0, t.L - t.opt); t.logique = o != null && t.exces <= Math.max(tolKm, tolPart * t.opt) + 1e-9; }
        return t;
      }
      var masque = function (ids) { var m = 0; (ids || []).forEach(function (id) { if (bit[id] != null) m |= 1 << bit[id]; }); return m; };
      var connus = function (ids) { return (ids || []).every(function (id) { return bit[id] != null; }); };
      // f : { exiges: [ids] (tous dedans), exclus: [ids] (aucun dedans), parmi: [ids] (rien d'autre que ceux-là), auber: true (au moins un allumage
      //       d'Aubervilliers), logique: true (seulement les tournées logiques) / false (seulement les zigzags),
      //       zone: true (aucun allumage loin de Paris, sauf ceux exigés), conduiteMax: minutes de voiture au plus }
      function filtrer(f, une) {
        f = f || {}; var res = [];
        if (!connus(f.exiges)) return res;
        var ex = masque(f.exiges), no = masque(f.exclus), dans = f.parmi ? masque(f.parmi) : -1;
        for (var i = 0; i < tours.length; i++) {
          var t = tours[i];
          if ((t.m & ex) !== ex || (t.m & no) || (dans !== -1 && (t.m & ~dans))) continue;
          if (f.auber && !t.auber) continue;
          if (f.zone && (t.m & masqueLoin & ~ex)) continue;
          if (f.conduiteMax != null && t.conduite > f.conduiteMax) continue;
          if (f.logique != null && juger(t).logique !== f.logique) continue;
          res.push(t); if (une) break;
        }
        return res;
      }
      return { tours: tours, complet: complet, suites: suites, ensembles: tours.length, juger: juger,
        meilleure: function (f) { return filtrer(f, true)[0] || null; }, toutes: function (f) { return filtrer(f, false); },
        aAuber: N.some(function (p) { return p.aubervilliers; }) };
    }
    // deux allumages impossibles ensemble, dans un sens comme dans l'autre (pour expliquer pourquoi un ajout est refusé)
    function incompatibles(id, ids, surPlace, o) {
      var oo = copie(o, { ordre: true });
      return ids.filter(function (x) { return x !== id && !evaluer([x, id], surPlace, oo).aLHeure && !evaluer([id, x], surPlace, oo).aLHeure; });
    }
    return { catalogue: catalogue, propositions: propositions, evaluer: evaluer, ajoutable: ajoutable, inserer: inserer, optimal: optimal, incompatibles: incompatibles, trier: trier, duree: duree, finDe: finDe, limite: limite, kmDe: kmDe };
  }
  return { cout: cout, creer: creer, dureeRetenue: dureeRetenue, hhmm: hhmm, versMin: versMin, MAJORATION: MAJORATION, FIXE: FIXE };
});
