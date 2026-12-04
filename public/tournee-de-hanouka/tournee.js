/* Tournée de Hanouka — page (lien non référencé). Données : /api/allumages (base), sinon la copie servie avec la page (donnees/).
   Départ : 141 avenue Jean-Jaurès ou 38 rue de Crimée (Paris 19e), trajets calculés à l'avance (donnees/departs.json).
   Aucun service extérieur appelé depuis le navigateur, sauf les tuiles du fond de carte. */
(function () {
  'use strict';
  var SOIRS = [
    { d: '2026-12-05', j: 'Samedi', n: 5, b: 2 }, { d: '2026-12-06', j: 'Dimanche', n: 6, b: 3 }, { d: '2026-12-07', j: 'Lundi', n: 7, b: 4 },
    { d: '2026-12-08', j: 'Mardi', n: 8, b: 5 }, { d: '2026-12-09', j: 'Mercredi', n: 9, b: 6 }, { d: '2026-12-10', j: 'Jeudi', n: 10, b: 7 }];
  // v3 : moteur à l'heure pile ; les tournées gardées avec les anciens moteurs sont oubliées
  var CLE = 'tournee-hanouka-2026-v3', $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var H = Circuit.hhmm, auj = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  var IC = {
    voiture: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14M6 17v2M18 17v2M3 13l2-6a2 2 0 0 1 2-1h10a2 2 0 0 1 2 1l2 6v4H3z"/><circle cx="7.5" cy="13.5" r="1"/><circle cx="16.5" cy="13.5" r="1"/></svg>',
    waze: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a8 8 0 0 1 8 8c0 3.5-2.5 6-6 6h-3l-3 3v-3.3A8 8 0 0 1 12 3z"/><circle cx="9.5" cy="10" r=".8" fill="currentColor"/><circle cx="14.5" cy="10" r=".8" fill="currentColor"/></svg>',
    copier: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>',
    lien: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
    wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6-.3.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.7-.1l1.9.9c.3.1.5.2.5.3.1.1.1.6-.1 1.2z"/></svg>',
    maison: '⌂'
  };
  function bougies(n) {   // petite hanoukia du Rambam (branches droites en diagonale, comme le logo du site) ; chamach au centre ; n bougies allumées en partant de la droite
    var reg = [0, 1, 2, 3, 5, 6, 7, 8], allu = reg.slice(8 - n), O = '#c9a44c', s = '<svg viewBox="0 0 72 40" aria-hidden="true">';
    s += '<path d="M36 8V34" stroke="' + O + '" stroke-width="1.8" stroke-linecap="round"/><ellipse cx="36" cy="35" rx="10" ry="2.3" fill="none" stroke="' + O + '" stroke-width="1.5"/>';
    for (var i = 0; i < 9; i++) {
      var x = 4 + i * 8 + 3, ch = i === 4, d = Math.abs(i - 4), on = ch || allu.indexOf(i) >= 0, top = ch ? 6 : 10;
      if (!ch) s += '<path d="M' + x + ' ' + top + 'L36 ' + (10 + d * 5.4) + '" stroke="' + O + '" stroke-width="1.4" stroke-linecap="round"/>';
      s += '<rect x="' + (x - 2.2) + '" y="' + (top - 2) + '" width="4.4" height="2.4" rx=".6" fill="' + O + '"/>';
      if (on) {
        s += '<rect x="' + (x - 1.1) + '" y="' + (top - 7) + '" width="2.2" height="5" rx=".6" fill="#f4ead0"/>';
        s += '<ellipse class="flamme" style="transform-origin:' + x + 'px ' + (top - 8) + 'px" cx="' + x + '" cy="' + (top - 9.6) + '" rx="1.5" ry="2.6"/>';
      }
    }
    return s + '</svg>';
  }

  // --- remise à zéro de l'appareil : /tournee-de-hanouka/?purge=1
  if (/[?&]purge=1/.test(location.search)) {
    try { Object.keys(localStorage).filter(function (k) { return k.indexOf('tournee-hanouka') === 0; }).forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}
    try { sessionStorage.clear(); } catch (e) {}
    var fini = function () { location.replace(location.pathname); };
    Promise.all([
      'serviceWorker' in navigator ? navigator.serviceWorker.getRegistrations().then(function (L) { return Promise.all(L.map(function (r) { return r.pushManager && r.pushManager.getSubscription().then(function (s) { return s && s.unsubscribe(); }).catch(function () {}).then(function () { return r.unregister(); }); })); }) : null,
      window.caches ? caches.keys().then(function (k) { return Promise.all(k.map(function (x) { return caches.delete(x); })); }) : null
    ]).then(fini, fini);
    return;
  }
  var NIVEAUX_OK = ['normal', 'plus', 'max'];
  // --- état (gardé dans l'adresse de la page et sur le téléphone)
  var memo = {}; try { memo = JSON.parse(localStorage.getItem(CLE) || '{}') || {}; } catch (e) {}
  var E = { soir: null, circuits: memo.circuits || {}, pins: memo.pins || {}, exclus: memo.exclus || {}, surPlace: 15, auber: memo.auber !== false, depart: /^(jaures|crimee|jaures180)$/.test(memo.depart) ? memo.depart : 'jaures', fin: memo.fin || null, passage: 'pile', partir: 0, rentrer: null, zone: memo.zone !== false, niveau: NIVEAUX_OK.indexOf(memo.niveau) >= 0 ? memo.niveau : 'max' };   // « Maximum » par défaut : Yarone veut 5 à 7 allumages chaque soir   // règle fixe : heure pile, 15 min d'avance ; départ selon le besoin ; retour quand on a fini
  var ZONE_KM = 10, CONDUITE_MAX = 180;   // par défaut : Paris et la proche banlieue (10 km autour de Notre-Dame), 3 h de voiture au plus (prise en charge et retour compris)
  var AVANCE = 15, SUR_PLACE_GRAND = 15, MARGE_CHABBAT = 30;   // grands allumages : sur place 15 min avant, départ 15 min après ; samedi : prise en charge 30 min après la sortie de Chabbat
  var SORTIE_CHABBAT = { '2026-12-05': 17 * 60 + 48 };   // samedi 5 décembre, Paris (Hebcal) : pas de départ avant la fin de Chabbat
  var lienCircuit = null;
  var SUIVI = { chauffeur: false, position: null, etapes: {}, termine: null };   // ce que voit l'équipe : position du chauffeur, étapes atteintes, fin
  var CH = { pos: null, vers: null, versT: 0, erreur: '', suivi: null, abonne: false, envoi: null, statut: '' };   // chauffeur : position, trajet vers la prise en charge (trafic du moment), rappels
  var q = new URLSearchParams(location.search);
  if (/^2026-12-(0[5-9]|10)$/.test(q.get('soir') || '')) E.soir = q.get('soir');
  if (q.get('c') != null && E.soir) lienCircuit = q.get('c').split(',').filter(Boolean);   // lien reçu (chauffeur) : la tournée envoyée, telle quelle

  if (q.get('a') === '0' || q.get('a') === '1') E.auber = q.get('a') === '1';
  if (/^(jaures|crimee|jaures180)$/.test(q.get('d') || '')) E.depart = q.get('d');
  if (/^[a-z0-9]{3,20}$/.test(q.get('f') || '')) E.fin = q.get('f');
  // adresses : /tournee-de-hanouka/chauffeur/<clé> (le chauffeur), /tournee-de-hanouka/cortege/<clé> (le cortège principal), /tournee-de-hanouka/suivre (tout le monde)
  var chemin = location.pathname, mChauffeur = chemin.match(/\/chauffeur\/([A-Za-z0-9_-]{20,40})/), mCortege = chemin.match(/\/cortege\/([A-Za-z0-9_-]{20,40})/);
  var MODE = mCortege ? 'cortege' : /\/suivre\/?$/.test(chemin) ? 'suivre' : 'tournee';
  if (mChauffeur && E.soir) try { localStorage.setItem(CLE + '-chauffeur-' + E.soir, mChauffeur[1]); } catch (e) {}
  if (mCortege && E.soir) try { localStorage.setItem(CLE + '-cortege-' + E.soir, mCortege[1]); } catch (e) {}
  document.body.classList.add('mode-' + MODE);
  var CLE_CH = null;   // clé du chauffeur reçue dans le lien (?chauffeur=…) : gardée sur ce téléphone, retirée de l'adresse
  if (/^[A-Za-z0-9_-]{20,40}$/.test(q.get('chauffeur') || '') && E.soir) { try { localStorage.setItem(CLE + '-chauffeur-' + E.soir, q.get('chauffeur')); } catch (e) {} }
  if (!E.soir) E.soir = SOIRS.some(function (s) { return s.d === auj; }) ? auj : (memo.soir || SOIRS[0].d);
  var circuit = function () { return E.circuits[E.soir] || []; };
  var lienPartage = function () { return location.origin + (MODE === 'tournee' ? '/tournee-de-hanouka/' : location.pathname) + '?soir=' + E.soir + '&c=' + circuit().join(',') + '&p=' + E.surPlace + '&a=' + (E.auber ? 1 : 0) + '&d=' + E.depart + '&f=' + finId(); };
  var finId = function () { return E.fin || E.depart; };
  var cleCortege = function () { try { return localStorage.getItem(CLE + '-cortege-' + E.soir); } catch (e) { return null; } };
  var SUIVRE = null;   // la carte suit la voiture ('voiture') ou le cortège ('cortege')
  var cleChauffeur = function () { try { return localStorage.getItem(CLE + '-chauffeur-' + E.soir); } catch (e) { return null; } };
  var estChauffeur = function () { return MODE === 'tournee' && !!cleChauffeur(); };
  var lecture = function () { return MODE !== 'tournee'; };   // page de suivi et cortège : on regarde la tournée officielle, on ne la modifie pas
  function garder() {   // (la clé du chauffeur n'est jamais remise dans l'adresse)
    try { localStorage.setItem(CLE, JSON.stringify({ soir: E.soir, circuits: E.circuits, pins: E.pins, exclus: E.exclus, surPlace: E.surPlace, auber: E.auber, depart: E.depart, fin: E.fin, niveau: E.niveau, zone: E.zone })); } catch (e) {}
    try { history.replaceState(null, '', lienPartage().slice(location.origin.length)); } catch (e) {}
  }

  // --- données
  var TOUS = [], PARID = {}, TRAJETS = {}, DEP = { departs: [], trajets: {} }, ADMIN = false, source = 'api';
  var lire = function (u) { return fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
  function chargerPoints() {
    return lire('/api/allumages').catch(function () { source = 'copie'; return lire('/tournee-de-hanouka/donnees/points.json'); }).then(function (j) {
      TOUS = j.points; PARID = {}; TOUS.forEach(function (p) { p.min = p.heure ? Circuit.versMin(p.heure) : null; PARID[p.id] = p; });
    });
  }
  function chargerTrajets(soir) {
    if (TRAJETS[soir]) return Promise.resolve(TRAJETS[soir]);
    var u = source === 'api' ? '/api/allumages/trajets?soir=' + soir : '/tournee-de-hanouka/donnees/trajets-' + soir + '.json';
    return lire(u).catch(function () { return lire('/tournee-de-hanouka/donnees/trajets-' + soir + '.json'); }).then(function (j) { TRAJETS[soir] = j.trajets || {}; return TRAJETS[soir]; });
  }
  function decoder(s) {   // tracé « polyline » (précision 5) → [[lat, lon]…]
    var i = 0, lat = 0, lon = 0, out = [];
    while (i < s.length) {
      for (var k = 0; k < 2; k++) { var r = 0, sh = 0, b; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32); var v = (r & 1) ? ~(r >> 1) : (r >> 1); if (k === 0) lat += v; else lon += v; }
      out.push([lat / 1e5, lon / 1e5]);
    }
    return out;
  }
  var departActuel = function () { return DEP.departs.filter(function (d) { return d.id === E.depart; })[0] || null; };

  // --- carte : fond sombre (nuit), tracés dorés

  // un repère à moitié sorti de la carte est masqué (il revient dès qu'on déplace la carte vers lui) : jamais de pastille coupée au bord
  function bordsCarte(m) {
    var box = m.getContainer().getBoundingClientRect();
    [].forEach.call(m.getContainer().querySelectorAll('.leaflet-marker-icon'), function (el) {
      var r = el.getBoundingClientRect(), dedans = r.left >= box.left - 1 && r.right <= box.right + 1 && r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
      el.style.visibility = dedans ? '' : 'hidden';
    });
  }
  function surveillerBords(m) { var prevu = false, go = function () { if (prevu) return; prevu = true; requestAnimationFrame(function () { prevu = false; bordsCarte(m); }); }; m.on('move moveend zoomend viewreset layeradd resize', go); setInterval(function () { bordsCarte(m); }, 1000); go(); }
  var carte = L.map('carte', { zoomControl: true, minZoom: 8, maxZoom: 18, renderer: L.svg({ padding: 0 }) });   // calque des tracés à la taille exacte de la carte
  surveillerBords(carte);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, className: 'tuiles-nuit', attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">contributeurs d\'OpenStreetMap</a>' }).addTo(carte);   // carte OpenStreetMap, assombrie en CSS (ambiance nuit)
  carte.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
  carte.fitBounds(L.latLngBounds([48.79, 2.21], [48.93, 2.48]));   // Paris et petite couronne
  var groupe = L.markerClusterGroup({ maxClusterRadius: 38, disableClusteringAtZoom: 14, showCoverageOnHover: false }).addTo(carte);
  var calqueCircuit = L.layerGroup().addTo(carte), calqueTrace = L.layerGroup().addTo(carte);

  var W = null, CAT = null, pointsSoir = [];
  var volKm = function (a, b) { return Math.hypot((a.lat - b.lat) * 111.2, (a.lon - b.lon) * 73.3); };
  // Niveaux : jusqu'à combien de minutes après le début d'un PETIT allumage on accepte encore d'arriver, et combien de temps on y reste.
  // Les grands allumages ne changent jamais : sur place 15 min avant, à l'heure pile, départ 15 min après le début.
  // (mesuré par recherche exhaustive, 30 nov 2026 : 45 min → 4 à 7 allumages au plus selon le soir ; 75 min → 5 à 8 ; 90 min et 10 min sur place → 6 à 9)
  var NIVEAUX = { normal: { retard: 45, sp: 15 }, plus: { retard: 75, sp: 15 }, max: { retard: 90, sp: 10 } };
  var niveau = function () { return NIVEAUX[E.niveau] || NIVEAUX.max; };
  function monde() {
    pointsSoir = TOUS.filter(function (p) { return p.date === E.soir; });
    var T = TRAJETS[E.soir] || {}, nv = niveau();
    W = Circuit.creer({ points: pointsSoir.map(function (p) {
      var sp = p.grand ? SUR_PLACE_GRAND : nv.sp;
      return { id: p.id, min: p.min, fin: p.min == null ? null : p.fin ? Circuit.versMin(p.fin) : p.grand ? p.min : p.min + nv.retard + sp, surPlace: sp, avanceMin: p.grand ? AVANCE : 0, grand: p.grand, aubervilliers: p.auber };
    }), avanceMin: AVANCE, trajet: function (a, b) { return brut(T[a + '>' + b]); }, distance: function (a, b) { var t = T[a + '>' + b]; return t ? t[1] : null; } });
    var valide = function (L) { return (L || []).filter(function (id) { return PARID[id] && PARID[id].date === E.soir; }); };
    E.pins[E.soir] = valide(E.pins[E.soir]); E.exclus[E.soir] = valide(E.exclus[E.soir]);
    cataloguer();
    if (lienCircuit) {   // lien reçu : ces allumages, et seulement eux
      E.pins[E.soir] = valide(lienCircuit); E.exclus[E.soir] = pointsSoir.map(function (p) { return p.id; }).filter(function (id) { return lienCircuit.indexOf(id) < 0; }); lienCircuit = null; E.circuits[E.soir] = null;
    }
    if (!lecture()) recalculer();   // toujours recalculée à l'ouverture (avec les choix et les retraits gardés) : jamais une vieille tournée
    else E.circuits[E.soir] = valide(E.circuits[E.soir]).filter(function (id) { return PARID[id].min != null; });
  }
  // LE CATALOGUE DU SOIR : toutes les tournées possibles depuis la prise en charge choisie, passées en revue une à une (circuit.js),
  // chacune jugée « logique sur la carte » ou « zigzag » pour la fin de tournée choisie. Tout le reste de la page pioche dedans.
  function cataloguer() {
    var d = departActuel(), f = finActuelle();
    CAT = W.catalogue(E.surPlace, { depart: d ? depDuree : null, retour: f ? retDuree : null, departMin: d ? departMin() : null,
      loin: function (id) { return volKm(PARID[id], CENTRE) > ZONE_KM; },
      vol: function (a, b) { return volKm(PARID[a], PARID[b]); }, volDepart: d ? function (id) { return volKm(d, PARID[id]); } : null, volFin: f ? function (id) { return volKm(PARID[id], f); } : null,
      paris: function (id) { return /\b75\d{3}\b/.test(PARID[id].adresse); } });
    essais = {}; cacheProp = { cle: null, liste: [] };
  }
  var pins = function () { return E.pins[E.soir] || (E.pins[E.soir] = []); }, exclus = function () { return E.exclus[E.soir] || (E.exclus[E.soir] = []); };
  var finActuelle = function () { return DEP.departs.filter(function (d) { return d.id === finId(); })[0] || departActuel(); };
  var retDuree = function (id) { var f = finActuelle(); return f ? brut(DEP.trajets[id + '>' + f.id]) : null; };
  // samedi : personne ne roule avant la sortie de Chabbat, ni l'équipe ni le chauffeur → prise en charge au plus tôt 30 min après la sortie
  var departMin = function () { var a = SORTIE_CHABBAT[E.soir]; return a == null ? null : a + MARGE_CHABBAT; };
  var optsEval = function () { return departActuel() ? { ordre: true, avance: AVANCE, depart: depDuree, retour: retDuree, departMin: departMin() } : { ordre: true, avance: AVANCE, departMin: null }; };
  var avec = function (o, x) { for (var k in x) o[k] = x[k]; return o; };
  // la meilleure tournée du catalogue avec ces allumages : LOGIQUE sur la carte, avec Aubervilliers si l'option est cochée et que c'est possible
  // garde-fous : rester dans Paris et la proche banlieue (sauf les allumages choisis à la main), 3 h de voiture au plus ; relâchés un à un si rien ne tient
  function trouver(f) {
    var essaisF = [avec(avec({}, f), { zone: E.zone, conduiteMax: CONDUITE_MAX }), avec(avec({}, f), { zone: E.zone }), f], avecAuber = E.auber && CAT.aAuber;
    for (var i = 0; i < essaisF.length; i++) { var t = (avecAuber && CAT.meilleure(avec(avec({}, essaisF[i]), { auber: true }))) || CAT.meilleure(essaisF[i]); if (t) return t; }
    return null;
  }
  function choisir(exiges, filtre) {
    return trouver(avec({ exiges: exiges, exclus: exclus().filter(function (x) { return exiges.indexOf(x) < 0; }), logique: true }, filtre || {}));
  }
  // la tournée : recalculée à chaque changement (ajout, retrait, niveau, prise en charge, fin). Les allumages choisis à la main sont tous gardés.
  function recalculer() {
    var choix = pins().filter(function (id) { return PARID[id] && PARID[id].min != null; }), conflit = [];
    var t = choisir(choix) || (choix.length ? choisir(choix, { logique: null }) : null);   // à défaut d'ordre logique avec tous ses choix : la tournée tenable à l'heure
    if (!t && choix.length) {   // choix devenus impossibles ensemble (autre niveau, autre départ) : on garde ceux qui tiennent, dans l'ordre où ils ont été choisis
      var garde = []; choix.forEach(function (id) { if (CAT.meilleure({ exiges: garde.concat([id]) })) garde.push(id); });
      conflit = choix.filter(function (id) { return garde.indexOf(id) < 0; }); E.pins[E.soir] = garde; choix = garde;
      t = choisir(garde) || choisir(garde, { logique: null });
    }
    if (!t) t = choisir([]) || CAT.meilleure({});
    var ids = t ? t.ids.slice() : [], avant = E.circuits[E.soir] || [];
    E.circuits[E.soir] = ids; E.zigzag = t && !CAT.juger(t).logique ? t : null;
    return { conflit: conflit, plus: ids.filter(function (id) { return avant.indexOf(id) < 0 && choix.indexOf(id) < 0; }), moins: avant.filter(function (id) { return ids.indexOf(id) < 0; }) };
  }
  function resumeChangement(c) {
    var nom = function (id) { return PARID[id].lieu; }, t = [];
    if (c.moins.length) t.push('− ' + c.moins.map(nom).join(', '));
    if (c.plus.length) t.push('+ ' + c.plus.map(nom).join(', '));
    if (c.conflit && c.conflit.length) t.push('impossible à l\'heure, retiré : ' + c.conflit.map(nom).join(', '));
    return t.length ? ' · ' + t.join(' · ') : '';
  }
  var brut = function (t) { return t ? (t[3] ? { s: t[0], trafic: true } : t[0]) : null; };   // t[3] = 1 : durée avec le trafic prévu (Mapbox)
  var depDuree = function (id) { return brut(DEP.trajets[E.depart + '>' + id]); };
  function etatDe(p, ids, ev) {
    if (p.min == null) return 'conf';
    for (var i = 0; i < ev.arrets.length; i++) if (ev.arrets[i].id === p.id) return ev.arrets[i].retard > 0 ? 'dans retard' : 'dans';
    var e = essai(p.id);
    if (e.possible) { var tout = ids.concat([p.id]); return CAT.meilleure({ exiges: tout, parmi: tout, logique: true }) ? 'ok' : 'change'; }
    return e.zigzag ? 'zig' : 'loin';
  }
  // essai d'ajout : la meilleure tournée LOGIQUE avec tous les choix + celui-ci. Sinon : tenable à l'heure mais en zigzag ? ou impossible à l'heure
  // (et avec quels choix il se chevauche) ; et dans tous les cas, la meilleure tournée logique qui le contient (« je vous propose plutôt… »).
  var essais = {};
  function essai(id) {
    var k = id + '|' + pins().join(',') + '|' + exclus().join(',') + '|' + E.auber + '|' + E.zone;
    if (essais[k]) return essais[k];
    var voulu = pins().concat([id]), ex = exclus().filter(function (x) { return x !== id; });
    var t = trouver({ exiges: voulu, exclus: ex, logique: true }), r = { possible: !!t, tournee: t ? t.ids : null };
    if (!t) {
      var z = CAT.meilleure({ exiges: voulu, exclus: ex });
      if (z) r.zigzag = CAT.juger(z);
      r.bloquants = z ? [] : pins().filter(function (x) { return !CAT.meilleure({ exiges: [x, id] }); });
      r.seul = !CAT.meilleure({ exiges: [id] });
      // la meilleure tournée logique avec cet allumage, en gardant le plus possible des choix déjà faits
      var L = CAT.toutes({ exiges: [id], exclus: ex, logique: true, zone: E.zone, conduiteMax: CONDUITE_MAX }), best = null, bn = -1;
      if (!L.length) L = CAT.toutes({ exiges: [id], exclus: ex, logique: true });
      for (var i = 0; i < L.length; i++) { var c = 0; for (var j = 0; j < pins().length; j++) if (L[i].ids.indexOf(pins()[j]) >= 0) c++; if (c > bn) { bn = c; best = L[i]; if (c === pins().length) break; } }
      r.autre = best ? best.ids : null;
    }
    return (essais[k] = r);
  }
  // la Hanou'car : une voiture dorée avec la hanoukia (dessin du Rambam, logo du site) sur le toit (Yarone, 4 déc 2026)
  var HANOUCAR = '<span class="mk voiture hc"><img src="/hanouka/hanoukia.png?v=1" alt="" width="30" height="30"><svg viewBox="0 0 64 28" width="56" height="25" aria-hidden="true"><defs><linearGradient id="hcor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6e3a1"/><stop offset=".55" stop-color="#e2c06a"/><stop offset="1" stop-color="#b8892f"/></linearGradient></defs>'
    + '<path d="M6 19 L8 12 Q9.5 9 13 8.6 L20 8 L26 2.6 Q28 1 31 1 L44 1 Q47 1 49 3 L55 8.6 Q60 9.4 61.5 12.5 L62.5 19 Q62.5 21 60.5 21 L7.5 21 Q5.6 21 6 19 Z" fill="url(#hcor)" stroke="#fff3cf" stroke-width="1.2"/>'
    + '<path d="M23.5 8.4 L28.4 3.6 Q29.4 2.8 31 2.8 L36.5 2.8 L36.5 8.4 Z M39 2.8 L44 2.8 Q46 2.8 47.2 4 L51.6 8.4 L39 8.4 Z" fill="#0e1b2b" opacity=".85"/>'
    + '<circle cx="18" cy="21" r="5.4" fill="#0e1b2b" stroke="#e8cc7f" stroke-width="2"/><circle cx="18" cy="21" r="1.6" fill="#e8cc7f"/>'
    + '<circle cx="50" cy="21" r="5.4" fill="#0e1b2b" stroke="#e8cc7f" stroke-width="2"/><circle cx="50" cy="21" r="1.6" fill="#e8cc7f"/>'
    + '<circle cx="60" cy="14" r="1.6" fill="#fff8d8"/></svg></span>';
  function icone(p, etat, n) {
    var txt = etat.indexOf('dans') === 0 ? n : MODE === 'suivre' ? '' : etat === 'ok' ? '+' : etat === 'change' ? '↻' : etat === 'zig' ? '↯' : etat === 'loin' ? '×' : '<b>?</b>';   // page de suivi : pas de croix ni de « + » (Yarone, 4 déc 2026)
    return L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 22], html: '<span class="mk ' + etat + (p.grand ? ' grand' : '') + '"><i>' + txt + '</i></span>' });
  }
  var LIB = { dans: 'dans la tournée', 'dans retard': 'dans la tournée, en retard', ok: 's\'ajoute sans rien changer', change: 'possible, la tournée se réorganise', zig: 'possible, mais en zigzag', loin: 'impossible à l\'heure avec vos choix', conf: 'horaire à confirmer' };
  var ligne = function (geo, couleur, pointille) { L.polyline(geo, { color: '#0a1420', weight: 9, opacity: .7 }).addTo(calqueTrace); L.polyline(geo, { color: couleur, weight: 4.5, opacity: 1, dashArray: pointille || null, lineCap: 'round' }).addTo(calqueTrace); };

  // --- rendu complet : quelques millisecondes, sans appel réseau
  function rendre() {
    var ids = circuit(), ev = W.evaluer(ids, E.surPlace, optsEval()), ordre = ev.arrets.map(function (a) { return a.id; });
    groupe.clearLayers(); calqueCircuit.clearLayers(); calqueTrace.clearLayers();
    pointsSoir.forEach(function (p) {
      if (p.lat == null) return;
      var etat = etatDe(p, ids, ev), n = ordre.indexOf(p.id) + 1;
      var m = L.marker([p.lat, p.lon], { icon: icone(p, etat, n), title: (p.heure ? H(p.min) : 'horaire à confirmer') + ' · ' + p.lieu, alt: p.lieu + ', ' + LIB[etat], keyboard: true, zIndexOffset: n ? 1000 : (p.grand ? 500 : 0), riseOnHover: true });
      m.on('click', function () { basculer(p.id); });
      (n ? calqueCircuit : groupe).addLayer(m);
    });
    var T = TRAJETS[E.soir] || {}, d = departActuel();
    if (d) {
      L.marker([d.lat, d.lon], { icon: L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 22], html: '<span class="mk depart"><i>' + IC.maison + '</i></span>' }), title: 'Départ : ' + d.nom, zIndexOffset: 900 }).addTo(calqueCircuit);
      if (ordre[0]) { var td = DEP.trajets[d.id + '>' + ordre[0]]; ligne(td && td[2] ? decoder(td[2]) : [[d.lat, d.lon], [PARID[ordre[0]].lat, PARID[ordre[0]].lon]], '#f4ead0', '1 9'); }
      var der = ordre[ordre.length - 1];
      var fz = finActuelle();
      if (der && fz) { var tr = DEP.trajets[der + '>' + fz.id]; ligne(tr && tr[2] ? decoder(tr[2]) : [[PARID[der].lat, PARID[der].lon], [fz.lat, fz.lon]], '#8fa3b8', '1 9'); }
      if (fz && fz.id !== d.id) L.marker([fz.lat, fz.lon], { icon: L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 22], html: '<span class="mk depart fin"><i>⚑</i></span>' }), title: 'Fin : ' + fz.nom, zIndexOffset: 900 }).addTo(calqueCircuit);
      if (SUIVI.position && !estChauffeur()) L.marker([SUIVI.position.lat, SUIVI.position.lon], { icon: L.divIcon({ className: '', iconSize: [64, 64], iconAnchor: [32, 56], html: HANOUCAR }), title: 'La Hanou\'car d\'Émounatéha', zIndexOffset: 1300 }).addTo(calqueCircuit);
    }
    if (d && CH.pos) {
      L.marker([CH.pos.lat, CH.pos.lon], { icon: L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 22], html: '<span class="mk moi"><i></i></span>' }), title: 'Votre position', zIndexOffset: 1200 }).addTo(calqueCircuit);
      ligne(CH.vers && CH.vers.trace ? decoder(CH.vers.trace) : [[CH.pos.lat, CH.pos.lon], [d.lat, d.lon]], '#7cc4ff', '2 8');
    }
    if (SUIVI.cortege && SUIVI.cortege.position) L.marker([SUIVI.cortege.position.lat, SUIVI.cortege.position.lon], { icon: L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 22], html: '<span class="mk cortege"><i>🏍</i></span>' }), title: 'Le cortège principal', zIndexOffset: 1250 }).addTo(calqueCircuit);
    var suivi = SUIVRE === 'cortege' ? SUIVI.cortege && SUIVI.cortege.position : SUIVRE === 'voiture' ? (estChauffeur() ? CH.pos : SUIVI.position) : null;
    if (suivi) carte.setView([suivi.lat, suivi.lon], Math.max(carte.getZoom(), 14), { animate: true });
    var chm = enChemin(ev);
    for (var i = 1; i < ev.arrets.length; i++) {
      var a = PARID[ev.arrets[i - 1].id], b = PARID[ev.arrets[i].id], etapes = [a.id].concat((chm[i - 1] || { via: [] }).via, [b.id]);
      for (var e2 = 1; e2 < etapes.length; e2++) {
        var x = PARID[etapes[e2 - 1]], y = PARID[etapes[e2]], t = T[x.id + '>' + y.id];
        ligne(t && t[2] ? decoder(t[2]) : [[x.lat, x.lon], [y.lat, y.lon]], ev.arrets[i].retard > 0 ? '#ff9b8c' : '#e8cc7f', t && t[2] ? null : '6 8');
        if (e2 < etapes.length - 1) L.circleMarker([y.lat, y.lon], { radius: 6, color: '#e8cc7f', weight: 2, fillColor: '#0a1420', fillOpacity: 1 }).bindTooltip('En chemin : ' + y.lieu).addTo(calqueTrace);
      }
    }
    listes(ids, ev);
    garder();
  }

  var km = function (m) { return m == null ? '' : (m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km'); };
  var jourLong = function () { return new Date(E.soir + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); };
  // « EN CHEMIN » : quand il reste du temps entre deux allumages, on ne l'attend pas sur place. La voiture passe devant d'autres allumages du
  // soir, sans s'arrêter, pour se montrer dans un maximum de rues (demande de Yarone). Choisis parmi les allumages non visités, dans le temps libre
  // du trajet (3 min de sécurité gardées), et seulement s'ils restent dans le couloir du trajet (pas de crochet à l'autre bout de Paris).
  function enChemin(ev) {
    var T = TRAJETS[E.soir] || {}, pris = {}, res = [];
    ev.arrets.forEach(function (a) { pris[a.id] = 1; });
    var mn = function (t) { return t ? Math.ceil(t[0] * (t[3] ? 1 : 1.3) / 60) : null; };
    for (var i = 0; i < ev.arrets.length - 1; i++) {
      var a = ev.arrets[i], b = ev.arrets[i + 1], via = [], total = 0, de = a.id;
      var libre = a.versSuivant == null ? 0 : b.arriveePrevue - (a.departAuPlusTot + a.versSuivant) - 3;
      for (var tour = 0; tour < 2 && libre - total >= 3; tour++) {
        var best = null;
        pointsSoir.forEach(function (x) {
          if (pris[x.id] || x.lat == null) return;
          var t1 = mn(T[de + '>' + x.id]), t2 = mn(T[x.id + '>' + b.id]), t0 = mn(T[de + '>' + b.id]); if (t1 == null || t2 == null || t0 == null) return;
          var extra = t1 + t2 - t0; if (extra < 1 || extra > libre - total) return;
          if (volKm(PARID[de], x) + volKm(x, PARID[b.id]) > volKm(PARID[de], PARID[b.id]) * 1.5 + 1.5) return;
          if (!best || extra > best.extra) best = { id: x.id, extra: extra };
        });
        if (!best) break;
        via.push(best.id); pris[best.id] = 1; total += best.extra; de = best.id;
      }
      res.push({ via: via, extra: total });
    }
    return res;
  }
  function routeHtml(duree, metres, limite, ko, pasAvant, via) {
    return '<li class="route"><span class="ch">' + IC.voiture + '<span><b class="chiffres">' + (duree != null ? duree + ' min' : 'durée inconnue') + '</b>' + (metres != null ? ' · <span class="chiffres">' + km(metres) + '</span>' : '') + '</span>'
      + (pasAvant != null ? '<span class="lim">repartir à <span class="chiffres">' + H(pasAvant) + '</span>' + (limite != null && limite > pasAvant ? ', au plus tard <span class="chiffres">' + H(limite) + '</span>' : '') + '</span>'
        : limite != null ? '<span class="lim' + (ko ? ' ko' : '') + '">partir avant <span class="chiffres">' + H(limite) + '</span></span>' : '') + '</span>'
      + (via && via.length ? '<span class="via">En chemin, sans s\'arrêter : passer devant ' + via.map(function (id) { var p = PARID[id]; return '<a href="https://waze.com/ul?ll=' + p.lat + ',' + p.lon + '&navigate=yes" target="_blank" rel="noopener"><b>' + esc(p.lieu) + '</b></a>'; }).join(' puis ') + '</span>' : '') + '</li>';
  }
  // tout le parcours d'un coup dans le GPS : Waze n'accepte qu'UNE destination par lien, Google Maps jusqu'à 9 étapes (dans l'appli).
  // On part de là où est le téléphone : prise en charge, chaque allumage, puis la fin de tournée ; découpé en morceaux de 9 étapes.
  function gmapsHtml(ev, d) {
    var f = finActuelle(), L2 = (d ? [{ lat: d.lat, lon: d.lon, nom: 'prise en charge' }] : []).concat(ev.arrets.map(function (a) { var p = PARID[a.id]; return { lat: p.lat, lon: p.lon, nom: p.lieu }; }), f ? [{ lat: f.lat, lon: f.lon, nom: 'fin' }] : []);
    var ll = function (x) { return x.lat + ',' + x.lon; }, res = [];
    while (L2.length) { var m = L2.slice(0, 10), dest = m[m.length - 1], via = m.slice(0, -1);
      res.push('https://www.google.com/maps/dir/?api=1&travelmode=driving&dir_action=navigate&destination=' + ll(dest) + (via.length ? '&waypoints=' + encodeURIComponent(via.map(ll).join('|')) : '')); L2 = L2.slice(10); }
    return '<div class="partage">' + res.map(function (u, i) { return '<a class="bt" href="' + u + '" target="_blank" rel="noopener">' + IC.waze + 'Toute la tournée dans Google Maps' + (res.length > 1 ? ' ' + (i + 1) + '/' + res.length : '') + '</a>'; }).join('') + '</div>';
  }
  function listes(ids, ev) {
    var T = TRAJETS[E.soir] || {}, d = departActuel(), h = '', enRetard = ev.arrets.filter(function (a) { return a.retard > 0; }).length;
    h += chauffeurHtml(ev, d);
    if (MODE === 'tournee') h += propositionsHtml(ids);
    h += '<section class="bloc"><div class="titre-b"><h2>La tournée</h2><span>' + jourLong() + '</span></div><div class="resume">';
    if (!ev.arrets.length) h += '<p class="vide-c">Aucun allumage possible avec ces réglages. Touchez un allumage sur la carte pour l\'ajouter : la tournée se recalcule autour.</p>';
    else {
      var kmTotal = 0; ev.arrets.forEach(function (a, i) { var t = ev.arrets[i + 1] ? T[a.id + '>' + ev.arrets[i + 1].id] : null; if (t) kmTotal += t[1]; });
      if (d) { var ta = DEP.trajets[d.id + '>' + ev.arrets[0].id], tb = DEP.trajets[ev.arrets[ev.arrets.length - 1].id + '>' + finId()]; if (ta) kmTotal += ta[1]; if (tb) kmTotal += tb[1]; }
      h += '<div class="gros"><b>' + ev.arrets.length + '</b><span>allumage' + (ev.arrets.length > 1 ? 's' : '') + ' · <span class="chiffres">' + km(kmTotal) + '</span></span></div>'
        + '<p class="plage">' + (ev.departConseille != null ? 'départ <span class="h">' + H(ev.departConseille) + '</span> · ' : '') + 'premier arrêt <span class="h">' + H(ev.arrets[0].arriveePrevue) + '</span>, dernier <span class="h">' + H(ev.arrets[ev.arrets.length - 1].arriveePrevue) + '</span>'
        + (ev.retour != null ? ' · retour <span class="h">' + H(ev.retour) + '</span>' : '') + ' · <span class="h">' + Math.floor(ev.conduite / 60) + ' h ' + ('0' + Math.round(ev.conduite % 60)).slice(-2) + '</span> de voiture</p>'
        + (SORTIE_CHABBAT[E.soir] != null ? '<p class="plage">Sortie de Chabbat à Paris : <span class="h">' + H(SORTIE_CHABBAT[E.soir]) + '</span> — départ jamais avant.</p>' : '')
        + (enRetard ? '<span class="statut ko">' + enRetard + ' arrêt' + (enRetard > 1 ? 's' : '') + ' en retard</span>' : '<span class="statut ok">✓ tous à l\'heure</span>')
        + (E.zigzag ? ' <span class="statut ko">↯ zigzag : ' + Math.round(E.zigzag.exces) + ' km de trop. Retirez un arrêt pour retrouver un ordre logique.</span>' : '')
        + gmapsHtml(ev, d)
        + '<div class="partage"><a class="bt wa" id="wa" href="#" target="_blank" rel="noopener">' + IC.wa + 'Envoyer au chauffeur</a><button type="button" class="bt" id="lien">' + IC.lien + 'Copier le lien</button><button type="button" class="bt discret" id="vider">Repartir de zéro</button><button type="button" class="bt" id="lien-cortege">🏍 Lien du cortège</button></div>';
    }
    h += '</div>';
    if (ev.arrets.length) {
      var chemins = enChemin(ev);
      h += '<ol class="frise">';
      var hc = heureChauffeur(ev);
      if (d && hc != null) {
        h += '<li class="etape moi"><span class="medaille" aria-hidden="true">●</span><div class="fiche"><div class="l1"><span class="h chiffres">' + H(hc) + '</span><span class="pastille bleu">partir</span></div><div class="lieu">Votre position</div><div class="prec">Le chauffeur part chercher l\'équipe</div></div></li>';
        h += routeHtml(Math.ceil(CH.vers.s / 60), CH.vers.m, null, false).replace('</span></span></li>', '</span><span class="lim">trafic actuel · +5 min pour se garer</span></span></li>');
      }
      if (d) {
        h += '<li class="etape dep"><span class="medaille" aria-hidden="true">' + IC.maison + '</span><div class="fiche"><div class="l1"><span class="h chiffres">' + (ev.departConseille != null ? H(ev.departConseille) : '—') + '</span><span class="pastille or">prise en charge</span>' + marque('prise') + '</div><div class="lieu">' + esc(d.nom) + '</div><div class="prec">Paris 19e' + (SORTIE_CHABBAT[E.soir] != null ? ' · après la sortie de Chabbat (' + H(SORTIE_CHABBAT[E.soir]) + ')' : '') + '</div></div></li>';
        var t0 = DEP.trajets[d.id + '>' + ev.arrets[0].id];
        h += routeHtml(ev.trajetDepart, t0 ? t0[1] : null, ev.departConseille, false);
      }
      ev.arrets.forEach(function (a, i) {
        var p = PARID[a.id], suiv = ev.arrets[i + 1], t = suiv ? T[a.id + '>' + suiv.id] : null;
        var etat = a.trajetInconnu ? '<span class="pastille ko">trajet inconnu</span>' : a.retard > 0 ? '<span class="pastille ko">' + a.retard + ' min trop tard</span>'
          : a.arriveePrevue > a.heure + 0.5 ? '<span class="pastille ambre">allumage commencé à ' + H(a.heure) + '</span>'
          : '<span class="pastille ok">allumage à ' + H(a.heure) + (a.avance ? ' · ' + a.avance + ' min d\'avance' : '') + '</span>';
        h += '<li class="etape' + (a.retard > 0 ? ' retard' : '') + '"><span class="medaille" aria-hidden="true">' + (i + 1) + '</span><div class="fiche">'
          + '<div class="l1"><span class="h chiffres" title="Heure d\'arrivée">' + H(a.arriveePrevue) + '</span>' + etat + (p.grand ? '<span class="pastille or">grand allumage</span>' : '') + (pins().indexOf(p.id) >= 0 ? '<span class="pastille ambre">choisi</span>' : '') + marque(p.id) + '</div>'
          + '<div class="lieu">' + esc(p.lieu) + '</div>' + (adresseUtile(p) ? '<div class="adr">' + esc(adresseUtile(p)) + '</div>' : '') + '<div class="prec">' + (precisionUtile(p) ? esc(precisionUtile(p)) + ' · ' : '') + (PARID[a.id].grand ? 'grand allumage : sur place 15 min avant, départ à ' + H(a.departAuPlusTot) : 'sur place ' + a.surPlace + ' min') + (p.a_verifier ? ' · position approximative' : '') + '</div>'
          + '<div class="bts"><a class="bt waze" href="https://waze.com/ul?ll=' + p.lat + ',' + p.lon + '&navigate=yes" target="_blank" rel="noopener">' + IC.waze + 'Waze</a>'
          + '<button type="button" class="bt" data-copier="' + esc(p.adresse) + '">' + IC.copier + 'Adresse</button></div>' + adminHtml(p)
          + '<button type="button" class="x" data-id="' + p.id + '" aria-label="Retirer ' + esc(p.lieu) + ' du circuit" title="Retirer">×</button></div></li>';
        var ch = chemins[i] || { via: [], extra: 0 };
        if (suiv) h += routeHtml(a.versSuivant != null ? a.versSuivant + ch.extra : null, t && !ch.via.length ? t[1] : null, a.departAuPlusTard, a.departAuPlusTard != null && a.departAuPlusTard < a.departAuPlusTot, a.departPrevu != null ? Math.max(a.departPrevu - ch.extra, a.departAuPlusTot) : a.departAuPlusTot, ch.via);   // repartir pour arriver ~10 min avant le suivant, jamais avant l'allumage + le temps sur place
      });
      if (d) {
        var z = ev.arrets[ev.arrets.length - 1], fd = finActuelle(), tz = DEP.trajets[z.id + '>' + fd.id];
        h += routeHtml(ev.trajetRetour, tz ? tz[1] : null, null, false, z.departAuPlusTot);
        h += '<li class="etape dep"><span class="medaille" aria-hidden="true">' + IC.maison + '</span><div class="fiche"><div class="l1"><span class="h chiffres">' + (ev.retour != null ? H(ev.retour) : '—') + '</span><span class="pastille or">fin</span>' + marque('fin') + '</div><div class="lieu">' + esc(fd.nom) + '</div><div class="prec">' + esc(fd.ville || '') + ' · touchez pour changer la fin</div>'
          + '<div class="fins" role="group" aria-label="Fin de la tournée">' + DEP.departs.filter(function (x) { return x.fin; }).map(function (x) { return '<button type="button" class="fin-ch" data-fin="' + x.id + '" aria-pressed="' + (x.id === fd.id) + '">' + esc(x.nom) + '</button>'; }).join('') + '</div></div></li>';
      }
      h += '</ol>';
    }
    h += '</section>';
    var autres = pointsSoir.filter(function (p) { return ids.indexOf(p.id) < 0; }).sort(function (a, b) { return (a.min == null) - (b.min == null) || a.min - b.min; });
    var nOk = autres.filter(function (p) { return etatDe(p, ids, ev) === 'ok'; }).length;
    h += '<section class="bloc"><div class="titre-b"><h2>Autres allumages</h2><span>' + autres.length + ' lieux · touchez pour ajouter</span></div><ul class="autres">';
    autres.forEach(function (p) {
      var e = etatDe(p, ids, ev), ex = exclus().indexOf(p.id) >= 0, lab = e === 'conf' ? '◆ horaire à confirmer' : (ex ? '− retiré · ' : '') + (e === 'ok' ? '● s\'ajoute sans rien changer' : e === 'change' ? '↻ possible : la tournée se réorganise' : e === 'zig' ? '↯ possible, mais en zigzag' : '× impossible à l\'heure avec vos choix');
      h += '<li class="autre ' + e + (p.grand ? ' grand' : '') + '"' + (e !== 'conf' ? ' data-id="' + p.id + '" role="button" tabindex="0" aria-label="Ajouter ' + esc(p.lieu) + '"' : '') + '><span class="h chiffres">' + (p.heure ? H(p.min) : '—') + '</span>'
        + '<span class="t"><b>' + esc(p.lieu) + '</b><small>' + esc(adresseUtile(p) || p.adresse) + (precisionUtile(p) ? ' · ' + esc(precisionUtile(p)) : '') + '</small><em>' + lab + (p.grand ? ' · grand allumage' : '') + '</em>' + adminHtml(p) + '</span>'
        + (e !== 'conf' ? '<button type="button" class="plus" data-id="' + p.id + '" tabindex="-1" aria-label="Ajouter">+</button>' : '') + '</li>';
    });
    h += '</ul></section>';
    if (source === 'copie') h += '<p class="charge">Copie de secours affichée : les dernières corrections d\'horaires peuvent manquer.</p>';
    $('#contenu').innerHTML = h;
    planifierRappels(ev, d);
    envoyerPosition(ev, d);
    publierPlan(ev, d);
    var sv = $('#suivis'); if (sv) sv.innerHTML = '<button type="button" class="bt' + (SUIVRE === 'voiture' ? ' or' : '') + '" data-suivre="voiture">🚗 Suivre la voiture</button><button type="button" class="bt' + (SUIVRE === 'cortege' ? ' or' : '') + '" data-suivre="cortege">🏍 Suivre le cortège principal</button>';
    var wa = $('#wa'); if (wa) { wa.href = '#'; wa.onclick = function (e) { e.preventDefault(); envoyerAuChauffeur(); }; }
  }
  // une seule adresse affichée : l'adresse, sauf si elle répète le nom du lieu ; la précision seulement si elle apporte quelque chose (métro, « face à… »)
  var simple = function (x) { return String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); };
  function adresseUtile(p) { var a = p.adresse || ''; return simple(a).indexOf(simple(p.lieu)) === 0 && simple(a).length - simple(p.lieu).length < 4 ? '' : a; }
  function precisionUtile(p) {
    var pr = simple(p.precision), vu = simple(p.lieu + ' ' + p.adresse);
    var reste = pr.split(' ').filter(function (w) { return w && !/^(paris|\d+e|\d+er|\d{5})$/.test(w) && vu.indexOf(w) < 0; });
    return reste.length ? p.precision : '';
  }
  // --- tournées proposées : les meilleures tournées LOGIQUES du catalogue, différentes les unes des autres (moins de la moitié d'arrêts en
  //     commun), et pour chacune celles qui peuvent se JUMELER avec elle (faire les deux le même soir, tous les arrêts des deux)
  var CENTRE = { lat: 48.8566, lon: 2.3522 }, cacheProp = { cle: null, liste: [] };
  function secteurDe(ids) {   // direction du centre de la tournée, vue de Notre-Dame
    var P = ids.map(function (id) { return PARID[id]; }), x = P.reduce(function (a, p) { return a + (p.lon - CENTRE.lon) * 73.3; }, 0) / P.length, y = P.reduce(function (a, p) { return a + (p.lat - CENTRE.lat) * 111.2; }, 0) / P.length;
    if (Math.hypot(x, y) < 2.5) return 'Centre'; var a = Math.atan2(y, x) * 180 / Math.PI; return ['Est', 'Nord-Est', 'Nord', 'Nord-Ouest', 'Ouest', 'Sud-Ouest', 'Sud', 'Sud-Est'][Math.round(((a + 360) % 360) / 45) % 8];
  }
  function kmRoute(ids) {   // km par la route : prise en charge → arrêts → fin
    if (!ids.length) return 0;
    var T = TRAJETS[E.soir] || {}, d = departActuel(), f = finActuelle(), m = 0, t;
    if (d && (t = DEP.trajets[d.id + '>' + ids[0]])) m += t[1];
    for (var i = 1; i < ids.length; i++) if ((t = T[ids[i - 1] + '>' + ids[i]])) m += t[1];
    if (f && (t = DEP.trajets[ids[ids.length - 1] + '>' + f.id])) m += t[1];
    return m;
  }
  var union = function (a, b) { return a.concat(b.filter(function (id) { return a.indexOf(id) < 0; })); };
  function propositions() {
    var cle = [E.soir, E.depart, finId(), E.niveau, E.zone].join('|');
    if (cacheProp.cle === cle && cacheProp.CAT === CAT) return cacheProp.liste;
    var L = CAT.toutes({ logique: true, zone: E.zone, conduiteMax: CONDUITE_MAX }), choisies = [], o = optsEval();
    var commun = function (a, b) { var c = 0; for (var i = 0; i < a.ids.length; i++) if (b.ids.indexOf(a.ids[i]) >= 0) c++; return c; };
    for (var i = 0; i < L.length && choisies.length < 6; i++) {
      var t = L[i]; if (t.n < 2 && choisies.length) break;
      if (choisies.some(function (c) { return commun(t, c) * 2 > Math.min(t.n, c.n); })) continue;
      choisies.push(t);
    }
    var liste = choisies.map(function (t, i) { return { nom: 'Tournée ' + (i + 1) + ' · ' + secteurDe(t.ids), ids: t.ids, t: t, ev: W.evaluer(t.ids, E.surPlace, o), km: kmRoute(t.ids) }; });
    liste.forEach(function (a, i) {
      a.jumelles = [];
      liste.forEach(function (b, j) {
        if (i === j) return;
        var u = union(a.ids, b.ids), tout = CAT.meilleure({ exiges: u, logique: true }) || CAT.meilleure({ exiges: u });
        if (tout) { a.jumelles.push({ j: j, n: tout.n, tout: true, logique: CAT.juger(tout).logique }); return; }
        var part = CAT.meilleure({ parmi: u, logique: true });
        if (part && part.n > Math.max(a.t.n, b.t.n)) a.jumelles.push({ j: j, n: part.n, sur: u.length });
      });
    });
    cacheProp = { cle: cle, liste: liste, CAT: CAT };
    return liste;
  }
  function propositionsHtml(actuelle) {
    var L = propositions(); if (!L.length) return '';
    return '<section class="bloc"><div class="titre-b"><h2>Tournées proposées</h2><span>' + CAT.suites.toLocaleString('fr-FR') + ' enchaînements passés en revue · ordre logique sur la carte</span></div><div class="props">' + L.map(function (t, i) {
      var A = t.ev.arrets, dedans = t.ids.length === actuelle.length && t.ids.every(function (id) { return actuelle.indexOf(id) >= 0; });
      var jum = t.jumelles.map(function (x) { return '<b>' + (x.j + 1) + '</b> (' + (x.tout ? x.n + ' allumages' + (x.logique ? '' : ', en zigzag') : x.n + ' sur ' + x.sur) + ')'; }).join(' · ');
      return '<div class="prop' + (dedans ? ' on' : '') + '"><div class="prop-t"><b>' + esc(t.nom) + '</b><span><span class="chiffres">' + A.length + '</span> allumages · <span class="chiffres">' + km(t.km) + '</span> · <span class="chiffres">' + Math.floor(t.t.conduite / 60) + ' h ' + ('0' + Math.round(t.t.conduite % 60)).slice(-2) + '</span> de voiture</span></div>'
        + '<ol>' + A.map(function (a) { var p = PARID[a.id]; return '<li><span class="chiffres">' + H(a.arriveePrevue) + '</span> ' + esc(p.lieu) + (p.grand ? ' ★' : '') + ' <small>(allumage ' + H(a.heure) + ')</small></li>'; }).join('') + '</ol>'
        + '<p class="prop-r">prise en charge <span class="chiffres">' + (t.ev.departConseille != null ? H(t.ev.departConseille) : '—') + '</span> · retour <span class="chiffres">' + (t.ev.retour != null ? H(t.ev.retour) : '—') + '</span></p>'
        + (jum ? '<p class="prop-r">Se jumelle avec la tournée ' + jum + '</p>' : '')
        + (dedans ? '<span class="pastille ok">tournée choisie</span>' : '<div class="prop-b"><button type="button" class="bt or" data-prop="' + i + '">Choisir</button><button type="button" class="bt" data-enchainer="' + i + '">＋ Jumeler</button></div>') + '</div>';
    }).join('') + '</div></section>';
  }
  // jumeler une tournée proposée avec la tournée en cours (centre, puis nord, puis ouest…) : tous les allumages des deux, dans le meilleur ordre ;
  // si tout ne tient pas à l'heure, le plus d'allumages possible parmi les deux, et on dit lesquels sautent
  function enchainer(t) {
    var actuelle = circuit(), voulu = union(actuelle, t.ids);
    var res = CAT.meilleure({ exiges: voulu, logique: true }) || CAT.meilleure({ exiges: voulu }) || CAT.meilleure({ parmi: voulu, logique: true }) || CAT.meilleure({ parmi: voulu });
    var ids = res ? res.ids : actuelle, sautes = voulu.filter(function (id) { return ids.indexOf(id) < 0; });
    E.pins[E.soir] = ids.slice(); E.exclus[E.soir] = pointsSoir.map(function (p) { return p.id; }).filter(function (id) { return ids.indexOf(id) < 0; });
    recalculer(); rendre(); cadrerCircuit();
    toast(t.nom + ' jumelée : ' + ids.length + ' allumages' + (sautes.length ? ' · impossible à l\'heure, laissé de côté : ' + sautes.map(function (id) { return PARID[id].lieu; }).join(', ') : ''));
  }
  function adminHtml(p) {
    if (!ADMIN) return '';
    return '<span class="admin-h"><label class="sr" for="h-' + p.id + '">Heure</label><input id="h-' + p.id + '" type="time" value="' + (p.heure || '') + '"><button type="button" class="bt" data-enreg="' + p.id + '">Corriger l\'heure</button></span>';
  }

  // --- actions
  var tt; function toast(t) { var e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(function () { e.classList.remove('on'); }, 2600); }
  function basculer(id) {
    var p = PARID[id]; if (!p) return;
    if (lecture()) { toast(p.lieu + ' : ' + p.adresse); return; }
    if (p.min == null) { toast('Horaire à confirmer : cet allumage ne peut pas entrer dans un circuit'); return; }
    var ids = circuit().slice(), i = ids.indexOf(id);
    var c;
    if (i >= 0) {   // retiré à la main : jamais repris, la tournée se reforme sans lui
      E.pins[E.soir] = pins().filter(function (x) { return x !== id; }); if (exclus().indexOf(id) < 0) exclus().push(id);
      c = recalculer(); c.moins = c.moins.filter(function (x) { return x !== id; }); toast('Retiré : ' + p.lieu + resumeChangement(c));
    } else {        // ajouté à la main : seulement si toute la tournée reste à l'heure ; sinon on explique et on propose une autre tournée
      var x = essai(id);
      if (!x.possible) { impossible(id, x); return; }
      E.exclus[E.soir] = exclus().filter(function (y) { return y !== id; }); if (pins().indexOf(id) < 0) pins().push(id);
      c = recalculer(); toast('Ajouté : ' + p.lieu + resumeChangement(c));
    }
    rendre();
  }
  function impossible(id, x) {
    var p = PARID[id], h;
    if (x.zigzag) h = '<h3>' + esc(p.lieu) + ' : possible, mais en zigzag</h3><p>On y serait à l\'heure, mais la tournée ferait <span class="chiffres">' + Math.round(x.zigzag.exces) + '</span> km de trop à vol d\'oiseau : des retours en arrière sur la carte.</p>';
    else {
      h = '<h3>Impossible d\'ajouter ' + esc(p.lieu) + ' (<span class="chiffres">' + H(p.min) + '</span>)</h3>';
      if (x.seul) h += '<p>Impossible d\'y être à l\'heure depuis la prise en charge' + (SORTIE_CHABBAT[E.soir] != null ? ', après la sortie de Chabbat (<span class="chiffres">' + H(SORTIE_CHABBAT[E.soir]) + '</span>)' : '') + '.</p>';
      else if (x.bloquants && x.bloquants.length) h += '<p>Il chevauche ' + x.bloquants.map(function (b) {
        var q = PARID[b], t = W.duree(b, id), t2 = W.duree(id, b); if (t == null || (t2 != null && t2 < t)) t = t2;
        return '<b>' + esc(q.lieu) + '</b> (<span class="chiffres">' + H(q.min) + '</span>)' + (t != null ? ' : <span class="chiffres">' + t + '</span> min de route entre les deux' : '');
      }).join(', ') + '. On ne peut pas être à l\'heure aux deux.</p>';
      else h += '<p>Impossible à l\'heure avec l\'ensemble des allumages que vous avez choisis.</p>';
    }
    var A = (x.autre || []).filter(function (y) { return PARID[y]; });
    if (A.length) {
      var remplaces = circuit().filter(function (y) { return A.indexOf(y) < 0; }), ev = W.evaluer(A, E.surPlace, optsEval());
      h += '<p class="sous-t">Je vous propose plutôt cette tournée' + (remplaces.length ? ', avec ' + esc(p.lieu) + ' à la place de ' + remplaces.map(function (y) { return esc(PARID[y].lieu) + ' (<span class="chiffres">' + H(PARID[y].min) + '</span>)'; }).join(', ') : '') + ' :</p><ol class="autre-t">' + ev.arrets.map(function (a) { return '<li' + (a.id === id ? ' class="neuf"' : '') + '><span class="chiffres">' + H(a.arriveePrevue) + '</span> ' + esc(PARID[a.id].lieu) + ' <small>(allumage ' + H(a.heure) + ')</small></li>'; }).join('') + '</ol>';
    }
    h += '<div class="partage">' + (A.length ? '<button type="button" class="bt or" id="prendre">Prendre cette tournée</button>' : '') + (x.zigzag ? '<button type="button" class="bt" id="forcer">Ajouter quand même</button>' : '') + '<button type="button" class="bt" id="garder">' + (A.length || x.zigzag ? 'Garder la mienne' : 'Compris') + '</button></div>';
    var f = $('#feuille'); f.querySelector('.feuille-c').innerHTML = h; f.hidden = false;
    var pr = $('#prendre'); if (pr) pr.onclick = function () {
      E.pins[E.soir] = pins().filter(function (y) { return A.indexOf(y) >= 0; }).concat([id]); E.exclus[E.soir] = exclus().filter(function (y) { return y !== id; });
      var c = recalculer(); fermer(); rendre(); cadrerCircuit(); toast('Nouvelle tournée avec ' + p.lieu + resumeChangement(c));
    };
    var fo = $('#forcer'); if (fo) fo.onclick = function () {
      E.exclus[E.soir] = exclus().filter(function (y) { return y !== id; }); pins().push(id);
      recalculer(); fermer(); rendre(); cadrerCircuit(); toast('Ajouté en zigzag : ' + p.lieu);
    };
    $('#garder').onclick = fermer;
  }
  function fermer() { $('#feuille').hidden = true; }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') fermer(); });
  function copier(t) {
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('Copié'); }, function () {
      var x = document.createElement('textarea'); x.value = t; x.setAttribute('readonly', ''); x.style.position = 'fixed'; x.style.opacity = '0'; document.body.appendChild(x); x.select();
      try { document.execCommand('copy'); toast('Copié'); } catch (e) { toast(t); } document.body.removeChild(x);
    });
  }
  $('#contenu').addEventListener('click', function (e) {
    var b = e.target.closest('[data-copier]'); if (b) { copier(b.getAttribute('data-copier')); return; }
    if (e.target.closest('.admin-h input')) return;
    b = e.target.closest('[data-enreg]'); if (b) { corrigerHeure(b.getAttribute('data-enreg')); return; }
    if (e.target.closest('#lien')) { copier(lienPartage()); return; }
    var fb = e.target.closest('[data-fin]'); if (fb) { E.fin = fb.getAttribute('data-fin'); cataloguer(); var c0 = recalculer(); rendre(); toast('Fin de la tournée : ' + finActuelle().nom + resumeChangement(c0)); return; }
    if (e.target.closest('#chauffeur-moi')) { devenirChauffeur(); return; }
    if (e.target.closest('#lien-cortege')) { envoyerLienCortege(); return; }
    var en = e.target.closest('[data-enchainer]');
    if (en) { var te = propositions()[+en.getAttribute('data-enchainer')]; if (te) enchainer(te); return; }
    var pr = e.target.closest('[data-prop]');
    if (pr) {   // choisir une tournée proposée : exactement ces allumages (les autres du soir mis de côté, réajoutables à la main)
      var t = propositions()[+pr.getAttribute('data-prop')]; if (!t) return;
      E.pins[E.soir] = t.ids.slice(); E.exclus[E.soir] = pointsSoir.map(function (p) { return p.id; }).filter(function (id) { return t.ids.indexOf(id) < 0; });
      recalculer(); rendre(); cadrerCircuit(); toast(t.nom + ' : ' + t.ids.length + ' allumages, à l\'heure pile'); return;
    }
    if (e.target.closest('#cortege-go')) { localiser(true); return; }
    if (e.target.closest('#localiser')) { localiser(true); return; }
    if (e.target.closest('#rappels-on')) { activerRappels(); return; }
    if (e.target.closest('#rappels-off')) { desactiverRappels(); return; }
    if (e.target.closest('#rappels-essai')) { essaiRappel(); return; }
    if (e.target.closest('#vider')) { E.pins[E.soir] = []; E.exclus[E.soir] = []; recalculer(); rendre(); toast('Tournée recalculée de zéro'); return; }
    if (e.target.closest('a')) return;
    b = e.target.closest('[data-id]'); if (b) basculer(b.getAttribute('data-id'));
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-suivre]'); if (!b) return;
    var v = b.getAttribute('data-suivre'); SUIVRE = SUIVRE === v ? null : v;
    var pos = v === 'cortege' ? SUIVI.cortege && SUIVI.cortege.position : (estChauffeur() ? CH.pos : SUIVI.position);
    if (SUIVRE && !pos) toast(v === 'cortege' ? 'Le cortège ne partage pas encore sa position' : 'La voiture ne partage pas encore sa position');
    else toast(SUIVRE ? (v === 'cortege' ? 'La carte suit le cortège principal' : 'La carte suit la voiture') : 'La carte ne suit plus');
    rendre(); if (SUIVRE) document.querySelector('.carte-z').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('#contenu').addEventListener('keydown', function (e) { var li = e.target.closest('li.autre[data-id]'); if (li && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); basculer(li.getAttribute('data-id')); } });
  function corrigerHeure(id) {
    var v = (document.getElementById('h-' + id) || {}).value || null;
    fetch('/api/allumages/' + id, { method: 'PATCH', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ heure: v || null }) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || r.status); return j; }); })
      .then(function (j) { var p = PARID[id]; p.heure = j.point.heure; p.min = p.heure ? Circuit.versMin(p.heure) : null; monde(); recalculer(); rendre(); toast('Heure enregistrée : ' + (p.heure || 'à confirmer')); })
      .catch(function (e) { toast('Échec : ' + e.message); });
  }

  // --- chauffeur : sa position, l'heure à laquelle partir chercher l'équipe, et les rappels (notifications)
  var isoParis = function (min) { min = Math.round(min); return E.soir + 'T' + ('0' + Math.floor(min / 60)).slice(-2) + ':' + ('0' + (min % 60)).slice(-2) + ':00+01:00'; };   // décembre : heure de Paris = UTC+1
  function heureChauffeur(ev) {   // samedi : le chauffeur non plus ne roule pas avant la sortie de Chabbat
    if (!(CH.pos && CH.vers && ev.departConseille != null)) return null;
    var h = ev.departConseille - (Math.ceil(CH.vers.s / 60) + Circuit.FIXE), sortie = SORTIE_CHABBAT[E.soir];
    return sortie != null ? Math.max(h, sortie) : h;
  }
  var estIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var installee = window.matchMedia && matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var depuis = function (iso) { var m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000)); return m < 1 ? 'à l\'instant' : 'il y a ' + m + ' min'; };
  var hParis = function (iso) { return new Date(iso).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).replace(':', 'h'); };
  function marque(id) { var t = SUIVI.etapes && SUIVI.etapes[id]; return t ? '<span class="pastille ok">✓ ' + (id === 'fin' ? 'bien arrivés' : id === 'prise' ? 'pris en charge' : 'arrivé') + ' <span class="chiffres">' + hParis(t) + '</span></span>' : ''; }
  function chauffeurHtml(ev, d) {
    if (MODE === 'cortege') return '<section class="bloc"><div class="titre-b"><h2>Cortège principal</h2><span>' + jourLong() + '</span></div><div class="resume chauffeur"><div class="gros"><b class="ico">🏍</b><span>Tête du cortège</span></div>'
      + (CH.pos ? '<p class="plage">✓ Votre position est partagée : tout le monde peut suivre le cortège. Gardez cette page ouverte pendant le cortège.' + (CH.statut ? '<br>' + esc(CH.statut) : '') + '</p>' : '<p class="plage">' + (CH.erreur ? esc(CH.erreur) + '<br>' : '') + 'Partagez la position de la tête du cortège pour que tout le monde puisse le suivre.</p><div class="partage"><button type="button" class="bt bleu" id="cortege-go">◎ Partager la position du cortège</button></div>') + '</div></section>';
    if (!d || !ev.arrets.length) return '';
    if (SUIVI.termine) return '<section class="bloc"><div class="resume chauffeur fini"><div class="gros"><b class="ico">✓</b><span>Tournée terminée · bien arrivés</span></div><p class="plage">Clôturée à <span class="h">' + hParis(SUIVI.termine) + '</span>. Plus aucun rappel ce soir. Hanouka saméa\'h !</p></div></section>';
    var hc = heureChauffeur(ev), h = '<section class="bloc"><div class="titre-b"><h2>Chauffeur</h2><span>prise en charge ' + esc(d.nom) + '</span></div><div class="resume chauffeur">';
    if (!estChauffeur()) {   // l'équipe : on ne demande PAS sa position ; on montre celle du chauffeur
      if (SUIVI.position) h += '<div class="gros"><b class="ico">🚗</b><span>Le chauffeur · vu ' + depuis(SUIVI.position.t) + '</span></div><p class="plage">Sa position est sur la carte. Les étapes atteintes sont cochées dans la tournée.</p>';
      else if (SUIVI.chauffeur) h += '<p class="vide-c">Chauffeur désigné : sa position s\'affichera ici dès qu\'il ouvrira la tournée.</p>';
      else h += '<p class="vide-c">Pas encore de chauffeur pour ce soir. Envoyez-lui son lien avec <b>Envoyer au chauffeur</b> : seule la position de ce téléphone-là sera suivie.</p><div class="partage"><button type="button" class="bt bleu" id="chauffeur-moi">C\'est moi le chauffeur</button></div>';
    } else if (!CH.pos) h += '<p class="vide-c">' + (CH.erreur ? esc(CH.erreur) + '<br>' : '') + 'Partagez votre position : la page calcule, avec le trafic du moment, à quelle heure partir pour être au <b>' + esc(d.nom) + '</b> à <span class="chiffres">' + H(ev.departConseille) + '</span>.</p><div class="partage"><button type="button" class="bt bleu" id="localiser">◎ Partager ma position</button></div>';
    else if (!CH.vers) h += '<p class="vide-c">' + (CH.erreur ? esc(CH.erreur) : 'Calcul du trajet avec le trafic du moment…') + '</p>';
    else h += '<p class="plage">✓ Vous êtes le chauffeur : votre position est visible par l\'équipe pendant la tournée.</p><div class="gros"><b class="chiffres">' + H(hc) + '</b><span>partir de votre position</span></div><p class="plage"><span class="h">' + (Math.ceil(CH.vers.s / 60)) + ' min</span> de route avec le trafic actuel (+5 min pour se garer) · prise en charge <span class="h">' + H(ev.departConseille) + '</span> · retour vers <span class="h">' + (ev.retour != null ? H(ev.retour) : '—') + '</span></p>';
    var n = CH.rappels ? CH.rappels.length : 0;
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) h += '<p class="plage">' + (estIOS && !installee ? 'Pour recevoir les rappels sur iPhone : touchez <b>Partager</b> puis <b>Sur l\'écran d\'accueil</b>, et ouvrez la tournée depuis l\'icône.' : 'Ce navigateur ne reçoit pas les notifications.') + '</p>';
    else if (CH.abonne) h += '<p class="plage">🔔 Rappels activés : <span class="h">' + n + '</span> notification' + (n > 1 ? 's' : '') + ' prévue' + (n > 1 ? 's' : '') + ' (heure de départ, repartir de chaque allumage, retour).' + (CH.statut ? ' ' + esc(CH.statut) : '') + '</p><div class="partage"><button type="button" class="bt or" id="rappels-essai">🔔 Envoyer une notification d\'essai</button><button type="button" class="bt discret" id="rappels-off">Arrêter les rappels</button></div>';
    else h += '<p class="plage">' + (CH.statut ? esc(CH.statut) + ' ' : '') + (estChauffeur() ? 'Recevez une notification pour partir, pour repartir de chaque allumage et pour le retour.' : 'Recevez une notification à la prise en charge, avant chaque allumage et à la fin de la tournée.') + '</p><div class="partage"><button type="button" class="bt or" id="rappels-on">🔔 Recevoir les rappels</button></div>';
    return h + '</div></section>';
  }
  function localiser(demande) {
    if (!navigator.geolocation) { CH.erreur = 'Position indisponible sur cet appareil.'; return; }
    if (CH.suivi != null) { if (demande && CH.pos) majVers(true); return; }
    CH.suivi = navigator.geolocation.watchPosition(function (p) {
      var nv = { lat: +p.coords.latitude.toFixed(5), lon: +p.coords.longitude.toFixed(5) }, loin = !CH.pos || Math.abs(nv.lat - CH.pos.lat) + Math.abs(nv.lon - CH.pos.lon) > 0.003;
      CH.pos = nv; CH.erreur = '';
      if (MODE === 'cortege') { envoyerCortege(); if (W) rendre(); return; }
      if (loin || Date.now() - CH.versT > 120000) majVers(); else if (W) rendre();
    }, function (e) { CH.suivi = null; CH.erreur = e.code === 1 ? 'Position refusée : autorisez la localisation pour cette page dans les réglages du téléphone.' : 'Position introuvable pour le moment.'; if (W) rendre(); }, { enableHighAccuracy: false, maximumAge: 60000, timeout: 20000 });
  }
  var posT = 0, posEnvoyee = null;
  function envoyerPosition(ev, d) {
    if (!estChauffeur() || !CH.pos || !d || (posEnvoyee && Date.now() - posT < 60000 && Math.abs(posEnvoyee.lat - CH.pos.lat) + Math.abs(posEnvoyee.lon - CH.pos.lon) < 0.002)) return;
    posT = Date.now(); posEnvoyee = CH.pos;
    var f = finActuelle(), cibles = [{ id: 'prise', nom: d.nom, lat: d.lat, lon: d.lon, heure: ev.departConseille }].concat(ev.arrets.map(function (a) { var p = PARID[a.id]; return { id: p.id, nom: p.lieu, lat: p.lat, lon: p.lon, heure: a.heure }; }));
    if (f) cibles.push({ id: 'fin', nom: f.nom, lat: f.lat, lon: f.lon, heure: ev.retour });
    fetch('/api/allumages/position', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ soir: E.soir, cle: cleChauffeur(), lat: CH.pos.lat, lon: CH.pos.lon, plan: planActuel(ev, d) }) })
      .then(function (r) { return r.json(); }).then(function (j) { if (j.etapes) { var neuf = JSON.stringify(j.etapes) !== JSON.stringify(SUIVI.etapes) || !!j.termine !== !!SUIVI.termine; SUIVI.etapes = j.etapes; SUIVI.termine = j.termine; if (neuf) rendre(); } }).catch(function () {});
  }
  var cortT = 0;
  function envoyerCortege() {
    if (!CH.pos || !cleCortege() || Date.now() - cortT < 20000) return; cortT = Date.now();
    fetch('/api/allumages/position', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ soir: E.soir, vehicule: 'cortege', cle: cleCortege(), lat: CH.pos.lat, lon: CH.pos.lon }) })
      .then(function (r) { CH.statut = r.ok ? 'Position du cortège partagée à ' + hParis(new Date().toISOString()) : 'Lien du cortège non reconnu'; if (W) rendre(); }).catch(function () {});
  }
  function lireSuivi() {
    return lire('/api/allumages/suivi?soir=' + E.soir).then(function (j) {
      var avant = JSON.stringify(SUIVI); SUIVI = { chauffeur: !!j.chauffeur, position: j.position || null, etapes: j.etapes || {}, termine: j.termine || null, cortege: j.cortege || null, plan: j.plan || null };
      if (lecture() && j.plan && j.plan.ids && W) appliquerPlan(j.plan);
      if (JSON.stringify(SUIVI) !== avant && W) rendre();
    }, function () {});
  }
  setInterval(function () { if (document.visibilityState === 'visible' && W) lireSuivi(); }, MODE === 'suivre' ? 15000 : 30000);
  function appliquerPlan(pl) {   // page de suivi : la tournée officielle, telle que le chauffeur l'a publiée
    var g = pl.reglages || {}, change = false;
    ['depart', 'fin', 'niveau'].forEach(function (k) { if (g[k] != null && E[k] !== g[k]) { E[k] = g[k]; change = true; } });
    if (change) { monde(); majReglages(); }
    var ids = pl.ids.filter(function (id) { return PARID[id] && PARID[id].date === E.soir; });
    if (JSON.stringify(ids) !== JSON.stringify(E.circuits[E.soir] || [])) { E.circuits[E.soir] = ids; change = true; }
    if (change) rendre();
  }
  function publierPlan(ev, d) {   // le chauffeur publie sa tournée (même sans bouger) : c'est elle que suit tout le monde
    if (!estChauffeur() || !d) return;
    var cle = JSON.stringify([E.circuits[E.soir], E.depart, finId(), E.niveau]);
    if (cle === publierPlan.dernier) return; publierPlan.dernier = cle;
    fetch('/api/allumages/position', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ soir: E.soir, cle: cleChauffeur(), plan: planActuel(ev, d) }) }).catch(function () {});
  }
  function planActuel(ev, d) {
    var f = finActuelle(), cibles = [{ id: 'prise', nom: d.nom, lat: d.lat, lon: d.lon, heure: ev.departConseille }].concat(ev.arrets.map(function (a) { var p = PARID[a.id]; return { id: p.id, nom: p.lieu, lat: p.lat, lon: p.lon, heure: a.debut }; }));
    if (f) cibles.push({ id: 'fin', nom: f.nom, lat: f.lat, lon: f.lon, heure: ev.retour });
    return { cibles: cibles, ids: ev.arrets.map(function (a) { return a.id; }), retour: ev.retour, reglages: { depart: E.depart, fin: finId(), niveau: E.niveau } };
  }
  function envoyerLienCortege() {
    var deja = null; try { deja = localStorage.getItem(CLE + '-cle-cortege-' + E.soir); } catch (e) {}
    var fen = window.open('about:blank', '_blank');
    fetch('/api/allumages/chauffeur', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ soir: E.soir, cle: deja, vehicule: 'cortege' }) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); return j; }); })
      .then(function (j) { try { localStorage.setItem(CLE + '-cle-cortege-' + E.soir, j.cle); } catch (e) {} var u = 'https://wa.me/?text=' + encodeURIComponent('Cortège principal de Hanouka, ' + jourLong() + ' : ouvre ce lien sur le téléphone de tête du cortège pour partager sa position → ' + location.origin + '/tournee-de-hanouka/cortege/' + j.cle + '?soir=' + E.soir); if (fen) fen.location = u; else location.href = u; })
      .catch(function (e) { if (fen) fen.close(); toast(e.message || 'Lien du cortège indisponible'); });
  }
  function devenirChauffeur() {
    fetch('/api/allumages/chauffeur', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ soir: E.soir }) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); return j; }); })
      .then(function (j) { localStorage.setItem(CLE + '-chauffeur-' + E.soir, j.cle); SUIVI.chauffeur = true; localiser(true); rendre(); toast('Vous êtes le chauffeur ce soir'); })
      .catch(function (e) { toast(e.message || 'Impossible pour le moment'); });
  }
  function envoyerAuChauffeur() {   // lien WhatsApp avec la clé du chauffeur : seul ce téléphone partagera sa position
    var deja = null; try { deja = localStorage.getItem(CLE + '-cle-envoyee-' + E.soir) || cleChauffeur(); } catch (e) {}
    var texte = function (u) { return 'https://wa.me/?text=' + encodeURIComponent('Tournée de Hanouka, ' + jourLong() + '. Ton lien de chauffeur (garde-le pour toi) : ' + u); };
    var fen = window.open('about:blank', '_blank');
    fetch('/api/allumages/chauffeur', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ soir: E.soir, cle: deja }) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); return j; }); })
      .then(function (j) { try { localStorage.setItem(CLE + '-cle-envoyee-' + E.soir, j.cle); } catch (e) {} var u = texte(location.origin + '/tournee-de-hanouka/chauffeur/' + j.cle + lienPartage().slice(lienPartage().indexOf('?'))); if (fen) fen.location = u; else location.href = u; })
      .catch(function (e) { toast((e.message || 'Chauffeur indisponible') + ' : lien d\'équipe envoyé'); var u = 'https://wa.me/?text=' + encodeURIComponent('Tournée de Hanouka, ' + jourLong() + ' : ' + lienPartage()); if (fen) fen.location = u; else location.href = u; });
  }
  var versEnCours = false;
  function majVers(force) {
    if (!CH.pos || versEnCours || (!force && Date.now() - CH.versT < 30000)) return;
    versEnCours = true; CH.versT = Date.now();
    lire('/api/allumages/vers-depart?lat=' + CH.pos.lat + '&lon=' + CH.pos.lon + '&d=' + E.depart).then(function (j) { CH.vers = j; CH.erreur = ''; }, function () { CH.vers = null; CH.erreur = 'Trafic du moment indisponible (réessai dans 2 min).'; })
      .then(function () { versEnCours = false; if (W) rendre(); });
  }
  setInterval(function () { if (CH.pos && document.visibilityState === 'visible') majVers(); }, 120000);
  // les rappels : calculés ici à partir de la tournée affichée, envoyés à l'heure par le serveur (même téléphone verrouillé)
  function listeRappels(ev, d) {
    if (!d || !ev.arrets.length || ev.departConseille == null) return [];
    var R = [], A = ev.arrets, pc = ev.departConseille, hc = heureChauffeur(ev), mm = CH.vers ? Math.ceil(CH.vers.s / 60) : null;
    var nom = function (a) { return PARID[a.id].lieu; };
    if (hc != null && estChauffeur()) {
      var tot = SORTIE_CHABBAT[E.soir] != null ? isoParis(SORTIE_CHABBAT[E.soir]) : null;   // aucun rappel de départ avant la sortie de Chabbat
      R.push({ id: 'partir-15', type: 'partir', dest: d.id, arrivee: isoParis(pc), avance: 15, auPlusTot: tot, at: isoParis(SORTIE_CHABBAT[E.soir] != null ? Math.max(hc - 15, SORTIE_CHABBAT[E.soir]) : hc - 15), titre: 'Dans 15 minutes : en route', corps: 'Partez à ' + H(hc) + ' chercher l\'équipe au ' + d.nom + ', prise en charge à ' + H(pc) + ' (' + mm + ' min de route avec le trafic actuel).' });
      R.push({ id: 'partir', type: 'partir', dest: d.id, arrivee: isoParis(pc), avance: 0, auPlusTot: tot, at: isoParis(hc), titre: 'Partez maintenant', corps: 'Direction le ' + d.nom + ' : prise en charge à ' + H(pc) + ' (' + mm + ' min de route avec le trafic actuel).' });
    } else R.push({ id: 'prise-30', at: isoParis(pc - 30), titre: 'Prise en charge dans 30 minutes', corps: 'Au ' + d.nom + ' à ' + H(pc) + '. Premier allumage : ' + nom(A[0]) + ' à ' + H(A[0].heure) + '.' });
    R.push({ id: 'prise', at: isoParis(pc), titre: 'C\'est parti : ' + nom(A[0]), corps: 'Allumage à ' + H(A[0].heure) + ' (' + (ev.trajetDepart != null ? ev.trajetDepart + ' min de route' : 'route') + '). ' + A.length + ' allumage' + (A.length > 1 ? 's' : '') + ' ce soir.' });
    for (var i = 0; i < A.length - 1; i++) {
      var a = A[i], b = A[i + 1], lim = a.departPrevu != null ? Math.max(a.departPrevu, a.departAuPlusTot) : a.departAuPlusTot, at = Math.max(a.heure, lim - 5);
      R.push({ id: 'repartir-' + a.id, at: isoParis(at), titre: (lim - at >= 5 ? 'Dans 5 min : ' : '') + 'on repart vers ' + nom(b), corps: 'Allumage à ' + H(b.heure) + ' (' + (a.versSuivant != null ? a.versSuivant + ' min de route' : 'route') + '). Repartir de ' + nom(a) + ' à ' + H(lim) + ' pour arriver vers ' + H(b.arriveePrevue) + '.' });
      // à l'heure exacte du départ : « C'est l'heure, on part » (en plus du rappel 5 min avant), seulement si ce n'est pas la même minute
      if (lim - at >= 2) R.push({ id: 'depart-' + a.id, at: isoParis(lim), titre: 'C\'est l\'heure : on part vers ' + nom(b), corps: 'Départ maintenant pour arriver à l\'heure. Allumage à ' + H(b.heure) + (a.versSuivant != null ? ' (' + a.versSuivant + ' min de route)' : '') + '.' });
    }
    var z = A[A.length - 1];
    R.push({ id: 'retour', at: isoParis(z.departAuPlusTot), titre: 'Fin de la tournée', corps: 'Retour au ' + finActuelle().nom + (ev.retour != null ? ', arrivée vers ' + H(ev.retour) : '') + '. Hanouka saméa\'h !' });
    return R;
  }
  function planifierRappels(ev, d) {
    CH.rappels = listeRappels(ev, d);
    if (!CH.abonne || !CH.abonnement) return;
    clearTimeout(CH.envoi);
    CH.envoi = setTimeout(function () {
      fetch('/api/allumages/rappels', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ abonnement: CH.abonnement, soir: E.soir, rappels: CH.rappels, position: CH.pos }) })
        .then(function (r) { if (!r.ok) throw new Error(r.status); CH.statut = ''; }, function () {}).catch(function () { CH.statut = 'Rappels non enregistrés (réseau), nouvel essai au prochain changement.'; });
    }, 1200);
  }
  var cleB64 = function (b) { var p = '='.repeat((4 - b.length % 4) % 4), r = atob((b + p).replace(/-/g, '+').replace(/_/g, '/')), o = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) o[i] = r.charCodeAt(i); return o; };
  function activerRappels() {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) { toast('Notifications indisponibles sur ce navigateur'); return; }
    Notification.requestPermission().then(function (perm) {
      if (perm !== 'granted') throw new Error('Notifications refusées : autorisez-les dans les réglages du téléphone');
      return Promise.all([navigator.serviceWorker.ready, lire('/api/allumages/push-cle')]);
    }).then(function (x) {
      if (!x[1].cle) throw new Error('Rappels pas encore disponibles sur le serveur');
      return x[0].pushManager.getSubscription().then(function (s) { return s || x[0].pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cleB64(x[1].cle) }); });
    }).then(function (sub) {
      CH.abonnement = sub.toJSON(); CH.abonne = true; try { localStorage.setItem(CLE + '-rappels', '1'); } catch (e) {}
      if (!CH.pos && estChauffeur()) localiser(true);
      rendre(); toast('🔔 Rappels activés'); setTimeout(essaiRappel, 800);
    }).catch(function (e) { CH.statut = e.message || 'Rappels impossibles'; rendre(); toast(CH.statut); });
  }
  function essaiRappel() {
    if (!CH.abonnement) { toast('Activez d\'abord les rappels'); return; }
    fetch('/api/allumages/rappels/essai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ abonnement: CH.abonnement }) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || r.status); }); })
      .then(function () { toast('Notification d\'essai envoyée : elle arrive dans quelques secondes'); }, function (e) { toast(e.message); });
  }
  function desactiverRappels() {
    var ab = CH.abonnement; CH.abonne = false; CH.abonnement = null; try { localStorage.removeItem(CLE + '-rappels'); } catch (e) {}
    navigator.serviceWorker.ready.then(function (r) { return r.pushManager.getSubscription(); }).then(function (s) { if (s) s.unsubscribe(); }).catch(function () {});
    if (ab) fetch('/api/allumages/rappels', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ abonnement: ab }) }).catch(function () {});
    rendre(); toast('Rappels arrêtés');
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/tournee-de-hanouka/sw.js', { scope: '/tournee-de-hanouka/' }).then(function (r) {
    return r.pushManager && r.pushManager.getSubscription().then(function (s) { if (s && localStorage.getItem(CLE + '-rappels')) { CH.abonnement = s.toJSON(); CH.abonne = true; if (W) rendre(); } });
  }).catch(function () {});

  // réglages
  var REGL = { passage: 'passage', partir: 'partir', rentrer: 'rentrer' };
  Object.keys(REGL).forEach(function (k) {
    document.querySelectorAll('#' + k + ' button').forEach(function (b) { b.addEventListener('click', function () {
      var v = b.getAttribute('data-v'); E[k] = k === 'passage' ? v : +v; majReglages(); if (!W) return; monde(); var c = recalculer(); rendre(); toast(b.closest('.ligne-r').querySelector('.etiq').textContent + ' : ' + b.textContent + ' — tournée réoptimisée' + resumeChangement(c));
    }); });
  });
  function majReglages() {
    Object.keys(REGL).forEach(function (k) { document.querySelectorAll('#' + k + ' button').forEach(function (b) { b.setAttribute('aria-pressed', String(String(E[k]) === b.getAttribute('data-v'))); }); });
    document.querySelectorAll('#surplace button').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-p') === E.surPlace)); });
    document.querySelectorAll('#departs button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-d') === E.depart)); });
    $('#auber').checked = E.auber; $('#zone').checked = E.zone;
    document.querySelectorAll('#niveau button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === E.niveau)); });
    var rg = $('#regle'); if (rg) rg.innerHTML = 'Grands allumages : sur place <b>15 min avant</b>, à l\'heure pile. ' + TEXTE_NIVEAU[E.niveau];
  }
  var regle = function (t) { if (!W) return; cataloguer(); var c = recalculer(); rendre(); toast(t + resumeChangement(c)); };
  var TEXTE_NIVEAU = { normal: 'Autres allumages : arrivée jusqu\'à <b>45 min</b> après le début, 15 min sur place.', plus: 'Autres allumages : arrivée jusqu\'à <b>1 h 15</b> après le début, 15 min sur place.', max: 'Autres allumages : arrivée jusqu\'à <b>1 h 30</b> après le début, 10 min sur place.' };
  document.querySelectorAll('#niveau button').forEach(function (b) { b.addEventListener('click', function () {
    E.niveau = b.getAttribute('data-v'); majReglages(); if (!W) return; monde(); rendre(); cadrerCircuit(); toast(b.textContent + ' : ' + circuit().length + ' allumages ce soir');
  }); });
  document.querySelectorAll('#surplace button').forEach(function (b) { b.addEventListener('click', function () { E.surPlace = +b.getAttribute('data-p'); majReglages(); regle(E.surPlace + ' min sur place — tournée recalculée'); }); });
  document.querySelectorAll('#departs button').forEach(function (b) { b.addEventListener('click', function () { E.depart = b.getAttribute('data-d'); CH.vers = null; majReglages(); regle('Prise en charge : ' + b.textContent); cadrerCircuit(); majVers(true); }); });
  $('#auber').addEventListener('change', function () { E.auber = this.checked; regle(E.auber ? 'Avec Aubervilliers' : 'Sans obligation d\'Aubervilliers'); });
  $('#zone').addEventListener('change', function () { E.zone = this.checked; regle(E.zone ? 'Paris et proche banlieue' : 'Toute l\'Île-de-France'); cadrerCircuit(); });
  $('#optimal').addEventListener('click', function () {   // réoptimise : garde les allumages choisis à la main, reprend ceux qu'on avait retirés
    if (!W) return;
    E.exclus[E.soir] = []; var c = recalculer(); rendre(); cadrerCircuit();
    toast('✦ Tournée réoptimisée : ' + circuit().length + ' allumages, tous à l\'heure' + resumeChangement(c));
  });
  $('#idf').addEventListener('click', function () { var b = L.latLngBounds(pointsSoir.filter(function (p) { return p.lat != null; }).map(function (p) { return [p.lat, p.lon]; })); if (b.isValid()) carte.fitBounds(b.pad(0.08)); });
  function cadrerCircuit() {
    var pts = circuit().map(function (id) { return PARID[id]; }).filter(function (p) { return p && p.lat != null; }).map(function (p) { return [p.lat, p.lon]; });
    var d = departActuel(); if (d && pts.length) pts.push([d.lat, d.lon]);
    if (pts.length > 1) carte.fitBounds(L.latLngBounds(pts).pad(0.12));
  }

  // soirs
  function onglets() {
    $('#soirs').innerHTML = SOIRS.map(function (s) {
      var n = TOUS.filter(function (p) { return p.date === s.d; }).length;
      return '<button type="button" role="tab" class="soir" aria-selected="' + (s.d === E.soir) + '" data-soir="' + s.d + '" aria-label="' + s.j + ' ' + s.n + ' décembre, ' + s.b + ' bougies, ' + n + ' allumages">'
        + bougies(s.b) + '<b>' + s.j + ' <span class="chiffres">' + s.n + '</span></b><small><span class="chiffres">' + n + '</span> allumages' + (SORTIE_CHABBAT[s.d] != null ? '<br>après Chabbat' : '') + '</small>' + (s.d === auj ? '<span class="auj">ce soir</span>' : '') + '</button>';
    }).join('');
  }
  $('#soirs').addEventListener('click', function (e) { var b = e.target.closest('[data-soir]'); if (b) choisirSoir(b.getAttribute('data-soir')); });
  var dejaCadre = false;
  function choisirSoir(d) {
    E.soir = d; onglets();
    var sel = document.querySelector('.soir[aria-selected=true]'); if (sel && sel.scrollIntoView && innerWidth < 760) sel.scrollIntoView({ inline: 'center', block: 'nearest' });
    SUIVI = { chauffeur: false, position: null, etapes: {}, termine: null }; lireSuivi();
    if (estChauffeur()) localiser(false);
    chargerTrajets(d).then(function () { monde(); rendre(); if (!dejaCadre) { dejaCadre = true; if (circuit().length > 1) cadrerCircuit(); } }, function () { $('#contenu').innerHTML = '<p class="charge">Trajets indisponibles pour le moment. Rechargez la page.</p>'; });
  }

  majReglages();
  Promise.all([chargerPoints(), lire('/tournee-de-hanouka/donnees/departs.json').then(function (j) { DEP = j; }, function () {})]).then(function () {
    onglets(); choisirSoir(E.soir);
    if (estChauffeur() || MODE === 'cortege') localiser(false);   // seuls le chauffeur et la tête du cortège partagent leur position
    lireSuivi();
    if (source === 'api') lire('/api/allumages/moi').then(function (j) { if (j.admin) { ADMIN = true; rendre(); } }, function () {});
  }, function () { $('#contenu').innerHTML = '<p class="charge">Allumages indisponibles pour le moment. Rechargez la page.</p>'; });
})();
