/* Blackstart CRM : les scènes dessinées, avec les personnages de bs-personnages.js.
 *
 * Une scène par module de la Formation (affiche, vignette, générique du film), réutilisable partout ailleurs :
 * deux personnes qui jouent au ballon, une recherche à la loupe, un calendrier où l'on pose le ballon, une signature
 * au stylo géant… Aucun mot dans les dessins : ils servent dans toutes les langues.
 *
 * window.bsScenes : { noms, dessine(nom, t), svg(nom, options), vignette(nom), joue(suite, t, options), vit(svg, nom, options) }
 * - t en secondes depuis l'entrée en scène : la scène se construit, puis vit doucement. Sans t : la scène posée, immobile.
 */
(function (racine) {
  'use strict';
  if (racine.bsScenes || !racine.bsPersonnages) return;
  var P = racine.bsPersonnages, O = P._, POSES = P.POSES, pt = O.pt, n1 = O.n1, trace = O.trace, trait = O.trait;
  var ENCRE = O.ENCRE, BLEU = O.BLEU, CYAN = O.CYAN, BLANC = O.BLANC, GRIS = O.GRIS, PALE = 'var(--p-pale,#DCE8FB)';

  /* ---------------- Le temps d'une scène ---------------- */
  function borne(k) { return Math.max(0, Math.min(1, k)); }
  function doux(t, a, d) { var k = borne((t - a) / d); return k * k * (3 - 2 * k); }
  function ressort(t, a, d) { var k = borne((t - a) / d); return k >= 1 ? 1 : 1 - Math.cos(k * 7.4) * Math.exp(-4.6 * k) * (1 - k); }
  function onde(t, periode, amplitude, phase) { return isFinite(t) ? Math.sin((t / periode + (phase || 0)) * Math.PI * 2) * amplitude : 0; }
  function vient(k, dx, dy, dessin) { return k >= 1 ? dessin : k <= 0 ? '' : '<g transform="translate(' + pt([dx * (1 - k), dy * (1 - k)]) + ')" opacity="' + n1(Math.min(1, k * 2.4)) + '">' + dessin + '</g>'; }
  function pousse(k, x, y, dessin) { return k <= 0.01 ? '' : '<g transform="translate(' + pt([x, y]) + ') scale(' + Math.round(k * 1000) / 1000 + ')">' + dessin + '</g>'; }

  /* ---------------- Traits communs ---------------- */
  function ferme(l) { return 'M' + l.map(pt).join('L') + 'Z'; }
  // Une pièce dessinée comme une impression : contour à l'encre, fond, et une ombre bleue décalée.
  function piece(d, fond, o) { o = o || {}; return (o.decale === 0 ? '' : trace(d, o.ombre || BLEU, ' transform="translate(' + (o.decale || -9) + ' ' + (o.bas == null ? 5 : o.bas) + ')"')) + '<path d="' + d + '" fill="' + (fond || BLANC) + '" stroke="' + ENCRE + '" stroke-width="' + (o.trait || 6) + '" stroke-linejoin="round"/>'; }
  function carre(x, y, l, h, r) { r = Math.min(r || 0, l / 2, h / 2); return 'M' + pt([x + r, y]) + 'h' + n1(l - 2 * r) + 'q' + r + ' 0 ' + r + ' ' + r + 'v' + n1(h - 2 * r) + 'q0 ' + r + ' ' + -r + ' ' + r + 'h' + n1(2 * r - l) + 'q' + -r + ' 0 ' + -r + ' ' + -r + 'v' + n1(2 * r - h) + 'q0 ' + -r + ' ' + r + ' ' + -r + 'Z'; }
  function rond(x, y, r) { return 'M' + pt([x - r, y]) + 'a' + r + ' ' + r + ' 0 1 1 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 1 ' + -2 * r + ' 0Z'; }
  function disque(x, y, r, c) { return '<circle cx="' + n1(x) + '" cy="' + n1(y) + '" r="' + r + '" fill="' + c + '"/>'; }
  function barre(x, y, l, h, c) { return trace(carre(x, y, l, h, h / 2), c); }
  function en(x, y, deg, dessin, taille) { return '<g transform="translate(' + pt([x, y]) + ')' + (deg ? ' rotate(' + n1(deg) + ')' : '') + (taille ? ' scale(' + taille + ')' : '') + '">' + dessin + '</g>'; }
  function qui(pose, x, o) { o = o || {}; return P.personnage(pose, { x: x, y: o.y || 0, miroir: o.miroir, taille: o.taille, cheveux: o.cheveux, casque: o.casque, tient: o.tient, ombre: CYAN, couleurPan: BLEU, pan: o.pan }); }
  // Respiration : le buste monte et descend à peine, les mains suivent.
  function respire(p, t, phase) {
    if (!isFinite(t)) return p;
    var v = onde(t, 2.6, 2.4, phase), q = {};
    Object.keys(p).forEach(function (k) { q[k] = p[k]; });
    q.cou = [p.cou[0], p.cou[1] + v]; q.mainAv = [p.mainAv[0] + v * .6, p.mainAv[1] + v * 1.6]; q.mainAr = [p.mainAr[0], p.mainAr[1] + v * 1.2]; q.tete = (p.tete || 0) + v * .5;
    return q;
  }
  function coche(x, y, k, c, l) { return '<path d="M' + pt([x - 13, y]) + 'l9.500 9.500l17-19" pathLength="1" fill="none" stroke="' + (c || BLANC) + '" stroke-width="' + (l || 7) + '" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1" stroke-dashoffset="' + n1(1 - k) + '"/>'; }

  /* ---------------- Accessoires ---------------- */
  // Un rectangle vu en perspective : p(u, v) rend le point de l'écran, de (0, 0) en haut à gauche à (1, 1) en bas à droite.
  function perspective(c) {
    var a = c[0], b = c[1], d = c[2], e = c[3]; // haut gauche, haut droite, bas droite, bas gauche
    var sx = a[0] - b[0] + d[0] - e[0], sy = a[1] - b[1] + d[1] - e[1], x1 = b[0] - d[0], x2 = e[0] - d[0], y1 = b[1] - d[1], y2 = e[1] - d[1], D = x1 * y2 - x2 * y1;
    var g = (sx * y2 - x2 * sy) / D, h = (x1 * sy - sx * y1) / D, A = b[0] - a[0] + g * b[0], B = e[0] - a[0] + h * e[0], Dd = b[1] - a[1] + g * b[1], E = e[1] - a[1] + h * e[1];
    function p(u, v) { var w = g * u + h * v + 1; return [(A * u + B * v + a[0]) / w, (Dd * u + E * v + a[1]) / w]; }
    function forme(u0, v0, u1, v1, ru, rv) { // rectangle à coins ronds, point par point
      var l = [], i, q = Math.PI / 2;
      [[u1 - ru, v0 + rv, -q], [u1 - ru, v1 - rv, 0], [u0 + ru, v1 - rv, q], [u0 + ru, v0 + rv, 2 * q]].forEach(function (k) { for (i = 0; i <= 6; i++) l.push(p(k[0] + ru * Math.cos(k[2] + q * i / 6), k[1] + rv * Math.sin(k[2] + q * i / 6))); });
      return ferme(l);
    }
    function pose(u, v, du, dv, dessin) { // un dessin posé à plat, à l'échelle locale : du et dv, taille d'une unité du dessin
      var o = p(u, v), x = p(u + .01, v), y = p(u, v + .01);
      return '<g transform="matrix(' + [(x[0] - o[0]) * 100 * du, (x[1] - o[1]) * 100 * du, (y[0] - o[0]) * 100 * dv, (y[1] - o[1]) * 100 * dv, o[0], o[1]].map(function (z) { return Math.round(z * 1000) / 1000; }).join(' ') + ')">' + dessin + '</g>';
    }
    return { p: p, forme: forme, pose: pose };
  }
  // Le téléphone de la vidéo : une façade en perspective, une tranche épaisse et une longue ombre. écran(E) dessine dessus.
  function telephone(c, ecran, o) {
    o = o || {};
    var E = perspective(c), dos = E.forme(-.055, -.026, 1.055, 1.026, .17, .088);
    return trace(ferme([[c[3][0] + 6, c[3][1] + 14], [c[3][0] - 250, c[3][1] - 14], [c[3][0] - 250, c[3][1] - 4], [c[2][0] - 40, c[2][1] + 26]]), ENCRE, o.sansOmbre ? ' opacity="0"' : '') +
      trace(dos, CYAN, ' transform="translate(-25 4)"') + trace(dos, BLEU, ' transform="translate(-21 3.500)"') + trace(dos, ENCRE, ' transform="translate(-15 2)"') + trace(dos, ENCRE, ' transform="translate(-7 1)"') + trace(dos, ENCRE) +
      trait('M' + pt([c[0][0] - 33, c[0][1] + 118]) + 'v46M' + pt([c[0][0] - 33, c[0][1] + 184]) + 'v74', 6, CYAN) +
      trace(E.forme(0, 0, 1, 1, .125, .066), BLANC) + (ecran ? ecran(E) : '') + trace(E.forme(.3, -.01, .7, .042, .05, .02), ENCRE) + trace(E.forme(.565, .008, .6, .026, .0175, .009), BLEU);
  }
  function loupe(x, y, r, deg, dedans, k) { // le manche part vers le bas, tourné de deg
    return en(x, y, deg, trait('M0 ' + n1(r + 8) + 'V' + n1(r + 116), 30, ENCRE) + trait('M0 ' + n1(r + 30) + 'V' + n1(r + 112), 17, BLEU) + trait('M-4 ' + n1(r + 34) + 'V' + n1(r + 108), 4, CYAN) + disque(0, 0, r + 9, ENCRE) + disque(0, 0, r - 3, BLANC)) +
      '<g transform="translate(' + pt([x, y]) + ') scale(' + (k || 1) + ')">' + (dedans || '') + '</g>' + en(x, y, 0, '<path d="M' + n1(-r * .62) + ' ' + n1(-r * .28) + 'A' + n1(r * .68) + ' ' + n1(r * .68) + ' 0 0 1 ' + n1(-r * .1) + ' ' + n1(-r * .66) + '" fill="none" stroke="' + CYAN + '" stroke-width="7" stroke-linecap="round"/>');
  }
  function epingle(x, y, k, c) { return pousse(k, x, y, trace('M0 0C-8-16-30-34-30-58A30 30 0 1 1 30-58C30-34 8-16 0 0Z', c || BLANC, ' stroke="' + ENCRE + '" stroke-width="5" stroke-linejoin="round"') + disque(0, -58, 11, c === BLANC || !c ? BLEU : BLANC)); }
  function megaphone(x, y, deg, c) { // l'embouchure en (0, 0), le pavillon vers +x
    return en(x, y, deg, piece('M8-15L46-22C86-34 122-56 150-86C160-96 172-92 174-78C180-32 180 34 172 80C169 93 158 96 148 86C120 58 86 36 46 24L8 16C0 14 0-13 8-15Z', BLANC, { ombre: CYAN, decale: -6, bas: 6 }) + trace('M46-22C86-34 122-56 150-86C155-91 160-92 164-90C158-40 158 40 163 90C158 93 153 91 148 86C120 58 86 36 46 24Z', c || BLEU) +
      trait('M46-21V24', 5) + trace('M150-86C160-96 172-92 174-78C180-32 180 34 172 80C169 93 158 96 148 86C158 40 158-40 150-86Z', BLANC, ' stroke="' + ENCRE + '" stroke-width="6" stroke-linejoin="round"') + trait('M62 30L56 70C55 80 70 82 73 73L80 38', 6) + trait('M4-14V15', 9));
  }
  function stylo(a, b, l) { // de la pointe a vers b, longueur l
    var u = [b[0] - a[0], b[1] - a[1]], L = Math.sqrt(u[0] * u[0] + u[1] * u[1]), deg = Math.atan2(u[1], u[0]) * 180 / Math.PI;
    return L && en(a[0], a[1], deg, piece('M0 0L48-17H' + (l - 12) + 'Q' + l + '-17 ' + l + '-5V5Q' + l + ' 17 ' + (l - 12) + ' 17H48Z', BLANC, { decale: 0 }) + trace('M50-14H' + (l - 60) + 'V-3H50Z', CYAN) + trace('M50-3H' + (l - 60) + 'V14H50Z', BLEU) + trace('M0 0L20-7V7Z', ENCRE) + trait('M' + (l - 60) + '-16V16M50-15V15', 5));
  }
  function enveloppe(x, y, l, h, o) { // centrée
    o = o || {};
    return en(x, y, o.tour, piece(carre(-l / 2, -h / 2, l, h, 16), BLANC, { ombre: o.ombre || BLEU, trait: o.trait }) + trace('M' + pt([-l / 2 + 6, h / 2 - 7]) + 'L' + pt([-l * .1, h * .04]) + 'L' + pt([-l / 2 + 6, -h / 2 + 10]) + 'Z', o.pan || CYAN) + trait('M' + pt([-l / 2 + 8, h / 2 - 9]) + 'L' + pt([-l * .1, h * .05]) + 'M' + pt([l / 2 - 8, h / 2 - 9]) + 'L' + pt([l * .1, h * .05]), (o.trait || 6) * .8) +
      '<path d="M' + pt([-l / 2 + 5, -h / 2 + 7]) + 'L' + pt([-l * .06, h * .1]) + 'Q0 ' + n1(h * .16) + ' ' + pt([l * .06, h * .1]) + 'L' + pt([l / 2 - 5, -h / 2 + 7]) + '" fill="' + BLANC + '" stroke="' + ENCRE + '" stroke-width="' + (o.trait || 6) + '" stroke-linejoin="round" stroke-linecap="round"/>');
  }
  function avion(x, y, deg, k) { return en(x, y, deg, trace('M-46-8L52-44L4 42L-8 10Z', ENCRE, ' stroke="' + ENCRE + '" stroke-width="7" stroke-linejoin="round"') + trace('M-46-8L52-44L-8 10Z', BLANC) + trace('M52-44L4 42L-8 10Z', BLEU) + trace('M-8 10L52-44L2 18L4 42Z', CYAN), k || 1); }
  // Une fiche : le portrait, deux lignes et un état.
  function fiche(l, h, o) {
    var r = h * .33, cx = -l / 2 + h * .52, id = 'bsc' + o.id;
    return piece(carre(-l / 2, -h / 2, l, h, 20), BLANC, { ombre: o.ombre || BLEU }) + '<clipPath id="' + id + '"><circle cx="' + n1(cx) + '" cy="0" r="' + n1(r) + '"/></clipPath>' + disque(cx, 0, n1(r + 4), ENCRE) + disque(cx, 0, n1(r), o.fond || CYAN) +
      '<g clip-path="url(#' + id + ')"><g transform="translate(' + pt([cx - 3, r * .84]) + ') scale(' + n1(r / 5.6) / 10 + ')">' + trace('M-62 60C-60 12-34 2-14-2L18-2C40 4 62 14 66 60Z', BLANC, ' stroke="' + ENCRE + '" stroke-width="5"') + P.tete({ cheveux: o.cheveux, casque: false, ombre: o.fond === CYAN ? BLEU : CYAN }) + '</g></g>' +
      barre(cx + r + 24, -h * .2, l * .34, 13, ENCRE) + barre(cx + r + 24, h * .06, l * .46, 10, GRIS) + trace(carre(l / 2 - 74, -h * .27, 50, 25, 12.5), o.etat || BLEU) + (o.coche ? '<g transform="translate(' + pt([l / 2 - 50, -h * .27 + 12.5]) + ') scale(.6)">' + coche(0, 0, o.coche, BLANC, 8) + '</g>' : disque(l / 2 - 60, -h * .27 + 12.5, 4, BLANC) + disque(l / 2 - 49, -h * .27 + 12.5, 4, BLANC) + disque(l / 2 - 38, -h * .27 + 12.5, 4, BLANC));
  }
  function piecette(x, y, r, tour) { // une pièce qui tourne sur elle-même
    var k = Math.abs(Math.cos(tour || 0)) * .92 + .08, e = r * .2 * (1.02 - k);
    return '<g transform="translate(' + pt([x, y]) + ')"><rect x="' + n1(-r * k - e - 6) + '" y="' + n1(-r - 6) + '" width="' + n1(2 * (r * k + 6) + e) + '" height="' + n1(2 * r + 12) + '" rx="' + n1(r * k + 6) + '" ry="' + n1(r + 6) + '" fill="' + ENCRE + '"/><ellipse rx="' + n1(r * k) + '" ry="' + r + '" fill="' + CYAN + '"/><ellipse rx="' + n1(r * k * .74) + '" ry="' + n1(r * .74) + '" fill="none" stroke="' + BLANC + '" stroke-width="' + n1(5 * k + .6) + '"/><rect x="' + n1(-6.5 * k) + '" y="' + n1(-r * .4) + '" width="' + n1(13 * k) + '" height="' + n1(r * .8) + '" rx="' + n1(5 * k) + '" fill="' + ENCRE + '"/></g>';
  }
  function pile(x, y, n) { // des pièces empilées, vues d'un peu haut
    var s = '', i;
    for (i = 0; i < n; i++) s += '<path d="M' + pt([x - 56, y - i * 27 - 14]) + 'v14c0 12 26 21 56 21s56-9 56-21v-14Z" fill="' + (i % 2 ? CYAN : BLEU) + '" stroke="' + ENCRE + '" stroke-width="6" stroke-linejoin="round"/>' + (i === n - 1 ? '<ellipse cx="' + n1(x) + '" cy="' + n1(y - i * 27 - 14) + '" rx="56" ry="20" fill="' + BLANC + '" stroke="' + ENCRE + '" stroke-width="6"/><ellipse cx="' + n1(x) + '" cy="' + n1(y - i * 27 - 14) + '" rx="33" ry="10.500" fill="' + CYAN + '"/>' : '');
    return s;
  }
  function trophee(x, y, k) {
    return pousse(k, x, y, trait('M-52-132C-96-140-94-74-40-72M52-132C96-140 94-74 40-72', 17) + trait('M-52-132C-96-140-94-74-40-72M52-132C96-140 94-74 40-72', 7, CYAN) + piece('M-58-160H58C60-104 44-58 14-48V-26H34V0H-34V-26H-14V-48C-44-58-60-104-58-160Z', CYAN, { ombre: BLEU, decale: -7, bas: 3 }) + trace('M-55-157H-22C-24-104-12-70 2-50L-11-50C-42-60-57-104-55-157Z', BLANC) + trait('M-34-13H34', 5) + '<path d="M0-138l9 18 20 3-14.500 14 3.500 20-18-9.500-18 9.500 3.500-20-14.500-14 20-3Z" fill="' + BLANC + '"/>');
  }
  // Le robot : la bulle au sourire, sur deux jambes. Mains données dans son repère, pieds en y = 0. tete : sa couleur (bleu par défaut).
  function robot(x, y, o) {
    o = o || {};
    var g = o.mainG || [-96, -150], d = o.mainD || [96, -150], v = o.saut || 0;
    function bras(a, m, c) { var k = [(a[0] + m[0]) / 2 + c, (a[1] + m[1]) / 2 + 26], z = 'M' + pt(a) + 'Q' + pt(k) + ' ' + pt(m); return trait(z, 25) + trait(z, 15, BLANC) + disque(m[0], m[1], 17, ENCRE) + disque(m[0], m[1], 11.5, CYAN); }
    return en(x, y - v, 0, trait('M-26-62V-14M26-62V-14', 26) + trait('M-26-60V-20M26-60V-20', 12, BLEU) + trace('M-50 0C-52-22-4-22-4 0Z', BLANC, ' stroke="' + ENCRE + '" stroke-width="5" stroke-linejoin="round"') + trace('M4 0C4-22 52-22 50 0Z', BLANC, ' stroke="' + ENCRE + '" stroke-width="5" stroke-linejoin="round"') + bras([-50, -152], g, -20) + bras([50, -152], d, 20) +
      piece(carre(-58, -182, 116, 122, 30), BLANC, { ombre: BLEU, decale: -8, bas: 2 }) + trace(carre(-34, -146, 68, 46, 12), PALE) + disque(-14, -123, 7, BLEU) + disque(12, -123, 7, CYAN) + trait('M-10-184V-206M10-184V-206', 9) +
      trait('M0-306V-332', 7) + disque(0, -340, 13, ENCRE) + disque(0, -340, 7.5, CYAN) + piece(carre(-78, -308, 156, 108, 26), o.tete || BLEU, { ombre: o.tete ? BLANC : CYAN, decale: -8, bas: 3 }) + '<g fill="' + (o.tete ? ENCRE : BLANC) + '"><rect x="-42" y="-282" width="20" height="' + n1(20 * (o.clin == null ? 1 : o.clin)) + '" rx="3"/><rect x="24" y="-282" width="20" height="' + n1(20 * (o.clin == null ? 1 : o.clin)) + '" rx="3"/><path d="M-22-246L22-248C22-230 12-222 0-222C-11-222-20-230-22-246Z"/></g>');
  }
  function confettis(t, x, y, l, h, n) { // des bouts de papier qui tombent ; posés : semés dans l'air
    var s = '', cs = [BLEU, CYAN, ENCRE, GRIS];
    for (var i = 0; i < n; i++) {
      var a = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1, b = Math.abs(Math.sin(i * 78.233) * 12543.123) % 1, z = isFinite(t) ? (b + t * (.11 + a * .1)) % 1 : b;
      s += '<rect x="-8" y="-5" width="16" height="10" rx="2.500" fill="' + cs[i % 4] + '" opacity="' + n1(Math.min(1, (1 - z) * 5)) + '" transform="translate(' + pt([x + (i + .5 + (a - .5) * .8) / n * l, y + z * h]) + ') rotate(' + n1((isFinite(t) ? t * 150 : 0) * (a > .5 ? 1 : -1) + a * 360) + ')"/>';
    }
    return s;
  }
  function vitesse(x, y, k) { return k <= 0 ? '' : trait('M' + pt([x, y]) + 'h' + n1(-92 * k) + 'M' + pt([x - 34, y + 62]) + 'h' + n1(-66 * k) + 'M' + pt([x + 6, y + 122]) + 'h' + n1(-104 * k), 8, CYAN); }

  /* ---------------- Les treize scènes ---------------- */
  var SCENES = {
    // 1. Deux personnes jouent au ballon : l'image de la vidéo.
    passe: { vue: [-26, -756, 1010, 800], dessine: function (t) {
      var fixe = !isFinite(t), k = fixe ? 1 : 0, g = fixe ? 1 : 0, l = fixe ? 1 : doux(t, .5, .4), e = fixe ? 1 : ressort(t, 0, .9);
      if (!fixe) { var c = Math.max(0, t - .8), tour = c % 5.2; k = tour < 1.15 ? borne(tour / 1.15) : tour < 2.5 ? 1 : tour < 3.65 ? 1 - borne((tour - 2.5) / 1.15) : 0; g = Math.min(doux(tour, 1.15, .3), 1 - doux(tour, 2.1, .4)); }
      return vient(e, 0, 120, P.passe({ part: k, lance: l, gagne: g, largeur: 980, pas: 9, ombre: CYAN, tour: k * 320 }));
    } },
    // 2. La journée : on court avec le ballon, l'horloge tourne.
    course: { vue: [0, -730, 960, 772], dessine: function (t) {
      var fixe = !isFinite(t), p = ressort(t, .05, .9), h = fixe ? 1 : doux(t, .4, 1.6), f = fixe ? 0 : t * 1.35, pose = P.foulee(f), saut = fixe ? 0 : Math.abs(Math.sin(f * 2 * Math.PI)) * 13, x = 300, cadran = '';
      for (var i = 0; i < 12; i++) cadran += trait('M' + pt([Math.sin(i * Math.PI / 6) * 128, -Math.cos(i * Math.PI / 6) * 128]) + 'L' + pt([Math.sin(i * Math.PI / 6) * (i % 3 ? 118 : 106), -Math.cos(i * Math.PI / 6) * (i % 3 ? 118 : 106)]), i % 3 ? 6 : 10, ENCRE);
      cadran = piece(rond(0, 0, 160), BLANC, { ombre: CYAN, decale: -12, bas: 6, trait: 12 }) + cadran + en(0, 0, 270, trait('M0 10V-68', 15)) + en(0, 0, 360 * h, trait('M0 14V-104', 10, BLEU)) + disque(0, 0, 13, ENCRE);
      return vient(p, 0, 160, P.panneau([[390, -520], [914, -548], [900, -84], [408, -72]], BLEU)) + pousse(ressort(t, .25, .9), 652, -322, cadran) + vitesse(x - 168, -404, fixe ? 1 : .7 + onde(t, .5, .3)) +
        vient(doux(t, .1, .5), -260, 0, P.ombre(x + 10, 6, 330, 24) + en(0, 0, 0, qui(pose, x, { y: -saut, cheveux: 'boucles' }))) + vient(doux(t, .2, .5), -300, 0, P.ombre(x + 236, 5, 110, 14) + P.ballon(x + 236 + (fixe ? 0 : onde(t, .95, 16)), -47, 47, { a: .7, b: .3, tour: fixe ? 0 : t * 330 }));
    } },
    // 3. L'entraînement : le prospect joué par l'IA parle dans le téléphone, on lui répond.
    simulation: { vue: [0, -752, 960, 800], dessine: function (t) {
      var fixe = !isFinite(t), e = ressort(t, 0, .9), q = respire(POSES.accroupi, t);
      var tel = telephone([[128, -668], [430, -622], [430, -56], [128, -6]], function (E) {
        var s = trace(E.forme(.08, .075, .5, .098, .02, .011), ENCRE) + trace(E.forme(.08, .112, .36, .128, .015, .008), GRIS) + trace(E.forme(.07, .155, .93, .56, .05, .026), BLEU), i;
        s += '<clipPath id="bsctel"><path d="' + E.forme(.07, .155, .93, .56, .05, .026) + '"/></clipPath><g clip-path="url(#bsctel)">' + E.pose(.5, .5, .0036, .00186, disque(0, -60, 98, CYAN) + trace('M-92 70C-88 12-46-2-18-6L22-6C54 2 92 18 96 70Z', BLANC, ' stroke="' + ENCRE + '" stroke-width="5"') + trace('M-92 70C-88 12-46-2-18-6L-6 70Z', CYAN) + P.tete({ cheveux: 'court', casque: false, ombre: BLEU, bouche: !fixe && Math.sin(t * 11) + Math.sin(t * 7.3) > .2 ? 'ouverte' : '' })) + '</g>';
        for (i = 0; i < 19; i++) { var a = (.2 + .8 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * .53))) * (fixe ? 1 : .45 + .55 * Math.abs(Math.sin(t * 5 + i * .9))), u = .1 + i * .0435; s += trace(E.forme(u, .645 - .045 * a, u + .022, .645 + .045 * a, .011, .006), i % 3 ? BLEU : CYAN); }
        s += trace(E.forme(.07, .725, .93, .815, .05, .026), PALE) + trace(E.forme(.13, .748, .19 + .5 * (fixe ? 1 : doux(t, 1.6, 1.6)), .765, .015, .008), BLEU) + trace(E.forme(.13, .778, .46, .791, .012, .006), GRIS) + E.pose(.83, .77, .004, .002, disque(0, 0, 18, CYAN) + '<g transform="scale(.62)">' + coche(0, 0, fixe ? 1 : doux(t, 2.8, .4), ENCRE, 8) + '</g>');
        return s + E.pose(.5, .905, .0042, .00212, disque(0, 0, 25, ENCRE) + trait('M-7-9V2A7 7 0 0 0 7 2V-9A7 7 0 0 0-7-9ZM-13 1A13 13 0 0 0 13 1M0 14V19', 3.4, BLANC));
      });
      return vient(e, 0, 150, P.panneau([[660, -330], [900, -346], [884, -96], [676, -88]], BLEU)) + vient(e, -120, 60, tel) + vient(doux(t, .3, .5), 200, 0, P.ombre(706, 8, 330, 26) + qui(q, 712, { miroir: true, cheveux: 'boucles', pan: ['cuisse', 'cuisse'] })) +
        pousse(ressort(t, .8, .7), 424, -470 + onde(t, 3, 5), P.bulle(0, 0, 118, 80, { queue: -1, contenu: 'lignes', couleur: CYAN })) + pousse(ressort(t, 1.7, .7), 700, -552 + onde(t, 3.4, 5, .3), P.bulle(0, 0, 168, 104, { queue: -1, contenu: 'sourire' })) + vient(doux(t, .35, .5), 200, 0, P.ballon(880, -45, 45, { a: 1.2, b: .4, tour: fixe ? 0 : -60 * (1 - doux(t, .35, .9)) }));
    } },
    // 4. Les fiches des prospects : un pied sur le ballon, on montre qui appeler.
    fiches: { vue: [0, -740, 960, 782], dessine: function (t) {
      var fixe = !isFinite(t), f = [[668, -566, -4, 'chignon', CYAN, BLEU], [704, -372, 3, 'court', BLEU, CYAN], [660, -178, -3, 'carre', CYAN, BLEU]];
      return vient(ressort(t, 0, .9), 0, 150, P.panneau([[54, -452], [440, -476], [452, -76], [66, -66]], BLEU)) + vient(doux(t, .1, .45), -160, 0, P.ombre(222, 6, 340, 26) + P.ballon(302, -46, 46, { a: .4, b: .5 }) + qui(respire(P.entre(POSES.debout, POSES.pose, fixe ? 1 : doux(t, .5, .5)), t), 210, { cheveux: 'carre' })) +
        f.map(function (c, i) { return vient(ressort(t, .5 + i * .2, .9), 320, 0, en(c[0], c[1] + onde(t, 3.2, 4, i * .3), c[2], fiche(392, 158, { id: i, cheveux: c[3], fond: c[4], ombre: c[5], etat: i === 1 ? ENCRE : BLEU, coche: i ? 0 : fixe ? 1 : doux(t, 1.7, .4) }))); }).join('');
    } },
    // 5. De nouveaux clients : la loupe passe sur la carte.
    loupe: { vue: [0, -740, 960, 782], dessine: function (t) {
      var fixe = !isFinite(t), b = fixe ? 0 : onde(Math.max(0, t - 1.4), 4.5, 1), pose = respire(POSES.cherche, t), m = [462 + b * 46, -470 + Math.abs(b) * 12];
      pose.mainAv = [m[0] - 190 - 92, m[1] + 128]; pose.angAv = -46;
      return vient(ressort(t, 0, .9), 0, 150, P.panneau([[300, -612], [908, -640], [892, -78], [318, -62]], BLEU) + '<g fill="none" stroke="' + BLANC + '" stroke-linecap="round" opacity=".92"><path d="M318-250C440-300 520-180 640-226S820-350 896-330" stroke-width="13" stroke="' + CYAN + '"/><path d="M306-430C420-452 560-392 902-470M430-606C452-440 420-260 470-72M690-626C664-470 720-250 700-74" stroke-width="9"/><path d="M440-340C520-350 610-330 690-352M700-190C760-200 830-180 890-188" stroke-width="6"/></g>') +
        epingle(812, -444, ressort(t, .7, .7), BLANC) + epingle(610, -232, ressort(t, .85, .7), CYAN) + epingle(800, -190, ressort(t, 1, .7), BLANC) + epingle(690, -520, ressort(t, 1.15, .7), CYAN) + vient(doux(t, .15, .5), -200, 0, P.ombre(200, 6, 340, 26) + qui(pose, 190, { cheveux: 'chignon' })) +
        vient(doux(t, .15, .5), -200, 0, loupe(m[0], m[1], 88, 38, epingle(0, 44, 1.45, BLEU)) + main(190 + pose.mainAv[0], pose.mainAv[1], pose.angAv)) + vient(doux(t, .3, .5), -160, 0, P.ballon(60, -42, 42, { a: .9, b: .2 }));
    } },
    // 6. Le calendrier : on saute pour poser le ballon sur la bonne date.
    calendrier: { vue: [0, -760, 960, 802], dessine: function (t) {
      var fixe = !isFinite(t), k = fixe ? 1 : ressort(t, .8, .8), x = 262, saut = 62 * k, s = '', i, j;
      var E = perspective([[392, -622], [906, -652], [888, -70], [410, -56]]);
      s += trace(E.forme(0, 0, 1, 1, .05, .045), CYAN, ' transform="translate(-13 7)"') + '<path d="' + E.forme(0, 0, 1, 1, .05, .045) + '" fill="' + BLANC + '" stroke="' + ENCRE + '" stroke-width="7"/>' + trace(E.forme(.008, .008, .992, .17, .045, .04), BLEU) + trace(E.forme(.07, .07, .34, .105, .02, .0175), BLANC) + trait('M' + pt(E.p(.22, -.04)) + 'L' + pt(E.p(.22, .035)) + 'M' + pt(E.p(.78, -.04)) + 'L' + pt(E.p(.78, .035)), 15);
      for (j = 0; j < 4; j++) for (i = 0; i < 5; i++) { var on = i === 0 && j === 0, a = doux(t, .35 + (i + j) * .06, .3); if (a > 0) s += trace(E.forme(.06 + i * .18, .23 + j * .185, .06 + i * .18 + .152 * a, .23 + j * .185 + .15 * a, .022, .02), on && k > .6 ? CYAN : (i * 7 + j * 3) % 5 === 1 ? BLEU : (i + j * 2) % 7 === 3 ? GRIS : PALE); }
      var but = E.p(.136, .305), arrivee = {}; Object.keys(POSES.depose).forEach(function (n) { arrivee[n] = POSES.depose[n]; });
      arrivee.mainAv = [but[0] - 50 - x, but[1] + 22 + 62];
      var pose = P.entre(POSES.elan, arrivee, k), balle = [x + pose.mainAv[0] + 50, pose.mainAv[1] - saut - 22];
      return vient(ressort(t, 0, .9), 0, 170, s) + P.ombre(x + 4, 6, 310 - saut, 24) + qui(pose, x, { y: -saut, cheveux: 'boucles' }) + P.ballon(balle[0], balle[1], 46, { a: .7, b: .3, tour: fixe ? 0 : k * 200 }) + main(x + pose.mainAv[0], pose.mainAv[1] - saut, pose.angAv, 'paume') +
        (k > .9 || fixe ? P.eclat(but[0] - 74, but[1] - 62, 2.2, BLEU) + P.eclat(but[0] + 78, but[1] - 66, 1.7) : '');
    } },
    // 7. Téléphone et mail : assis sur l'enveloppe, une main au casque.
    appel: { vue: [0, -760, 960, 802], dessine: function (t) {
      var fixe = !isFinite(t), v = fixe ? 1 : doux(t, .9, 1.4), a = P.vol([610, -330], [842, -640], 40, v), k, ondes = '';
      for (k = 0; k < 3; k++) { var z = fixe ? 1 : borne(((t * .9 + k / 3) % 1) * 1.4), r = 44 + k * 26; ondes += '<path d="M' + pt([512 + r * .7, -520 - r * .7]) + 'A' + r + ' ' + r + ' 0 0 1 ' + pt([512 + r * .7, -520 + r * .7]) + '" fill="none" stroke="' + (k % 2 ? BLEU : CYAN) + '" stroke-width="9" stroke-linecap="round" opacity="' + (fixe ? 1 : n1(1 - Math.abs(z - .5) * 1.4)) + '"/>'; }
      return vient(ressort(t, 0, .9), 0, 160, P.panneau([[96, -560], [470, -584], [480, -150], [110, -140]], BLEU)) + vient(ressort(t, .1, .9), 0, 200, P.ombre(430, 8, 760, 30) + enveloppe(420, -132, 560, 262, { ombre: BLEU, trait: 7 })) +
        vient(ressort(t, .35, .8), 0, -160, qui(respire(POSES.ecoute, t), 380, { y: -128, cheveux: 'carre' })) + ondes + P.pointille([610, -330], [842, -640], 40, 0, Math.max(.02, v - .1), CYAN) + avion(a[0], a[1], -14 + (1 - v) * 20, 1.15) +
        pousse(ressort(t, .7, .7), 212, -632 + onde(t, 3, 5), P.bulle(0, 0, 150, 96, { queue: 1, contenu: 'lignes', couleur: BLEU })) + vient(doux(t, .3, .5), 200, 0, P.ballon(806, -46, 46, { a: .3, b: .6 }));
    } },
    // 8. Le devis : on le signe au stylo géant, la pièce tombe.
    signature: { vue: [0, -760, 960, 802], dessine: function (t) {
      var fixe = !isFinite(t), w = fixe ? 1 : doux(t, .9, 1.2), ok = fixe ? 1 : ressort(t, 2.2, .7), a = -3, i, d = '';
      var sig = 'M-146 160C-124 100-104 102-108 144C-112 178-136 178-124 148C-110 114-86 120-82 150C-78 168-64 138-56 128C-52 152-40 162-28 134C-19 118-9 152 8 142C24 132 38 138 52 134';
      d += piece(carre(-196, -286, 392, 572, 22), BLANC, { ombre: BLEU, decale: -13, bas: 7, trait: 7 }) + trace(carre(-160, -250, 62, 62, 14), BLEU) + barre(-80, -240, 120, 15, ENCRE) + barre(-80, -212, 78, 11, GRIS) + barre(92, -240, 68, 11, GRIS);
      for (i = 0; i < 3; i++) d += trace(carre(-160, -150 + i * 46, 320, 34, 9), PALE) + barre(-146, -139 + i * 46, 120 - i * 18, 11, i ? GRIS : BLEU) + barre(94, -139 + i * 46, 52, 11, ENCRE);
      d += trace(carre(10, 0, 150, 48, 12), ENCRE) + barre(28, 18, 44, 11, CYAN) + barre(90, 18, 52, 11, BLANC) + trait('M-160 186H40', 5, GRIS) + '<path d="' + sig + '" pathLength="1" fill="none" stroke="' + BLEU + '" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1" stroke-dashoffset="' + n1((1 - w) * 100) / 100 + '"/>' + pousse(ok, 128, 214, disque(0, 0, 44, ENCRE) + disque(0, 0, 38, CYAN) + '<g transform="scale(1.500)">' + coche(0, 0, 1, ENCRE, 7) + '</g>');
      var bout = [506 + w * 196, -174 - w * 12 + (fixe ? 0 : Math.sin(w * 24) * 12)], tenu = [318 + w * 46, -318 - w * 14], pose = respire(POSES.signe, t);
      pose.mainAv = [tenu[0] - 206, tenu[1]]; pose.angAv = 8;
      return vient(ressort(t, 0, .9), 0, 150, P.panneau([[44, -470], [420, -490], [430, -80], [56, -70]], BLEU)) + vient(ressort(t, .15, .9), 200, 0, en(650, -330, a, d)) + vient(doux(t, .1, .5), -180, 0, P.ombre(196, 6, 330, 26) + qui(pose, 206, { cheveux: 'court' })) +
        vient(doux(t, .1, .5), -180, 0, stylo(bout, tenu, 440) + main(206 + pose.mainAv[0], pose.mainAv[1], pose.angAv)) + vient(doux(t, 1.5, .4), 0, 90, pile(884, -8, 3)) + piecette(884, -196 + onde(t, 1.6, 26), 40, fixe ? .5 : t * 4);
    } },
    // 9. Le marketing : le message part au mégaphone.
    megaphone: { vue: [0, -760, 960, 802], dessine: function (t) {
      var fixe = !isFinite(t), pose = respire(POSES.crie, t), v = fixe ? 0 : Math.sin(t * 16) * 1.4, items = [[610, -640, 'coeur', CYAN, 128, 92], [804, -500, 'lignes', BLEU, 176, 108], [628, -270, 'coche', BLEU, 116, 86]], s = '';
      for (var k = 0; k < 3; k++) { var r = 74 + k * 44, z = fixe ? 1 : .35 + .65 * Math.abs(Math.sin(t * 4 - k)); s += '<path d="M' + pt([444 + r * .82, -474 - r * .74]) + 'A' + r * 1.1 + ' ' + r * 1.1 + ' 0 0 1 ' + pt([444 + r * 1.03, -474 + r * .36]) + '" fill="none" stroke="' + (k % 2 ? BLEU : CYAN) + '" stroke-width="11" stroke-linecap="round" opacity="' + n1(z) + '"/>'; }
      return vient(ressort(t, 0, .9), 0, 150, P.panneau([[60, -470], [420, -492], [432, -80], [72, -70]], BLEU)) + vient(doux(t, .1, .5), -180, 0, P.ombre(230, 6, 330, 26) + qui(pose, 230, { cheveux: 'chignon' }) + en(0, 0, 0, megaphone(288, -458, -14 + v)) + main(230 + pose.mainAv[0], pose.mainAv[1], pose.angAv)) + (fixe || t > .6 ? s : '') +
        items.map(function (i, n) { return pousse(ressort(t, .8 + n * .25, .7), i[0], i[1] + onde(t, 3, 7, n * .33), P.bulle(0, 0, i[4], i[5], { queue: -1, contenu: i[2], couleur: i[3] })); }).join('') + enveloppe(838, -176 + onde(t, 3, 6, .5), 150, 100, { tour: 8, trait: 5, ombre: CYAN, pan: PALE }) + vient(doux(t, .3, .5), 0, 120, P.ballon(560, -46, 46, { a: 1, b: .3 }));
    } },
    // 10. Les assistants : le robot jongle avec le travail, on se repose.
    robot: { vue: [0, -760, 960, 802], dessine: function (t) {
      var fixe = !isFinite(t), a = fixe ? 1 / 6 : t * .42, x = 694, objets = [function (p) { return P.ballon(p[0], p[1], 44, { a: .7, b: .3, tour: fixe ? 0 : t * 160 }); }, function (p) { return enveloppe(p[0], p[1], 118, 82, { tour: fixe ? -8 : Math.sin(t * 2) * 14, trait: 5, ombre: BLEU }); }, function (p) { return pousse(1, p[0], p[1], disque(0, 0, 45, ENCRE) + disque(0, 0, 39, CYAN) + '<g transform="scale(1.500)">' + coche(0, 0, 1, ENCRE, 7) + '</g>'); }], jongle = objets.map(function (f, i) { var u = (a + i / 3) % 1; return f([x + Math.cos(u * Math.PI) * 172, -196 - Math.sin(u * Math.PI) * 430]); }).join('');
      var bat = fixe ? 0 : Math.sin(t * 5.2);
      return vient(ressort(t, 0, .9), 0, 160, P.panneau([[500, -540], [898, -564], [910, -84], [514, -74]], BLEU)) + vient(ressort(t, .1, .9), 0, 180, P.ombre(260, 8, 420, 28) + piece('M112-146C112-168 128-172 150-172H300C326-172 338-160 338-140L346-22C346-6 338 0 322 0H128C110 0 102-8 103-24Z', BLEU, { ombre: CYAN, decale: -10, bas: 4, trait: 7 }) + trait('M128-128H322', 5, CYAN)) + vient(ressort(t, .3, .8), 0, -160, qui(respire(POSES.relax, t), 226, { y: -4, cheveux: 'boucles' })) +
        vient(ressort(t, .25, .8), 200, 0, P.ombre(x, 8, 250, 22) + robot(x, 0, { mainG: [-138, -178 - bat * 12], mainD: [138, -178 + bat * 12], saut: fixe ? 0 : Math.abs(bat) * 4, clin: !fixe && (t % 3.1) > 2.95 ? .15 : 1 })) + (fixe || t > .7 ? jongle : '') + pousse(ressort(t, .9, .7), 236, -560 + onde(t, 3, 5), P.bulle(0, 0, 122, 86, { queue: -1, contenu: 'coeur', couleur: CYAN }));
    } },
    // 11. L'équipe se parle : on se tape dans la main.
    equipe: { vue: [0, -780, 960, 822], dessine: function (t) {
      var fixe = !isFinite(t), k = fixe ? 1 : ressort(t, .8, .7), A = P.entre(POSES.debout, POSES.tape, k), B = P.entre(POSES.debout, POSES.tape, k), c = [480, -574], g = fixe ? 1 : ressort(t, 1.1, .6);
      return vient(ressort(t, 0, .9), 0, 150, P.panneau([[70, -470], [446, -492], [456, -76], [84, -66]], BLEU)) + vient(ressort(t, .08, .9), 0, 150, P.panneau([[520, -488], [896, -470], [884, -66], [512, -78]], BLEU)) + 
        vient(doux(t, .1, .5), -200, 0, P.ombre(300, 6, 320, 25) + qui(respire(A, t), 312, { cheveux: 'court' })) + vient(doux(t, .1, .5), 200, 0, P.ombre(662, 6, 320, 25) + qui(respire(B, t, .4), 648, { miroir: true, cheveux: 'carre' })) + [0, 1, 2, 3, 4, 5, 6].map(function (i) { var r = (i - 3) * .42, z = [Math.sin(r), -Math.cos(r)]; return g > .05 ? trait('M' + pt([c[0] + z[0] * 74, c[1] + z[1] * 74]) + 'L' + pt([c[0] + z[0] * (74 + 48 * g * (i % 2 ? .66 : 1)), c[1] + z[1] * (74 + 48 * g * (i % 2 ? .66 : 1))]), 10, i % 2 ? BLEU : CYAN) : ''; }).join('') +
        pousse(ressort(t, .5, .7), 118, -604 + onde(t, 3, 5), P.bulle(0, 0, 140, 92, { queue: 1, contenu: 'points', couleur: CYAN })) + pousse(ressort(t, .65, .7), 838, -622 + onde(t, 3.2, 5, .4), P.bulle(0, 0, 152, 96, { queue: -1, contenu: 'sourire', couleur: BLEU })) + vient(doux(t, .4, .5), 0, 120, P.ballon(480, -46, 46, { a: .7, b: .4 }));
    } },
    // 12. L'analyse : le tir suit la courbe, au-dessus des barres.
    graphique: { vue: [-34, -780, 1030, 822], dessine: function (t) {
      var fixe = !isFinite(t), h = [112, 176, 258, 338, 446], cs = [BLEU, CYAN, BLEU, ENCRE, BLEU], k = fixe ? 1 : doux(t, .7, .28), v = fixe ? .86 : doux(t, .9, 1.3) * .86, s = '', pts = [], i;
      h.forEach(function (y, n) { var z = y * ressort(t, .15 + n * .1, .9), x = 392 + n * 112; if (z > 4) s += trace(carre(x - 9, -z + 5, 84, z, 14), n % 2 ? BLEU : CYAN) + '<path d="' + carre(x, -z, 84, z, 14) + '" fill="' + cs[n] + '" stroke="' + ENCRE + '" stroke-width="6"/>'; });
      function c(u) { return [322 + 570 * u, -36 - 140 * u - 560 * u * u]; }
      for (i = 0; i <= 24; i++) pts.push(c(i / 24 * v));
      var b = c(v), pose = P.entre(POSES.court, POSES.tire, k);
      return vient(ressort(t, 0, .9), 0, 150, P.panneau([[30, -450], [330, -470], [340, -80], [42, -70]], BLEU)) + trait('M352 0H972', 7) + s + (v > .02 ? '<path d="M' + pts.map(pt).join('L') + '" fill="none" stroke="' + CYAN + '" stroke-width="9" stroke-linecap="round" stroke-dasharray=".1 21"/>' : '') + vient(doux(t, .1, .5), -200, 0, P.ombre(166, 6, 300, 24) + qui(respire(pose, t), 162, { cheveux: 'boucles' })) +
        P.ballon(b[0] + 26, b[1] - 24, 50, { a: .7, b: .3, tour: v * 420 }) + (fixe || t > 2.1 ? P.eclat(b[0] - 66, b[1] - 78, 2.4) + P.eclat(b[0] + 92, b[1] - 80, 1.8, BLEU) + P.eclat(b[0] + 82, b[1] + 44, 1.5) : '');
    } },
    // 13. Toute l'équipe : le trophée, sur le podium.
    trophee: { vue: [0, -880, 1000, 922], dessine: function (t) {
      var fixe = !isFinite(t), k = fixe ? 1 : ressort(t, .7, .8), s = fixe ? 0 : Math.abs(Math.sin(Math.max(0, t - 1) * 3.4)) * 20, S = P.entre(POSES.debout, POSES.souleve, k), G = P.entre(POSES.debout, POSES.gagne, fixe ? 1 : ressort(t, .9, .7)), y = -112;
      return vient(ressort(t, 0, .9), 0, 150, P.panneau([[70, -470], [930, -506], [914, -84], [88, -70]], BLEU)) + confettis(t, 20, -862, 960, 470, 44) + vient(ressort(t, .1, .9), 0, 140, piece('M352-112H648Q660-112 660-100V0H340V-100Q340-112 352-112Z', BLANC, { ombre: CYAN, decale: -11, bas: 3, trait: 7 }) + trace('M344-34H656V-3H344Z', CYAN) + '<path d="M500-86l8.500 17.500 19.500 2.800-14 13.700 3.300 19.300-17.300-9-17.300 9 3.300-19.300-14-13.700 19.500-2.800Z" fill="' + BLEU + '"/>') +
        vient(doux(t, .1, .5), -200, 0, P.ombre(180, 6, 300, 22) + qui(G, 186, { y: -s * .8, cheveux: 'chignon' })) + vient(doux(t, .15, .5), 200, 0, P.ombre(824, 6, 300, 22) + qui(G, 818, { y: -(fixe ? 0 : 20 - s) * .8, miroir: true, cheveux: 'court' })) + vient(ressort(t, .3, .8), 0, -120, qui(respire(S, t), 500, { y: y, cheveux: 'carre' }) + trophee(502, y - 566 + 6 + (1 - k) * 260, .4 + .6 * k)) + vient(doux(t, .4, .5), 0, 120, P.ballon(330, -44, 44, { a: .7, b: .3 }));
    } }
  };
  /* ---------------- Les gestes : une personne qui présente ---------------- */
  // p : la position (ou une fonction du temps) ; balle : où est le ballon, dans le repère de la personne ; objet : ce qu'elle tient.
  var SOL = [124, -42];
  var GESTES = {
    montre: { p: POSES.montre, balle: SOL }, parle: { p: POSES.parle, balle: SOL, bulle: 'lignes' }, telephone: { p: POSES.telephone, balle: SOL, bulle: 'points' }, pouce: { p: POSES.pouce, balle: SOL, bulle: 'coche' },
    pose: { p: POSES.pose, balle: [100, -46] }, tient: { p: POSES.tient, balle: [132, -354] }, lance: { p: POSES.lance, balle: [176, -590], monte: 110 }, attrape: { p: POSES.saute, balle: [44, -664], saut: 26 },
    court: { p: function (t) { return P.foulee(isFinite(t) ? t * 1.35 : 0); }, balle: [214, -46], roule: true }, tire: { p: POSES.tire, balle: [330, -330], roule: true }, gagne: { p: POSES.gagne, balle: [6, -690], monte: 60, saut: 20 },
    cherche: { p: POSES.cherche, balle: [-140, -42], objet: function (m) { return loupe(m[0] + 74, m[1] - 88, 66, 38, epingle(0, 34, 1.1, BLEU)); } },
    signe: { p: POSES.signeBas, balle: [-130, -42], objet: function (m) { return stylo([m[0] + 168, m[1] + 74], m, 300); } },
    crie: { p: POSES.crie, balle: SOL, objet: function (m) { return megaphone(m[0] - 60, m[1] - 26, -14); } }
  };
  // Une suite de gestes sur une horloge : suite = [[instant, geste], …], en secondes. o : { cheveux, parle (la bouche bouge), miroir, sansBulle, sansBalle }
  function joue(suite, t, o) {
    o = o || {};
    var fixe = !isFinite(t), i = 0; if (fixe) i = suite.length - 1; else while (i + 1 < suite.length && t >= suite[i + 1][0]) i++;
    var g = GESTES[suite[i][1]], v = i ? GESTES[suite[i - 1][1]] : null, k = v && !fixe ? doux(t, suite[i][0], .5) : 1, depuis = t - suite[i][0];
    function posee(x, z) { return typeof x.p === 'function' ? x.p(z) : x.p; }
    var p = k < 1 ? P.entre(posee(v, t), posee(g, t), k) : posee(g, t), q = {}, cle;
    p = respire(p, t); for (cle in p) q[cle] = p[cle];
    if (o.parle != null) { if (o.parle) q.bouche = 'ouverte'; else if (g !== GESTES.gagne) delete q.bouche; }
    var a = v ? v.balle : g.balle, b = g.balle, saut = !fixe && g.saut ? Math.abs(Math.sin(depuis * 4.6)) * g.saut * k : 0, c = k < 1 ? P.vol(a, b, 44, k) : b.slice();
    if (k >= 1 && !fixe && g.monte) c[1] -= Math.abs(Math.sin((depuis - .5) * 2.6)) * g.monte;
    var tour = fixe ? 0 : g.roule ? t * 330 : (k < 1 ? k * 240 : 0), m = q.mainAv, pris = suite[i][1] === 'tient' || (v === GESTES.tient && k < .5), s = '';
    var balle = o.sansBalle ? '' : P.ballon(c[0], c[1], 44, { a: .7, b: .3, tour: tour });
    s += P.ombre(10, 6, 300 - saut * 2, 24) + (o.sansBalle || c[1] < -120 ? '' : P.ombre(c[0], 5, 96, 13)) + (pris ? '' : balle) + qui(q, 0, { y: -saut, cheveux: o.cheveux }) + (pris ? balle + main(m[0], m[1], q.angAv, 'paume') : '');
    if (v && v.objet && k < .5) s += en(0, 0, 0, pousse(1 - k * 2, m[0], m[1], en(-m[0], -m[1], 0, v.objet(m)))) + main(m[0], m[1], q.angAv);
    if (g.objet && k >= .5) s += pousse(k * 2 - 1, m[0], m[1], en(-m[0], -m[1], 0, g.objet(m))) + main(m[0], m[1], q.angAv);
    if (g.bulle && !o.sansBulle) s += pousse(fixe ? 1 : ressort(depuis, .3, .6), 128, -574 + onde(t, 3, 4), o.miroir ? en(0, 0, 0, '<g transform="scale(-1 1)">' + P.bulle(0, 0, 112, 76, { queue: 1, contenu: g.bulle, couleur: CYAN }) + '</g>') : P.bulle(0, 0, 112, 76, { queue: -1, contenu: g.bulle, couleur: CYAN }));
    if (g === GESTES.gagne && !fixe && k >= 1) s += P.eclat(-150, -640, 2.2 * ressort(depuis, .4, .5)) + P.eclat(150, -668, 2.8 * ressort(depuis, .5, .5), BLANC) + P.eclat(176, -560, 1.7 * ressort(depuis, .6, .5));
    return '<g transform="translate(' + pt([o.x || 0, o.y || 0]) + ') scale(' + (o.miroir ? -1 : 1) * (o.taille || 1) + ' ' + (o.taille || 1) + ')">' + s + '</g>';
  }
  // Quel geste pour quelle icône (étapes des exemples de la Formation).
  var ICONES = { phone: 'telephone', mic: 'parle', 'message-circle': 'parle', mail: 'lance', video: 'telephone', search: 'cherche', filter: 'cherche', globe: 'cherche', users: 'parle', 'user-plus': 'pouce', 'file-text': 'signe', 'credit-card': 'tient', wallet: 'tient',
    calendar: 'pose', clock: 'court', zap: 'court', 'refresh-cw': 'court', upload: 'lance', target: 'tire', 'trending-up': 'montre', 'chart-line': 'montre', plus: 'pose', sparkles: 'crie', heart: 'attrape', lock: 'montre', shield: 'pose', 'square-check': 'pouce', 'graduation-cap': 'montre' };

  // Une main seule, reposée par-dessus l'objet qu'elle tient.
  function main(x, y, deg, prise) { return en(x, y, deg, O.MAINS[prise || 'poing'](), 1.16); }

  // Cadrages serrés (4/3) des petites vignettes : le geste et l'objet, rien d'autre.
  var CADRES = { passe: [600, -742, 380, 285], course: [230, -580, 520, 390], simulation: [470, -640, 480, 360], fiches: [90, -620, 520, 390], loupe: [130, -620, 480, 360],
    calendrier: [130, -650, 480, 360], appel: [270, -600, 440, 330], signature: [130, -600, 480, 360], megaphone: [110, -680, 500, 375], robot: [490, -500, 420, 315],
    equipe: [220, -660, 520, 390], graphique: [400, -740, 600, 450], trophee: [290, -880, 420, 315] };
  // Adresse d'image d'une vignette, dessinée une seule fois : une liste en affiche treize sans alourdir la page.
  var vignettes = {};
  function vignette(nom) {
    if (!vignettes[nom]) vignettes[nom] = URL.createObjectURL(new Blob([svg(nom, { vue: CADRES[nom] }).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180" ')], { type: 'image/svg+xml' }));
    return vignettes[nom];
  }

  function dessine(nom, t) { return SCENES[nom] ? SCENES[nom].dessine(t == null ? Infinity : t) : ''; }
  // Le dessin complet. o : { t, classe, vue: [x, y, l, h] pour cadrer une vignette }
  function svg(nom, o) {
    o = o || {};
    var v = o.vue || (SCENES[nom] || { vue: [0, 0, 1, 1] }).vue;
    return '<svg viewBox="' + v.join(' ') + '" class="bs-scene' + (o.classe ? ' ' + o.classe : '') + '" aria-hidden="true" focusable="false">' + dessine(nom, o.t) + '</svg>';
  }

  /* ---------------- Animer dans la page ----------------
   * Une vraie animation, dessinée en direct à la définition de l'écran : ni vidéo, ni image. D'une image à l'autre, peu de
   * tracés changent : peint() ne touche qu'aux attributs qui bougent, sans recréer le dessin. */
  function balise(j) { return /^<\/?[\w-]*/.exec(j)[0]; }
  function attributs(j) { var r = {}, m, x = /([\w-]+)="([^"]*)"/g; while ((m = x.exec(j))) r[m[1]] = m[2]; return r; }
  function peint(cible, code) {
    var avant = cible.__dessin, jetons = code.match(/<[^>]+>/g) || [], i, n;
    if (avant && avant.jetons.length === jetons.length) {
      var changes = [];
      for (i = 0; i < jetons.length; i++) if (jetons[i] !== avant.jetons[i]) { if (balise(jetons[i]) !== balise(avant.jetons[i])) { changes = null; break; } changes.push(i); }
      if (changes) {
        changes.forEach(function (i) {
          var a = attributs(avant.jetons[i]), b = attributs(jetons[i]), e = avant.noeuds[i], c;
          for (c in b) if (a[c] !== b[c]) e.setAttribute(c, b[c]);
          for (c in a) if (!(c in b)) e.removeAttribute(c);
        });
        avant.jetons = jetons; return;
      }
    }
    cible.innerHTML = code;
    var tous = cible.querySelectorAll('*'), noeuds = [];
    for (i = 0, n = 0; i < jetons.length; i++) noeuds.push(jetons[i].charAt(1) === '/' ? null : tous[n++]);
    cible.__dessin = { jetons: jetons, noeuds: noeuds };
  }
  // Donne vie à un <svg> : une scène (par son nom) ou une suite de gestes. Elle démarre quand on la voit.
  // o : { duree : secondes avant de se poser (rien : sans fin), depart : instant de départ (3 : scène déjà construite), joue : options du
  // personnage, calme : dessin posé, sans mouvement }
  // Renvoie la fonction qui l'arrête.
  function vit(cible, quoi, o) {
    o = o || {};
    var image = 0, ecoule = o.depart || 0, dernier = 0, vue = false, fini = false, oeil = null;
    function trace(t) { peint(cible, typeof quoi === 'string' ? dessine(quoi, t) : joue(quoi, t == null ? NaN : t, o.joue)); }
    if (typeof quoi === 'string' && !cible.getAttribute('viewBox')) cible.setAttribute('viewBox', (o.vue || SCENES[quoi].vue).join(' '));
    var calme = o.calme != null ? o.calme : typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (calme) { trace(); return function () {}; }
    function pas(x) {
      image = 0;
      if (!cible.isConnected || !vue || fini) { dernier = 0; return; }
      if (dernier) ecoule += Math.min(.1, (x - dernier) / 1000); dernier = x;
      if (o.duree && ecoule >= o.duree) { ecoule = o.duree; fini = true; }
      trace(ecoule);
      if (!fini) image = requestAnimationFrame(pas); else if (oeil) oeil.disconnect();
    }
    function relance() { if (vue && !fini && !image) { dernier = 0; image = requestAnimationFrame(pas); } }
    trace(ecoule);
    if (typeof IntersectionObserver === 'function') { oeil = new IntersectionObserver(function (l) { vue = l[l.length - 1].isIntersecting; relance(); }, { threshold: .15 }); oeil.observe(cible); } else { vue = true; relance(); }
    return function () { fini = true; cancelAnimationFrame(image); if (oeil) oeil.disconnect(); };
  }

  racine.bsScenes = { noms: Object.keys(SCENES), vue: function (nom) { return SCENES[nom].vue; }, dessine: dessine, svg: svg, vignette: vignette, joue: joue, peint: peint, vit: vit, geste: function (icone) { return ICONES[icone] || 'montre'; }, gestes: Object.keys(GESTES), _: { doux: doux, ressort: ressort, onde: onde, vient: vient, pousse: pousse, ferme: ferme, rond: rond, disque: disque, barre: barre, en: en, PALE: PALE }, objets: { telephone: telephone, perspective: perspective, loupe: loupe, megaphone: megaphone, stylo: stylo, enveloppe: enveloppe, avion: avion, fiche: fiche, piecette: piecette, trophee: trophee, robot: robot, epingle: epingle, piece: piece, carre: carre, coche: coche, main: main } };
})(typeof window !== 'undefined' ? window : globalThis);
