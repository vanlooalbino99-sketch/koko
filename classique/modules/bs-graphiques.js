/* Blackstart CRM : graphiques en verre soufflé (barres, courbes, classements, entonnoir, anneaux, régularité).
 *
 * L'interface appelle window.bsCharts pour chaque graphique ; sans ce module, elle dessine ses versions plates.
 * Mêmes données, mêmes classes et même attribut data-bsc que les versions plates : la courte apparition et le
 * mode présentation (bs-anim), la courbe de tendance (bs-tendance) et l'infobulle fonctionnent sans changement.
 * - Le relief vient des filtres #bsVerre et #bsVerreFin d'index.html, posés une seule fois par graphique, sur le
 *   groupe des tracés, jamais sur un texte.
 * - Les couleurs viennent de styles/verre.css (--vs-*, --vg-*) et suivent la couleur d'accent des Réglages.
 * Tout est immobile : seul le survol change le dessin.
 */
(function () {
  'use strict';
  if (window.bsCharts) return;

  var numero = 0;
  function num(v) { return Number(v) || 0; }
  function f1(v) { return Math.round(v * 10) / 10; }
  function melange(c, p, autre) { return 'color-mix(in srgb, ' + c + ' ' + p + '%, ' + autre + ')'; }
  // Couleur d'accent ou première série seule : le dégradé bleu-violet de l'interface.
  function accent(c) { return !c || c === 'var(--accent)' || c === 'var(--series-1)'; }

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
  // Tube vertical posé sur l'axe : sommet arrondi, pied presque droit.
  function tube(x, y, l, h) {
    var r = Math.min(l / 2, h, 11), p = Math.min(3, l / 2, Math.max(0, h - r));
    return 'M' + f1(x) + ',' + f1(y + h - p) + 'V' + f1(y + r) + 'Q' + f1(x) + ',' + f1(y) + ' ' + f1(x + r) + ',' + f1(y) + 'H' + f1(x + l - r) +
      'Q' + f1(x + l) + ',' + f1(y) + ' ' + f1(x + l) + ',' + f1(y + r) + 'V' + f1(y + h - p) + 'Q' + f1(x + l) + ',' + f1(y + h) + ' ' + f1(x + l - p) + ',' + f1(y + h) +
      'H' + f1(x + p) + 'Q' + f1(x) + ',' + f1(y + h) + ' ' + f1(x) + ',' + f1(y + h - p) + 'Z';
  }
  // Anneau de parts en tubes de verre (viewBox 160 × 160) : un jeu entre deux parts, le tube entier quand il n'y en a
  // qu'une. Une part minuscule garde la place d'une bille ; les autres se partagent le reste du tour.
  // parts : { n: valeur, c: couleur, a: attributs de plus }
  function anneau(parts) {
    var R = 58, E = 21, tour = 2 * Math.PI * R, off = 0, l = parts.filter(function (p) { return p.n > 0; }), jeu = l.length > 1 ? E + 4 : 0;
    var somme = function (t) { return t.reduce(function (s, p) { return s + p.n; }, 0); };
    var petites = l.filter(function (p) { return p.n / somme(l) * tour < jeu; }), base = somme(l) - somme(petites), reste = tour - petites.length * jeu;
    return '<circle cx="80" cy="80" r="' + R + '" class="vs-rigole" stroke-width="' + E + '"/>' + (l.length ? '<g class="vs-tube">' + l.map(function (p) {
      var part = petites.indexOf(p) >= 0 ? jeu : p.n / base * reste;
      var c = '<circle ' + (p.a || '') + ' cx="80" cy="80" r="' + R + '" fill="none" stroke="' + p.c + '" stroke-width="' + E + '" stroke-linecap="round" stroke-dasharray="' +
        Math.max(.1, part - jeu).toFixed(2) + ' ' + tour.toFixed(2) + '" stroke-dashoffset="' + (-off - jeu / 2).toFixed(2) + '" transform="rotate(-90 80 80)"/>';
      off += part;
      return c;
    }).join('') + '</g>' : '');
  }
  // Dégradé d'une barre : chacune reçoit toute la lumière, de son sommet à son pied, quelle que soit sa hauteur.
  function degradeBarre(e, id, c1, c2) {
    return e('linearGradient', { id: id, x1: 0, y1: 0, x2: 0, y2: 1, children: [e('stop', { offset: 0, style: { stopColor: c1 } }), e('stop', { offset: 1, style: { stopColor: c2 } })] });
  }
  // Dégradé d'une courbe, en unités du dessin (un trait plat n'a pas de hauteur à remplir).
  function degrade(e, id, axe, arrets) {
    return e('linearGradient', { id: id, gradientUnits: 'userSpaceOnUse', x1: axe[0], y1: axe[1], x2: axe[2], y2: axe[3],
      children: arrets.map(function (a) { return e('stop', { offset: a[0], style: { stopColor: a[1], stopOpacity: a[2] == null ? 1 : a[2] } }); }) });
  }
  function graduations(max, pas) { var l = []; for (var v = 0; v <= max + 1e-9; v += pas) l.push(v); return l; }
  function grille(e, valeurs, x1, x2, Y, format) {
    return valeurs.map(function (v) {
      return e('g', { children: [
        e('line', { x1: x1, x2: x2, y1: Y(v), y2: Y(v), class: v === 0 ? 'chart-base' : 'chart-grid' }),
        e('text', { x: x1 - 8, y: Y(v) + 4, class: 'chart-axis', 'text-anchor': 'end', children: format(v) }),
      ] });
    });
  }

  // ---------------------------------------------------------------- barres
  function bar(P, H) {
    var e = H.e, data = P.data, series = P.series, format = P.format || H.He, objectif = P.target;
    var ni = H.Ni(), etat = H.M(null), cle = H.M(function () { return 'bsv' + (++numero); })[0];
    var W = ni[1], survol = etat[0], viser = etat[1], n = series.length;
    var valeur = function (d, k) { return num(d[series[k].key]); };
    var ecrit = function (d, k) { return series[k].fmt ? series[k].fmt(d[series[k].key]) : format(d[series[k].key]); };
    var tendance = !!(window.bsTendance && window.bsTendance.utile(data, series));

    // La barre la plus haute porte sa valeur : une seule étiquette, le reste se lit sur l'axe et au survol.
    var record = -1;
    if (n === 1) data.forEach(function (d, i) { if (valeur(d, 0) > 0 && (record < 0 || valeur(d, 0) > valeur(data[record], 0))) record = i; });

    var haut = (P.height || 200) + 14, G = 36, B = 24, T = tendance ? 46 : record >= 0 ? 24 : 10, ih = haut - B - T;
    var ech = H.zi(Math.max.apply(null, [objectif || 0].concat(data.map(function (d) { return Math.max.apply(null, series.map(function (s, k) { return valeur(d, k); })); }))));
    var pas = data.length ? Math.max(0, W - G - 4) / data.length : 0, lg = Math.min(pas * .62, n * 24 + (n - 1) * 3), lb = n ? (lg - (n - 1) * 3) / n : 0;
    var Y = function (v) { return T + ih - v / ech.max * ih; };
    var saute = pas < 26 ? Math.ceil(26 / Math.max(pas, 1)) : 1;
    var gauche = function (i) { return G + pas * i + (pas - lg) / 2; };

    var dessin = W > 0 && e('svg', { width: W, height: haut, role: 'img', children: [
      e('defs', { children: series.map(function (s, k) {
        return n === 1 && accent(s.color) ? degradeBarre(e, cle + k, 'var(--vs-a)', 'var(--vs-b)') : degradeBarre(e, cle + k, melange(s.color, 74, '#fff'), s.color);
      }) }),
      survol != null && e('rect', { x: G + pas * survol + 2, y: T - 6, width: Math.max(0, pas - 4), height: ih + 6, rx: 10, class: 'vs-survol' }),
      grille(e, graduations(ech.max, ech.step), G, W, Y, format),
      n === 1 && data.length <= 14 && e('g', { class: 'bs-ghosts', children: data.map(function (d, i) { return e('rect', { x: f1(gauche(i)), y: T, width: f1(lb), height: ih, rx: Math.min(lb / 2, 11), class: 'vs-voie' }); }) }),
      e('g', { class: 'vs-tube', children: [
        e('rect', { width: W, height: haut, fill: 'none' }),
        data.map(function (d, i) {
          return e('g', { class: 'bs-cat', children: series.map(function (s, k) {
            var v = valeur(d, k);
            return v > 0 && e('g', { class: 'bs-col', children: e('path', { d: tube(gauche(i) + k * (lb + 3), Y(v), lb, T + ih - Y(v)), fill: 'url(#' + cle + k + ')' }) });
          }) });
        }),
      ] }),
      objectif > 0 && e('g', { children: [
        e('line', { x1: G, x2: W, y1: Y(objectif), y2: Y(objectif), class: 'chart-target' }),
        e('text', { x: W - 4, y: Y(objectif) - 5, class: 'chart-axis', 'text-anchor': 'end', children: [P.targetLabel || 'Objectif', ' ', format(objectif)] }),
      ] }),
      window.bsTendance && window.bsTendance.trace({ e: e, data: data, series: series, format: format, L: G, W: W, slot: pas, gw: lg, bw: lb, gap: 3, Y: Y, max: ech.max }),
      record >= 0 && e('text', { x: f1(Math.min(W - 18, gauche(record) + lb / 2)), y: f1(Y(valeur(data[record], 0)) - 8), 'text-anchor': 'middle', class: 'bs-val vs-valeur', children: ecrit(data[record], 0) }),
      data.map(function (d, i) {
        return e('g', { children: [
          i % saute === 0 && e('text', { x: G + pas * i + pas / 2, y: haut - 6, class: 'chart-axis', 'text-anchor': 'middle', children: d.label }),
          e('rect', { x: G + pas * i, y: T, width: pas, height: ih, fill: 'transparent', tabIndex: 0,
            onMouseEnter: function () { viser(i); }, onFocus: function () { viser(i); }, onBlur: function () { viser(null); }, onTouchStart: function () { viser(i); } }),
        ] });
      }),
    ] });
    var vu = survol != null && data[survol];
    return e('div', { class: 'chart', ref: ni[0], style: { height: haut }, onMouseLeave: function () { viser(null); },
      'data-bsc': JSON.stringify({ t: 'bar', s: series.map(function (s) { return s.label; }), d: data.map(function (d) {
        return { l: d.tipLabel || d.label, v: series.map(function (s, k) { return valeur(d, k); }), f: series.map(function (s, k) { return ecrit(d, k); }) };
      }) }),
      children: [dessin, vu && e(H.Vi, { tip: {
        x: Math.min(Math.max(G + pas * survol + pas / 2, 70), W - 70),
        y: Math.max(8, Y(Math.max.apply(null, series.map(function (s, k) { return valeur(vu, k); }))) - 12),
        title: vu.tipLabel || vu.label,
        rows: series.map(function (s, k) { return { color: s.color, value: ecrit(vu, k), label: n > 1 ? s.label : s.unit || '' }; })
          .concat(window.bsTendance ? window.bsTendance.lignes({ data: data, series: series, format: format }, survol) : []),
      } })] });
  }

  // ---------------------------------------------------------------- courbe
  function line(P, H) {
    var e = H.e, data = P.data, format = P.format || H.He, couleur = P.color || 'var(--series-1)';
    var ni = H.Ni(), etat = H.M(null), cle = H.M(function () { return 'bsv' + (++numero); })[0];
    var W = ni[1], survol = etat[0], viser = etat[1], n = data.length;
    var haut = (P.height || 200) + 14, G = 40, D = 14, B = 24, T = 26, ih = haut - B - T, iw = Math.max(0, W - G - D);
    var ech = H.zi(Math.max.apply(null, data.map(function (d) { return num(d.value); })));
    var X = function (i) { return G + (n > 1 ? iw * i / (n - 1) : iw / 2); }, Y = function (v) { return T + ih - num(v) / ech.max * ih; };
    var pts = data.map(function (d, i) { return [X(i), Y(d.value)]; }), trait = courbe(pts), fin = pts[n - 1];
    var c1 = accent(couleur) ? 'var(--vs-a)' : melange(couleur, 80, '#fff'), c2 = accent(couleur) ? 'var(--vs-b)' : couleur;
    var saute = n > 1 ? Math.ceil(34 / Math.max(iw / (n - 1), 1)) : 1;
    function pointer(ev) {
      var r = ev.currentTarget.getBoundingClientRect(), x = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
      viser(Math.max(0, Math.min(n - 1, Math.round((x - G) / (iw || 1) * (n - 1)))));
    }
    var vise = survol != null && pts[survol];
    return e('div', { class: 'chart', ref: ni[0], style: { height: haut }, onMouseLeave: function () { viser(null); },
      'data-bsc': JSON.stringify({ t: 'line', s: [P.label || ''], d: data.map(function (d) { return { l: d.tipLabel || d.label, v: [num(d.value)], f: [format(d.value)] }; }) }),
      children: [
        W > 0 && n > 0 && e('svg', { width: W, height: haut, role: 'img', 'aria-label': P.label, onMouseMove: pointer, onTouchStart: pointer, onTouchMove: pointer, children: [
          e('defs', { children: [
            degrade(e, cle + 't', [G, 0, W - D, 0], [[0, c1], [1, c2]]),
            degrade(e, cle + 'a', [0, T, 0, T + ih], [[0, c2, .3], [1, c2, 0]]),
          ] }),
          grille(e, graduations(ech.max, ech.step), G, W - D, Y, format),
          e('path', { d: trait + 'L' + f1(fin[0]) + ' ' + (T + ih) + 'L' + f1(pts[0][0]) + ' ' + (T + ih) + 'Z', fill: 'url(#' + cle + 'a)', 'data-bs-area': '' }),
          vise && e('line', { x1: vise[0], x2: vise[0], y1: T, y2: T + ih, class: 'chart-cross' }),
          e('g', { class: 'vs-fil', children: [
            e('rect', { width: W, height: haut, fill: 'none' }),
            e('path', { d: trait, class: 'bs-line', fill: 'none', stroke: 'url(#' + cle + 't)', 'stroke-width': 5.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
          ] }),
          n > 1 && iw / (n - 1) >= 26 && pts.slice(0, -1).map(function (p) { return e('circle', { cx: f1(p[0]), cy: f1(p[1]), r: 3.8, class: 'vs-perle', style: { stroke: c2 } }); }),
          e('circle', { cx: f1((vise || fin)[0]), cy: f1((vise || fin)[1]), r: 6, class: 'vs-perle grande', style: { stroke: c2 } }),
          !vise && e('text', { x: f1(Math.min(fin[0] + 6, W - 2)), y: f1(fin[1] - 14), 'text-anchor': 'end', class: 'bs-val vs-valeur', children: format(data[n - 1].value) }),
          data.map(function (d, i) { return (n - 1 - i) % saute === 0 && e('text', { x: X(i), y: haut - 6, class: 'chart-axis', 'text-anchor': 'middle', children: d.label }); }),
        ] }),
        vise && data[survol] && e(H.Vi, { tip: {
          x: Math.min(Math.max(vise[0], 70), W - 70), y: Math.max(8, vise[1] - 16), title: data[survol].tipLabel || data[survol].label,
          rows: [{ color: couleur, value: format(data[survol].value), label: P.label || '' }],
        } }),
      ] });
  }

  // ---------------------------------------------------------------- classement (barres horizontales)
  function hbars(P, H) {
    var e = H.e, data = P.data, format = P.format || H.He, clic = P.onClick;
    if (!data.length) return e('div', { class: 'chart-empty', children: P.emptyText || 'Aucune donnée' });
    var max = P.max || Math.max.apply(null, [1].concat(data.map(function (d) { return d.value; })));
    return e('div', { class: 'hbars', children: data.map(function (d) {
      var c = d.color || P.color, part = d.value / max * 100;
      return e('div', { class: 'hbar' + (clic ? ' hbar-click' : ''), onClick: clic && function () { clic(d); }, title: d.label + ' : ' + format(d.value), children: [
        e('div', { class: 'hbar-top', children: [
          e('span', { class: 'hbar-label', children: [d.color && e('i', { class: 'vs-bille', style: { '--c': d.color } }), d.label] }),
          e('span', { class: 'hbar-value', children: [format(d.value), d.sub && e('span', { class: 'hbar-sub', children: [' ', d.sub] })] }),
        ] }),
        e('div', { class: 'hbar-track', children: d.value > 0 && e('span', { class: 'hbar-fill', style: Object.assign({ width: Math.max(2.5, Math.min(100, part)) + '%' }, accent(c) ? {} : { '--ta': melange(c, 78, '#fff'), '--tb': c }) }) }),
      ] });
    }) });
  }

  // ---------------------------------------------------------------- entonnoir : des disques de verre de plus en plus étroits
  function funnel(P, H) {
    var e = H.e, etapes = P.steps, max = Math.max(1, etapes[0] ? etapes[0].value : 1), n = Math.max(1, etapes.length - 1);
    return e('div', { class: 'funnel', children: etapes.map(function (s, i) {
      var avant = i ? etapes[i - 1].value : null, taux = avant ? Math.round(s.value / avant * 1000) / 10 : null;
      return e('div', { class: 'funnel-row', children: [
        e('div', { class: 'funnel-label', children: s.label }),
        e('div', { class: 'funnel-bar', children: e('span', { class: s.value ? '' : 'vide', style: { width: Math.max(5, s.value / max * 100) + '%', '--ta': melange('var(--vs-b)', Math.round(i / n * 100), 'var(--vs-a)'), '--tb': melange('var(--vs-b)', Math.round(30 + i / n * 70), 'var(--vs-a)') } }) }),
        e('div', { class: 'funnel-value', children: s.value.toLocaleString('fr-FR') }),
        e('div', { class: 'funnel-rate', children: taux != null ? taux.toLocaleString('fr-FR') + ' %' : i ? '—' : '' }),
      ] });
    }) });
  }

  // ---------------------------------------------------------------- anneau d'objectif
  function ring(P, H) {
    var e = H.e, taille = P.size || 132, epais = (P.stroke || 12) + 3, part = P.max ? Math.min(1, P.value / P.max) : 0;
    var r = (taille - epais) / 2 - 3, tour = 2 * Math.PI * r, m = taille / 2;
    var ton = part >= 1 ? 'var(--good)' : part >= .6 ? 'var(--accent)' : 'var(--warn)';
    return e('div', { class: 'ring', style: { width: taille, height: taille }, children: [
      e('svg', { width: taille, height: taille, children: [
        e('circle', { cx: m, cy: m, r: r, class: 'vs-rigole', 'stroke-width': epais }),
        part > 0 && e('circle', { cx: m, cy: m, r: r, fill: 'none', stroke: ton, 'stroke-width': epais, 'stroke-linecap': 'round',
          'stroke-dasharray': Math.max(.1, tour * part - (part < 1 ? epais * .5 : 0)) + ' ' + tour, transform: 'rotate(-90 ' + m + ' ' + m + ')', class: 'ring-arc' }),
      ] }),
      e('div', { class: 'ring-center', children: [e('div', { class: 'ring-value', children: P.label }), P.sub && e('div', { class: 'ring-sub', children: P.sub })] }),
    ] });
  }

  // ---------------------------------------------------------------- régularité : un carreau de verre par jour
  function heat(P, H) {
    var format = P.format || function (v) { return v; }, max = Math.max.apply(null, [1].concat(P.days.map(function (d) { return d.value; })));
    return H.e('div', { class: 'heatmap', children: P.days.map(function (d) {
      return H.e('span', { class: 'heat' + (d.value ? ' plein' : ''), title: d.title + ' : ' + format(d.value), style: d.value ? { '--p': Math.round(22 + d.value / max * 78) + '%' } : null });
    }) });
  }

  // Mêmes tracés pour les modules qui dessinent leurs propres graphiques (bs-rapports).
  window.bsGraphiques = { courbe: courbe, tube: tube, anneau: anneau };
  window.bsCharts = { bar: bar, line: line, hbars: hbars, funnel: funnel, ring: ring, heat: heat };
})();
