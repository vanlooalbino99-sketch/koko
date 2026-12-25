/* Blackstart CRM : graphiques (barres, courbes, classements, entonnoir, anneaux, régularité).
 *
 * L'interface appelle window.bsCharts pour chaque graphique ; les modules qui dessinent eux-mêmes utilisent
 * window.bsGraphiques. Deux registres, et seulement deux :
 * - graphiques de lecture (barres, courbes, classements, objectifs) : traits fins, une couleur, étiquettes rares ;
 * - graphiques vedettes (anneau, entonnoir) : relief de verre. Il est dessiné en dégradés SVG, éclairé d'en haut à
 *   gauche, donc net à toute taille ; le seul flou est la lueur colorée posée dessous (#bsLueur d'index.html).
 * Couleurs : --g-1 à --g-6 (ordre fixe, validé pour les daltoniens) et --flux-1 à --flux-4 (styles/jetons.css).
 * L'attribut data-bsc sert à l'apparition et au mode présentation (bs-anim). Rien ne bouge une fois affiché : sous la
 * souris, une infobulle donne la valeur, le dessin reste le même.
 */
(function () {
  'use strict';
  if (window.bsCharts) return;

  var numero = 0;
  function cleUnique(p) { return p + (++numero); }
  function num(v) { return Number(v) || 0; }
  function f1(v) { return Math.round(v * 10) / 10; }
  function f2(v) { return Math.round(v * 100) / 100; }
  function melange(c, p, autre) { return 'color-mix(in srgb, ' + c + ' ' + p + '%, ' + (autre || 'transparent') + ')'; }
  // Couleur d'accent ou première série seule : le violet de l'interface.
  function accent(c) { return !c || c === 'var(--accent)' || c === 'var(--series-1)' || c === 'var(--g-1)'; }

  // Courbe lissée qui passe par chaque point sans jamais dépasser une valeur ; un point absent coupe le trait.
  function courbe(points) {
    var d = '', avant = null;
    points.forEach(function (p) {
      if (!p) { avant = null; return; }
      if (!avant) d += 'M' + f1(p[0]) + ' ' + f1(p[1]);
      else { var m = f1((avant[0] + p[0]) / 2); d += 'C' + m + ' ' + f1(avant[1]) + ' ' + m + ' ' + f1(p[1]) + ' ' + f1(p[0]) + ' ' + f1(p[1]); }
      avant = p;
    });
    return d;
  }
  // Barre verticale posée sur l'axe : sommet arrondi (4 px), pied droit.
  function tube(x, y, l, h, rayon) {
    var r = Math.min(rayon == null ? 4 : rayon, l / 2, h);
    return 'M' + f1(x) + ',' + f1(y + h) + 'V' + f1(y + r) + 'Q' + f1(x) + ',' + f1(y) + ' ' + f1(x + r) + ',' + f1(y) + 'H' + f1(x + l - r) +
      'Q' + f1(x + l) + ',' + f1(y) + ' ' + f1(x + l) + ',' + f1(y + r) + 'V' + f1(y + h) + 'Z';
  }

  // ---------------------------------------------------------------- anneau (graphique vedette)
  // Part d'anneau à bouts droits : le jeu entre deux parts garde la même largeur du bord extérieur au bord intérieur.
  function secteur(a0, a1, ri, re, jeu, coin) {
    function pt(r, a) { return f2(80 + r * Math.sin(a)) + ' ' + f2(80 - r * Math.cos(a)); }
    var eo = Math.asin(jeu / 2 / re), ei = Math.asin(jeu / 2 / ri), o0 = a0 + eo, o1 = a1 - eo, i0 = a0 + ei, i1 = a1 - ei;
    if (i1 <= i0) { i0 = i1 = (i0 + i1) / 2; }
    if (a1 - a0 > Math.PI * 2 - 1e-6) { // une seule part : le tour complet
      return 'M80 ' + (80 - re) + 'A' + re + ' ' + re + ' 0 1 1 79.99 ' + (80 - re) + 'ZM80 ' + (80 - ri) + 'A' + ri + ' ' + ri + ' 0 1 0 80.01 ' + (80 - ri) + 'Z';
    }
    var c = Math.min(coin, (o1 - o0) * re / 2.2, (i1 - i0) * ri / 2.2), co = c / re, ci = c / ri, grand = function (x, y) { return y - x > Math.PI ? 1 : 0; };
    return 'M' + pt(re - c, o0 + (ei - eo) * c / (re - ri)) + 'Q' + pt(re, o0) + ' ' + pt(re, o0 + co) + 'A' + re + ' ' + re + ' 0 ' + grand(o0 + co, o1 - co) + ' 1 ' + pt(re, o1 - co) +
      'Q' + pt(re, o1) + ' ' + pt(re - c, o1 - (ei - eo) * c / (re - ri)) + 'L' + pt(ri + c, i1 + (ei - eo) * c / (re - ri)) + 'Q' + pt(ri, i1) + ' ' + pt(ri, i1 - ci) +
      'A' + ri + ' ' + ri + ' 0 ' + grand(i0 + ci, i1 - ci) + ' 0 ' + pt(ri, i0 + ci) + 'Q' + pt(ri, i0) + ' ' + pt(ri + c, i0 - (ei - eo) * c / (re - ri)) + 'Z';
  }
  function arc(r, a0, a1) {
    return 'M' + f2(80 + r * Math.sin(a0)) + ' ' + f2(80 - r * Math.cos(a0)) + 'A' + r + ' ' + r + ' 0 ' + (a1 - a0 > Math.PI ? 1 : 0) + ' 1 ' + f2(80 + r * Math.sin(a1)) + ' ' + f2(80 - r * Math.cos(a1));
  }
  // Anneau de verre (viewBox 160 × 160), à placer dans un <svg>. Les parts commencent à midi. Une part minuscule reste
  // visible ; les autres se partagent le reste du tour. parts : { n: valeur, c: couleur, a: attributs de plus }
  function anneau(parts) {
    var RE = 72, RI = 50, JEU = 4.6, TOUR = Math.PI * 2, k = cleUnique('an'), l = parts.filter(function (p) { return p.n > 0; });
    if (!l.length) return '<circle cx="80" cy="80" r="61" class="g-voie" stroke-width="22"/>';
    var somme = function (t) { return t.reduce(function (s, p) { return s + p.n; }, 0); };
    var mini = l.length > 1 ? (JEU + 2.6) / RI : 0, petites = l.filter(function (p) { return p.n / somme(l) * TOUR < mini; });
    var base = somme(l) - somme(petites), reste = TOUR - petites.length * mini, a = 0, b, defs = '', formes = '', lueurs = '', eclats = '';
    l.forEach(function (p, i) {
      var part = petites.indexOf(p) >= 0 ? mini : p.n / base * reste, jeu = l.length > 1 ? JEU : 0, d = secteur(a, a + part, RI, RE, jeu, 3);
      var stop = function (r, c) { return '<stop offset="' + f2(r / RE * 100) + '%" style="stop-color:' + c + '"/>'; };
      defs += '<radialGradient id="' + k + i + '" gradientUnits="userSpaceOnUse" cx="80" cy="80" r="' + RE + '">' + stop(RI, melange(p.c, 70, '#0A0836')) + stop(RI + 2, p.c) + stop(RI + 9, melange(p.c, 86, '#fff')) +
        stop(RE - 6, p.c) + stop(RE - 1.6, melange(p.c, 88, '#0A0836')) + stop(RE, melange(p.c, 66, '#0A0836')) + '</radialGradient>';
      lueurs += '<path d="' + d + '" style="fill:' + p.c + '"/>';
      formes += '<path ' + (p.a || '') + ' d="' + d + '" fill="url(#' + k + i + ')" fill-rule="evenodd"/>';
      var marge = l.length > 1 ? (JEU / 2 + 4.5) / RE : 0, m2 = l.length > 1 ? (JEU / 2 + 4.5) / RI : 0;
      // Chaque éclat : un trait large et pâle, un trait fin et vif par-dessus. Le bord paraît arrondi, sans flou.
      if (part > marge * 2 + .02) { b = arc(RE - 5, a + marge, a + part - marge); eclats += '<path d="' + b + '" stroke="url(#' + k + 'h)" stroke-width="5" opacity=".26"/><path d="' + b + '" stroke="url(#' + k + 'h)" stroke-width="1.7"/>'; }
      if (part > m2 * 2 + .02) { b = arc(RI + 4.8, a + m2, a + part - m2); eclats += '<path d="' + b + '" stroke="url(#' + k + 'b)" stroke-width="4.6" opacity=".22"/><path d="' + b + '" stroke="url(#' + k + 'b)" stroke-width="1.4"/>'; }
      a += part;
    });
    // Une seule lumière, en haut à gauche : elle accroche le bord extérieur en haut et le bord intérieur en bas.
    var lum = function (id, x1, y1, x2, y2) { return '<linearGradient id="' + k + id + '" gradientUnits="userSpaceOnUse" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"><stop stop-color="#fff" stop-opacity=".95"/><stop offset=".34" stop-color="#fff" stop-opacity=".6"/><stop offset=".66" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#fff" stop-opacity=".04"/></linearGradient>'; };
    return '<defs>' + defs + lum('h', 34, 14, 120, 146) + lum('b', 104, 132, 52, 40) + '</defs><g class="g-lueur" filter="url(#bsLueur)">' + lueurs + '</g><g class="g-parts">' + formes + '</g>' +
      '<g class="g-eclats" fill="none" stroke-linecap="round">' + eclats + '</g>';
  }

  // ---------------------------------------------------------------- outils des graphiques de lecture
  function degrade(e, id, axe, arrets) {
    return e('linearGradient', { id: id, gradientUnits: 'userSpaceOnUse', x1: axe[0], y1: axe[1], x2: axe[2], y2: axe[3],
      children: arrets.map(function (a) { return e('stop', { offset: a[0], style: { stopColor: a[1], stopOpacity: a[2] == null ? 1 : a[2] } }); }) });
  }
  function graduations(max, pas) { var l = []; for (var v = 0; v <= max + 1e-9; v += pas) l.push(v); return l; }
  // Place de l'axe des valeurs, à gauche : celle de son plus long nombre.
  var regle = null;
  function marge(ech, format) {
    regle = regle || document.createElement('canvas').getContext('2d');
    regle.font = '11.5px Inter, sans-serif';
    return Math.ceil(Math.max.apply(null, graduations(ech.max, ech.step).map(function (v) { return regle.measureText(String(format(v))).width; }))) + 14;
  }
  function grille(e, valeurs, x1, x2, Y, format) {
    return valeurs.map(function (v) {
      return e('g', { children: [
        e('line', { x1: x1, x2: x2, y1: Math.round(Y(v)) + .5, y2: Math.round(Y(v)) + .5, class: v === 0 ? 'chart-base' : 'chart-grid' }),
        e('text', { x: x1 - 10, y: Y(v) + 4, class: 'chart-axis', 'text-anchor': 'end', children: format(v) }),
      ] });
    });
  }

  // ---------------------------------------------------------------- barres
  // P.empile : les séries s'empilent (une période = une barre) au lieu d'être côte à côte. P.tendance: false retire la
  // ligne de tendance, quand la suite des barres suit l'heure du jour et non une évolution. Une donnée { vif: true } garde
  // seule la pleine couleur.
  function bar(P, H) {
    var e = H.e, data = P.data, series = P.series, format = P.format || H.He, objectif = P.target, empile = !!P.empile && series.length > 1;
    var ni = H.Ni(), etat = H.M(null), W = ni[1], survol = etat[0], viser = etat[1], n = empile ? 1 : series.length;
    var valeur = function (d, k) { return num(d[series[k].key]); };
    var ecrit = function (d, k) { return series[k].fmt ? series[k].fmt(d[series[k].key]) : format(d[series[k].key]); };
    var total = function (d) { return series.reduce(function (s, x, k) { return s + valeur(d, k); }, 0); };
    var sommet = function (d) { return empile ? total(d) : Math.max.apply(null, series.map(function (s, k) { return valeur(d, k); })); };
    // La tendance d'un graphique empilé suit le total de chaque période.
    var tSeries = empile ? [{ key: '_total', label: P.totalLabel || 'Total', color: 'var(--accent)' }] : series;
    var tData = empile ? data.map(function (d) { return Object.assign({}, d, { _total: total(d) }); }) : data;
    var tendance = P.tendance !== false && !!(window.bsTendance && window.bsTendance.utile(tData, tSeries));

    // La barre la plus haute porte sa valeur : une seule étiquette, le reste se lit sur l'axe et au survol.
    var record = -1;
    if (n === 1) data.forEach(function (d, i) { if (sommet(d) > 0 && (record < 0 || sommet(d) > sommet(data[record]))) record = i; });

    var ech = H.zi(Math.max.apply(null, [objectif || 0].concat(data.map(sommet))));
    var haut = (P.height || 200) + 14, G = marge(ech, format), B = 26, T = tendance ? 46 : record >= 0 ? 24 : 10, ih = haut - B - T;
    var pas = data.length ? Math.max(0, W - G - 4) / data.length : 0, lg = Math.min(pas * .56, n * 22 + (n - 1) * 2), lb = n ? (lg - (n - 1) * 2) / n : 0;
    var Y = function (v) { return T + ih - v / ech.max * ih; };
    var saute = pas < 26 ? Math.ceil(26 / Math.max(pas, 1)) : 1;
    var gauche = function (i) { return G + pas * i + (pas - lg) / 2; };
    var teinte = function (s) { return accent(s.color) ? 'var(--accent-1)' : s.color; }, vedette = data.some(function (d) { return d.vif; });

    var dessin = W > 0 && e('svg', { width: W, height: haut, role: 'img', children: [
      grille(e, graduations(ech.max, ech.step), G, W, Y, format),
      e('g', { class: 'g-barres', children: data.map(function (d, i) {
        var base = 0;
        return e('g', { class: 'bs-cat', children: series.map(function (s, k) {
          var v = valeur(d, k), y0 = Y(base), y1, jeu, dernier;
          if (!(v > 0)) return null;
          if (empile) { // 2 px de fond entre deux séries ; seul le sommet de la pile est arrondi
            dernier = !series.slice(k + 1).some(function (x, q) { return valeur(d, k + 1 + q) > 0; });
            jeu = base ? 2 : 0; base += v; y1 = Y(base);
            return e('path', { class: 'bs-pile', d: tube(gauche(i), y1, lb, Math.max(1, y0 - y1 - jeu), dernier ? 4 : 0), style: { fill: teinte(s) } });
          }
          return e('g', { class: 'bs-col', children: e('path', { d: tube(gauche(i) + k * (lb + 2), Y(v), lb, T + ih - Y(v)), style: { fill: vedette && !d.vif ? 'var(--g-attenue)' : teinte(s) } }) });
        }) });
      }) }),
      objectif > 0 && e('g', { class: 'g-objectif', children: [
        e('line', { x1: G, x2: W, y1: Y(objectif), y2: Y(objectif), class: 'chart-target' }),
        P.targetLabel !== false && e('text', { x: W - 2, y: Y(objectif) - 6, class: 'chart-axis', 'text-anchor': 'end', children: [P.targetLabel || 'Objectif', ' ', format(objectif)] }),
      ] }),
      tendance && window.bsTendance.trace({ e: e, data: tData, series: tSeries, format: format, L: G, W: W, slot: pas, gw: lg, bw: lb, gap: 2, Y: Y, max: ech.max }),
      record >= 0 && survol !== record && e('text', { x: f1(Math.min(W - 18, gauche(record) + lb / 2)), y: f1(Y(sommet(data[record])) - 8), 'text-anchor': 'middle', class: 'bs-val g-valeur', children: empile ? format(sommet(data[record])) : ecrit(data[record], 0) }),
      data.map(function (d, i) {
        return e('g', { children: [
          i % saute === 0 && e('text', { x: f1(G + pas * i + pas / 2), y: haut - 6, class: 'chart-axis' + (d.fort ? ' fort' : ''), 'text-anchor': 'middle', children: d.label }),
          e('rect', { x: f1(G + pas * i), y: T, width: f1(pas), height: ih, fill: 'transparent', tabIndex: 0, 'aria-label': (d.tipLabel || d.label) + ' : ' + series.map(function (s, k) { return window.bsKit.mot(s.label) + ' ' + ecrit(d, k); }).join(', '),
            onMouseEnter: function () { viser(i); }, onFocus: function () { viser(i); }, onBlur: function () { viser(null); }, onTouchStart: function () { viser(i); } }),
        ] });
      }),
    ] });
    var vu = survol != null && data[survol];
    return e('div', { class: 'chart', ref: ni[0], style: { height: haut }, onMouseLeave: function () { viser(null); },
      'data-bsc': JSON.stringify({ t: 'bar', s: empile ? [P.totalLabel || 'Total'] : series.map(function (s) { return s.label; }), d: data.map(function (d) {
        return empile ? { l: d.tipLabel || d.label, v: [total(d)], f: [format(total(d))] }
          : { l: d.tipLabel || d.label, v: series.map(function (s, k) { return valeur(d, k); }), f: series.map(function (s, k) { return ecrit(d, k); }) };
      }) }),
      children: [dessin, vu && e(H.Vi, { tip: {
        x: Math.min(Math.max(G + pas * survol + pas / 2, 78), W - 78),
        y: Math.max(8, Y(sommet(vu)) - 12),
        title: vu.tipLabel || vu.label,
        rows: series.map(function (s, k) { return { color: teinte(s), value: ecrit(vu, k), label: series.length > 1 ? s.label : s.unit || '' }; })
          .concat(P.detail ? P.detail(vu) : [])
          .concat(tendance ? window.bsTendance.lignes({ data: tData, series: tSeries, format: format }, survol) : []),
      } })] });
  }

  // ---------------------------------------------------------------- courbe
  function line(P, H) {
    var e = H.e, data = P.data, format = P.format || H.He, couleur = accent(P.color) ? 'var(--accent)' : P.color;
    var ni = H.Ni(), etat = H.M(null), cle = H.M(function () { return cleUnique('co'); })[0];
    var W = ni[1], survol = etat[0], viser = etat[1], n = data.length;
    // Un jour sans mesure (value: null) n'est pas un zéro : la courbe relie les jours connus, marqués d'un point.
    var connus = [], ech = P.max ? { max: P.max, step: P.max / 4 } : H.zi(Math.max.apply(null, data.map(function (d) { return num(d.value); })));
    data.forEach(function (d, i) { if (d.value != null) connus.push(i); });
    var haut = (P.height || 200) + 14, G = marge(ech, format), D = 12, B = 26, T = 26, ih = haut - B - T, iw = Math.max(0, W - G - D), troue = connus.length < n;
    var X = function (i) { return G + (n > 1 ? iw * i / (n - 1) : iw / 2); }, Y = function (v) { return T + ih - num(v) / ech.max * ih; };
    var pts = data.map(function (d, i) { return [X(i), Y(d.value)]; }), suite = connus.map(function (i) { return pts[i]; }), trait = suite.length ? courbe(suite) : '', der = connus[connus.length - 1], fin = pts[der];
    var long = Math.max.apply(null, data.map(function (d) { return String(d.label).length; })), saute = n > 1 ? Math.ceil(Math.max(38, long * 6.2 + 14) / Math.max(iw / (n - 1), 1)) : 1;
    // La dernière valeur s'écrit au-dessus du point, ou dessous quand la courbe descend vers lui.
    var veille = suite[suite.length - 2], sous = fin && veille && veille[1] < fin[1] - 5 && fin[1] + 24 < T + ih;
    function pointer(ev) {
      var r = ev.currentTarget.getBoundingClientRect(), x = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
      var pres = null;
      connus.forEach(function (i) { if (pres == null || Math.abs(X(i) - x) < Math.abs(X(pres) - x)) pres = i; });
      viser(pres);
    }
    var vise = survol != null && connus.indexOf(survol) >= 0 && pts[survol];
    return e('div', { class: 'chart', ref: ni[0], style: { height: haut }, onMouseLeave: function () { viser(null); },
      'data-bsc': JSON.stringify({ t: 'line', s: [P.label || ''], d: data.filter(function (d) { return d.value != null; }).map(function (d) { return { l: d.tipLabel || d.label, v: [num(d.value)], f: [format(d.value)] }; }) }),
      children: [
        W > 0 && n > 0 && e('svg', { width: W, height: haut, role: 'img', 'aria-label': P.label, onMouseMove: pointer, onTouchStart: pointer, onTouchMove: pointer, children: [
          e('defs', { children: degrade(e, cle, [0, T, 0, T + ih], [[0, couleur, .2], [.75, couleur, .03], [1, couleur, 0]]) }),
          e('rect', { width: W, height: haut, fill: 'transparent' }),
          grille(e, graduations(ech.max, ech.step), G, W - D, Y, format),
          fin && e('path', { d: trait + 'L' + f1(fin[0]) + ' ' + (T + ih) + 'L' + f1(suite[0][0]) + ' ' + (T + ih) + 'Z', fill: 'url(#' + cle + ')', 'data-bs-area': '' }),
          fin && e('path', { d: trait, class: 'bs-line g-trait', style: { stroke: couleur }, stroke: 'currentColor' }),
          troue && connus.map(function (i) { return e('circle', { cx: f1(pts[i][0]), cy: f1(pts[i][1]), r: 2.6, style: { fill: couleur } }, i); }),
          fin && e('circle', { cx: f1(fin[0]), cy: f1(fin[1]), r: 4.5, class: 'g-point', style: { fill: couleur } }),
          fin && survol !== der && e('text', { x: f1(Math.min(fin[0] + 6, W - 2)), y: f1(fin[1] + (sous ? 22 : -13)), 'text-anchor': der < n / 6 ? 'start' : 'end', class: 'bs-val g-valeur', children: format(data[der].value) }),
          data.map(function (d, i) { return (n - 1 - i) % saute === 0 && e('text', { x: X(i), y: haut - 6, class: 'chart-axis', 'text-anchor': i === n - 1 && n > 2 ? 'end' : 'middle', dx: i === n - 1 && n > 2 ? 10 : 0, children: d.label }); }),
        ] }),
        vise && data[survol] && e(H.Vi, { tip: {
          x: Math.min(Math.max(vise[0], 78), W - 78), y: Math.max(8, vise[1] - 14), title: data[survol].tipLabel || data[survol].label,
          rows: [{ color: couleur, value: format(data[survol].value), label: P.label || '' }],
        } }),
      ] });
  }

  // ---------------------------------------------------------------- classement (barres horizontales)
  // data : { label, value, sub, color, avant, apres } ; avant = un drapeau ou une icône devant le nom, apres = une pastille.
  // Ce que le mode présentation (bs-presentation) retient d'un classement : les noms et leurs nombres.
  function enSuite(data, format) { return JSON.stringify({ t: 'bar', d: data.filter(function (d) { return d.value; }).map(function (d) { return { l: window.bsKit.mot(d.label), v: [d.value], f: [String(format(d.value))] }; }) }); }
  function hbars(P, H) {
    var e = H.e, data = P.data, format = P.format || H.He, clic = P.onClick;
    if (!data.length) return e('div', { class: 'chart-empty', children: P.emptyText || 'Aucune donnée' });
    var max = P.max || Math.max.apply(null, [1].concat(data.map(function (d) { return d.value; })));
    return e('div', { class: 'hbars', 'data-pres-anim': '', 'data-bsc': enSuite(data, format), children: data.map(function (d) {
      var c = d.color || P.color;
      return e(clic ? 'button' : 'div', { type: clic ? 'button' : undefined, class: 'hbar' + (clic ? ' hbar-click' : ''), onClick: clic && function () { clic(d); }, title: d.label + ' : ' + format(d.value), children: [
        e('span', { class: 'hbar-top', children: [
          e('span', { class: 'hbar-label', children: [d.color && e('i', { class: 'g-pastille', style: { '--c': d.color } }), d.avant, e('span', { class: 'hbar-nom', children: d.label }), d.apres] }),
          e('span', { class: 'hbar-value', children: [format(d.value), d.sub && e('span', { class: 'hbar-sub', children: [' ', d.sub] })] }),
        ] }),
        e('span', { class: 'hbar-track', children: d.value > 0 && e('span', { class: 'hbar-fill', style: Object.assign({ width: Math.max(1.5, Math.min(100, d.value / max * 100)) + '%' }, accent(c) ? {} : { '--c': c }) }) }),
      ] });
    }) });
  }

  // ---------------------------------------------------------------- entonnoir : un flux qui s'amincit d'étape en étape
  // Tracé du flux : t = position le long du flux, s = écart au milieu. Couché (ordinateur) ou debout (téléphone).
  function bord(centres, demi, fin, cote, rentre, E, debout) {
    var p = function (t, s) { return debout ? f1(E / 2 + s) + ' ' + f1(t) : f1(t) + ' ' + f1(E / 2 + s); };
    var ec = demi.map(function (d) { return cote * Math.max(.4, d - rentre); }), d = p(rentre ? 8 : 0, ec[0]) + 'L' + p(centres[0], ec[0]);
    for (var i = 1; i < centres.length; i++) {
      var m = (centres[i - 1] + centres[i]) / 2;
      d += 'C' + p(m, ec[i - 1]) + ' ' + p(m, ec[i]) + ' ' + p(centres[i], ec[i]);
    }
    return { aller: d + 'L' + p(fin, ec[ec.length - 1]), p: p, ec: ec };
  }
  function retour(centres, ec, fin, p) { // même bord, parcouru de la fin vers le début
    var d = 'L' + p(fin, ec[ec.length - 1]) + 'L' + p(centres[centres.length - 1], ec[ec.length - 1]);
    for (var i = centres.length - 2; i >= 0; i--) {
      var m = (centres[i] + centres[i + 1]) / 2;
      d += 'C' + p(m, ec[i + 1]) + ' ' + p(m, ec[i]) + ' ' + p(centres[i], ec[i]);
    }
    return d + 'L' + p(0, ec[0]) + 'Z';
  }
  function funnel(P, H) {
    var e = H.e, etapes = P.steps, n = etapes.length, max = Math.max(1, etapes[0] ? etapes[0].value : 1);
    var ni = H.Ni(), etat = H.M(null), k = H.M(function () { return cleUnique('fl'); })[0], W = ni[1], survol = etat[0], viser = etat[1];
    var debout = W > 0 && W < 74 * n + 20, LIGNE = 62, L = debout ? LIGNE * n : W, E = debout ? Math.min(132, W * .4) : (P.height || 172);
    var centres = etapes.map(function (s, i) { return L / n * (i + .5); }), demi = etapes.map(function (s) { return Math.max(1.5, s.value / max * (E - 4) / 2); });
    var taux = etapes.map(function (s, i) { return i ? (etapes[i - 1].value ? Math.round(s.value / etapes[i - 1].value * 1000) / 10 : null) : 100; });
    var ecrit = function (v) { return v == null ? '—' : v.toLocaleString('fr-FR') + ' %'; };
    var haut = bord(centres, demi, L, -1, 0, E, debout), bas = bord(centres, demi, L, 1, 0, E, debout), corps = 'M' + haut.aller + retour(centres, bas.ec, L, bas.p);
    var axe = debout ? [0, 0, 0, L] : [0, 0, L, 0];
    // L'éclat s'éteint là où le flux devient trop mince pour le porter.
    var eclat = function (fort) { return centres.map(function (c, i) { return [f2(c / L), '#fff', f2(Math.max(0, Math.min(1, (demi[i] - 9) / 26)) * fort * (1 - .45 * i / n))]; }); };
    var traits = 'M' + bord(centres, demi, L, -1, 6, E, debout).aller, traitBas = 'M' + bord(centres, demi, L, 1, 7, E, debout).aller;
    var svg = W > 0 && e('svg', { class: 'flux', width: debout ? E : W, height: debout ? L : E, viewBox: '0 0 ' + (debout ? E + ' ' + L : W + ' ' + E), 'aria-hidden': 'true', children: [
      e('defs', { children: [
        degrade(e, k + 'c', axe, [[0, 'var(--flux-1)'], [.3, 'var(--flux-2)'], [.52, 'var(--flux-3)'], [.72, 'var(--flux-4)'], [1, 'var(--flux-5)']]),
        degrade(e, k + 'h', axe, eclat(.95)), degrade(e, k + 'b', axe, eclat(.5)),
        degrade(e, k + 'v', debout ? [0, 0, E, 0] : [0, 0, 0, E], [[0, '#fff', .14], [.38, '#fff', 0], [.62, '#0A0836', 0], [1, '#0A0836', .16]]),
        e('clipPath', { id: k + 'p', children: e('path', { d: corps }) }),
      ] }),
      centres.slice(1).map(function (c) { return debout ? e('line', { x1: 0, x2: E, y1: c, y2: c, class: 'flux-guide' }) : e('line', { x1: f1(c), x2: f1(c), y1: -4, y2: E + 4, class: 'flux-guide' }); }),
      e('path', { class: 'g-lueur', d: corps, fill: 'url(#' + k + 'c)', filter: 'url(#bsLueur)' }),
      e('g', { class: 'flux-corps', children: [
        e('path', { d: corps, fill: 'url(#' + k + 'c)' }),
        e('path', { d: corps, fill: 'url(#' + k + 'v)' }),
        e('g', { 'clip-path': 'url(#' + k + 'p)', children: [
          e('path', { d: 'M' + haut.aller, class: 'flux-bord' }), e('path', { d: 'M' + bas.aller, class: 'flux-bord' }),
          e('g', { fill: 'none', 'stroke-linecap': 'round', children: [
            e('path', { d: traits, stroke: 'url(#' + k + 'h)', 'stroke-width': 7, opacity: .28 }), e('path', { d: traits, stroke: 'url(#' + k + 'h)', 'stroke-width': 2.2 }),
            e('path', { d: traitBas, stroke: 'url(#' + k + 'b)', 'stroke-width': 7, opacity: .4 }), e('path', { d: traitBas, stroke: 'url(#' + k + 'b)', 'stroke-width': 2.4 }),
          ] }),
        ] }),
      ] }),
      demi[n - 1] < 5 && (debout ? e('circle', { cx: E / 2, cy: L - 4, r: 3.6, class: 'flux-fin' }) : e('circle', { cx: L - 4, cy: E / 2, r: 3.6, class: 'flux-fin' })),
    ] });
    var bulle = !debout && survol != null && etapes[survol], avant = survol > 0 ? etapes[survol - 1] : null;
    return e('div', { class: 'funnel' + (debout ? ' debout' : ''), 'data-pres-anim': '', ref: ni[0], style: { '--n': n, '--e': E + 'px', '--l': LIGNE + 'px', '--r': f2((debout ? E : W) / (debout ? L : E)) }, onMouseLeave: function () { viser(null); }, children: [
      e('div', { class: 'funnel-etapes', role: 'list', children: etapes.map(function (s, i) {
        return e('div', { class: 'funnel-row', role: 'listitem', onMouseEnter: function () { viser(i); }, children: [
          e('div', { class: 'funnel-label', children: [e('i', { children: (i + 1) + '.' }), ' ', e('span', { children: s.label })] }),
          e('div', { class: 'funnel-value', children: s.value.toLocaleString('fr-FR') }),
          e('div', { class: 'funnel-rate', title: i ? 'Part de l’étape précédente' : undefined, children: ecrit(taux[i]) }),
        ] });
      }) }),
      e('div', { class: 'funnel-dessin', style: { height: debout ? L : E }, onMouseMove: debout ? undefined : function (ev) { var r = ev.currentTarget.getBoundingClientRect(); viser(Math.max(0, Math.min(n - 1, Math.floor((ev.clientX - r.left) / r.width * n)))); }, children: [
        svg,
        bulle && e(H.Vi, { tip: { x: Math.min(Math.max(centres[survol], 92), W - 92), y: Math.max(20, E / 2 - demi[survol] - 6), title: bulle.label,
          rows: [{ color: 'var(--accent)', value: bulle.value.toLocaleString('fr-FR'), label: ecrit(Math.round(bulle.value / max * 1000) / 10) + ' du départ' }]
            .concat(avant && avant.value > bulle.value ? [{ color: 'var(--g-reste)', value: (avant.value - bulle.value).toLocaleString('fr-FR'), label: 'arrêtés à cette étape' }] : []) } }),
      ] }),
    ] });
  }

  // ---------------------------------------------------------------- anneau d'objectif
  function ring(P, H) {
    var e = H.e, taille = P.size || 132, epais = P.stroke || 11, part = P.max ? Math.min(1, P.value / P.max) : 0;
    var k = H.M(function () { return cleUnique('ob'); })[0], r = (taille - epais) / 2 - 1, tour = 2 * Math.PI * r, m = taille / 2, atteint = part >= 1;
    var c = P.color || (atteint ? 'rgb(var(--good-rgb))' : 'var(--accent)');
    return e('div', { class: 'ring', style: { width: taille, height: taille }, children: [
      e('svg', { width: taille, height: taille, 'aria-hidden': 'true', children: [
        e('defs', { children: degrade(e, k, [0, 0, taille, taille], [[0, melange(c, 78, '#fff')], [1, c]]) }),
        e('circle', { cx: m, cy: m, r: r, class: 'g-voie', 'stroke-width': epais }),
        part > 0 && e('circle', { cx: m, cy: m, r: f1(r), fill: 'none', stroke: 'url(#' + k + ')', 'stroke-width': epais, 'stroke-linecap': 'round',
          'stroke-dasharray': f1(Math.max(.1, tour * part - (part < 1 ? epais * .5 : 0))) + ' ' + f1(tour), transform: 'rotate(-90 ' + m + ' ' + m + ')', class: 'ring-arc' }),
      ] }),
      e('div', { class: 'ring-center', children: [e('div', { class: 'ring-value', children: P.label }), P.sub && e('div', { class: 'ring-sub', children: P.sub })] }),
    ] });
  }

  // ---------------------------------------------------------------- régularité : un carreau par jour
  function heat(P, H) {
    var format = P.format || function (v) { return v; }, max = Math.max.apply(null, [1].concat(P.days.map(function (d) { return d.value; })));
    return H.e('div', { class: 'heatmap', children: P.days.map(function (d) {
      return H.e('span', { class: 'heat' + (d.value ? ' plein' : ''), title: d.title + ' : ' + format(d.value), style: d.value ? { '--p': Math.round(24 + d.value / max * 76) + '%' } : null });
    }) });
  }

  // ---------------------------------------------------------------- petite courbe d'un chiffre clé
  // Rend le contenu d'un <svg viewBox="0 0 l h"> : une ligne, une ombre de la même couleur, un point final.
  function mini(valeurs, l, h, couleur) {
    var v = valeurs.map(num), max = Math.max.apply(null, v.concat(1)), n = v.length, k = cleUnique('mi'), c = couleur || 'var(--accent)';
    if (n < 2 || !v.some(Boolean)) return '';
    var pts = v.map(function (x, i) { return [2 + (l - 6) * i / (n - 1), h - 3 - x / max * (h - 7)]; }), d = courbe(pts), fin = pts[n - 1];
    return '<defs><linearGradient id="' + k + '" x1="0" y1="0" x2="0" y2="1"><stop style="stop-color:' + c + '" stop-opacity=".22"/><stop offset="1" style="stop-color:' + c + '" stop-opacity="0"/></linearGradient></defs>' +
      '<path d="' + d + 'L' + f1(fin[0]) + ' ' + h + 'L2 ' + h + 'Z" fill="url(#' + k + ')"/><path d="' + d + '" fill="none" style="stroke:' + c + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="' + f1(fin[0]) + '" cy="' + f1(fin[1]) + '" r="2.4" style="fill:' + c + '"/>';
  }

  // ---------------------------------------------------------------- radar : une compétence par axe, de 0 à 100
  // axes : { label, value } ; value null pour tous = la toile seule. Rend le contenu d'un <svg viewBox="0 0 240 190">.
  function radar(axes, moyenne, sous) {
    var n = axes.length, cx = 120, cy = 95, R = 62, k = cleUnique('ra'), vide = !axes.some(function (a) { return a.value != null; });
    var pt = function (i, r) { var a = Math.PI * 2 * i / n; return [f1(cx + r * Math.sin(a)), f1(cy - r * Math.cos(a))]; };
    var toile = [1, .72, .46].map(function (q) { return '<polygon class="radar-toile" points="' + axes.map(function (a, i) { return pt(i, R * q).join(','); }).join(' ') + '"/>'; }).join('');
    var rayons = axes.map(function (a, i) { var p = pt(i, R), o = pt(i, vide ? R * .46 : 0); return '<line class="radar-rayon" x1="' + o[0] + '" y1="' + o[1] + '" x2="' + p[0] + '" y2="' + p[1] + '"/>'; }).join('');
    var textes = axes.map(function (a, i) {
      var p = pt(i, R + 11), s = Math.sin(Math.PI * 2 * i / n), cote = Math.abs(s) >= .2, ancre = !cote ? 'middle' : s > 0 ? 'start' : 'end';
      var nom = window.bsLangue ? window.bsLangue.t(a.label) : a.label, l = cote && nom.length > 10 ? nom.replace(' ', '\n').split('\n') : [nom], dy = !cote ? (p[1] < cy ? -1 : 9) : 4 - (l.length - 1) * 6;
      return '<text class="radar-nom" translate="no" text-anchor="' + ancre + '">' + l.map(function (x, k) { return '<tspan x="' + p[0] + '" y="' + f1(p[1] + dy + k * 12) + '">' + x + '</tspan>'; }).join('') + '</text>';
    }).join('');
    var forme = vide ? '' : '<defs><linearGradient id="' + k + '" x1="0" y1="0" x2="1" y2="1"><stop style="stop-color:var(--flux-1)" stop-opacity=".34"/><stop offset="1" style="stop-color:var(--flux-3)" stop-opacity=".34"/></linearGradient></defs>' +
      '<polygon class="radar-forme" fill="url(#' + k + ')" points="' + axes.map(function (a, i) { return pt(i, R * Math.max(4, Math.min(100, num(a.value))) / 100).join(','); }).join(' ') + '"/>' +
      axes.map(function (a, i) { var p = pt(i, R * Math.max(4, Math.min(100, num(a.value))) / 100); return '<circle class="radar-point" cx="' + p[0] + '" cy="' + p[1] + '" r="3"/>'; }).join('');
    return toile + rayons + forme + textes + '<text class="radar-moyenne" x="' + cx + '" y="' + (cy + 1) + '" text-anchor="middle">' + moyenne + '</text><text class="radar-sous" x="' + cx + '" y="' + (cy + 15) + '" text-anchor="middle">' + sous + '</text>';
  }

  window.bsGraphiques = { courbe: courbe, tube: tube, anneau: anneau, mini: mini, radar: radar };
  window.bsCharts = { bar: bar, line: line, hbars: hbars, funnel: funnel, ring: ring, heat: heat };
})();
