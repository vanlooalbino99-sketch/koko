/* Blackstart CRM : carte de « Carte clients » et de « Visiteurs en direct », la même pour les trois versions du CRM.
 *
 * - Fond de carte net (pays, départements français) d'après bs-carte-geo, en projection de Mercator, aux couleurs
 *   du thème clair ou sombre de l'application. Le monde se répète d'est en ouest : on ne sort jamais de la carte.
 * - Départements teintés selon le nombre de fiches (densité), cadrage automatique sur vos fiches.
 * - Une bulle par ville : taille = nombre de fiches, anneau = part de clients (vert) et de prospects (bleu).
 *   Les bulles trop proches se regroupent ; un clic sur un groupe s'en approche assez pour les séparer.
 * - Noms des pays, des mers et des grandes villes (bs-carte-villes) dans la langue du CRM, sur la carte comme sur le globe.
 *   Rien ne se chevauche : chacun prend la place que lui laissent, dans l'ordre, les boutons posés sur la carte (option
 *   zones), les bulles, leurs étiquettes, puis les plus grands noms.
 * - Arcs lumineux depuis le siège, ondes ponctuelles (activité en direct), échelle en kilomètres.
 * - Glisser pour déplacer (avec élan), pincer ou double-cliquer pour zoomer, cliquer sur une bulle. La molette fait défiler
 *   la page ; elle zoome avec Ctrl (ou ⌘), en plein écran, et après un clic sur la carte tant que la souris y reste. Au
 *   doigt, un glisser vertical fait défiler la page, sauf en plein écran.
 * - « Mode réaliste » : imagerie satellite nette à tous les niveaux de zoom (Esri World Imagery, sans clé), avec les routes
 *   et les noms d'Esri de près ; ou Google Maps (satellite + plan) si le serveur fournit une clé GOOGLE_MAPS_KEY.
 * - Option globe (mode réaliste) : dézoomée, la carte devient un globe satellite vu de l'espace (bs-carte-globe, WebGL),
 *   qu'on fait tourner au doigt ; en zoomant, le globe se déplie en carte plate détaillée, sans saut.
 * - Option repères (pins) : un lieu où il n'y a qu'une personne est marqué d'un petit repère précis (anneau et point
 *   central) ; chaque lieu affiché porte son nom et sa ligne de détail. Étiquettes ponctuelles (ping) près d'un
 *   lieu : « Note · Square Habitat », « Nouveau visiteur · Offres »…
 * Rendu en canevas 2D, sans bibliothèque ; le fond est mis en cache et redessiné seulement quand la vue change, et rien ne
 * tourne quand rien ne bouge. « Réduire les animations » coupe les effets (la carte reste manipulable).
 */
(function () {
  'use strict';
  if (window.bsCarteMap) return;

  var DEG = Math.PI / 180, TAU = Math.PI * 2, YMAX = 3.1, LATMAX = 80 * DEG, POLICE = 'px Inter,system-ui,sans-serif';
  function wrapPi(a) { return a - TAU * Math.round(a / TAU); }
  function mercY(la) { return Math.log(Math.tan(Math.PI / 4 + la / 2)); } // latitude en radians -> Y de Mercator
  function latR(Y) { return 2 * Math.atan(Math.exp(Y)) - Math.PI / 2; } // Y de Mercator -> latitude en radians
  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduced() { return document.documentElement.getAttribute('data-motion') === 'reduced' || !!(mqReduce && mqReduce.matches); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function merc(lon, lat) { lat = clamp(lat, -85, 85); return [lon * DEG, Math.log(Math.tan(Math.PI / 4 + lat * DEG / 2))]; }
  function latOf(Y) { return (2 * Math.atan(Math.exp(Y)) - Math.PI / 2) / DEG; }
  function T(s) { return window.bsLangue && window.bsLangue.t ? window.bsLangue.t(s) : s; }
  function norme(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function hexRgb(h) { var m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return [96, 165, 250]; var v = parseInt(m[1], 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + clamp(a, 0, 1).toFixed(3) + ')'; }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function croise(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
  // Largeur d'un texte, gardée en mémoire (les mêmes noms reviennent à chaque image pendant un déplacement).
  var LARGEURS = new Map();
  function largeur(c, police, t, espace) {
    var cle = police + '|' + (espace || 0) + '|' + t, w = LARGEURS.get(cle);
    if (w != null) return w;
    if (LARGEURS.size > 6000) LARGEURS.clear();
    c.font = police; espacer(c, espace || 0); w = c.measureText(t).width; espacer(c, 0);
    LARGEURS.set(cle, w); return w;
  }
  function espacer(c, n) { try { c.letterSpacing = n + 'px'; } catch (e) { /* navigateur sans interlettrage */ } }

  // ------------------------------------------------------------------ fond de carte (décodé une fois)
  // Un pays ou un département = des anneaux faits d'arcs ; deux voisins partagent les mêmes arcs, donc aucun vide entre eux.
  var LAYERS = null;
  function layers() {
    if (LAYERS) return LAYERS;
    var g = window.bsCarteGeo || { arcs: [], pays: [], arcsDep: [], dep: [] };
    // « x,y,dx,dy,… » en 1/q de degré -> [longitude, latitude, …] en degrés.
    function lire(s, q) {
      var a = s.split(','), l = [], x = 0, y = 0;
      for (var i = 0; i < a.length; i += 2) { x += +a[i]; y += +a[i + 1]; l.push(x / q, y / q); }
      return l;
    }
    function projeter(l, bb) { // degrés -> Mercator ; bb s'étend aux points
      var f = new Float32Array(l.length);
      for (var i = 0; i < l.length; i += 2) {
        var m = merc(l[i], l[i + 1]); f[i] = m[0]; f[i + 1] = m[1];
        if (m[0] < bb[0]) bb[0] = m[0]; if (m[1] < bb[1]) bb[1] = m[1]; if (m[0] > bb[2]) bb[2] = m[0]; if (m[1] > bb[3]) bb[3] = m[1];
      }
      return f;
    }
    function cadre() { return [Infinity, Infinity, -Infinity, -Infinity]; }
    function forme(nom, anneaux) { var bb = cadre(); return { n: nom, rings: anneaux.map(function (l) { return projeter(l, bb); }), bb: bb, heat: 0 }; }
    function abs(v) { return v < 0 ? ~v : v; }
    // Formes et traits d'un jeu d'arcs. Un arc pris par deux formes est une frontière, sinon une côte (ou le contour du pays).
    function jeu(textes, echelle, l) {
      var arcs = textes.map(function (s) { return lire(s, echelle); }), usage = arcs.map(function () { return 0; });
      function anneau(nums) {
        var l = [], n;
        nums.forEach(function (v) {
          var a = arcs[abs(v)], pas = v < 0 ? -2 : 2, i = v < 0 ? a.length - 2 : 0, d = 0;
          usage[abs(v)]++;
          if (l.length) { d = 360 * Math.round((l[l.length - 2] - a[i]) / 360); i += pas; } // la Russie passe l'antiméridien sans coupure
          for (; i >= 0 && i < a.length; i += pas) l.push(a[i] + d, a[i + 1]);
        });
        n = l.length;
        if (Math.abs(l[n - 2] - l[0]) > 180) l.push(l[n - 2], -85, l[0], -85); // l'Antarctique fait le tour du monde : fermé par le pôle
        return l;
      }
      var formes = l.map(function (p) { return forme(p[0], p.slice(1).map(anneau)); });
      l.forEach(function (p, i) { formes[i].ile = p.slice(1).every(function (r) { return r.every(function (v) { return usage[abs(v)] < 2; }); }); });
      return { formes: formes, arcs: arcs, traits: arcs.map(function (l, j) { var bb = cadre(); return { p: projeter(l, bb), bb: bb, frontiere: usage[j] > 1 }; }) };
    }
    var P = jeu(g.arcs, g.echelle, g.pays), D = jeu(g.arcsDep, g.echelleDep, g.dep);
    // u : la direction de chaque point d'une frontière, pour le globe.
    P.traits.forEach(function (t, j) {
      if (!t.frontiere) return;
      t.u = new Float32Array(t.p.length / 2 * 3);
      for (var i = 0, n = 0, l = P.arcs[j]; i < l.length; i += 2) { var lo = l[i] * DEG, la = l[i + 1] * DEG; t.u[n++] = Math.cos(la) * Math.cos(lo); t.u[n++] = Math.cos(la) * Math.sin(lo); t.u[n++] = Math.sin(la); }
    });
    g.pays.forEach(function (p) { if (p[0] === 'France') p.slice(1).forEach(function (r) { r.forEach(function (v) { P.traits[abs(v)].france = true; }); }); });
    LAYERS = { pays: P.formes, traits: P.traits, dep: D.formes, traitsDep: D.traits };
    return LAYERS;
  }
  // Point dans un polygone (règle pair-impair, tous anneaux confondus), en coordonnées de Mercator.
  function inside(f, X, Y) {
    if (X < f.bb[0] || X > f.bb[2] || Y < f.bb[1] || Y > f.bb[3]) return false;
    var c = false;
    f.rings.forEach(function (r) {
      for (var i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        var yi = r[i + 1], yj = r[j + 1];
        if ((yi > Y) !== (yj > Y) && X < (r[j] - r[i]) * (Y - yi) / (yj - yi) + r[i]) c = !c;
      }
    });
    return c;
  }

  // Département d'un lieu. Un port peut tomber juste à côté du tracé de la côte : on regarde alors à deux kilomètres autour.
  function departement(X, Y) {
    var l = layers().dep, r = 2 / 6371 / Math.cos(latOf(Y) * DEG), d;
    function ici(x, y) { return l.filter(function (f) { return inside(f, x, y); })[0]; }
    d = ici(X, Y);
    for (var n = 0; n < 8 && !d; n++) d = ici(X + r * Math.cos(n * Math.PI / 4), Y + r * Math.sin(n * Math.PI / 4));
    return d;
  }

  // ------------------------------------------------------------------ couleurs (suivent le thème)
  var PAL = {
    dark: { sea0: '#040a18', sea1: '#071530', land: '#1a2944', land2: '#15233c', landLine: 'rgba(160,180,210,.36)', coast: 'rgba(125,211,252,.22)', fr: '#1d3052', frLine: 'rgba(160,180,210,.36)',
      frEdge: 'rgba(125,211,252,.7)', frGlow: 'rgba(56,189,248,.4)', heat: [56, 189, 248], grat: 'rgba(148,163,184,.07)', text: '#eaf1fb', sub: '#9fb3d1',
      halo: 'rgba(6,11,23,.9)', disc: '#0b1426', client: '#25B8A2', prospect: '#3D8BFF', hub: '#E3ECFA', glow: 0.38, vignette: 'rgba(2,5,12,.4)',
      country: 'rgba(214,226,243,.78)', countryHalo: 'rgba(10,18,34,.85)', city: '#dbe7f7', cityDot: '#e2ecf9', ocean: 'rgba(125,170,230,.62)' },
    light: { sea0: '#d4e4f6', sea1: '#c3d7ef', land: '#fbfcfe', land2: '#f1f5fa', landLine: 'rgba(71,85,125,.38)', coast: 'rgba(37,99,235,.18)', fr: '#ffffff', frLine: 'rgba(100,116,139,.4)',
      frEdge: 'rgba(37,99,235,.6)', frGlow: 'rgba(59,130,246,.2)', heat: [4, 104, 255], grat: 'rgba(71,85,105,.08)', text: '#0f172a', sub: '#475569',
      halo: 'rgba(255,255,255,.92)', disc: '#ffffff', client: '#0EA894', prospect: '#0468FF', hub: '#0B1C34', glow: 0.2, vignette: 'rgba(47,107,255,.09)',
      country: 'rgba(51,65,85,.82)', countryHalo: 'rgba(255,255,255,.9)', city: '#1e293b', cityDot: '#334155', ocean: 'rgba(30,64,140,.68)' },
  };
  // Mode réaliste : textes clairs sur l'imagerie, quel que soit le thème.
  PAL.sat = Object.assign({}, PAL.dark, { halo: 'rgba(0,0,0,.78)', sub: '#d5e2f3', disc: '#0b1426', glow: 0.5, landLine: 'rgba(255,255,255,.42)',
    country: 'rgba(255,255,255,.95)', countryHalo: 'rgba(4,10,22,.66)', city: '#eef4fd', cityDot: '#ffffff', ocean: 'rgba(196,220,255,.82)' });
  function scheme() { return document.documentElement.getAttribute('data-scheme') === 'light' ? 'light' : 'dark'; }

  // ------------------------------------------------------------------ noms (pays, mers, villes), dans la langue du CRM
  var NOMS = {};
  // Mers et océans : [français, anglais, longitude, latitude, 0 océan · 1 mer · 2 bras de mer].
  var MERS = [['Océan Pacifique', 'Pacific Ocean', -140, 8, 0], ['Océan Pacifique', 'Pacific Ocean', 170, 18, 0], ['Océan Atlantique', 'Atlantic Ocean', -38, 28, 0], ['Atlantique Sud', 'South Atlantic', -18, -25, 0],
    ['Océan Indien', 'Indian Ocean', 78, -20, 0], ['Océan Austral', 'Southern Ocean', 60, -58, 0], ['Mer Méditerranée', 'Mediterranean Sea', 17.5, 34.2, 1],
    ['Manche', 'English Channel', -2.6, 49.95, 2], ['Golfe de Gascogne', 'Bay of Biscay', -4.6, 45.4, 2], ['Mer du Nord', 'North Sea', 3.5, 56, 1], ['Mer Baltique', 'Baltic Sea', 19.5, 57, 1],
    ['Mer Noire', 'Black Sea', 34, 43.3, 1], ['Mer des Caraïbes', 'Caribbean Sea', -75, 15, 1], ['Golfe du Mexique', 'Gulf of Mexico', -90, 25, 1], ['Mer Rouge', 'Red Sea', 38.5, 20, 1],
    ['Mer d’Arabie', 'Arabian Sea', 64, 15, 1], ['Mer de Chine', 'South China Sea', 114, 14, 1], ['Mer de Tasman', 'Tasman Sea', 160, -38, 1], ['Golfe du Bengale', 'Bay of Bengal', 88.5, 14.5, 1],
    ['Golfe de Guinée', 'Gulf of Guinea', 3, 1.5, 1], ['Mer du Japon', 'Sea of Japan', 134.5, 40, 1], ['Mer Caspienne', 'Caspian Sea', 50.6, 42, 2], ['Mer Adriatique', 'Adriatic Sea', 15.6, 43, 2]];
  // Place du nom d'un pays : la plus longue ligne horizontale de son territoire, de préférence vers le milieu de son plus grand morceau.
  function labelPoint(f) {
    var grand = null, aire = 0, y0 = Infinity, y1 = -Infinity, best = null, bs = 0, i;
    f.rings.forEach(function (r) {
      for (var a = 0, i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1];
      if (Math.abs(a) > aire) { aire = Math.abs(a); grand = r; }
    });
    if (!grand) return null;
    for (i = 1; i < grand.length; i += 2) { y0 = Math.min(y0, grand[i]); y1 = Math.max(y1, grand[i]); }
    for (var n = 1; n < 20; n++) {
      var Y = y0 + (y1 - y0) * n / 20, xs = [];
      f.rings.forEach(function (r) { for (var i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > Y) !== (r[j + 1] > Y)) xs.push((r[j] - r[i]) * (Y - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]); });
      xs.sort(function (a, b) { return a - b; });
      for (i = 0; i + 1 < xs.length; i += 2) {
        var L = xs[i + 1] - xs[i], s = L * (1 - 0.6 * Math.abs(n / 10 - 1));
        if (s > bs) { bs = s; best = { X: (xs[i] + xs[i + 1]) / 2, Y: Y, w: L }; }
      }
    }
    return best && Object.assign(best, { h: y1 - y0, area: aire / 2, cos: Math.cos(latR(best.Y)), ile: f.ile });
  }
  function noms() {
    var en = !!window.bsLangue && window.bsLangue.langue === 'en', l = en ? 'en' : 'fr';
    if (NOMS[l]) return NOMS[l];
    var src = window.bsCarteNoms || { pays: {}, anglais: {}, villes: [] };
    return (NOMS[l] = {
      pays: layers().pays.map(function (f) {
        var fr = src.pays[f.n], p = fr === '' ? null : labelPoint(f);
        return p && Object.assign(p, { n: (en ? src.anglais[f.n] || f.n : fr || f.n).toUpperCase() });
      }).filter(Boolean).sort(function (a, b) { return b.area - a.area; }),
      villes: src.villes.map(function (v) {
        var m = merc(v[1], v[2]);
        return { n: en && v[6] || v[0], X: m[0], Y: m[1], pop: v[3], cap: !!v[4], rank: v[3] * (v[4] ? 4 : 1), cles: [norme(v[0]), norme(v[6] || v[0])] };
      }).sort(function (a, b) { return b.rank - a.rank; }),
      mers: MERS.map(function (o) { var m = merc(o[2], o[3]); return { n: en ? o[1] : o[0], X: m[0], Y: m[1], lvl: o[4] }; }),
    });
  }

  // ------------------------------------------------------------------ tuiles du mode réaliste
  // detail : routes et noms d'Esri, seulement de près. Plus loin, nos frontières et nos noms : dans la langue du CRM, et
  // jamais coupés au bord d'une tuile.
  var ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
  var SOURCES = {
    esri: { imagerie: 'Imagerie © Esri, Maxar, Earthstar Geographics', noms: 'Noms © Esri, HERE, Garmin', layers: [
      { url: ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', max: 18, dpr: true },
      { url: ESRI + 'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', max: 18, alpha: 0.85, detail: true },
      { url: ESRI + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', max: 18, detail: true },
    ] },
  };
  var TILES = new Map(), TILE_MAX = 700;
  function tile(url, onload) {
    var t = TILES.get(url);
    if (t) { TILES.delete(url); TILES.set(url, t); return t; } // le plus récent en dernier
    t = { img: new Image(), ok: false, bad: false };
    t.img.decoding = 'async';
    t.img.onload = function () { t.ok = true; onload(); };
    t.img.onerror = function () { t.bad = true; };
    t.img.src = url;
    TILES.set(url, t);
    if (TILES.size > TILE_MAX) { var it = TILES.keys(); for (var n = TILES.size - TILE_MAX; n > 0; n--) { var kk = it.next().value, old = TILES.get(kk); if (old && !old.ok) old.img.src = ''; TILES.delete(kk); } }
    return t;
  }
  // Google Maps (Map Tiles API) : satellite + routes et noms, si une clé est fournie. Sinon, ou en cas d'échec : Esri.
  var GOOGLE = null;
  function googleSource(key, done) {
    if (GOOGLE) { if (GOOGLE.src) done(GOOGLE.src); else GOOGLE.wait.push(done); return; }
    GOOGLE = { src: null, wait: [done] };
    var hi = (window.devicePixelRatio || 1) >= 1.5, en = !!window.bsLangue && window.bsLangue.langue === 'en';
    fetch('https://tile.googleapis.com/v1/createSession?key=' + encodeURIComponent(key), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mapType: 'satellite', language: en ? 'en-US' : 'fr-FR', region: en ? 'US' : 'FR', layerTypes: ['layerRoadmap'], scale: hi ? 'scaleFactor2x' : 'scaleFactor1x', highDpi: hi }),
    }).then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); }).then(function (j) {
      GOOGLE.src = { imagerie: 'Imagerie et plan © Google', complet: true, layers: [{ url: 'https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=' + encodeURIComponent(j.session) + '&key=' + encodeURIComponent(key), max: 21 }] };
      GOOGLE.wait.forEach(function (f) { f(GOOGLE.src); }); GOOGLE.wait = [];
    }).catch(function () { GOOGLE.src = SOURCES.esri; GOOGLE.wait.forEach(function (f) { f(SOURCES.esri); }); GOOGLE.wait = []; });
  }

  // ------------------------------------------------------------------ molette : à la page ou à la carte ?
  // Où le geste en cours a commencé : on n'explique la touche Ctrl qu'à quelqu'un qui tourne la molette sur la carte, pas à
  // quelqu'un qui la croise en faisant défiler la page.
  var geste = { t: -1e9, ou: null }, astuces = 0, MAC = /Mac|iPhone|iPad/.test(navigator.platform || '');
  window.addEventListener('wheel', function (e) { if (e.timeStamp - geste.t > 350) geste.ou = e.target; geste.t = e.timeStamp; }, { capture: true, passive: true });
  function pleinEcran(el) { var f = document.fullscreenElement || document.webkitFullscreenElement; return !!(f && f.contains(el)); }

  // ------------------------------------------------------------------ carte
  function create(canvas, o) {
    o = Object.assign({ markers: [], hub: null, onHover: null, onPick: null, padding: [104, 84, 76, 64], minK: 0, maxK: 160000, style: 'vecteur', google: null,
      globe: false, pins: false, ouverture: 0, zones: '', couleurs: null }, o || {});
    var SAT_MAXK = 256 * Math.pow(2, 19.6) / TAU; // environ le niveau 19,5 de Google Maps (une rue, un bâtiment)
    var style = o.style === 'satellite' ? 'satellite' : 'vecteur', src = SOURCES.esri;
    function maxK() { return style === 'satellite' ? SAT_MAXK : o.maxK; }
    var x = canvas.getContext('2d'), base = document.createElement('canvas'), bx = base.getContext('2d');
    var dpr = 1, W = 0, H = 0, raf = 0, alive = true, last = 0, clock = 0;
    var cX = merc(2.4, 46.6)[0], cY = merc(2.4, 46.6)[1], k = 2200; // centre (Mercator) et pixels par radian
    var fly = null, vX = 0, vY = 0, baseKey = '', pal = palette(), hover = null, sel = null;
    // couleurs : celles de la version du CRM (clients, prospects, siège), en clair et en sombre.
    function palette() {
      var s = scheme(), c = o.couleurs || {};
      return style === 'satellite' ? Object.assign({}, PAL.sat, c.dark) : Object.assign({}, PAL[s], c[s]);
    }
    function useGoogle() { if (o.google && style === 'satellite') googleSource(o.google, function (s) { src = s; if (style === 'satellite') { baseKey = ''; kick(); } }); }
    var markers = [], hub = null, pings = [], pending = null, maj = false;
    var cadrage = null; // dernier cadrage demandé (fit, world) : refait quand la carte change de taille, tant qu'on ne l'a pas bougée
    // Ce qui est posé sur la carte pour la vue en cours : bulles, étiquettes, échelle, mentions, noms du fond.
    var plan = { list: [], etiquettes: [], pris: [], cibles: [], mentions: [], ecrits: [], echelle: null, hub: null };
    var lay = layers();

    function size() {
      var r = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
      if (w === W && h === H && canvas.width === Math.round(w * dpr)) return;
      W = w; H = h;
      canvas.width = base.width = Math.round(W * dpr); canvas.height = base.height = Math.round(H * dpr);
      baseKey = '';
      if (W <= 10 || H <= 10) return;
      if (pending) { var p = pending; pending = null; p(); } else if (cadrage) cadrage(fly ? 500 : 0);
    }
    function sx(X) { return W / 2 + (X - cX) * k; }
    function sy(Y) { return H / 2 - (Y - cY) * k; }

    // ---- globe (mode réaliste, option globe) : même état de vue (cX, cY, k) ; S = k / cos(latitude du centre) est
    // l'échelle au sol au centre (px par radian), c'est-à-dire le rayon du globe. Morphose t : 0 = globe, 1 = carte plate.
    var glob = null, globTried = false, globBusy = false, V = { t: 1 };
    function globeWanted() { return !!o.globe && style === 'satellite'; }
    function globeOn() {
      if (!globeWanted()) return false;
      if (!glob && !globTried) { globTried = true; glob = window.bsCarteGlobe ? window.bsCarteGlobe.create(function () { baseKey = ''; kick(); }) : null; }
      return !!(glob && glob.ok());
    }
    function la0() { return latR(cY); }
    function gS() { return k / Math.cos(la0()); }
    function sWorld() { return Math.max(70, Math.min(W, H) / 2 * 0.84); } // globe entier, avec l'atmosphère autour
    function sMin() { return sWorld() * 0.62; }
    // Début et fin du dépliage : quand la diagonale de l'écran ne couvre plus que 32° puis 16° d'arc.
    function sA() { return Math.hypot(W, H) / 2 / Math.sin(16 * DEG); }
    function sB() { return Math.hypot(W, H) / 2 / Math.sin(8 * DEG); }
    function view() {
      if (!globeOn()) { V = { t: 1 }; return V; }
      var la = la0(), S = k / Math.cos(la), a = Math.log(sA()), u = clamp((Math.log(S) - a) / (Math.log(sB()) - a), 0, 1);
      V = { t: u * u * (3 - 2 * u), S: S, s0: Math.sin(la), c0: Math.cos(la) };
      return V;
    }
    // Position à l'écran d'un point (Mercator X, Y) : [x, y, visibilité] ; visibilité <= 0 : face cachée du globe.
    function pt(X, Y) {
      if (V.t >= 1) return [W / 2 + wrapPi(X - cX) * k, sy(Y), 1]; // carte plate : la copie du monde la plus proche
      var dl = wrapPi(X - cX), la = latR(Y), cl = Math.cos(la), sl = Math.sin(la), cd = Math.cos(dl);
      var ox = cl * Math.sin(dl), oy = V.c0 * sl - V.s0 * cl * cd, oz = V.s0 * sl + V.c0 * cl * cd;
      var gx = ox * V.S, gy = oy * V.S, mx = dl * k, my = (Y - cY) * k;
      return [W / 2 + gx + (mx - gx) * V.t, H / 2 - (gy + (my - gy) * V.t), oz];
    }
    // Point (Mercator X, Y) sous un pixel de l'écran, ou null hors du globe.
    function inv(px, py) {
      if (V.t >= 1) return [cX + (px - W / 2) / k, cY - (py - H / 2) / k];
      if (V.t <= 0) {
        var x0 = (px - W / 2) / V.S, y0 = -(py - H / 2) / V.S, r2 = x0 * x0 + y0 * y0;
        if (r2 > 1) return null;
        var cz = Math.sqrt(1 - r2), la = Math.asin(clamp(cz * V.s0 + y0 * V.c0, -1, 1));
        return [cX + Math.atan2(x0, cz * V.c0 - y0 * V.s0), mercY(clamp(la, -1.48, 1.48))];
      }
      // Entre les deux (dépliage) : méthode de Newton sur la projection, en partant de la carte plate.
      var X = cX + (px - W / 2) / k, Y = cY - (py - H / 2) / k, e = 1e-6;
      for (var i = 0; i < 6; i++) {
        var p = pt(X, Y), a = pt(X + e, Y), b = pt(X, Y + e);
        var j11 = (a[0] - p[0]) / e, j21 = (a[1] - p[1]) / e, j12 = (b[0] - p[0]) / e, j22 = (b[1] - p[1]) / e, det = j11 * j22 - j12 * j21;
        if (!det) break;
        var rx = px - p[0], ry = py - p[1];
        X += (j22 * rx - j12 * ry) / det; Y += (j11 * ry - j21 * rx) / det;
      }
      return [X, Y];
    }
    function vis(z) { return clamp(z / 0.16, 0, 1); } // fondu des bulles près du bord du globe
    // Niveau de zoom au sol (celui des tuiles, en pixels CSS), et relais des noms : Esri de près, les nôtres plus loin.
    function zoomSol() { return Math.log2(TAU * k / 256); }
    function detail() { return V.t >= 0.35 && zoomSol() >= 5.8; }
    function nomsImage() { return style === 'satellite' && (!!src.complet || detail()); } // des noms sont dessinés dans l'image elle-même

    function minK(Y) {
      if (globeOn()) return sMin() * Math.cos(latR(Y == null ? cY : Y));
      return Math.max(o.minK, W / TAU, H / 2 / YMAX); // au plus large : le monde entier, une seule fois, sans vide autour
    }
    function bound() {
      cX = wrapPi(cX);
      if (globeOn()) {
        var S = Math.max(k / Math.cos(la0()), sMin()), la = clamp(la0(), -LATMAX, LATMAX);
        cY = mercY(la); k = Math.min(S * Math.cos(la), maxK());
        view();
        return;
      }
      k = clamp(k, minK(), maxK()); var half = H / 2 / k; cY = clamp(cY, -YMAX + half, YMAX - half);
      V = { t: 1 };
    }

    // ---- données
    function setMarkers(list) {
      var max = 1;
      markers = (list || []).map(function (m) { var p = merc(m.lon, m.lat); max = Math.max(max, m.n || 1); return Object.assign({}, m, { X: p[0], Y: p[1] }); });
      markers.forEach(function (m) { m.w = Math.sqrt((m.n || 1) / max); });
      // Densité par département (fiches de chaque ville situées dedans).
      lay.dep.forEach(function (d) { d.heat = 0; });
      var hm = 0;
      markers.forEach(function (m) { var d = departement(m.X, m.Y); if (d) hm = Math.max(hm, d.heat += m.n || 1); });
      lay.dep.forEach(function (d) { d.heat = hm ? d.heat / hm : 0; });
      baseKey = ''; maj = true;
    }
    function setHub(h) { hub = h ? Object.assign({}, h, { X: merc(h.lon, h.lat)[0], Y: merc(h.lon, h.lat)[1] }) : null; baseKey = ''; }

    // ---- vues
    var vise = false; // un vol vers un lieu vient de partir : son panneau, s'il y en a un, n'est pas encore affiché
    function flyTo(X, Y, kk, ms) {
      var g = globeOn();
      quitter();
      X = cX + wrapPi(X - cX); // le plus court chemin autour du monde
      if (g) Y = mercY(clamp(latR(Y), -LATMAX, LATMAX));
      kk = clamp(kk, minK(Y), maxK()); vX = vY = 0;
      if (reduced() || !ms) { cX = X; cY = Y; k = kk; bound(); fly = null; return; }
      // Sur le globe, entre deux lieux éloignés : on prend de la hauteur à mi-parcours, puis on redescend.
      var hop = 0;
      if (g) {
        var a1 = la0(), a2 = latR(Y), d = 2 * Math.asin(Math.min(1, Math.sqrt(Math.pow(Math.sin((a2 - a1) / 2), 2) + Math.cos(a1) * Math.cos(a2) * Math.pow(Math.sin((X - cX) / 2), 2))));
        var sLo = Math.min(k / Math.cos(a1), kk / Math.cos(a2));
        hop = clamp(Math.log(d * sLo / Math.min(W, H) * 0.9), 0, Math.max(0, Math.log(sLo / sWorld())));
      }
      fly = { x0: cX, y0: cY, k0: k, x1: X, y1: Y, k1: kk, t: 0, d: ms * (1 + 0.22 * hop), hop: hop };
    }
    // Globe : centre = barycentre des points sur la sphère, zoom pour que le plus éloigné tienne dans le cadre.
    function fitGlobe(pts, ms, pad, ouverture) {
      var P = pad || o.padding, vx = 0, vy = 0, vz = 0, cmax = 0;
      pts.forEach(function (p) { var la = p.lat * DEG, lo = p.lon * DEG; vx += Math.cos(la) * Math.cos(lo); vy += Math.cos(la) * Math.sin(lo); vz += Math.sin(la); });
      var nn = Math.hypot(vx, vy, vz);
      if (nn < 1e-9) return false;
      var lo0 = Math.atan2(vy, vx), lc = Math.asin(clamp(vz / nn, -1, 1));
      pts.forEach(function (p) { var la = p.lat * DEG, lo = p.lon * DEG; cmax = Math.max(cmax, Math.acos(clamp(Math.sin(lc) * Math.sin(la) + Math.cos(lc) * Math.cos(la) * Math.cos(lo - lo0), -1, 1))); });
      var av = Math.max(40, Math.min((W - P[1] - P[3]) / 2, (H - P[0] - P[2]) / 2));
      var S = cmax > 1.25 ? sWorld() : Math.max(sWorld(), av / Math.sin(Math.max(cmax, ouverture || 0.004)));
      if (S >= sB()) return false; // petite zone : cadrage précis sur la carte plate
      lc = clamp(lc, -LATMAX, LATMAX);
      flyTo(lo0, mercY(lc), S * Math.cos(lc), ms);
      return true;
    }
    // La plus grande étendue, en radians, où un lieu ne se confond pas avec son voisin.
    function separe(X, Y) {
      return markers.reduce(function (d, m) { var e = Math.hypot(wrapPi(m.X - X), m.Y - Y); return e > 3e-4 ? Math.min(d, e) : d; }, Infinity) * Math.min(W, H) / 75;
    }
    // Le plan n'a ni rues ni relief : un lieu s'y montre avec son pays autour (en France, son département), à moins qu'un autre
    // lieu soit tout près. Renvoie l'étendue à garder, en radians.
    function contexte(X, Y) {
      return style === 'satellite' ? 0 : Math.min((departement(X, Y) ? 0.035 : 0.11) / Math.cos(latOf(Y) * DEG), separe(X, Y));
    }
    // Cadrage sur des lieux. mini : l'étendue la plus petite, en radians (sinon une vingtaine de kilomètres autour d'une ville
    // seule, plus sur le plan, ou l'ouverture demandée par la page).
    function fitPoints(pts, ms, pad, mini) {
      cadrage = function (d) { fitPoints(pts, d, pad, mini); };
      var run = function () {
        if (!pts.length) { flyTo(merc(2.4, 46.6)[0], merc(2.4, 46.6)[1], H / 0.22, ms); return; }
        var ouv = mini ? 0 : o.ouverture;
        if (globeOn() && fitGlobe(pts, ms, pad, ouv)) return;
        // Étendue d'est en ouest la plus courte, même à cheval sur le Pacifique : on coupe au plus grand vide.
        var xs = pts.map(function (p) { return wrapPi(p.lon * DEG); }).sort(function (a, b) { return a - b; }), vide = xs[0] + TAU - xs[xs.length - 1], a = xs[0], b = Infinity, d = -Infinity;
        for (var i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > vide) { vide = xs[i] - xs[i - 1]; a = xs[i]; }
        pts.forEach(function (p) { var Y = merc(p.lon, p.lat)[1]; b = Math.min(b, Y); d = Math.max(d, Y); });
        var c = a + TAU - vide, P = pad || o.padding, w = Math.max(40, W - P[1] - P[3]), h = Math.max(40, H - P[0] - P[2]);
        var span = Math.max(c - a, (d - b) * w / h, mini || (ouv ? 2 * ouv : Math.max(0.006, c - a + d - b < 1e-3 ? contexte(a, b) : 0))), kk = Math.min(w / span, h / Math.max(d - b, span * h / w));
        flyTo((a + c) / 2 + (P[1] - P[3]) / 2 / kk, (b + d) / 2 + (P[2] - P[0]) / 2 / kk, kk, ms);
      };
      if (W > 10 && H > 10) run(); else pending = run;
    }

    // ---- disposition : qui prend quelle place, pour la vue en cours
    function libre(R, l, moi) {
      if (R.x < 4 || R.y < 4 || R.x + R.w > W - 4 || R.y + R.h > H - 4) return false;
      for (var i = 0; i < l.length; i++) if ((moi == null || l[i].id !== moi) && croise(R, l[i])) return false;
      return true;
    }
    // Autour d'une bulle : à droite, à gauche, au-dessus, au-dessous, puis dans les coins.
    function autour(c, w, h, e) {
      var r = c.r + e, d = r * 0.74;
      return [[c.x + r, c.y - h / 2], [c.x - r - w, c.y - h / 2], [c.x - w / 2, c.y - r - h], [c.x - w / 2, c.y + r], [c.x + d, c.y - d - h], [c.x + d, c.y + d], [c.x - d - w, c.y - d - h], [c.x - d - w, c.y + d]];
    }
    function couper(police, t, max) {
      if (largeur(x, police, t) <= max) return t;
      while (t.length > 1 && largeur(x, police, t + '…') > max) t = t.slice(0, -1);
      return t.trim() + '…';
    }
    var GRAS = '700 12.5' + POLICE, FIN = '600 11' + POLICE;
    // Étiquette d'un lieu : son nom et sa ligne de détail, ou le nom seul s'il n'y a pas la place.
    function etiqueter(c, nom, detail, id) {
      var n = couper(GRAS, nom, 210), d = detail ? couper(FIN, detail, 260) : '';
      for (var essai = d ? 0 : 1; essai < 2; essai++) {
        var w = Math.max(largeur(x, GRAS, n), essai ? 0 : largeur(x, FIN, d)) + 4, h = essai ? 16 : 30, l = autour(c, w, h, 7);
        for (var i = 0; i < l.length; i++) {
          var R = { x: l[i][0], y: l[i][1], w: w, h: h, key: id, nom: n, detail: essai ? '' : d, complet: detail };
          if (libre(R, plan.pris, id)) { plan.pris.push(R); plan.etiquettes.push(R); return; }
        }
      }
    }
    // Boutons, légende, panneau ouvert et autres commandes posés sur la carte.
    function zones() {
      var r0 = canvas.getBoundingClientRect();
      return Array.prototype.map.call(o.zones && canvas.parentNode ? canvas.parentNode.querySelectorAll(o.zones) : [], function (el) {
        var r = el.getBoundingClientRect();
        return { id: '__zone', x: r.left - r0.left - 6, y: r.top - r0.top - 6, w: r.width && r.width + 12, h: r.height && r.height + 12 };
      }).filter(function (z) { return z.w && z.h; });
    }
    // Le panneau du lieu choisi couvre le milieu d'une carte étroite (téléphone) : on vise plus bas, le lieu reste visible au-dessus.
    function degager() {
      var z = zones().filter(function (R) { return croise(R, { x: W / 2 - 24, y: H / 2 - 24, w: 48, h: 48 }); })[0], dy = z ? H / 2 - Math.max(64, z.y - 46) : 0;
      if (dy <= 0) return;
      if (fly) fly.y1 -= dy / fly.k1; else cY -= dy / k;
    }
    function disposer() {
      var gauche = 0, bas;
      plan = { list: clusters(), etiquettes: [], pris: zones(), cibles: [], ecrits: [], hub: null }; // rien ne s'écrit sous une commande
      plan.pris.forEach(function (z) { if (z.y + z.h > H - 34 && z.x < W / 2) gauche = Math.max(gauche, z.x + z.w); });
      plan.mentions = mentions(gauche);
      bas = plan.mentions.length ? plan.mentions[plan.mentions.length - 1].y : H;
      plan.echelle = echelle(bas - 24);
      if (plan.pris.some(function (z) { return croise(z, plan.echelle.R); })) plan.echelle = null; else plan.pris.push(plan.echelle.R);
      plan.pris = plan.pris.concat(plan.mentions);
      plan.list.forEach(function (c) {
        c.key = c.items.length > 1 ? 'c:' + c.items.map(function (m) { return m.key; }).join('|') : c.m.key;
        plan.pris.push({ id: c.key, x: c.x - c.r - 3, y: c.y - c.r - 3, w: 2 * c.r + 6, h: 2 * c.r + 6 });
        plan.cibles.push({ x: c.x, y: c.y, r: c.r + 4, c: c, key: c.key });
      });
      if (hub) {
        var h = pt(hub.X, hub.Y);
        if (h[2] > 0 && h[0] > -20 && h[0] < W + 20 && h[1] > -20 && h[1] < H + 20) {
          plan.hub = { x: h[0], y: h[1] };
          plan.pris.push({ id: '__hub', x: h[0] - 10, y: h[1] - 10, w: 20, h: 20 });
          plan.cibles.push({ x: h[0], y: h[1], r: 12, hub: true, key: '__hub' });
        }
      }
      // Étiquettes : les plus grands lieux d'abord.
      plan.list.slice(0, 60).forEach(function (c, i) {
        if (c.x < 0 || c.x > W || c.y < 0 || c.y > H || c.a < 0.5) return;
        var groupe = c.items.length > 1;
        etiqueter(c, groupe ? c.m.name + ' +' + (c.items.length - 1) : c.m.name,
          groupe ? T(c.items.length + ' villes') + ' · ' + T(c.n + ' ' + (o.unit || 'fiches')) : o.pins || i < 5 || c.m.argent ? c.m.sub || '' : '', c.key);
      });
      if (plan.hub) etiqueter({ x: plan.hub.x, y: plan.hub.y, r: 9 }, hub.name || T('Siège'), T('siège'), '__hub');
    }
    // Échelle en kilomètres (latitude du centre), au-dessus des mentions.
    var PAS = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000, 2000000, 5000000];
    function echelle(y) {
      var mPerPx = 6371000 * Math.cos(la0()) / k, m = PAS.filter(function (s) { return s <= 110 * mPerPx; }).pop() || PAS[0], w = m / mPerPx, px = W - 18 - w;
      return { x: px, y: y, w: w, t: m >= 1000 ? m / 1000 + ' km' : m + ' m', R: { id: '__echelle', x: px - 6, y: y - 22, w: w + 12, h: 28 } };
    }
    // Sources de l'imagerie et des noms : sur une ligne, ou sur deux quand la légende est à côté.
    function mentions(gauche) {
      var sat = style === 'satellite', l = sat ? [T(src.imagerie)] : [], f = '600 10' + POLICE;
      if (!sat || !src.complet) l.push(T(sat && detail() ? src.noms : 'Villes © GeoNames'));
      if (l.length < 2 || largeur(x, f, l.join(' · ')) + 12 < W - gauche) l = [l.join(' · ')]; else l.reverse();
      return l.map(function (t, i) { var w = largeur(x, f, t) + 12; return { id: '__mention', t: t, x: W - w, y: H - 16 * (i + 1), w: w, h: 16 }; });
    }

    // ---- fond (mis en cache)
    // Copies du monde où ce cadre est visible (la carte se répète d'est en ouest).
    function copies(bb) {
      var l = [];
      if (sy(bb[1]) < 0 || sy(bb[3]) > H) return l;
      for (var n = -1; n < 2; n++) if (sx(bb[2] + n * TAU) >= 0 && sx(bb[0] + n * TAU) <= W) l.push(n * TAU);
      return l;
    }
    function tracer(c, p, d, ferme) {
      for (var i = 0, n = p.length, px = 0, py = 0; i < n; i += 2) {
        var X = sx(p[i] + d), Y = sy(p[i + 1]);
        if (i && i < n - 2 && Math.abs(X - px) < 0.6 && Math.abs(Y - py) < 0.6) continue;
        if (i) c.lineTo(X, Y); else c.moveTo(X, Y);
        px = X; py = Y;
      }
      if (ferme) c.closePath();
    }
    function remplir(c, f) { c.beginPath(); copies(f.bb).forEach(function (d) { f.rings.forEach(function (r) { tracer(c, r, d, true); }); }); }
    function traits(c, l, garder) { c.beginPath(); l.forEach(function (t) { if (garder(t)) copies(t.bb).forEach(function (d) { tracer(c, t.p, d); }); }); }
    function frontiere(t) { return t.frontiere; }
    function cote(t) { return !t.frontiere; }
    function visibleF(f) { return copies(f.bb).length > 0; }
    // Frontières par-dessus l'imagerie, tant que le détail d'Esri ne prend pas le relais. Sur le globe : les points tournent avec
    // lui, et le trait s'arrête à l'horizon.
    function frontieres(c) {
      if (V.t >= 1) traits(c, lay.traits, frontiere);
      else {
        var s = Math.sin(cX), co = Math.cos(cX);
        c.beginPath();
        lay.traits.forEach(function (t) {
          if (!t.frontiere) return;
          for (var i = 0, n = 0, u = t.u, leve = true, px = 0, py = 0; n < t.p.length; i += 3, n += 2) {
            var e = u[i] * co + u[i + 1] * s, oz = V.s0 * u[i + 2] + V.c0 * e;
            if (oz < 0.03) { leve = true; continue; }
            var gx = (u[i + 1] * co - u[i] * s) * V.S, gy = (V.c0 * u[i + 2] - V.s0 * e) * V.S;
            if (V.t > 0) { gx += (wrapPi(t.p[n] - cX) * k - gx) * V.t; gy += ((t.p[n + 1] - cY) * k - gy) * V.t; }
            var X = W / 2 + gx, Y = H / 2 - gy;
            if (!leve && n < t.p.length - 2 && Math.abs(X - px) < 0.7 && Math.abs(Y - py) < 0.7) continue;
            if (leve) c.moveTo(X, Y); else c.lineTo(X, Y);
            leve = false; px = X; py = Y;
          }
        });
      }
      c.lineJoin = 'round'; c.strokeStyle = pal.landLine; c.lineWidth = 0.9; c.stroke();
    }
    function couches() { return src.layers.filter(function (L) { return !L.detail || detail(); }); }
    // Imagerie : niveau de tuile adapté au zoom (pixels physiques pour la photo, pixels CSS pour les noms, plus lisibles) ;
    // tant qu'une tuile charge, on agrandit sa tuile parente déjà en cache : jamais de trou blanc.
    function drawTiles(c) {
      c.fillStyle = '#0b1220'; c.fillRect(0, 0, W, H);
      var world = TAU * k, ox = W / 2 - (cX + Math.PI) * k, oy = H / 2 - (Math.PI - cY) * k, again = function () { baseKey = ''; kick(); };
      couches().forEach(function (L) {
        var zf = Math.log2(world * (L.dpr ? dpr : 1) / 256), z = clamp(Math.round(zf - (L.dpr ? 0.15 : 0)), 0, L.max);
        var n = 1 << z, ts = world / n;
        var x0 = Math.floor(-ox / ts), x1 = Math.floor((W - ox) / ts), y0 = Math.max(0, Math.floor(-oy / ts)), y1 = Math.min(n - 1, Math.floor((H - oy) / ts));
        if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) return;
        c.globalAlpha = L.alpha || 1;
        for (var ty = y0; ty <= y1; ty++) for (var tx = x0; tx <= x1; tx++) {
          var wx = ((tx % n) + n) % n, px = ox + tx * ts, py = oy + ty * ts;
          var t = tile(L.url.replace('{z}', z).replace('{x}', wx).replace('{y}', ty), again);
          if (t.ok) { c.drawImage(t.img, px, py, ts + 0.5, ts + 0.5); continue; }
          // En attendant : un ancêtre basse définition (demandé aussi, une tuile en couvre 64), recadré.
          if (z > 3) tile(L.url.replace('{z}', z - 3).replace('{x}', wx >> 3).replace('{y}', ty >> 3), again);
          for (var up = 1; up <= Math.min(12, z); up++) {
            var pz = z - up, f = 1 << up, pt = TILES.get(L.url.replace('{z}', pz).replace('{x}', Math.floor(wx / f)).replace('{y}', Math.floor(ty / f)));
            if (pt && pt.ok) {
              var s0 = pt.img.naturalWidth / f;
              c.drawImage(pt.img, (wx % f) * s0, (ty % f) * s0, s0, s0, px, py, ts + 0.5, ts + 0.5);
              break;
            }
          }
        }
        c.globalAlpha = 1;
      });
    }
    function ecrireMentions(c) {
      var sat = style === 'satellite';
      c.font = '600 10' + POLICE; c.textAlign = 'left'; c.textBaseline = 'bottom';
      plan.mentions.forEach(function (m) {
        if (sat) { c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(m.x, m.y, m.w, m.h); }
        c.fillStyle = sat ? 'rgba(255,255,255,.85)' : pal.sub; c.fillText(m.t, m.x + 6, m.y + 13);
      });
    }
    // Noms : mers, pays (plus grands d'abord) puis villes (capitales et plus peuplées d'abord), dans la place qui reste.
    function drawNames(c) {
      var N = noms(), glb = V.t < 1, ech = glb ? V.S : k, z = Math.log2(TAU * (glb ? V.S * 0.8 : k) / 256), pris = plan.pris.slice(), montres = 0;
      // Point du fond à l'écran, avec son opacité (fondu vers le bord du globe) ; null s'il est hors de vue.
      function vu(p, m) {
        var q = pt(p.X, p.Y); q[2] = glb ? clamp((q[2] - 0.22) / 0.2, 0, 1) : 1;
        return q[2] < 0.4 || q[0] < -m || q[0] > W + m || q[1] < -m || q[1] > H + m ? null : q;
      }
      function ecrire(R, t, police, encre, gras, a, espace) {
        c.globalAlpha = a; c.font = police; espacer(c, espace || 0);
        if (gras) { c.strokeStyle = pal.countryHalo; c.lineWidth = gras; c.strokeText(t, R.x + 2, R.y + R.h / 2); }
        c.fillStyle = encre; c.fillText(t, R.x + 2, R.y + R.h / 2);
        espacer(c, 0); c.globalAlpha = 1;
        pris.push(R); R.t = t; plan.ecrits.push(R);
      }
      c.textBaseline = 'middle'; c.textAlign = 'left'; c.lineJoin = 'round';
      N.mers.forEach(function (o2) {
        if (o2.lvl === 0 && z > 5.2 || o2.lvl === 1 && (z < 2.6 || z > 7.5) || o2.lvl === 2 && (z < 4.6 || z > 9)) return;
        var q = vu(o2, 60); if (!q) return;
        var f = 'italic 600 ' + (o2.lvl ? 11 : 12.5) + POLICE, w = largeur(c, f, o2.n), R = { x: q[0] - w / 2 - 2, y: q[1] - 8, w: w + 4, h: 16 };
        if (libre(R, pris)) ecrire(R, o2.n, f, pal.ocean, style === 'satellite' ? 2.5 : 0, q[2]); // contour : une mer étroite déborde sur le désert
      });
      // Pays : en capitales espacées, taille selon la place à l'écran. Une petite île porte son nom juste dessous.
      if (z < 8.5) N.pays.forEach(function (p) {
        var e = glb ? ech * p.cos : ech, pw = p.w * e, ph = p.h * e, petit = pw < 26 || ph < 10;
        if (petit && !(p.ile && z > 4.6)) return;
        var q = vu(p, 50); if (!q) return;
        var taille = clamp(Math.sqrt(p.area) * e / 9, 9.5, 15), esp = +(taille / 8).toFixed(1), f = '700 ' + taille.toFixed(1) + POLICE, w = largeur(c, f, p.n, esp);
        if (!petit && w > pw * 1.3 && pw < 90) return;
        var R = { x: q[0] - w / 2 - 2, y: petit ? q[1] + Math.max(6, ph / 2 + 2) : q[1] - taille / 2 - 2, w: w + 4, h: taille + 4 };
        if (libre(R, pris)) ecrire(R, p.n, f, pal.country, 3, q[2], esp);
      });
      // Villes : seuil de population selon le zoom ; les capitales passent avant. Pas deux fois la ville d'une bulle. De l'air
      // autour de chaque nom, et pas plus d'un pour 9 000 pixels carrés : les lieux des visiteurs et des clients ressortent.
      var minPop = z < 2.4 ? 4000 : z < 3.4 ? 1500 : z < 4.4 ? 600 : z < 5.4 ? 200 : z < 6.4 ? 90 : 0, tampon = 14, lieux = {}, max = clamp(W * H / 9000, 14, 90);
      markers.concat(hub ? [hub] : []).forEach(function (m) { var n = norme(m.name); (lieux[n] = lieux[n] || []).push(m); });
      plan.list.forEach(function (b) { pris.push({ x: b.x - b.r - tampon, y: b.y - b.r - tampon / 2, w: 2 * (b.r + tampon), h: 2 * b.r + tampon }); });
      function aere(R) { return libre({ x: R.x - 5, y: R.y - 3, w: R.w + 10, h: R.h + 6 }, pris); }
      for (var i = 0; i < N.villes.length && montres < max; i++) {
        var v = N.villes[i];
        if (v.pop < minPop && !(v.cap && v.pop * 3 >= minPop)) continue;
        var q = vu(v, 0); if (!q) continue;
        if (v.cles.some(function (n) { return (lieux[n] || []).some(function (m) { return Math.hypot(wrapPi(m.X - v.X), m.Y - v.Y) < 0.02; }); })) continue;
        var t = v.cap || v.pop >= 3000 ? 11.5 : 11, f = '600 ' + t + POLICE, w = largeur(c, f, v.n);
        var point = { x: q[0] - 4, y: q[1] - 4, w: 8, h: 8 }, places = [[q[0] + 5, q[1] - t / 2 - 1], [q[0] - 7 - w, q[1] - t / 2 - 1], [q[0] - w / 2 - 1, q[1] - t - 8], [q[0] - w / 2 - 1, q[1] + 5]], R = null;
        if (!aere(point)) continue;
        for (var n = 0; n < places.length && !R; n++) { var essai = { x: places[n][0], y: places[n][1], w: w + 3, h: t + 2 }; if (aere(essai)) R = essai; }
        if (!R) continue;
        montres++; pris.push(point);
        c.globalAlpha = q[2];
        c.fillStyle = pal.countryHalo; c.beginPath(); c.arc(q[0], q[1], v.cap ? 3.6 : 3, 0, TAU); c.fill();
        c.fillStyle = pal.cityDot; c.beginPath(); c.arc(q[0], q[1], v.cap ? 2.4 : 1.9, 0, TAU); c.fill();
        if (v.cap) { c.strokeStyle = pal.cityDot; c.lineWidth = 1; c.beginPath(); c.arc(q[0], q[1], 4.4, 0, TAU); c.stroke(); }
        ecrire(R, v.n, f, pal.city, 3.2, q[2]);
      }
    }
    function drawBase() {
      var c = bx;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (style === 'satellite') {
        var r = V.t < 1 && glob ? glob.render({ W: W, H: H, dpr: dpr, lon0: wrapPi(cX), lat0: la0(), S: V.S, K: k, Y0: cY, t: V.t, layers: couches(), still: reduced() }) : null;
        if (r && r.ok) { c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(glob.canvas, 0, 0); c.setTransform(dpr, 0, 0, dpr, 0, 0); globBusy = r.busy; }
        else { globBusy = false; drawTiles(c); }
        if (!nomsImage()) { frontieres(c); drawNames(c); }
        ecrireMentions(c); return;
      }
      globBusy = false;
      var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, pal.sea0); g.addColorStop(1, pal.sea1);
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      // Graticule discret (pas adapté au zoom).
      var stepDeg = [30, 10, 5, 2, 1, 0.5, 0.25].filter(function (s) { return s * DEG * k > 90; }).pop() || 30;
      var lonA = (cX - W / 2 / k) / DEG, lonB = (cX + W / 2 / k) / DEG, latA = latOf(cY - H / 2 / k), latB = latOf(cY + H / 2 / k);
      c.strokeStyle = pal.grat; c.lineWidth = 1; c.beginPath();
      for (var lo = Math.ceil(lonA / stepDeg) * stepDeg; lo <= lonB; lo += stepDeg) { var X = Math.round(sx(lo * DEG)) + 0.5; c.moveTo(X, 0); c.lineTo(X, H); }
      for (var la = Math.ceil(latA / stepDeg) * stepDeg; la <= latB; la += stepDeg) { var Y = Math.round(sy(merc(0, la)[1])) + 0.5; c.moveTo(0, Y); c.lineTo(W, Y); }
      c.stroke();
      // De près, la France est dessinée d'après ses départements : son tracé dans le fond du monde, moins fin, disparaît.
      var showDep = k > 900, fade = clamp(1 - Math.log(Math.max(1, k / 12000)) / Math.log(10), 0.35, 1); // teinte plus légère de près
      function autres(quoi) { return function (t) { return quoi(t) && !(showDep && t.france); }; }
      // Pays : liseré lumineux des côtes, deux teintes alternées pour distinguer les voisins, puis côtes et frontières nettes.
      c.lineJoin = 'round';
      traits(c, lay.traits, autres(cote)); c.strokeStyle = pal.coast; c.lineWidth = 3.2; c.stroke();
      traits(c, lay.traits, autres(frontiere)); c.strokeStyle = pal.land; c.lineWidth = 2; c.stroke(); // sous les frontières : sinon la mer paraît entre deux aplats
      if (showDep) { traits(c, lay.traits, function (t) { return t.france && t.frontiere; }); c.lineWidth = Math.max(2, k * 0.002); c.stroke(); } // et entre les deux tracés
      lay.pays.forEach(function (f) { if (!visibleF(f) || showDep && f.n === 'France') return; remplir(c, f); c.fillStyle = f.n.length % 2 ? pal.land : pal.land2; c.fill('evenodd'); });
      c.strokeStyle = pal.landLine; c.lineWidth = 0.9;
      traits(c, lay.traits, autres(cote)); c.stroke(); traits(c, lay.traits, autres(frontiere)); c.stroke();
      // Départements teintés selon la densité, puis contour lumineux.
      if (showDep) {
        lay.dep.forEach(function (f) {
          if (!visibleF(f)) return;
          remplir(c, f);
          c.fillStyle = pal.fr; c.fill('evenodd');
          if (f.heat > 0) { c.fillStyle = rgba(pal.heat, (0.1 + 0.42 * Math.sqrt(f.heat)) * fade); c.fill('evenodd'); }
        });
        traits(c, lay.traitsDep, frontiere); c.strokeStyle = pal.frLine; c.lineWidth = k > 6000 ? 1 : 0.7; c.stroke();
        c.save(); traits(c, lay.traitsDep, cote); c.shadowColor = pal.frGlow; c.shadowBlur = 14; c.strokeStyle = pal.frEdge; c.lineWidth = 1.3; c.stroke(); c.restore();
      }
      // Vignette douce sur les bords.
      var v = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.62);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, pal.vignette);
      c.fillStyle = v; c.fillRect(0, 0, W, H);
      drawNames(c); ecrireMentions(c);
    }

    // ---- regroupement des bulles
    function radius(w) { var z = clamp(Math.log(k / 2000) / Math.log(40), 0, 1); return (6 + 15 * w) * (0.85 + 0.35 * z); }
    // Option repères : une seule personne = petit repère (anneau et point central, moins de 10 px) ; plusieurs = bulle
    // numérotée, assez grande pour lire le nombre.
    function pinR() { var z = clamp(Math.log(k / 2000) / Math.log(40), 0, 1); return 8 + 1.5 * z; }
    function markR(m) { return !o.pins ? radius(m.w) : (m.n || 1) > 1 ? Math.max(11, radius(m.w)) : pinR(); }
    // Deux bulles qui se touchent n'en font qu'une, au nom et à la place de la plus grande. Un groupe est plus grand que ses
    // bulles : on recommence tant qu'il en touche d'autres.
    function clusters() {
      var l = [];
      markers.forEach(function (m) {
        var p = m.hub ? null : pt(m.X, m.Y);
        if (p && p[2] > 0.01) l.push({ x: p[0], y: p[1], a: vis(p[2]), r: markR(m), m: m, items: [m], n: m.n || 1, clients: m.clients || 0 }); // sauf la face cachée du globe
      });
      function joindre(marge) {
        var out = [], max = 1;
        l.sort(function (a, b) { return b.n - a.n; }).forEach(function (c) {
          for (var i = 0, g; i < out.length; i++) {
            g = out[i];
            if (Math.hypot(g.x - c.x, g.y - c.y) >= g.r + c.r + marge) continue;
            if ((c.m.n || 1) > (g.m.n || 1)) { g.m = c.m; g.x = c.x; g.y = c.y; g.a = c.a; g.items = c.items.concat(g.items); } else g.items = g.items.concat(c.items);
            g.n += c.n; g.clients += c.clients;
            return;
          }
          out.push(c);
        });
        var moins = out.length < l.length;
        out.forEach(function (c) { max = Math.max(max, c.n); });
        out.forEach(function (c) { if (c.items.length > 1) c.r = Math.min(34, Math.max(o.pins ? 12 : 0, radius(Math.sqrt(c.n / max)) + 3)); });
        l = out;
        return moins;
      }
      if (joindre(8)) while (joindre(3)) { /* jusqu'à ce que plus rien ne se touche */ }
      l.forEach(function (c) { c.pin = o.pins && c.items.length === 1 && (c.m.n || 1) === 1; }); // repère : point central, jamais de nombre
      return l;
    }

    // ---- dessin du premier plan
    function bubble(c, t) {
      x.globalAlpha = c.a == null ? 1 : c.a;
      bubbleIn(c, t);
      x.globalAlpha = 1;
    }
    function bubbleIn(c, t) {
      var px = c.x, py = c.y, r = c.r * (hover === c.key ? 1.12 : 1), cl = pal.client, pr = pal.prospect;
      var share = c.n ? c.clients / c.n : 0, main = hexRgb(share >= 0.5 ? cl : pr);
      // Halo.
      var g = x.createRadialGradient(px, py, r * 0.4, px, py, r * 2.4);
      g.addColorStop(0, rgba(main, pal.glow)); g.addColorStop(1, rgba(main, 0));
      x.fillStyle = g; x.beginPath(); x.arc(px, py, r * 2.4, 0, TAU); x.fill();
      // Sélection : anneau qui respire.
      if (choisi(c)) {
        var s = reduced() ? 1 : 0.5 + 0.5 * Math.sin(t * 3);
        x.strokeStyle = rgba(main, 0.35 + 0.4 * s); x.lineWidth = 2; x.beginPath(); x.arc(px, py, r + 6 + 3 * s, 0, TAU); x.stroke();
      }
      // Disque et anneau (part de clients / prospects).
      x.fillStyle = pal.disc; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill();
      var lw = Math.max(2.6, r * 0.3), rr = r - lw / 2, a0 = -Math.PI / 2;
      x.lineWidth = lw; x.lineCap = 'butt';
      if (share < 1) { x.strokeStyle = pr; x.beginPath(); x.arc(px, py, rr, a0 + share * TAU, a0 + TAU); x.stroke(); }
      if (share > 0) { x.strokeStyle = cl; x.beginPath(); x.arc(px, py, rr, a0, a0 + share * TAU); x.stroke(); }
      if (hover === c.key) { x.strokeStyle = pal.text; x.lineWidth = 1.5; x.beginPath(); x.arc(px, py, r + 1.5, 0, TAU); x.stroke(); }
      if (r >= 10 && !c.pin) {
        x.fillStyle = pal.text; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.font = '800 ' + Math.round(clamp(r * 0.62, 10, 15)) + POLICE;
        x.fillText(String(c.n), px, py + 0.5); x.textAlign = 'left';
      } else { x.fillStyle = share >= 0.5 ? cl : pr; x.beginPath(); x.arc(px, py, Math.max(1.8, r * 0.3), 0, TAU); x.fill(); }
    }
    function choisi(c) { return !!sel && c.items.some(function (m) { return m.key === sel; }); }
    function ecrireEtiquette(e) {
      if (nomsImage()) { x.fillStyle = 'rgba(8,16,32,.72)'; rr(e.x - 3, e.y - 3, e.w + 6, e.h + 4, 6); x.fill(); } // cache le nom qu'Esri écrit au même endroit
      x.textAlign = 'left'; x.textBaseline = 'top'; x.lineJoin = 'round'; x.strokeStyle = pal.halo; x.lineWidth = nomsImage() ? 1.5 : 4;
      x.font = GRAS; x.strokeText(e.nom, e.x + 2, e.y); x.fillStyle = pal.text; x.fillText(e.nom, e.x + 2, e.y);
      if (e.detail) { x.font = FIN; x.strokeText(e.detail, e.x + 2, e.y + 16); x.fillStyle = pal.sub; x.fillText(e.detail, e.x + 2, e.y + 16); }
    }
    function arcs(list, t) {
      if (!hub) return;
      var hp = pt(hub.X, hub.Y), hx = hp[0], hy = hp[1], still = reduced();
      if (hp[2] <= 0) return;
      list.forEach(function (c, i) {
        var dx = c.x - hx, dy = c.y - hy, d = Math.hypot(dx, dy);
        if (d < c.r + 8) return;
        var mx = (hx + c.x) / 2 - dy * 0.22, my = (hy + c.y) / 2 + dx * 0.22 - d * 0.08;
        var col = hexRgb(c.clients / c.n >= 0.5 ? pal.client : pal.prospect);
        var g = x.createLinearGradient(hx, hy, c.x, c.y); g.addColorStop(0, rgba(hexRgb(pal.hub), 0.5)); g.addColorStop(1, rgba(col, 0.55));
        x.strokeStyle = g; x.lineWidth = 1.2; x.setLineDash([]);
        x.beginPath(); x.moveTo(hx, hy); x.quadraticCurveTo(mx, my, c.x, c.y); x.stroke();
        if (still) return;
        var L = d * 1.15, off = ((t * 90 + i * 37) % (L + 60));
        x.strokeStyle = rgba(col, 0.95); x.lineWidth = 2; x.setLineDash([14, L + 60]); x.lineDashOffset = -off;
        x.beginPath(); x.moveTo(hx, hy); x.quadraticCurveTo(mx, my, c.x, c.y); x.stroke();
        x.setLineDash([]);
      });
    }
    function drawHub() {
      if (!plan.hub) return;
      var px = plan.hub.x, py = plan.hub.y, s = 8, c = hexRgb(pal.hub), g = x.createRadialGradient(px, py, 2, px, py, 26);
      g.addColorStop(0, rgba(c, 0.45)); g.addColorStop(1, rgba(c, 0));
      x.fillStyle = g; x.beginPath(); x.arc(px, py, 26, 0, TAU); x.fill();
      x.save(); x.translate(px, py); x.rotate(Math.PI / 4);
      x.fillStyle = pal.hub; x.strokeStyle = pal.disc; x.lineWidth = 2; x.fillRect(-s / 2 - 1, -s / 2 - 1, s + 2, s + 2); x.strokeRect(-s / 2 - 1, -s / 2 - 1, s + 2, s + 2);
      x.restore();
    }
    // Étiquettes ponctuelles : à la meilleure place autour du lieu ; aucune si l'étiquette du lieu dit déjà la même chose.
    // Un nom qui se trouve dessous s'efface le temps qu'elle est là.
    var TEXTE = '700 12' + POLICE;
    function pastilles() {
      var l = [];
      pings.forEach(function (p) {
        var q = pt(p.X, p.Y); p.x = q[0]; p.y = q[1]; p.vu = q[2] > 0 && p.x > -60 && p.x < W + 60 && p.y > -60 && p.y < H + 60;
        if (!p.vu) return;
        var c = plan.list.filter(function (b) { return Math.hypot(b.x - p.x, b.y - p.y) < b.r + 4; })[0] || { x: p.x, y: p.y, r: 9, key: '__ping' };
        p.x = c.x; p.y = c.y; p.r = c.r; // les ondes partent du bord de la bulle, sans barrer son nombre
        if (!p.text || p.age >= p.life - 0.6) return;
        if (plan.etiquettes.some(function (e) { return e.key === c.key && (e.nom === p.text || e.complet === p.text && e.detail); })) return;
        var t = couper(TEXTE, p.text, W - 60), w = largeur(x, TEXTE, t) + 18, best = null, bs = 1e9, places = autour(c, w, 24, 8);
        [2, 3, 0, 1, 4, 5, 6, 7].forEach(function (n, rang) {
          var R = { x: clamp(places[n][0], 8, W - w - 8), y: clamp(places[n][1], 8, H - 32), w: w, h: 24 }, s = rang * 0.1 - (p.cote === n ? 0.5 : 0);
          plan.pris.forEach(function (z) { if (croise(R, z)) s += z.nom ? 1 : 4; });
          l.forEach(function (z) { if (croise(R, z)) s += 6; });
          plan.ecrits.forEach(function (z) { if (croise(R, z)) s += 0.4; });
          if (s < bs) { bs = s; best = R; best.n = n; }
        });
        p.cote = best.n; best.p = p; best.t = t; l.push(best);
      });
      return l;
    }
    function ondes() {
      pings.forEach(function (p) {
        if (!p.vu) return;
        var c = hexRgb(p.color), t = p.age / p.life;
        x.lineWidth = 2;
        if (reduced()) { x.strokeStyle = rgba(c, 0.85); x.beginPath(); x.arc(p.x, p.y, p.r + 6, 0, TAU); x.stroke(); return; }
        for (var i = 0; i < 2; i++) {
          var tt = (t * 1.6 + i * 0.35) % 1;
          x.strokeStyle = rgba(c, (1 - tt) * 0.8); x.beginPath(); x.arc(p.x, p.y, p.r + tt * 34, 0, TAU); x.stroke();
        }
      });
    }
    function ecrirePastille(R) {
      var p = R.p;
      x.globalAlpha = reduced() ? 1 : clamp(Math.min(p.age * 3, (p.life - 0.6 - p.age) * 3), 0, 1);
      x.fillStyle = pal.disc; x.strokeStyle = rgba(hexRgb(p.color), 0.7); x.lineWidth = 1;
      rr(R.x, R.y, R.w, R.h, 12); x.fill(); x.stroke();
      x.font = TEXTE; x.fillStyle = pal.text; x.textBaseline = 'middle'; x.fillText(R.t, R.x + 9, R.y + 12.5);
      x.globalAlpha = 1;
    }
    function rr(a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
    function scaleBar() {
      var e = plan.echelle; if (!e) return;
      var px = e.x, py = e.y, w = e.w;
      if (nomsImage()) { x.fillStyle = 'rgba(8,16,32,.72)'; rr(px - 7, py - 20, w + 14, 26, 6); x.fill(); }
      function trait() { x.beginPath(); x.moveTo(px, py - 5); x.lineTo(px, py); x.lineTo(px + w, py); x.lineTo(px + w, py - 5); x.stroke(); }
      x.lineCap = 'round'; x.strokeStyle = pal.halo; x.lineWidth = 5; trait();
      x.strokeStyle = pal.sub; x.lineWidth = 1.6; trait(); x.lineCap = 'butt';
      x.font = '700 11' + POLICE; x.textBaseline = 'bottom'; x.textAlign = 'center';
      x.strokeStyle = pal.halo; x.lineWidth = 3; x.strokeText(e.t, px + w / 2, py - 4); x.fillStyle = pal.sub; x.fillText(e.t, px + w / 2, py - 4);
      x.textAlign = 'left';
    }
    // La molette n'a pas zoomé : on dit comment faire.
    var astuce = 0;
    function drawAstuce(dt) {
      if (astuce <= 0) return;
      astuce -= dt;
      var t = T(MAC ? '⌘ + molette pour zoomer' : 'Ctrl + molette pour zoomer'), f = '700 13' + POLICE, w = largeur(x, f, t) + 32, px = (W - w) / 2, py = H / 2 - 19;
      x.globalAlpha = reduced() ? 1 : clamp(Math.min(astuce * 3, (2.2 - astuce) * 6), 0, 1);
      x.fillStyle = 'rgba(8,16,32,.86)'; rr(px, py, w, 38, 19); x.fill();
      x.font = f; x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(t, px + 16, py + 19.5);
      x.globalAlpha = 1;
    }

    function frame(ts) {
      raf = 0;
      if (!alive) return;
      if (!canvas.isConnected) { destroy(); return; }
      var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016; last = ts; clock += dt;
      size();
      if (vise) { vise = false; degager(); }
      if (fly) {
        fly.t += dt * 1000; var e = ease(Math.min(1, fly.t / fly.d));
        cX = fly.x0 + (fly.x1 - fly.x0) * e; cY = fly.y0 + (fly.y1 - fly.y0) * e;
        k = Math.exp(Math.log(fly.k0) + (Math.log(fly.k1) - Math.log(fly.k0)) * e - (fly.hop || 0) * 4 * e * (1 - e));
        if (fly.t >= fly.d) fly = null;
      } else if (!dragging && (vX || vY)) {
        // Élan après un glisser : la carte (ou le globe) continue dans le sens du geste, en ralentissant.
        pan(vX * dt, vY * dt); vX *= Math.pow(0.04, dt); vY *= Math.pow(0.04, dt);
        if (Math.abs(vX) < 4 && Math.abs(vY) < 4) { vX = vY = 0; }
      }
      bound();
      var vue = V.t < 1 ? 'globe' : 'carte';
      if (canvas.getAttribute('data-projection') !== vue) canvas.setAttribute('data-projection', vue); // pas « data-vue » : les pages y voient un bouton de vue
      var key = [W, H, dpr, cX.toFixed(9), cY.toFixed(9), k.toFixed(3), scheme(), style].join('|');
      if (key !== baseKey) {
        disposer(); drawBase(); baseKey = globBusy ? '' : key;
        // L'infobulle suit son lieu : elle se met à jour avec les données et se ferme si le lieu n'est plus là.
        if (hover) { var h = plan.cibles.filter(function (d) { return d.key === hover; })[0]; if (!h || Math.hypot(h.x - souris[0], h.y - souris[1]) > h.r * 1.4) quitter(); else if (maj && o.onHover) o.onHover(h.c || null, souris[0], souris[1]); }
        maj = false;
      }
      x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(base, 0, 0);
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.wordSpacing = '1px'; // « 1 visiteur » : l'espace après un 1 est très étroite
      pings = pings.filter(function (p) { p.age += dt; return p.age < p.life; });
      var l = pastilles();
      arcs(plan.list, clock);
      drawHub();
      plan.list.slice().reverse().forEach(function (c) { if (c.x > -40 && c.x < W + 40 && c.y > -40 && c.y < H + 40) bubble(c, clock); });
      plan.etiquettes.forEach(function (e) { e.cachee = l.some(function (R) { return croise(R, e); }); if (!e.cachee) ecrireEtiquette(e); });
      ondes(); l.forEach(ecrirePastille);
      plan.pastilles = l;
      scaleBar(); drawAstuce(dt);
      // On redessine tant que quelque chose bouge ; une image sur deux quand seuls les arcs ou la sélection s'animent.
      if (fly || vX || vY || pings.length || globBusy || astuce > 0) raf = requestAnimationFrame(frame);
      else if (!reduced() && !document.hidden && (hub && plan.list.length || plan.list.some(choisi))) raf = requestAnimationFrame(function () { raf = requestAnimationFrame(frame); });
      else last = 0;
    }
    function kick() { if (!raf && alive) raf = requestAnimationFrame(frame); }

    // ---- interactions
    // prise : la carte a été touchée (clic, glisser) et la souris y est encore ; la molette zoome alors sans Ctrl.
    // attente : un doigt vient de se poser ; vers le haut ou le bas il fait défiler la page, de côté il déplace la carte.
    var dragging = false, ptrs = {}, lastMove = null, pinch = null, moved = 0, souris = [0, 0], prise = false, clic = null, libreForce = false, attente = false;
    function local(e) { var r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function plein() { return libreForce || pleinEcran(canvas); }
    function toucher() { canvas.style.touchAction = plein() ? 'none' : 'pan-y'; }
    function quitter() { if (!hover) return; hover = null; if (o.onHover) o.onHover(null); kick(); }
    // Glisser de (dx, dy) pixels : la carte suit le doigt ; le globe tourne (même échelle au sol, nord en haut).
    function pan(dx, dy) {
      if (globeOn() && V.t < 1) {
        var la = la0(), S = k / Math.cos(la);
        cX -= dx / (S * Math.max(Math.cos(la), 0.55));
        la = clamp(la + dy / S, -LATMAX, LATMAX);
        cY = mercY(la); k = S * Math.cos(la);
      } else { cX -= dx / k; cY += dy / k; }
      bound();
    }
    function zoomAt(f, px, py) {
      fly = cadrage = null; quitter();
      if (globeOn() && V.t < 1) {
        // Le lieu sous le curseur y reste (hors du globe : zoom autour du centre).
        var P = inv(px, py), S = Math.max(gS() * f, sMin());
        k = Math.min(S * Math.cos(la0()), maxK()); bound();
        for (var i = 0; P && i < 3; i++) {
          var Q = inv(px, py); if (!Q) break;
          S = gS(); cX += wrapPi(P[0] - Q[0]); cY += P[1] - Q[1]; k = S * Math.cos(la0()); bound();
        }
        kick(); return;
      }
      var X = cX + (px - W / 2) / k, Y = cY - (py - H / 2) / k, nk = clamp(k * f, minK(), maxK());
      cX = X - (px - W / 2) / nk; cY = Y + (py - H / 2) / nk; k = nk; bound(); kick();
    }
    function pick(px, py) {
      var best = null, bd = 1e9;
      plan.cibles.forEach(function (d) { var q = Math.hypot(d.x - px, d.y - py); if (q < d.r && q < bd) { bd = q; best = d; } });
      return best;
    }
    function saisir(id, p, t) { dragging = true; fly = null; vX = vY = 0; lastMove = { id: id, p: p, t: t }; } // t : l'heure du geste, pas celle où une page occupée le traite
    function onDown(e) {
      var p = local(e), ids;
      if (e.pointerType === 'mouse' && e.button !== 0 || encore(p)) return;
      if (canvas.setPointerCapture) try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* pointeur déjà relâché */ }
      ptrs[e.pointerId] = p; ids = Object.keys(ptrs);
      if (ids.length === 2) {
        var a = ptrs[ids[0]], b = ptrs[ids[1]];
        pinch = { d: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])), k: k, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; moved = 99; dragging = false; return;
      }
      moved = 0; attente = e.pointerType === 'touch' && !plein(); saisir(e.pointerId, p, e.timeStamp);
    }
    function onMove(e) {
      var p = local(e), ids;
      if (ptrs[e.pointerId]) ptrs[e.pointerId] = p;
      ids = Object.keys(ptrs);
      if (pinch && ids.length === 2) { // deux doigts : zoom entre les doigts, et la carte les suit
        var a = ptrs[ids[0]], b = ptrs[ids[1]], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        pan(m[0] - pinch.m[0], m[1] - pinch.m[1]); pinch.m = m;
        zoomAt(pinch.k * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d / k, m[0], m[1]); return;
      }
      if (dragging && lastMove) {
        if (e.pointerType === 'mouse' && !(e.buttons & 1)) { onCancel(e); return; } // bouton relâché hors de la page
        if (e.pointerId !== lastMove.id) return;
        var dx = p[0] - lastMove.p[0], dy = p[1] - lastMove.p[1], dt = Math.max(1, e.timeStamp - lastMove.t) / 1000, part = Math.min(1, dt / 0.04);
        if (attente) {
          moved = Math.max(moved, Math.hypot(dx, dy));
          if (Math.abs(dx) >= 6 && Math.abs(dx) > Math.abs(dy)) { attente = false; saisir(e.pointerId, p, e.timeStamp); }
          return;
        }
        moved += Math.abs(dx) + Math.abs(dy);
        if (moved >= 5) { quitter(); cadrage = null; prise = true; canvas.style.cursor = 'grabbing'; }
        pan(dx, dy); vX += (dx / dt * 0.6 - vX) * part; vY += (dy / dt * 0.6 - vY) * part; // élan en pixels par seconde
        lastMove = { id: e.pointerId, p: p, t: e.timeStamp }; kick(); return;
      }
      if (fly || e.pointerType === 'touch') return;
      souris = p;
      var h = pick(p[0], p[1]), key = h ? h.key : null;
      canvas.style.cursor = h && !h.hub ? 'pointer' : 'grab';
      if (!h || !h.c) { quitter(); hover = key; return; }
      if (key !== hover) { hover = key; kick(); }
      if (o.onHover) o.onHover(h.c, p[0], p[1]);
    }
    function onCancel(e) { // le navigateur reprend la main (défilement de la page au doigt) : ni clic, ni élan
      delete ptrs[e.pointerId];
      if (Object.keys(ptrs).length < 2) pinch = null;
      dragging = false; vX = vY = 0; canvas.style.cursor = 'grab';
    }
    function onUp(e) {
      var reste;
      delete ptrs[e.pointerId]; reste = Object.keys(ptrs);
      if (pinch) { pinch = null; if (reste.length === 1) saisir(+reste[0], ptrs[reste[0]], e.timeStamp); return; } // un doigt reste : il continue de glisser
      if (!dragging) return;
      dragging = false; canvas.style.cursor = 'grab';
      if (lastMove && e.timeStamp - lastMove.t > 80) vX = vY = 0;
      if (moved < 5) vX = vY = 0;
      kick();
    }
    // Au « click » et non au relâchement : sur téléphone, le panneau qui s'ouvre sous le doigt recevrait le même appui.
    function onClick(e) { var p = local(e); if (moved < 5 && !encore(p)) cliquer(p); }
    // Second clic d'un double-clic sur un lieu : le vol lancé par le premier continue.
    function encore(p) { return !!clic && performance.now() - clic.t < 450 && Math.hypot(p[0] - clic.p[0], p[1] - clic.p[1]) < 12; }
    function cliquer(p) {
      var h = pick(p[0], p[1]), avant = k;
      prise = true;
      if (!h || !h.c) return;
      clic = { t: performance.now(), p: p };
      if (h.c.items.length > 1) {
        fitPoints(h.c.items, 900, null, 0.0012);
        if ((fly ? fly.k1 : k) > avant * 1.05 || V.t < 1) return;
      }
      quitter(); // un seul lieu, ou un groupe qu'on ne peut plus séparer
      if (o.onPick) o.onPick(h.c.m, p[0], p[1]);
    }
    // Molette : les crans arrivent parfois regroupés (page occupée) ; on garde leur somme, en lignes ou en pixels.
    function onWheel(e) {
      if (!(e.ctrlKey || e.metaKey || prise || plein())) { if (geste.ou === canvas && astuce <= 0 && astuces < 3) { astuces++; astuce = 2.2; kick(); } return; }
      e.preventDefault();
      var p = local(e), d = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 800 : 1);
      if (e.ctrlKey && Math.abs(d) < 40) d *= 5; // pincement du pavé tactile : de tout petits pas
      astuce = 0; zoomAt(Math.exp(-clamp(d, -600, 600) * 0.0022), p[0], p[1]);
    }
    function onDbl(e) {
      var p = local(e), f = e.shiftKey ? 0.5 : 2;
      if (encore(p)) return;
      cadrage = null;
      if (globeOn() && V.t < 1) {
        // Globe : le lieu cliqué vient au centre et on s'en approche.
        var P = inv(p[0], p[1]);
        if (P) flyTo(P[0], P[1], gS() * f * Math.cos(latR(P[1])), 600); else flyTo(cX, cY, k * f, 450);
        kick(); return;
      }
      var X = cX + (p[0] - W / 2) / k, Y = cY - (p[1] - H / 2) / k; f = clamp(k * f, minK(), maxK()) / k;
      flyTo(X - (p[0] - W / 2) / (k * f), Y + (p[1] - H / 2) / (k * f), k * f, 450); kick();
    }
    function onLeave() { prise = false; if (!dragging) quitter(); }
    var ECOUTES = [['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onUp], ['click', onClick], ['pointercancel', onCancel], ['pointerleave', onLeave], ['wheel', onWheel, { passive: false }], ['dblclick', onDbl]];
    ECOUTES.forEach(function (l) { canvas.addEventListener(l[0], l[1], l[2]); });
    document.addEventListener('fullscreenchange', toucher);
    canvas.style.cursor = 'grab'; toucher();
    // Changement de thème ou de taille : on redessine.
    var mo = new MutationObserver(function () { pal = palette(); baseKey = ''; kick(); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-scheme', 'data-motion'] });
    var ro = window.ResizeObserver ? new ResizeObserver(function () { size(); kick(); }) : null;
    if (ro) ro.observe(canvas);
    function onVis() { if (!document.hidden) { last = 0; kick(); } }
    document.addEventListener('visibilitychange', onVis);
    // La police arrive après la carte : les textes sont remesurés.
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (alive) { LARGEURS.clear(); baseKey = ''; kick(); } });

    function destroy() {
      alive = false; if (raf) cancelAnimationFrame(raf); raf = 0;
      if (glob) { glob.destroy(); glob = null; }
      if (canvas.bsCarte === api) delete canvas.bsCarte;
      mo.disconnect(); if (ro) ro.disconnect();
      document.removeEventListener('visibilitychange', onVis); document.removeEventListener('fullscreenchange', toucher);
      ECOUTES.forEach(function (l) { canvas.removeEventListener(l[0], l[1], l[2]); });
    }

    setMarkers(o.markers); setHub(o.hub); size(); useGoogle();
    // Globe : on arrive de l'espace, un peu de côté ; world() le fait ensuite tourner jusqu'à la vue d'ensemble.
    if (globeOn() && W > 10 && H > 10) { var la = 8 * DEG; cX = -48 * DEG; cY = mercY(la); k = sWorld() * 0.66 * Math.cos(la); }
    bound(); kick();
    function goWorld(ms) {
      cadrage = goWorld;
      var run = function () {
        if (globeOn()) { var la = 22 * DEG; flyTo(12 * DEG, mercY(la), sWorld() * Math.cos(la), ms); }
        else flyTo(merc(10, 30)[0], merc(10, 30)[1], minK(), ms);
        kick();
      };
      if (W > 10 && H > 10) run(); else pending = run;
    }
    var api = {
      setStyle: function (st) {
        style = st === 'satellite' ? 'satellite' : 'vecteur'; pal = palette(); baseKey = ''; bound(); useGoogle();
        var vus = plan.list.filter(function (b) { return b.x > 0 && b.x < W && b.y > 0 && b.y < H; }), e = W > 10 && vus.length < 2 && contexte(cX, cY); // de près, le satellite a ses rues ; le plan serait vide
        if (e && (fly ? fly.k1 : k) * e > Math.min(W, H) * 0.85) flyTo(cX, cY, Math.min(W, H) * 0.8 / e, 700);
        kick();
      },
      setMarkers: function (l) { setMarkers(l); kick(); },
      setHub: function (h) { setHub(h); kick(); },
      fit: function (pts, ms, pad) { fitPoints(pts || markers, ms == null ? 1100 : ms, pad); kick(); },
      focus: function (lon, lat, spanKm, ms) {
        cadrage = null;
        var run = function () { var m = merc(lon, lat), span = Math.min(Math.max((spanKm || 40) / 6371 / Math.cos(lat * DEG), contexte(m[0], m[1])), separe(m[0], m[1])); flyTo(m[0], m[1], Math.min(W, H) * 0.8 / span, ms == null ? 1000 : ms); vise = true; kick(); };
        if (W > 10 && H > 10) run(); else pending = run;
      },
      world: function () { goWorld(globeOn() ? 1500 : 1200); },
      zoomBy: function (f) { var tk = (fly ? fly.k1 : k) * f; cadrage = null; flyTo(fly ? fly.x1 : cX, fly ? fly.y1 : cY, tk, 380); kick(); },
      ping: function (lon, lat, color, text, life) {
        var m = merc(lon, lat);
        pings.forEach(function (p) { if (Math.abs(p.X - m[0]) < 2e-4 && Math.abs(p.Y - m[1]) < 2e-4) p.text = null; }); // une seule étiquette par lieu
        pings.push({ X: m[0], Y: m[1], color: color || pal.client, text: text, age: 0, life: life || 3.4 }); kick(); },
      select: function (key) { sel = key || null; baseKey = ''; kick(); }, // la page ouvre ou ferme aussi un panneau sur la carte
      // Plein écran imité par la page (iPhone) : la carte garde la molette et tous les gestes.
      plein: function (on) { libreForce = !!on; toucher(); },
      // Ce qui est affiché, pour les tests.
      etat: function () {
        function cadre(R) { return { x: Math.round(R.x), y: Math.round(R.y), w: Math.round(R.w), h: Math.round(R.h) }; }
        return {
          vue: V.t < 1 ? 'globe' : 'carte', centre: { lon: Math.round(cX / DEG * 1000) / 1000, lat: Math.round(latOf(cY) * 1000) / 1000 }, k: k, vol: !!fly, survol: hover, anime: !!raf, taille: [W, H],
          lieux: plan.list.map(function (c) { return { key: c.key, n: c.n, r: Math.round(c.r * 10) / 10, x: Math.round(c.x), y: Math.round(c.y), groupe: c.items.length }; }),
          etiquettes: plan.etiquettes.filter(function (e) { return e.key !== '__hub'; }).map(function (e) { return Object.assign({ key: e.key, nom: e.nom, detail: e.detail, cachee: !!e.cachee }, cadre(e)); }),
          noms: plan.ecrits.map(function (R) { return Object.assign({ nom: R.t }, cadre(R)); }),
          pris: plan.pris.filter(function (R) { return /^__(zone|echelle|mention)$/.test(R.id); }).map(cadre), mentions: plan.mentions.map(function (m) { return m.t; }),
          pastilles: (plan.pastilles || []).map(function (R) { return Object.assign({ texte: R.t }, cadre(R)); }),
          pings: pings.map(function (p) { return { texte: p.text, lon: Math.round(p.X / DEG * 100) / 100, lat: Math.round(latOf(p.Y) * 100) / 100 }; }),
        };
      },
      destroy: destroy,
    };
    canvas.bsCarte = api; // accès depuis la page (tests, captures)
    return api;
  }

  window.bsCarteMap = { create: create };
})();
