/* Blackstart CRM : graphiques (barres, courbes, barres empilées, classements, entonnoir, anneaux, régularité, radar).
 *
 * L'interface appelle window.bsCharts pour chaque graphique ; les modules qui dessinent eux-mêmes utilisent
 * window.bsGraphiques. Un seul style partout : aplats francs (bleu, bleu nuit, cyan), courbes fines à points creux posées
 * sur un voile de couleur, lignes de grille pâles, pas de relief ni d'ombre dans le dessin.
 * Couleurs : --g-1 à --g-7, --g-reste, --g-attenue et --g-ligne (styles/jetons.css).
 * L'attribut data-bsc sert à l'apparition et au mode présentation (bs-anim). Rien ne bouge une fois affiché.
 */
(function () {
  'use strict';
  if (window.bsCharts) return;

  var numero = 0;
  function cleUnique(p) { return p + (++numero); }
  function num(v) { return Number(v) || 0; }
  function f1(v) { return Math.round(v * 10) / 10; }
  function f2(v) { return Math.round(v * 100) / 100; }
  // Couleur d'accent, ou couleur non précisée : le bleu des graphiques.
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

  // ---------------------------------------------------------------- anneau
  // Part d'anneau à bouts droits : le jeu entre deux parts garde la même largeur du bord extérieur au bord intérieur.
  function secteur(a0, a1, ri, re, jeu) {
    function pt(r, a) { return f2(80 + r * Math.sin(a)) + ' ' + f2(80 - r * Math.cos(a)); }
    if (a1 - a0 > Math.PI * 2 - 1e-6) { // une seule part : le tour complet
      return 'M80 ' + (80 - re) + 'A' + re + ' ' + re + ' 0 1 1 79.99 ' + (80 - re) + 'ZM80 ' + (80 - ri) + 'A' + ri + ' ' + ri + ' 0 1 0 80.01 ' + (80 - ri) + 'Z';
    }
    var eo = Math.asin(jeu / 2 / re), ei = Math.asin(jeu / 2 / ri), o0 = a0 + eo, o1 = a1 - eo, i0 = a0 + ei, i1 = a1 - ei, grand = a1 - a0 > Math.PI ? 1 : 0;
    if (i1 <= i0) i0 = i1 = (i0 + i1) / 2;
    return 'M' + pt(re, o0) + 'A' + re + ' ' + re + ' 0 ' + grand + ' 1 ' + pt(re, o1) + 'L' + pt(ri, i1) + 'A' + ri + ' ' + ri + ' 0 ' + grand + ' 0 ' + pt(ri, i0) + 'Z';
  }
  // Anneau (viewBox 160 × 160), à placer dans un <svg>. Les parts commencent à midi. Une part minuscule reste visible ;
  // les autres se partagent le reste du tour. parts : { n: valeur, c: couleur, a: attributs de plus }
  function anneau(parts) {
    var RE = 74, RI = 49, JEU = 2.6, TOUR = Math.PI * 2, l = parts.filter(function (p) { return p.n > 0; });
    if (!l.length) return '<circle cx="80" cy="80" r="' + (RE + RI) / 2 + '" class="g-voie" stroke-width="' + (RE - RI) + '"/>';
    var somme = function (t) { return t.reduce(function (s, p) { return s + p.n; }, 0); };
    var mini = l.length > 1 ? (JEU + 2.4) / RI : 0, petites = l.filter(function (p) { return p.n / somme(l) * TOUR < mini; });
    var base = somme(l) - somme(petites), reste = TOUR - petites.length * mini, a = 0;
    return '<g class="g-parts">' + l.map(function (p) {
      var part = petites.indexOf(p) >= 0 ? mini : p.n / base * reste, d = secteur(a, a + part, RI, RE, l.length > 1 ? JEU : 0);
      a += part;
      return '<path ' + (p.a || '') + ' d="' + d + '" style="fill:' + p.c + '" fill-rule="evenodd"/>';
    }).join('') + '</g>';
  }

  // ---------------------------------------------------------------- outils
  function degrade(e, id, axe, arrets) {
    return e('linearGradient', { id: id, gradientUnits: 'userSpaceOnUse', x1: axe[0], y1: axe[1], x2: axe[2], y2: axe[3],
      children: arrets.map(function (a) { return e('stop', { offset: a[0], style: { stopColor: a[1], stopOpacity: a[2] == null ? 1 : a[2] } }); }) });
  }
  // Voile de couleur sous une courbe : dense près du trait, absent sur l'axe.
  function voile(e, id, couleur, haut, bas) { return degrade(e, id, [0, haut, 0, bas], [[0, couleur, .26], [.6, couleur, .1], [1, couleur, .02]]); }
  function point(e, p, couleur, r, cle) { return e('circle', { cx: f1(p[0]), cy: f1(p[1]), r: r || 4.4, class: 'g-point', style: { stroke: couleur } }, cle); }
  function graduations(max, pas) { var l = []; for (var v = 0; v <= max + 1e-9; v += pas) l.push(v); return l; }
  // Place d'un axe : celle de son plus long nombre.
  var regle = null;
  function marge(ech, format) {
    regle = regle || document.createElement('canvas').getContext('2d');
    regle.font = '12px Inter, sans-serif';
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
  // Échelle de droite : autant de pas que l'axe de gauche, pour partager ses lignes, et des graduations rondes.
  function echelleDroite(max, pas) {
    var rond = [1, 2, 5, 10, 15, 20, 25, 50, 100, 200, 250, 500, 1000].filter(function (s) { return s * pas >= max; })[0] || Math.ceil(max / pas);
    return { max: rond * pas, step: rond };
  }

  // ---------------------------------------------------------------- barres
  // P.empile : les séries s'empilent (une période = une barre) au lieu d'être côte à côte.
  // P.lignes : courbes posées sur les barres { key, label, color, fmt, aire (voile dessous), droite (axe de droite) }.
  // P.palette : couleurs prises à tour de rôle quand il n'y a qu'une série. Une donnée { vif: true } garde seule la pleine
  // couleur. P.tendance: false retire la ligne de tendance, quand la suite des barres n'est pas une évolution.
  function bar(P, H) {
    var e = H.e, data = P.data, series = P.series, format = P.format || H.He, objectif = P.target, empile = !!P.empile && series.length > 1, lignes = P.lignes || [];
    var ni = H.Ni(), etat = H.M(null), cle = H.M(function () { return cleUnique('ba'); })[0], W = ni[1], survol = etat[0], viser = etat[1], n = empile ? 1 : series.length;
    var valeur = function (d, k) { return num(d[series[k].key]); };
    var ecrit = function (d, k) { return series[k].fmt ? series[k].fmt(d[series[k].key]) : format(d[series[k].key]); };
    var ecritLigne = function (d, l) { return l.fmt ? l.fmt(d[l.key]) : format(d[l.key]); };
    var total = function (d) { return series.reduce(function (s, x, k) { return s + valeur(d, k); }, 0); };
    var sommet = function (d) { return empile ? total(d) : Math.max.apply(null, series.map(function (s, k) { return valeur(d, k); })); };
    // La tendance d'un graphique empilé suit le total de chaque période.
    var tSeries = empile ? [{ key: '_total', label: P.totalLabel || 'Total', color: 'var(--accent)' }] : series;
    var tData = empile ? data.map(function (d) { return Object.assign({}, d, { _total: total(d) }); }) : data;
    var tendance = P.tendance !== false && !lignes.length && !!(window.bsTendance && window.bsTendance.utile(tData, tSeries));

    // La barre la plus haute porte sa valeur : une seule étiquette, le reste se lit sur l'axe et au survol.
    var record = -1;
    if (n === 1 && P.record !== false) data.forEach(function (d, i) { if (sommet(d) > 0 && (record < 0 || sommet(d) > sommet(data[record]))) record = i; });

    var gauches = lignes.filter(function (l) { return !l.droite; }), droites = lignes.filter(function (l) { return l.droite; });
    var plusHaut = function (l) { return Math.max.apply(null, [0].concat(l.reduce(function (t, x) { return t.concat(data.map(function (d) { return num(d[x.key]); })); }, []))); };
    var ech = P.max ? { max: P.max, step: P.max / 4 } : H.zi(Math.max.apply(null, [objectif || 0, plusHaut(gauches)].concat(data.map(sommet)))), pas0 = Math.round(ech.max / ech.step);
    var echD = droites.length ? echelleDroite(plusHaut(droites), pas0) : null, fmtD = droites.length && droites[0].fmt || format;
    var haut = (P.height || 200) + 14, G = marge(ech, format), D = echD ? marge(echD, fmtD) : 0, F = W - D, B = 26, T = tendance ? 46 : record >= 0 ? 24 : 10, ih = haut - B - T;
    var pas = data.length ? Math.max(0, F - G - 4) / data.length : 0, jeu = n > 1 ? 3 : 0, lg = Math.min(pas * (n > 1 ? .58 : .62), n * 26 + (n - 1) * jeu), lb = n ? (lg - (n - 1) * jeu) / n : 0;
    var Y = function (v) { return T + ih - v / ech.max * ih; }, YD = function (v) { return T + ih - v / echD.max * ih; };
    var saute = pas < 26 ? Math.ceil(26 / Math.max(pas, 1)) : 1;
    var gauche = function (i) { return G + pas * i + (pas - lg) / 2; }, centre = function (i) { return G + pas * i + pas / 2; };
    var vedette = data.some(function (d) { return d.vif; });
    var teinte = function (s, i, d) {
      if (vedette && d && !d.vif && survol !== i) return 'var(--g-attenue)';
      if (P.palette && n === 1 && i != null) return P.palette[i % P.palette.length];
      return accent(s.color) ? 'var(--g-1)' : s.color;
    };
    var traces = lignes.map(function (l) {
      var y = l.droite ? YD : Y, pts = data.map(function (d, i) { return d[l.key] == null ? null : [centre(i), y(num(d[l.key]))]; });
      return { l: l, pts: pts, suite: pts.filter(Boolean) };
    });

    var dessin = W > 0 && e('svg', { width: W, height: haut, role: 'img', children: [
      e('defs', { children: lignes.map(function (l, k) { return l.aire && voile(e, cle + k, l.color, T, T + ih); }) }),
      survol != null && e('rect', { x: f1(G + pas * survol + pas * .04), y: T - 6, width: f1(Math.max(0, pas * .92)), height: ih + 6, rx: 10, class: 'g-bande' }),
      grille(e, graduations(ech.max, ech.step), G, F, Y, format),
      echD && graduations(echD.max, echD.step).map(function (v) { return e('text', { x: F + 10, y: YD(v) + 4, class: 'chart-axis', children: fmtD(v) }); }),
      traces.map(function (t, k) {
        if (!t.l.aire || t.suite.length < 2) return null;
        return e('path', { d: courbe(t.suite) + 'L' + f1(t.suite[t.suite.length - 1][0]) + ' ' + (T + ih) + 'L' + f1(t.suite[0][0]) + ' ' + (T + ih) + 'Z', fill: 'url(#' + cle + k + ')', 'data-bs-area': '' });
      }),
      e('g', { class: 'g-barres', children: data.map(function (d, i) {
        var base = 0;
        return e('g', { class: 'bs-cat' + (survol != null && survol !== i ? ' g-retrait' : ''), children: series.map(function (s, k) {
          var v = valeur(d, k), y0 = Y(base), y1, fente, dernier;
          if (!(v > 0)) return null;
          if (empile) { // 2 px de fond entre deux séries ; seul le sommet de la pile est arrondi
            dernier = !series.slice(k + 1).some(function (x, q) { return valeur(d, k + 1 + q) > 0; });
            fente = base ? 2 : 0; base += v; y1 = Y(base);
            return e('path', { class: 'bs-pile', d: tube(gauche(i), y1, lb, Math.max(1, y0 - y1 - fente), dernier ? 4 : 0), style: { fill: teinte(s, i, d) } });
          }
          return e('g', { class: 'bs-col', children: e('path', { d: tube(gauche(i) + k * (lb + jeu), Y(v), lb, T + ih - Y(v)), style: { fill: teinte(s, i, d) } }) });
        }) });
      }) }),
      objectif > 0 && e('g', { class: 'g-objectif', children: [
        e('line', { x1: G, x2: F, y1: Y(objectif), y2: Y(objectif), class: 'chart-target' }),
        P.targetLabel !== false && e('text', { x: F - 2, y: Y(objectif) - 6, class: 'chart-axis', 'text-anchor': 'end', children: [P.targetLabel || 'Objectif', ' ', format(objectif)] }),
      ] }),
      tendance && window.bsTendance.trace({ e: e, data: tData, series: tSeries, format: format, L: G, W: W, slot: pas, gw: lg, bw: lb, gap: jeu, Y: Y, max: ech.max }),
      traces.map(function (t) {
        return e('g', { class: 'g-courbe', children: [e('path', { d: courbe(t.pts), class: 'bs-line g-trait', style: { stroke: t.l.color } }),
          pas >= 18 ? t.pts.map(function (p, i) { return p && point(e, p, t.l.color, survol === i ? 5.4 : 4.4, i); }) : survol != null && t.pts[survol] && point(e, t.pts[survol], t.l.color, 5)] });
      }),
      record >= 0 && survol == null && e('text', { x: f1(Math.min(W - 18, gauche(record) + lb / 2)), y: f1(Y(sommet(data[record])) - 8), 'text-anchor': 'middle', class: 'bs-val g-valeur', children: empile ? format(sommet(data[record])) : ecrit(data[record], 0) }),
      data.map(function (d, i) {
        return e('g', { children: [
          i % saute === 0 && e('text', { x: f1(centre(i)), y: haut - 6, class: 'chart-axis' + (d.fort ? ' fort' : ''), 'text-anchor': 'middle', children: d.label }),
          e('rect', { x: f1(G + pas * i), y: T, width: f1(pas), height: ih, fill: 'transparent', tabIndex: 0,
            'aria-label': (d.tipLabel || d.label) + ' : ' + series.map(function (s, k) { return s.label + ' ' + ecrit(d, k); }).concat(lignes.map(function (l) { return l.label + ' ' + ecritLigne(d, l); })).join(', '),
            onMouseEnter: function () { viser(i); }, onFocus: function () { viser(i); }, onBlur: function () { viser(null); }, onTouchStart: function () { viser(i); } }),
        ] });
      }),
    ] });
    var vu = survol != null && data[survol], cote = vu && centre(survol) > W / 2;
    return e('div', { class: 'chart', ref: ni[0], style: { height: haut }, onMouseLeave: function () { viser(null); },
      'data-bsc': JSON.stringify({ t: 'bar', s: empile ? [P.totalLabel || 'Total'] : series.map(function (s) { return s.label; }), d: data.map(function (d) {
        return empile ? { l: d.tipLabel || d.label, v: [total(d)], f: [format(total(d))] }
          : { l: d.tipLabel || d.label, v: series.map(function (s, k) { return valeur(d, k); }), f: series.map(function (s, k) { return ecrit(d, k); }) };
      }) }),
      children: [dessin, vu && e(H.Vi, { tip: {
        // Avec des courbes, l'infobulle se range à côté de la période : elle ne cache ni ses barres ni ses points.
        cote: lignes.length ? cote ? 'gauche' : 'droite' : '',
        x: lignes.length ? centre(survol) + (cote ? -1 : 1) * (pas / 2 + 6) : Math.min(Math.max(centre(survol), 90), W - 90),
        y: lignes.length ? T : Math.max(8, Y(sommet(vu)) - 12),
        title: vu.tipLabel || vu.label,
        rows: series.map(function (s, k) { return { color: teinte(s, survol, null), value: ecrit(vu, k), label: series.length > 1 || lignes.length ? s.label : s.unit || s.label || '' }; })
          .concat(lignes.map(function (l) { return { color: l.color, value: ecritLigne(vu, l), label: l.label }; }))
          .concat(P.detail ? P.detail(vu) : [])
          .concat(tendance ? window.bsTendance.lignes({ data: tData, series: tSeries, format: format }, survol) : []),
      } })] });
  }

  // ---------------------------------------------------------------- courbe
  // P.detail(donnée) : lignes de plus dans l'infobulle.
  function line(P, H) {
    var e = H.e, data = P.data, format = P.format || H.He, couleur = accent(P.color) ? 'var(--g-ligne)' : P.color;
    var ni = H.Ni(), etat = H.M(null), cle = H.M(function () { return cleUnique('co'); })[0];
    var W = ni[1], survol = etat[0], viser = etat[1], n = data.length;
    // Un jour sans mesure (value: null) n'est pas un zéro : la courbe relie les jours connus, marqués d'un point.
    var connus = [], ech = P.max ? { max: P.max, step: P.max / 4 } : H.zi(Math.max.apply(null, data.map(function (d) { return num(d.value); })));
    data.forEach(function (d, i) { if (d.value != null) connus.push(i); });
    var haut = (P.height || 200) + 14, G = marge(ech, format) + 4, D = 16, B = 26, T = 12, ih = haut - B - T, iw = Math.max(0, W - G - D);
    var X = function (i) { return G + (n > 1 ? iw * i / (n - 1) : iw / 2); }, Y = function (v) { return T + ih - num(v) / ech.max * ih; };
    var pts = data.map(function (d, i) { return [X(i), Y(d.value)]; }), suite = connus.map(function (i) { return pts[i]; }), trait = suite.length ? courbe(suite) : '', fin = suite[suite.length - 1];
    // Chaque point de la courbe est marqué tant qu'il y a la place ; sinon, seulement le dernier et celui qu'on vise.
    var marques = connus.length < n || iw / Math.max(1, n - 1) >= 20;
    var long = Math.max.apply(null, data.map(function (d) { return String(d.label).length; })), saute = n > 1 ? Math.ceil(Math.max(38, long * 6.2 + 14) / Math.max(iw / (n - 1), 1)) : 1;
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
          e('defs', { children: voile(e, cle, couleur, T, T + ih) }),
          e('rect', { width: W, height: haut, fill: 'transparent' }),
          grille(e, graduations(ech.max, ech.step), G, W - D + 6, Y, format),
          fin && e('path', { d: trait + 'L' + f1(fin[0]) + ' ' + (T + ih) + 'L' + f1(suite[0][0]) + ' ' + (T + ih) + 'Z', fill: 'url(#' + cle + ')', 'data-bs-area': '' }),
          vise && e('line', { x1: vise[0], x2: vise[0], y1: T, y2: T + ih, class: 'chart-cross' }),
          fin && e('path', { d: trait, class: 'bs-line g-trait', style: { stroke: couleur }, stroke: 'currentColor' }),
          marques ? connus.map(function (i) { return point(e, pts[i], couleur, survol === i ? 5.6 : 4.4, i); }) : fin && point(e, vise || fin, couleur, 5),
          data.map(function (d, i) { return (n - 1 - i) % saute === 0 && e('text', { x: X(i), y: haut - 6, class: 'chart-axis', 'text-anchor': 'middle', children: d.label }); }),
        ] }),
        vise && data[survol] && e(H.Vi, { tip: {
          x: Math.min(Math.max(vise[0], 90), W - 90), y: Math.max(8, vise[1] - 14), title: data[survol].tipLabel || data[survol].label,
          rows: [{ color: couleur, value: format(data[survol].value), label: P.label || '' }].concat(P.detail ? P.detail(data[survol]) : []),
        } }),
      ] });
  }

  // ---------------------------------------------------------------- barres couchées empilées
  // P.lignes : { label, avant, apres, valeurs: { cle: nombre } } ; P.series : { key, label, color }. Une ligne = une barre.
  function empilees(P, H) {
    var e = H.e, series = P.series, format = P.format || H.He, etat = H.M(null), survol = etat[0], viser = etat[1];
    var total = function (l) { return series.reduce(function (s, x) { return s + num(l.valeurs[x.key]); }, 0); };
    var ech = H.zi(Math.max.apply(null, [1].concat(P.lignes.map(total)))), grads = graduations(ech.max, ech.step);
    return e('div', { class: 'piles', role: 'list', onMouseLeave: function () { viser(null); },
      'data-bsc': JSON.stringify({ t: 'bar', s: [P.totalLabel || 'Total'], d: P.lignes.map(function (l) { return { l: l.label, v: [total(l)], f: [format(total(l))] }; }) }),
      children: [
        e('div', { class: 'piles-lignes', children: P.lignes.map(function (l, i) {
          var t = total(l);
          return e('div', { class: 'pile', role: 'listitem', onMouseEnter: function () { viser(i); }, 'aria-label': l.label + ' : ' + series.map(function (s) { return s.label + ' ' + format(num(l.valeurs[s.key])); }).join(', '), children: [
            e('span', { class: 'pile-nom', children: [l.avant, e('span', { translate: 'no', children: l.label })] }),
            e('span', { class: 'pile-voie', children: [
              e('span', { class: 'pile-grille', 'aria-hidden': 'true', children: grads.map(function (v) { return e('i', { style: { left: v / ech.max * 100 + '%' } }); }) }),
              e('span', { class: 'pile-barre', style: { width: t / ech.max * 100 + '%' }, children: series.map(function (s) { var v = num(l.valeurs[s.key]); return v > 0 && e('i', { style: { flexGrow: v, background: s.color } }); }) }),
              survol === i && e(H.Vi, { tip: { x: Math.min(78, Math.max(22, t / ech.max * 50)) + '%', y: -4, title: l.label,
                rows: series.map(function (s) { return { color: s.color, value: format(num(l.valeurs[s.key])), label: s.label }; }).concat(P.detail ? P.detail(l) : []) } }),
            ] }),
            e('span', { class: 'pile-fin', children: l.apres }),
          ] });
        }) }),
        e('div', { class: 'piles-axe', 'aria-hidden': 'true', children: e('span', { children: grads.map(function (v) { return e('i', { style: { left: v / ech.max * 100 + '%' }, children: format(v) }); }) }) }),
      ] });
  }

  // ---------------------------------------------------------------- classement (barres horizontales)
  // data : { label, value, sub, color, avant, apres } ; avant = un drapeau ou une icône devant le nom, apres = une pastille.
  function hbars(P, H) {
    var e = H.e, data = P.data, format = P.format || H.He, clic = P.onClick;
    if (!data.length) return e('div', { class: 'chart-empty', children: P.emptyText || 'Aucune donnée' });
    var max = P.max || Math.max.apply(null, [1].concat(data.map(function (d) { return d.value; })));
    return e('div', { class: 'hbars', children: data.map(function (d) {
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
  function contour(centres, demi, L, E, debout) {
    var p = function (t, s) { return debout ? f1(E / 2 + s) + ' ' + f1(t) : f1(t) + ' ' + f1(E / 2 + s); }, n = centres.length, d = 'M' + p(0, -demi[0]) + 'L' + p(centres[0], -demi[0]), i, m;
    for (i = 1; i < n; i++) { m = (centres[i - 1] + centres[i]) / 2; d += 'C' + p(m, -demi[i - 1]) + ' ' + p(m, -demi[i]) + ' ' + p(centres[i], -demi[i]); }
    d += 'L' + p(L, -demi[n - 1]) + 'L' + p(L, demi[n - 1]) + 'L' + p(centres[n - 1], demi[n - 1]);
    for (i = n - 2; i >= 0; i--) { m = (centres[i] + centres[i + 1]) / 2; d += 'C' + p(m, demi[i + 1]) + ' ' + p(m, demi[i]) + ' ' + p(centres[i], demi[i]); }
    return d + 'L' + p(0, demi[0]) + 'Z';
  }
  // Du bleu nuit (départ) au cyan (arrivée), quel que soit le nombre d'étapes.
  function teinteEtape(i, n) {
    var t = n > 1 ? i / (n - 1) * 4 : 2, a = Math.floor(t), reste = Math.round((t - a) * 100), un = 'var(--flux-' + (a + 1) + ')';
    return reste ? 'color-mix(in srgb, var(--flux-' + (a + 2) + ') ' + reste + '%, ' + un + ')' : un;
  }
  function funnel(P, H) {
    var e = H.e, etapes = P.steps, n = etapes.length, max = Math.max(1, etapes[0] ? etapes[0].value : 1);
    var ni = H.Ni(), etat = H.M(null), k = H.M(function () { return cleUnique('fl'); })[0], W = ni[1], survol = etat[0], viser = etat[1];
    var debout = W > 0 && W < 74 * n + 20, LIGNE = 62, L = debout ? LIGNE * n : W, E = debout ? Math.min(132, W * .4) : (P.height || 172), pas = L / n, FENTE = 3;
    var centres = etapes.map(function (s, i) { return pas * (i + .5); }), demi = etapes.map(function (s) { return Math.max(1.5, s.value / max * E / 2); });
    var taux = etapes.map(function (s, i) { return i ? (etapes[i - 1].value ? Math.round(s.value / etapes[i - 1].value * 1000) / 10 : null) : 100; });
    var ecrit = function (v) { return v == null ? '—' : v.toLocaleString('fr-FR') + ' %'; };
    var svg = W > 0 && n > 0 && e('svg', { class: 'flux', width: debout ? E : W, height: debout ? L : E, 'aria-hidden': 'true', children: [
      e('defs', { children: e('clipPath', { id: k, children: e('path', { d: contour(centres, demi, L, E, debout) }) }) }),
      e('g', { 'clip-path': 'url(#' + k + ')', children: etapes.map(function (s, i) {
        var a = pas * i + (i ? FENTE / 2 : 0), l = pas - (i ? FENTE / 2 : 0) - (i < n - 1 ? FENTE / 2 : 0);
        return e('rect', Object.assign({ class: 'flux-part' + (survol != null && survol !== i ? ' g-retrait' : ''), style: { fill: teinteEtape(i, n) } }, debout ? { x: 0, y: f1(a), width: E, height: f1(l) } : { x: f1(a), y: 0, width: f1(l), height: E }));
      }) }),
    ] });
    var bulle = !debout && survol != null && etapes[survol], avant = survol > 0 ? etapes[survol - 1] : null;
    return e('div', { class: 'funnel' + (debout ? ' debout' : ''), ref: ni[0], style: { '--n': n, '--e': E + 'px', '--l': LIGNE + 'px' }, onMouseLeave: function () { viser(null); }, children: [
      e('div', { class: 'funnel-etapes', role: 'list', children: etapes.map(function (s, i) {
        return e('div', { class: 'funnel-row' + (survol === i ? ' vu' : ''), role: 'listitem', onMouseEnter: function () { viser(i); }, children: [
          e('div', { class: 'funnel-label', children: [e('i', { style: { background: teinteEtape(i, n) } }), e('span', { children: s.label })] }),
          e('div', { class: 'funnel-value', children: s.value.toLocaleString('fr-FR') }),
          e('div', { class: 'funnel-rate', title: i ? 'Part de l’étape précédente' : undefined, children: ecrit(taux[i]) }),
        ] });
      }) }),
      e('div', { class: 'funnel-dessin', style: { height: debout ? L : E }, onMouseMove: debout ? undefined : function (ev) { var r = ev.currentTarget.getBoundingClientRect(); viser(Math.max(0, Math.min(n - 1, Math.floor((ev.clientX - r.left) / r.width * n)))); }, children: [
        svg,
        bulle && e(H.Vi, { tip: { x: Math.min(Math.max(centres[survol], 104), W - 104), y: Math.max(20, E / 2 - demi[survol] - 6), title: bulle.label,
          rows: [{ color: teinteEtape(survol, n), value: bulle.value.toLocaleString('fr-FR'), label: 'À cette étape' }, { color: 'var(--g-attenue)', value: ecrit(Math.round(bulle.value / max * 1000) / 10), label: 'Part du départ' }]
            .concat(avant && avant.value > bulle.value ? [{ color: 'var(--g-reste)', value: (avant.value - bulle.value).toLocaleString('fr-FR'), label: 'Arrêtés avant cette étape' }] : []) } }),
      ] }),
    ] });
  }

  // ---------------------------------------------------------------- anneau d'objectif
  function ring(P, H) {
    var e = H.e, taille = P.size || 132, epais = P.stroke || 11, part = P.max ? Math.min(1, P.value / P.max) : 0;
    var r = (taille - epais) / 2 - 1, tour = 2 * Math.PI * r, m = taille / 2, c = P.color || (part >= 1 ? 'rgb(var(--good-rgb))' : 'var(--accent)');
    return e('div', { class: 'ring', style: { width: taille, height: taille }, children: [
      e('svg', { width: taille, height: taille, 'aria-hidden': 'true', children: [
        e('circle', { cx: m, cy: m, r: r, class: 'g-voie', 'stroke-width': epais }),
        part > 0 && e('circle', { cx: m, cy: m, r: f1(r), fill: 'none', style: { stroke: c }, 'stroke-width': epais, 'stroke-linecap': 'round',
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
  // Rend le contenu d'un <svg viewBox="0 0 l h"> : une ligne, un voile de la même couleur, un point final.
  function mini(valeurs, l, h, couleur) {
    var v = valeurs.map(num), max = Math.max.apply(null, v.concat(1)), n = v.length, k = cleUnique('mi'), c = couleur || 'var(--accent)';
    if (n < 2 || !v.some(Boolean)) return '';
    var pts = v.map(function (x, i) { return [2 + (l - 6.5) * i / (n - 1), h - 4 - x / max * (h - 9)]; }), d = courbe(pts), fin = pts[n - 1];
    return '<defs><linearGradient id="' + k + '" x1="0" y1="0" x2="0" y2="1"><stop style="stop-color:' + c + '" stop-opacity=".18"/><stop offset="1" style="stop-color:' + c + '" stop-opacity="0"/></linearGradient></defs>' +
      '<path d="' + d + 'L' + f1(fin[0]) + ' ' + h + 'L2 ' + h + 'Z" fill="url(#' + k + ')"/><path d="' + d + '" fill="none" style="stroke:' + c + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="' + f1(fin[0]) + '" cy="' + f1(fin[1]) + '" r="3" style="fill:' + c + '"/>';
  }

  // ---------------------------------------------------------------- radar : une compétence par axe, de 0 à 100
  // axes : { label, value } ; value null pour tous = la toile seule. Rend le contenu d'un <svg viewBox="0 0 240 190">.
  function radar(axes, moyenne, sous) {
    var n = axes.length, cx = 120, cy = 95, R = 62, vide = !axes.some(function (a) { return a.value != null; });
    var pt = function (i, r) { var a = Math.PI * 2 * i / n; return [f1(cx + r * Math.sin(a)), f1(cy - r * Math.cos(a))]; };
    var toile = [1, .72, .46].map(function (q) { return '<polygon class="radar-toile" points="' + axes.map(function (a, i) { return pt(i, R * q).join(','); }).join(' ') + '"/>'; }).join('');
    var rayons = axes.map(function (a, i) { var p = pt(i, R), o = pt(i, vide ? R * .46 : 0); return '<line class="radar-rayon" x1="' + o[0] + '" y1="' + o[1] + '" x2="' + p[0] + '" y2="' + p[1] + '"/>'; }).join('');
    var textes = axes.map(function (a, i) {
      var p = pt(i, R + 11), s = Math.sin(Math.PI * 2 * i / n), cote = Math.abs(s) >= .2, ancre = !cote ? 'middle' : s > 0 ? 'start' : 'end';
      var nom = window.bsLangue ? window.bsLangue.t(a.label) : a.label, l = cote && nom.length > 10 ? nom.replace(' ', '\n').split('\n') : [nom], dy = !cote ? (p[1] < cy ? -1 : 9) : 4 - (l.length - 1) * 6;
      return '<text class="radar-nom" translate="no" text-anchor="' + ancre + '">' + l.map(function (x, k) { return '<tspan x="' + p[0] + '" y="' + f1(p[1] + dy + k * 12) + '">' + x + '</tspan>'; }).join('') + '</text>';
    }).join('');
    var forme = vide ? '' : '<polygon class="radar-forme" points="' + axes.map(function (a, i) { return pt(i, R * Math.max(4, Math.min(100, num(a.value))) / 100).join(','); }).join(' ') + '"/>' +
      axes.map(function (a, i) { var p = pt(i, R * Math.max(4, Math.min(100, num(a.value))) / 100); return '<circle class="radar-point" cx="' + p[0] + '" cy="' + p[1] + '" r="3"/>'; }).join('');
    return toile + rayons + forme + textes + '<text class="radar-moyenne" x="' + cx + '" y="' + (cy + 1) + '" text-anchor="middle">' + moyenne + '</text><text class="radar-sous" x="' + cx + '" y="' + (cy + 15) + '" text-anchor="middle">' + sous + '</text>';
  }

  window.bsGraphiques = { courbe: courbe, tube: tube, anneau: anneau, mini: mini, radar: radar };
  window.bsCharts = { bar: bar, line: line, piles: empilees, hbars: hbars, funnel: funnel, ring: ring, heat: heat };
})();
