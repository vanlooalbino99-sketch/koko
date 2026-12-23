/* Blackstart CRM : les personnages dessinés (tableau de bord, Formation, pages vides).
 *
 * Un même personnage au casque, à plat, encre bleu nuit et ombres bleues, dans autant de positions que l'on veut : une
 * position donne la place du bassin, du cou, des mains et des pieds, et le module calcule les coudes, les genoux et le
 * dessin. Rien n'est une image : tout est net à toutes les tailles, suit les couleurs du thème et peut s'animer.
 *
 * - personnage(position, options) : un personnage (groupe SVG), les pieds au sol en y = 0, 520 unités de haut.
 * - entre(a, b, t)                : la position intermédiaire, pour animer.
 * - ballon, panneau, bulle, telephone, ombre : les autres pièces d'une scène.
 * - scene(nom, options)           : une scène complète (<svg>), dessinée une fois pour toutes.
 */
(function (racine) {
  'use strict';
  if (racine.bsPersonnages) return;

  var ENCRE = 'var(--p-encre,#0B1C34)', BLEU = 'var(--p-bleu,#0468FF)', CYAN = 'var(--p-cyan,#04CFFD)', BLANC = 'var(--p-blanc,#fff)', GRIS = 'var(--p-gris,#C9D6EA)';

  /* ---------------- Géométrie ---------------- */
  function n1(v) { return Math.round(v * 10) / 10; }
  function pt(p) { return n1(p[0]) + ' ' + n1(p[1]); }
  function plus(a, b, k) { k = k == null ? 1 : k; return [a[0] + b[0] * k, a[1] + b[1] * k]; }
  function moins(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
  function long(a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1]); }
  function unite(a) { var l = long(a) || 1; return [a[0] / l, a[1] / l]; }
  function normale(a) { return [-a[1], a[0]]; }
  function mele(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  function tourne(p, deg) { var r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; }
  function angle(a) { return Math.atan2(a[1], a[0]) * 180 / Math.PI; }

  // Deux segments de longueurs fixes : la place du coude ou du genou, d'un côté ou de l'autre (sens).
  function plie(a, c, l1, l2, sens) {
    var d = moins(c, a), L = Math.max(Math.abs(l1 - l2) + 1, Math.min(long(d), (l1 + l2) * .998)), u = unite(d);
    var x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    return { b: plus(plus(a, u, x), normale(u), y * sens), c: plus(a, u, L) };
  }
  // Axe d'un membre, coude arrondi, avec la distance parcourue (s, de 0 à 1) et la direction en chaque point.
  function axe(a, b, c, souple) {
    var k = souple * Math.min(long(moins(b, a)), long(moins(c, b))), p = plus(b, unite(moins(a, b)), k), q = plus(b, unite(moins(c, b)), k), l = [], i;
    for (i = 0; i < 5; i++) l.push(mele(a, p, i / 5));
    for (i = 0; i <= 6; i++) l.push(mele(mele(p, b, i / 6), mele(b, q, i / 6), i / 6));
    for (i = 1; i <= 5; i++) l.push(mele(q, c, i / 5));
    return mesure(l);
  }
  function arc(a, b, bombe) { // axe courbe entre deux points (buste)
    var m = plus(mele(a, b, .5), normale(unite(moins(b, a))), bombe * 2), l = [];
    for (var i = 0; i <= 12; i++) l.push(mele(mele(a, m, i / 12), mele(m, b, i / 12), i / 12));
    return mesure(l);
  }
  function mesure(l) {
    var s = [0], i;
    for (i = 1; i < l.length; i++) s.push(s[i - 1] + long(moins(l[i], l[i - 1])));
    var total = s[s.length - 1] || 1;
    return l.map(function (p, i) { return { p: p, s: s[i] / total, n: normale(unite(moins(l[Math.min(l.length - 1, i + 1)], l[Math.max(0, i - 1)]))) }; });
  }
  function profil(noeuds) { // largeur douce entre des repères [s, valeur]
    return function (s) {
      for (var i = 1; i < noeuds.length; i++) if (s <= noeuds[i][0]) {
        var a = noeuds[i - 1], b = noeuds[i], t = (s - a[0]) / (b[0] - a[0] || 1);
        return a[1] + (b[1] - a[1]) * (t * t * (3 - 2 * t));
      }
      return noeuds[noeuds.length - 1][1];
    };
  }
  function courbe(l) { // courbe lisse qui passe par tous les points
    var d = '';
    for (var i = 0; i < l.length - 1; i++) {
      var a = l[Math.max(0, i - 1)], b = l[i], c = l[i + 1], e = l[Math.min(l.length - 1, i + 2)];
      d += 'C' + pt(plus(b, moins(c, a), 1 / 6)) + ' ' + pt(plus(c, moins(e, b), -1 / 6)) + ' ' + pt(c);
    }
    return d;
  }
  // Bande le long d'un axe, entre deux écarts (fonctions de s). bout : 'rond' au départ, plat à l'arrivée.
  function bande(ax, f0, f1, o) {
    o = o || {};
    var l = ax.filter(function (x) { return x.s >= (o.de || 0) - 1e-6 && x.s <= (o.a == null ? 1 : o.a) + 1e-6; });
    var A = l.map(function (x) { return plus(x.p, x.n, f0(x.s)); }), B = l.map(function (x) { return plus(x.p, x.n, f1(x.s)); }).reverse();
    var r = Math.abs(f1(l[0].s) - f0(l[0].s)) / 2;
    return 'M' + pt(A[0]) + courbe(A) + 'L' + pt(B[0]) + courbe(B) + (o.rond ? 'A' + n1(r) + ' ' + n1(r) + ' 0 0 1 ' + pt(A[0]) : '') + 'Z';
  }
  function trace(d, fond, plus_) { return '<path d="' + d + '" fill="' + fond + '"' + (plus_ || '') + '/>'; }
  function trait(d, l, c) { return '<path d="' + d + '" fill="none" stroke="' + (c || ENCRE) + '" stroke-width="' + l + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function groupe(p, deg, contenu, miroir) { return '<g transform="translate(' + pt(p) + ')' + (deg ? ' rotate(' + n1(deg) + ')' : '') + (miroir ? ' scale(' + miroir + ')' : '') + '">' + contenu + '</g>'; }

  /* ---------------- Mains et pieds ---------------- */
  // Repère d'une main : le poignet en 0, les doigts vers +x, le pouce vers -y.
  function doigt(x, y, deg, l, w) { var b = tourne([l, 0], deg); return 'M' + n1(x) + ' ' + n1(y) + 'L' + n1(x + b[0]) + ' ' + n1(y + b[1]) + '|' + w; }
  function mainDe(doigts, paume, lignes) {
    function passe(plus_, c) { return doigts.map(function (d) { var x = d.split('|'); return trait(x[0], +x[1] + plus_, c); }).join('') + '<path d="' + paume + '" fill="' + c + '" stroke="' + c + '" stroke-width="' + (plus_ || .1) + '" stroke-linejoin="round"/>'; }
    return passe(5, ENCRE) + passe(0, BLANC) + (lignes || '');
  }
  var MAINS = {
    ouverte: function () { return mainDe([doigt(5, -7, -62, 19, 8), doigt(18, -8, -17, 24, 7), doigt(20, -2.5, -4, 27, 7), doigt(19, 3.5, 9, 25, 7), doigt(16, 8.5, 24, 20, 6.4)], 'M-4-8.5C4-12 14-13 21-11C25-4 25 6 20 12C12 14 4 12-4 8.5Z', trait('M9 5C13 3 16 2 19 2', 1.6)); },
    paume: function () { return mainDe([doigt(6, -7, -38, 18, 8), doigt(17, -7, -7, 23, 7.2), doigt(19, -1.6, 0, 26, 7.2), doigt(18, 3.8, 6, 24, 7.2), doigt(15, 8.6, 14, 19, 6.6)], 'M-4-8.5C4-12 13-12 20-10C24-4 24 6 18 12C11 14 4 12-4 8.5Z'); },
    index: function () { return mainDe([doigt(16, -8, -3, 33, 7.4), doigt(8, -9, -34, 14, 8)], 'M-4-8.5C4-13 16-14 26-11C31-8 31 10 25 13C16 16 4 13-4 8.5Z', trait('M27-3C22-3.5 19-3 17-1M27.5 3.5C22 3 19 3.5 17 5M24 9.5C21 9 19 9.5 17.5 10.5', 1.9)); },
    poing: function () { return mainDe([], 'M-4-8.5C4-13 15-14 24-11C30-7 30 9 24 13C15 16 4 13-4 8.5Z', trait('M25-5C20-6 17-5 15-3M27 1C21 0 18 1 15.5 3M25.5 7C21 6.5 18 7 16 9', 1.9)); },
    pouce: function () { return mainDe([doigt(12, -9, -82, 19, 8.6)], 'M-4-8.5C4-13 15-14 24-11C30-7 30 9 24 13C15 16 4 13-4 8.5Z', trait('M25-5C20-6 17-5 15-3M27 1C21 0 18 1 15.5 3M25.5 7C21 6.5 18 7 16 9', 1.9)); }
  };
  // Repère d'un pied : la cheville en 0, la pointe vers +x, la semelle en y = 20.
  function pied() {
    var d = 'M-11-5L11-6C12 2 20 7 31 11C40 14 43 20 37 21L-11 21C-16 21-16 14-14 8C-12 3-11-1-11-5Z';
    return '<path d="' + d + '" fill="' + ENCRE + '" stroke="' + ENCRE + '" stroke-width="4.4" stroke-linejoin="round"/>' + trace(d, BLANC) + trace('M-11-5L-2-5C-3 6-1 14 6 21L-11 21C-16 21-16 14-14 8C-12 3-11-1-11-5Z', BLEU) + trait('M13 6L18 3M18 9L23 6', 1.8);
  }

  /* ---------------- Tête ---------------- */
  // Repère : la base du cou en 0, le visage tourné vers +x.
  var CHEVEUX = {
    boucles: 'M37-69C45-74 48-86 40-94C37-105 22-111 10-107C-2-114-22-109-28-99C-41-95-47-81-43-70C-49-60-44-46-36-41C-33-31-24-26-15-26C-11-34-14-46-9-56C-6-62 0-66 6-68C10-62 18-64 21-72C26-66 32-66 37-69Z',
    carre: 'M37-70C44-79 42-95 29-102C14-112-10-111-23-102C-38-93-45-74-44-54C-44-38-46-24-52-13C-40-6-24-7-13-14C-11-28-15-42-11-54C-8-63 0-68 8-71C18-74 30-74 37-70Z',
    court: 'M38-71C44-82 38-98 24-104C6-111-18-108-30-96C-40-86-43-70-39-55C-37-46-31-40-23-37C-16-35-12-41-13-50C-11-61-5-66 3-69C15-74 28-71 38-71Z',
    chignon: 'M38-70C44-79 41-93 30-101C16-110-6-110-19-102C-33-94-40-79-39-64C-38-50-33-38-23-31C-17-27-13-29-12-35C-13-46-9-56-3-62C6-70 24-75 38-70Z'
  };
  function tete(o) {
    var cheveux = CHEVEUX[o.cheveux || 'boucles'], ombre = o.ombre || BLEU, s = '';
    // Cou et col
    s += trace('M-17 5C-15-8-15-18-15-32L18-26C16-14 17-5 20 3C10 13-8 13-17 5Z', ENCRE) + trace('M-13 4C-12-8-12-18-12-32L15-26C13-14 14-5 16 2C8 9-6 9-13 4Z', BLANC) + trace('M-13 4C-12-8-12-18-12-32L2-28C-2-16-3-4-2 8C-7 8-11 6-13 4Z', ombre);
    if (o.cheveux === 'chignon') s += '<circle cx="-30" cy="-107" r="20" fill="' + ombre + '"/><circle cx="-28" cy="-105" r="19" fill="' + ENCRE + '"/>';
    // Cheveux à l'arrière, décalés comme une impression
    s += trace(cheveux, ombre, ' transform="translate(-4 1.5)"') + trace(cheveux, ombre, ' transform="translate(4 -4)"');
    // Visage : contour à l'encre, plus épais devant
    var v = 'M2-85C20-90 36-84 38-71C39-63 41-57 42-50C43-39 41-27 35-19C28-11 14-9 4-13C-5-17-11-27-13-39C-16-61-14-79 2-85Z';
    s += trace(v, ENCRE, ' transform="translate(2.6 1.6) scale(1.02)"') + trace(v, BLANC) + trace('M-13-62L14-70C9-58 14-47 11-37C9-28 12-19 9-11.5C-3-14-12-26-13-39Z', ombre);
    s += trace(cheveux, ENCRE);
    // Yeux, nez, sourire
    if (o.yeux === 'plisses') s += trait('M20-54C22-57.5 27-57.5 29-54', 3); else s += '<ellipse cx="25" cy="-55" rx="2.6" ry="5.4" fill="' + ENCRE + '"/>';
    s += trait('M35.5-52C37-47 39-43 38-40L34-38.6', 2.3);
    if (o.bouche === 'ouverte') s += trace('M20-29C25-28 31-29 35-32C35-24 31-20 27-20C23-20 20-24 20-29Z', ENCRE); else s += trait('M21-28C25-24.6 30-25 34-28.6', 2.4);
    // Casque et micro
    if (o.casque !== false) {
      s += trait('M4-110C-9-101-17-82-16-56', 9.5, ombre) + trait('M5-107C-6-98-13-81-13-58', 2.2, CYAN);
      s += trait('M-14-31C-6-15 14-8 33-17', 8.4) + trait('M-14-31C-6-15 14-8 33-17', 4, BLANC) + '<ellipse cx="38" cy="-19.5" rx="9" ry="6" transform="rotate(-14 38 -19.5)" fill="' + ENCRE + '"/>';
      s += '<circle cx="-15" cy="-43" r="17.5" fill="' + ENCRE + '"/><circle cx="-15" cy="-43" r="15.6" fill="' + ombre + '"/><circle cx="-13.5" cy="-42.5" r="10.6" fill="' + ENCRE + '"/><circle cx="-12.5" cy="-42" r="7.8" fill="' + ombre + '"/><ellipse cx="-11" cy="-44" rx="2.4" ry="3.8" fill="' + BLANC + '"/>';
    } else s += trace('M-20-50C-24-56-13-62-9-54C-6-46-11-38-16-39C-19-41-19-46-20-50Z', ENCRE, ' transform="translate(1.4 1.2)"') + trace('M-20-50C-24-56-13-62-9-54C-6-46-11-38-16-39C-19-41-19-46-20-50Z', BLANC);
    return s;
  }

  /* ---------------- Personnage ---------------- */
  var BRAS = [90, 82], JAMBE = [134, 132], TALON = 21;
  function bras(ep, main, sens, type, o, cote) {
    var x = plie(ep, main, BRAS[0], BRAS[1], sens), ax = axe(ep, x.b, x.c, .4), w = profil([[0, 24], [.3, 21.5], [.5, 21.5], [1, 14.5]]), ombre = o.ombre || BLEU, c = cote || 1;
    if (o.dessous) return trace(bande(ax, function (s) { return -w(s) - 3.6; }, function (s) { return w(s) + 3.2; }, { rond: true, a: .6 }), ENCRE);
    var encre = o.plein ? function () { return 3.6; } : profil([[0, -3], [.2, -1.2], [.36, 3.6], [1, 3.6]]), bord = profil([[0, 1], [.2, .3], [.46, .06], [.8, .32], [1, .22]]), lisere = profil([[0, 1], [.2, .84], [1, .78]]);
    var d = unite(moins(x.c, x.b)), a = o.angle == null ? angle(d) : o.angle, s = '';
    s += trace(bande(ax, function (s) { return -w(s) - encre(s); }, function (s) { return w(s) + encre(s) * .85; }, { rond: true }), ENCRE);
    s += trace(bande(ax, function (s) { return -w(s); }, w, { rond: true }), BLANC);
    s += trace(bande(ax, function (s) { return c * w(s); }, function (s) { return c * w(s) * bord(s); }, { a: .97 }), ombre);
    s += trace(bande(ax, function (s) { return c * w(s); }, function (s) { return c * w(s) * lisere(s); }, { a: .97 }), CYAN);
    // Plis au creux du coude, élastique de la manche, puis la main
    var fin = ax[ax.length - 1], n = fin.n, creux = moins(mele(ep, x.c, .5), x.b);
    if (long(creux) > 26) { var i = ax.filter(function (y) { return y.s < .5; }).length, k = ax[i], z = unite(creux), dir = z[0] * k.n[0] + z[1] * k.n[1] > 0 ? 1 : -1, g = plus(k.p, k.n, dir * w(k.s)), t = [k.n[1], -k.n[0]]; s += trait('M' + pt(plus(g, t, 5)) + 'L' + pt(plus(plus(g, t, 2), k.n, -dir * 11)) + 'M' + pt(plus(g, t, -4)) + 'L' + pt(plus(plus(g, t, -9), k.n, -dir * 8)), 2.2); }
    s += groupe(x.c, a, (MAINS[type] || MAINS.ouverte)(), o.pouce === -1 ? '1.16 -1.16' : '1.16');
    var q = plus(x.c, d, -1), r = plus(x.c, d, -10);
    s += trace('M' + pt(plus(r, n, -16.6)) + 'L' + pt(plus(q, n, -16)) + 'L' + pt(plus(q, n, 16)) + 'L' + pt(plus(r, n, 16.6)) + 'Z', BLANC) + trait('M' + pt(plus(q, n, -15.8)) + 'L' + pt(plus(q, n, 15.8)), 3.4) + trait('M' + pt(plus(r, n, -16)) + 'L' + pt(plus(r, n, 16)), 2.2);
    return s;
  }
  function jambe(h, cible, sens, deg, o) {
    var x = plie(h, cible, JAMBE[0], JAMBE[1], sens), ax = axe(h, x.b, x.c, .34), w = profil([[0, 38], [.3, 35], [.54, 28], [1, 14]]), s = '';
    var d = bande(ax, function (s) { return -w(s); }, w, { rond: true }), f = bande(ax, function (s) { return -w(s); }, w, { de: .22 }), k = o.lumiere || 1;
    s += groupe(plus(x.c, unite(moins(x.c, x.b)), 3), deg == null ? 0 : deg, pied(), '1.18');
    s += trace(f, BLEU, ' transform="translate(' + n1(5 * k) + ' 1)"') + trace(f, BLANC, ' transform="translate(' + n1(2.6 * k) + ' .5)"') + trace(d, ENCRE);
    // Pan de couleur (cuisse ou mollet), coupé en biais comme un tissu
    if (o.pan) s += trace(bande(ax, function (s) { return o.cote * w(s); }, function (s) { return o.cote * w(s) * (o.pan === 'cuisse' ? 1 - 1.75 * Math.sin(Math.PI * Math.min(1, Math.max(0, (s - .06) / .5))) : 1 - 1.5 * Math.sin(Math.PI * Math.min(1, Math.max(0, (s - .5) / .62)))); }, o.pan === 'cuisse' ? { de: .06, a: .56 } : { de: .5, a: .97 }), o.couleur || CYAN);
    else s += trace(bande(ax, function (s) { return o.cote * w(s); }, function (s) { return o.cote * w(s) * .72; }, { de: .45, a: .97 }), BLEU);
    return s;
  }
  function buste(H, C, bombe, o) {
    var ax = arc(H, C, bombe || 0), w = profil([[0, 43], [.1, 43], [.3, 40], [.66, 48], [.84, 49], [.94, 36], [1, 17]]), ombre = o.ombre || BLEU, c = o.dos || -1;
    var bord = profil([[0, .55], [.2, .3], [.45, .62], [.8, .1], [1, -.4]]), fin = profil([[0, .82], [.5, .84], [.86, 1]]);
    function e(k) { return function (s) { return k * w(s); }; }
    var s = trace(bande(ax, function (s) { return -w(s) - 3.4; }, function (s) { return w(s) + 3.4; }), ENCRE) + (o.dessous || '') + trace(bande(ax, e(-1), e(1)), BLANC);
    s += trace(bande(ax, function (s) { return c * w(s); }, function (s) { return c * w(s) * bord(s); }), ombre) + trace(bande(ax, function (s) { return c * w(s); }, function (s) { return c * w(s) * fin(s); }, { a: .86 }), CYAN);
    // Bas du pull : une bande, et une étiquette cyan
    function travers(s, k0, k1) { var i = 0; while (i < ax.length - 1 && ax[i].s < s) i++; return [plus(ax[i].p, ax[i].n, k0), plus(ax[i].p, ax[i].n, k1)]; }
    var b0 = travers(0, -43, 43), u = unite(moins(ax[1].p, ax[0].p));
    s += trace('M' + pt(b0[0]) + 'L' + pt(plus(b0[0], u, 13)) + 'L' + pt(plus(b0[1], u, 13)) + 'L' + pt(b0[1]) + 'Z', BLANC) + trait('M' + pt(plus(b0[0], u, 13)) + 'L' + pt(plus(b0[1], u, 13)), 2.4);
    var g = c < 0 ? b0[0] : b0[1], v = unite(moins(c < 0 ? b0[1] : b0[0], g));
    s += trace('M' + pt(g) + 'L' + pt(plus(g, u, 13)) + 'L' + pt(plus(plus(g, u, 13), v, 25)) + 'L' + pt(plus(g, v, 25)) + 'Z', CYAN);
    // Plis du tissu
    var p = travers(.34, c * -18, c * -33), q = travers(.62, c * -22, c * -34);
    s += trait('M' + pt(p[0]) + 'Q' + pt(plus(mele(p[0], p[1], .5), u, 7)) + ' ' + pt(plus(p[1], u, 12)), 2.2) + trait('M' + pt(q[0]) + 'L' + pt(plus(q[1], u, -8)), 2.2);
    return s;
  }
  /* p : { bassin, cou, tete (degrés), bombe, mainAv, mainAr, coudeAv, coudeAr, prise [av, ar], angAv, angAr, pouceAv, pouceAr,
   *       piedAv, piedAr, genouAv, genouAr, angPiedAv, angPiedAr, ordre }
   * « av » : le côté vers lequel le personnage regarde (+x) ; « ar » : l'autre. miroir : true pour regarder à gauche.
   * ordre : du fond vers l'avant, parmi jambeAr, jambeAv, brasAr, buste, tete, brasAv et les pièces de o.tient. */
  var ORDRE = ['brasAr', 'jambeAr', 'jambeAv', 'buste', 'tete', 'brasAv'];
  function personnage(p, o) {
    o = o || {};
    var u = unite(moins(p.cou, p.bassin)), v = normale(u); // v : vers l'avant du corps (+x quand le buste est droit)
    var epAv = plus(plus(p.cou, u, -22), v, 28), epAr = plus(plus(p.cou, u, -22), v, -26), hAv = plus(plus(p.bassin, u, -6), v, 8), hAr = plus(plus(p.bassin, u, -6), v, -8);
    var prise = p.prise || ['ouverte', 'ouverte'], ordre = p.ordre || ORDRE;
    function rangDe(k) { return ordre.indexOf(k); }
    var piece = {
      brasAv: function () { return bras(epAv, p.mainAv, p.coudeAv || 1, prise[0], { angle: p.angAv, pouce: p.pouceAv, ombre: o.ombre, plein: rangDe('brasAv') < rangDe('buste') }, p.ombreAv || 1); },
      brasAr: function () { return bras(epAr, p.mainAr, p.coudeAr || 1, prise[1], { angle: p.angAr, pouce: p.pouceAr, ombre: o.ombre, plein: rangDe('brasAr') < rangDe('buste') }, p.ombreAr || 1); },
      jambeAv: function () { return jambe(hAv, p.piedAv, p.genouAv || -1, p.angPiedAv, { cote: p.panAv || -1, pan: o.pan && o.pan[0], couleur: o.couleurPan, lumiere: 1 }); },
      jambeAr: function () { return jambe(hAr, p.piedAr, p.genouAr || -1, p.angPiedAr, { cote: p.panAr || 1, pan: o.pan ? o.pan[1] : 'mollet', couleur: o.couleurPan, lumiere: 1 }); },
      buste: function () {
        var devant = (rangDe('brasAv') > rangDe('buste') ? bras(epAv, p.mainAv, p.coudeAv || 1, prise[0], { dessous: true }) : '') + (rangDe('brasAr') > rangDe('buste') ? bras(epAr, p.mainAr, p.coudeAr || 1, prise[1], { dessous: true }) : '');
        return trace('M' + pt(plus(p.bassin, v, -42)) + 'Q' + pt(plus(plus(p.bassin, u, -44), v, -34)) + ' ' + pt(plus(p.bassin, u, -44)) + 'Q' + pt(plus(plus(p.bassin, u, -44), v, 34)) + ' ' + pt(plus(p.bassin, v, 42)) + 'Z', ENCRE) + buste(p.bassin, p.cou, p.bombe, { ombre: o.ombre, dos: p.dos || -1, dessous: devant });
      },
      tete: function () { return groupe(plus(p.cou, u, -5), (p.tete || 0), tete({ cheveux: o.cheveux, casque: o.casque, ombre: o.ombre, yeux: p.yeux, bouche: p.bouche })); }
    };
    Object.keys(o.tient || {}).forEach(function (k) { piece[k] = function () { return o.tient[k]; }; });
    var s = ordre.map(function (k) { return piece[k] ? piece[k]() : ''; }).join('');
    return '<g transform="translate(' + n1(o.x || 0) + ' ' + n1(o.y || 0) + ') scale(' + n1((o.miroir ? -1 : 1) * (o.taille || 1) * 1000) / 1000 + ' ' + (o.taille || 1) + ')">' + s + '</g>';
  }
  function entre(a, b, t) { // position intermédiaire : les nombres et les points glissent, le reste change à mi-chemin
    var r = {};
    Object.keys(b).concat(Object.keys(a)).forEach(function (k) {
      var x = a[k], y = b[k];
      if (typeof y === 'number' && typeof x === 'number' && !/^(coude|genou|pouce|ombre|pan|dos)/.test(k)) r[k] = x + (y - x) * t;
      else if (Array.isArray(y) && Array.isArray(x) && typeof y[0] === 'number') r[k] = mele(x, y, t);
      else r[k] = t < .5 ? (x === undefined ? y : x) : (y === undefined ? x : y);
    });
    return r;
  }

  /* ---------------- Ballon ---------------- */
  // Le vrai ballon : un icosaèdre tronqué projeté (12 pentagones, 20 hexagones), à la rotation voulue.
  var PENTAGONES = (function () {
    var f = (1 + Math.sqrt(5)) / 2, l = [];
    [[0, 1, f], [0, -1, f], [0, 1, -f], [0, -1, -f]].forEach(function (v) { l.push(v, [v[1], v[2], v[0]], [v[2], v[0], v[1]]); });
    var r = Math.sqrt(1 + f * f);
    l = l.map(function (v) { return v.map(function (x) { return x / r; }); });
    return l.map(function (c) {
      var voisins = l.filter(function (x) { var d = c[0] * x[0] + c[1] * x[1] + c[2] * x[2]; return d > .4 && d < .6; });
      return { c: c, coins: voisins.map(function (x) { return [0, 1, 2].map(function (i) { return c[i] * 2 / 3 + x[i] / 3; }); }), loin: voisins.map(function (x) { return [0, 1, 2].map(function (i) { return c[i] / 3 + x[i] * 2 / 3; }); }) };
    });
  })();
  function rot(v, a, b) { var x = v[0] * Math.cos(a) + v[2] * Math.sin(a), z = -v[0] * Math.sin(a) + v[2] * Math.cos(a), y = v[1] * Math.cos(b) - z * Math.sin(b); return [x, y, v[1] * Math.sin(b) + z * Math.cos(b)]; }
  function sphere(v) { var r = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); return [v[0] / r, v[1] / r, v[2] / r]; }
  function ballon(x, y, r, o) {
    o = o || {};
    var a = (o.a == null ? .5 : o.a), b = (o.b == null ? .35 : o.b), taches = '', lignes = '';
    function P(v) { return n1(v[0] * r) + ' ' + n1(v[1] * r); }
    PENTAGONES.forEach(function (p) {
      var c = rot(p.c, a, b);
      var q = p.coins.map(function (v) { return rot(sphere(v), a, b); }), w = p.loin.map(function (v) { return rot(sphere(v), a, b); });
      q.forEach(function (v, i) { if (v[2] > -.05 && w[i][2] > -.05) lignes += 'M' + P(v) + 'L' + P(w[i]); });
      if (c[2] < -.25) return;
      // Coins triés autour du centre, arêtes bombées, bord ramené sur le contour quand la tache passe derrière
      var u = unite([q[0][0] - c[0], q[0][1] - c[1]]), t = q.map(function (v) { return { v: v, a: Math.atan2((v[1] - c[1]), (v[0] - c[0])) }; }).sort(function (m, n) { return m.a - n.a; }).map(function (m) { return m.v; });
      if (c[2] < .3) { var axe3 = c, e1 = sphere([q[0][0] - c[0], q[0][1] - c[1], q[0][2] - c[2]]), e2 = [axe3[1] * e1[2] - axe3[2] * e1[1], axe3[2] * e1[0] - axe3[0] * e1[2], axe3[0] * e1[1] - axe3[1] * e1[0]]; t = q.map(function (v) { var d = [v[0] - c[0], v[1] - c[1], v[2] - c[2]]; return { v: v, a: Math.atan2(d[0] * e2[0] + d[1] * e2[1] + d[2] * e2[2], d[0] * e1[0] + d[1] * e1[1] + d[2] * e1[2]) }; }).sort(function (m, n) { return m.a - n.a; }).map(function (m) { return m.v; }); }
      var l = [];
      t.forEach(function (v, i) { var z = t[(i + 1) % t.length]; for (var k = 0; k < 4; k++) l.push(sphere([v[0] + (z[0] - v[0]) * k / 4, v[1] + (z[1] - v[1]) * k / 4, v[2] + (z[2] - v[2]) * k / 4])); });
      l = l.map(function (v) { if (v[2] >= 0) return v; var m = unite(v); return [m[0], m[1], 0]; });
      if (l.some(function (v) { return v[2] > 0; }) && u) taches += 'M' + l.map(P).join('L') + 'Z';
    });
    return '<g class="p-ballon" transform="translate(' + n1(x) + ' ' + n1(y) + ')' + (o.tour ? ' rotate(' + n1(o.tour) + ')' : '') + '"><circle r="' + n1(r + r * .06) + '" fill="' + ENCRE + '"/><circle r="' + n1(r * .985) + '" fill="' + BLANC + '"/>' +
      '<path d="M' + P([-.62, .77, 0]) + 'A' + n1(r * .985) + ' ' + n1(r * .985) + ' 0 0 0 ' + P([.9, -.4, 0]) + 'A' + n1(r * 1.16) + ' ' + n1(r * 1.16) + ' 0 0 1 ' + P([-.62, .77, 0]) + 'Z" fill="' + GRIS + '"/>' +
      '<path d="' + lignes + '" stroke="' + ENCRE + '" stroke-width="' + n1(r * .05) + '" stroke-linecap="round"/><path d="' + taches + '" fill="' + ENCRE + '" stroke="' + ENCRE + '" stroke-width="' + n1(r * .03) + '" stroke-linejoin="round"/></g>';
  }

  /* ---------------- Décor ---------------- */
  function arrondi(l, r) { // polygone à coins ronds
    return l.map(function (p, i) {
      var a = l[(i + l.length - 1) % l.length], c = l[(i + 1) % l.length], e = plus(p, unite(moins(a, p)), r), f = plus(p, unite(moins(c, p)), r);
      return (i ? 'L' : 'M') + pt(e) + 'Q' + pt(p) + ' ' + pt(f);
    }).join('') + 'Z';
  }
  function panneau(coins, couleur, r) { return trace(arrondi(coins, r || 26), couleur || BLEU, ' class="p-panneau"'); }
  function ombre(x, y, l, h) { return '<path d="M' + pt([x - l / 2, y + 1]) + 'C' + pt([x - l * .36, y - h * .78]) + ' ' + pt([x + l * .3, y - h * .7]) + ' ' + pt([x + l / 2, y]) + 'C' + pt([x + l * .38, y + h * .8]) + ' ' + pt([x - l * .3, y + h * .84]) + ' ' + pt([x - l / 2, y + 1]) + 'Z" fill="var(--p-sol,' + ENCRE + ')"/>'; }
  // Bulle : contenu 'sourire', 'points', 'coeur', 'coche', 'lignes', ou un morceau de SVG centré en 0.
  function bulle(x, y, l, h, o) {
    o = o || {};
    var c = o.couleur || BLEU, q = o.queue || -1, k = Math.min(l, h) / 60, d = o.contenu || 'sourire', s = '';
    var t = { sourire: '<rect x="-18" y="-12" width="9" height="9" rx="1.5"/><rect x="8" y="-13" width="9" height="9" rx="1.5"/><path d="M-10 5L10 4C10 11 5 14 0 14C-5 14-9 11-10 5Z"/>', points: '<circle cx="-14" r="4.6"/><circle r="4.6"/><circle cx="14" r="4.6"/>',
      coeur: '<path d="M0 16C-22 1-18-14-9-14C-4-14-1-11 0-7C1-11 4-14 9-14C18-14 22 1 0 16Z"/>', coche: '<path d="M-14 1L-4 11L15-10" fill="none" stroke="' + BLANC + '" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
      lignes: '<rect x="-26" y="-13" width="52" height="6.5" rx="3.2"/><rect x="-26" y="-1" width="42" height="6.5" rx="3.2"/><rect x="-26" y="11" width="26" height="6.5" rx="3.2"/>' }[d];
    s += '<path d="' + arrondi([[-l / 2, -h / 2], [l / 2, -h / 2 - 1], [l / 2, h / 2], [-l / 2, h / 2]], 9) + '" fill="' + c + '"/><path d="M' + pt([q * l * .3 - 10, h / 2 - 3]) + 'L' + pt([q * l * .42, h / 2 + 19]) + 'L' + pt([q * l * .3 + 11, h / 2 - 3]) + 'Z" fill="' + c + '"/><g fill="' + BLANC + '" transform="scale(' + n1(k) + ')">' + (t || d) + '</g>';
    return '<g class="p-bulle" transform="translate(' + pt([x, y]) + ')' + (o.tour ? ' rotate(' + o.tour + ')' : '') + '">' + s + '</g>';
  }
  function eclat(x, y, t, c) { return '<path d="M0-10C1.5-3 3-1.5 10 0C3 1.5 1.5 3 0 10C-1.5 3-3 1.5-10 0C-3-1.5-1.5-3 0-10Z" transform="translate(' + pt([x, y]) + ') scale(' + (t || 1) + ')" fill="' + (c || CYAN) + '"/>'; }
  // Trajectoire du ballon : un point sur une courbe entre deux mains, t de 0 à 1.
  function vol(a, b, haut, t) { var m = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - haut * 2 + Math.abs(a[1] - b[1]) / 2]; return mele(mele(a, m, t), mele(m, b, t), t); }
  function pointille(a, b, haut, t0, t1, c) { var m = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - haut * 2 + Math.abs(a[1] - b[1]) / 2], p = vol(a, b, haut, t0), q = vol(a, b, haut, t1), k = mele(mele(a, m, t0), mele(m, b, t0), t1); return '<path d="M' + pt(p) + 'Q' + pt(k) + ' ' + pt(q) + '" fill="none" stroke="' + (c || CYAN) + '" stroke-width="5" stroke-linecap="round" stroke-dasharray=".1 15"/>'; }

  /* ---------------- Positions ---------------- */
  var POSES = {
    tient: { bassin: [0, -284], cou: [6, -412], bombe: -1, tete: 2, mainAv: [84, -340], mainAr: [96, -352], coudeAv: 1, coudeAr: 1, prise: ['paume', 'paume'], angAv: 2, angAr: -8, piedAv: [48, -26], piedAr: [-52, -26], genouAv: -1, genouAr: -1, angPiedAv: 0, angPiedAr: 4 },
    lance: { bassin: [-4, -282], cou: [24, -408], bombe: -4, tete: -16, mainAv: [150, -498], mainAr: [122, -520], coudeAv: 1, coudeAr: 1, prise: ['ouverte', 'ouverte'], angAv: -52, angAr: -62, piedAv: [84, -26], piedAr: [-104, -34], genouAv: -1, genouAr: -1, angPiedAv: 0, angPiedAr: 28 },
    attend: { bassin: [-2, -278], cou: [12, -405], bombe: -3, tete: -10, mainAv: [124, -470], mainAr: [70, -512], coudeAv: 1, coudeAr: 1, prise: ['ouverte', 'ouverte'], angAv: -66, angAr: -70, pouceAv: -1, pouceAr: 1, piedAv: [62, -26], piedAr: [-66, -26], genouAv: -1, genouAr: -1, angPiedAv: 0, angPiedAr: 6 },
    saute: { bassin: [4, -304], cou: [-10, -430], bombe: 6, tete: -20, mainAv: [84, -578], mainAr: [-40, -606], coudeAv: 1, coudeAr: 1, prise: ['ouverte', 'ouverte'], angAv: -100, angAr: -66, pouceAv: -1, pouceAr: 1, piedAv: [44, -30], piedAr: [-128, -92], genouAv: -1, genouAr: -1, angPiedAv: 6, angPiedAr: 62 },
    gagne: { bassin: [0, -318], cou: [-4, -446], bombe: 4, tete: -12, mainAv: [112, -560], mainAr: [-118, -556], coudeAv: 1, coudeAr: -1, prise: ['poing', 'poing'], angAv: -80, angAr: -100, pouceAr: -1, piedAv: [74, -96], piedAr: [-104, -120], genouAv: -1, genouAr: -1, angPiedAv: 30, angPiedAr: 66, bouche: 'ouverte', yeux: 'plisses' },
    court: { bassin: [-4, -290], cou: [34, -412], bombe: -5, tete: 6, mainAv: [-52, -330], mainAr: [120, -392], coudeAv: -1, coudeAr: 1, prise: ['poing', 'poing'], piedAv: [-128, -128], piedAr: [104, -56], genouAv: -1, genouAr: -1, angPiedAv: 70, angPiedAr: -18 },
    accroupi: { bassin: [0, -176], cou: [8, -304], bombe: -3, tete: 2, mainAv: [170, -318], mainAr: [-14, -190], coudeAv: 1, coudeAr: 1, prise: ['index', 'paume'], angAv: -12, angAr: 10, piedAv: [36, -24], piedAr: [-38, -24], genouAv: -1, genouAr: 1, angPiedAv: 0, angPiedAr: 0, ordre: ['jambeAr', 'jambeAv', 'buste', 'brasAr', 'tete', 'brasAv'] },
    montre: { bassin: [0, -286], cou: [6, -416], bombe: 1, tete: 2, mainAv: [186, -452], mainAr: [-54, -262], coudeAv: 1, coudeAr: 1, prise: ['index', 'poing'], piedAv: [50, -24], piedAr: [-48, -24], genouAv: -1, genouAr: -1, angPiedAv: 0, angPiedAr: 0 },
    assis: { bassin: [0, -128], cou: [-4, -256], bombe: 3, tete: 0, mainAv: [96, -160], mainAr: [-46, -124], coudeAv: 1, coudeAr: 1, prise: ['paume', 'paume'], piedAv: [126, -24], piedAr: [84, -24], genouAv: -1, genouAr: -1, angPiedAv: 0, angPiedAr: 0 },
    debout: { bassin: [0, -288], cou: [2, -418], bombe: 1, tete: 0, mainAv: [58, -262], mainAr: [-58, -262], coudeAv: 1, coudeAr: 1, prise: ['paume', 'paume'], piedAv: [38, -24], piedAr: [-42, -24], genouAv: -1, genouAr: -1, angPiedAv: 0, angPiedAr: 0 },
    // Un pied sur le ballon (posé en 92, -46), la loupe, le casque à la main, le mégaphone, le stylo
    pose: { bassin: [0, -286], cou: [2, -416], bombe: 1, tete: -4, mainAv: [176, -470], mainAr: [-54, -262], coudeAv: 1, coudeAr: 1, prise: ['index', 'poing'], piedAv: [92, -113], piedAr: [-34, -24], genouAv: -1, genouAr: -1, angPiedAv: -4, angPiedAr: 0 },
    cherche: { bassin: [-14, -274], cou: [34, -394], bombe: -3, tete: 6, mainAv: [168, -372], mainAr: [-52, -262], coudeAv: 1, coudeAr: 1, prise: ['poing', 'poing'], angAv: -50, piedAv: [74, -26], piedAr: [-90, -30], genouAv: -1, genouAr: -1, angPiedAv: 0, angPiedAr: 18 },
    ecoute: { bassin: [0, -176], cou: [-8, -304], bombe: 2, tete: 2, mainAv: [-26, -322], mainAr: [146, -316], coudeAv: -1, coudeAr: 1, prise: ['paume', 'ouverte'], angAv: -84, angAr: -18, piedAv: [122, -44], piedAr: [74, -30], genouAv: -1, genouAr: -1, angPiedAv: 10, angPiedAr: 6 },
    crie: { bassin: [2, -284], cou: [-10, -412], bombe: 3, tete: -12, mainAv: [118, -432], mainAr: [-54, -262], coudeAv: 1, coudeAr: 1, prise: ['poing', 'poing'], angAv: -84, piedAv: [66, -26], piedAr: [-62, -26], genouAv: -1, genouAr: -1, angPiedAv: 0, angPiedAr: 4, bouche: 'ouverte' },
    signe: { bassin: [-4, -284], cou: [14, -412], bombe: -1, tete: 8, mainAv: [150, -382], mainAr: [-54, -262], coudeAv: 1, coudeAr: 1, prise: ['poing', 'poing'], angAv: -26, piedAv: [58, -26], piedAr: [-56, -26], genouAv: -1, genouAr: -1, angPiedAv: 0, angPiedAr: 4 },
    signeBas: { bassin: [-4, -284], cou: [14, -412], bombe: -1, tete: 8, mainAv: [148, -336], mainAr: [-54, -262], coudeAv: 1, coudeAr: 1, prise: ['poing', 'poing'], angAv: 0, piedAv: [58, -26], piedAr: [-56, -26], genouAv: -1, genouAr: -1, angPiedAv: 0, angPiedAr: 4 },
    // On se tape dans la main, on tire, on soulève, on se repose
    tape: { bassin: [-2, -290], cou: [10, -418], bombe: -2, tete: -12, mainAv: [146, -528], mainAr: [-54, -262], coudeAv: 1, coudeAr: 1, prise: ['paume', 'poing'], angAv: -80, piedAv: [64, -26], piedAr: [-78, -34], genouAv: -1, genouAr: -1, angPiedAv: 0, angPiedAr: 26, bouche: 'ouverte', yeux: 'plisses' },
    tire: { bassin: [0, -286], cou: [-30, -410], bombe: 4, tete: 0, mainAv: [90, -404], mainAr: [-138, -470], coudeAv: 1, coudeAr: -1, prise: ['ouverte', 'ouverte'], angAr: 200, piedAv: [226, -168], piedAr: [-26, -24], genouAv: -1, genouAr: -1, angPiedAv: -34, angPiedAr: 0 },
    souleve: { bassin: [0, -290], cou: [-4, -418], bombe: 1, tete: -10, mainAv: [84, -556], mainAr: [-78, -556], coudeAv: 1, coudeAr: -1, prise: ['paume', 'paume'], angAv: -108, angAr: -72, piedAv: [46, -26], piedAr: [-46, -26], genouAv: -1, genouAr: -1, angPiedAv: 0, angPiedAr: 0, bouche: 'ouverte', yeux: 'plisses' },
    relax: { bassin: [0, -176], cou: [-46, -294], bombe: 5, tete: -4, mainAv: [-36, -360], mainAr: [-84, -352], coudeAv: 1, coudeAr: -1, prise: ['paume', 'paume'], piedAv: [186, -128], piedAr: [104, -24], genouAv: -1, genouAr: -1, angPiedAv: -20, angPiedAr: 0, yeux: 'plisses', ordre: ['brasAr', 'brasAv', 'jambeAr', 'jambeAv', 'buste', 'tete'] },
    // Debout, pour présenter : la main ouverte, la main au casque, le pouce levé
    parle: { bassin: [0, -286], cou: [4, -416], bombe: 1, tete: 0, mainAv: [122, -352], mainAr: [-54, -262], coudeAv: 1, coudeAr: 1, prise: ['ouverte', 'poing'], angAv: -34, piedAv: [48, -24], piedAr: [-46, -24], genouAv: -1, genouAr: -1, angPiedAv: 0, angPiedAr: 0 },
    telephone: { bassin: [0, -286], cou: [-2, -416], bombe: 2, tete: 2, mainAv: [-20, -434], mainAr: [140, -384], coudeAv: -1, coudeAr: 1, prise: ['paume', 'ouverte'], angAv: -84, angAr: -26, piedAv: [48, -24], piedAr: [-46, -24], genouAv: -1, genouAr: -1, angPiedAv: 0, angPiedAr: 0 },
    pouce: { bassin: [0, -286], cou: [2, -416], bombe: 1, tete: -4, mainAv: [116, -404], mainAr: [-54, -262], coudeAv: 1, coudeAr: 1, prise: ['pouce', 'poing'], angAv: -8, piedAv: [50, -24], piedAr: [-46, -24], genouAv: -1, genouAr: -1, angPiedAv: 0, angPiedAr: 0, yeux: 'plisses' },
    // Le saut pour poser le ballon : l'élan, puis le bras tendu
    elan: { bassin: [-6, -250], cou: [22, -370], bombe: -4, tete: -8, mainAv: [104, -300], mainAr: [-66, -300], coudeAv: 1, coudeAr: 1, prise: ['paume', 'ouverte'], angAv: -40, piedAv: [58, -26], piedAr: [-68, -28], genouAv: -1, genouAr: -1, angPiedAv: 0, angPiedAr: 12 },
    depose: { bassin: [4, -304], cou: [10, -432], bombe: 2, tete: -12, mainAv: [154, -424], mainAr: [-92, -512], coudeAv: 1, coudeAr: -1, prise: ['paume', 'ouverte'], angAv: -24, angAr: -128, piedAv: [48, -34], piedAr: [-126, -100], genouAv: -1, genouAr: -1, angPiedAv: 12, angPiedAr: 62 }
  };

  // La foulée : quatre temps qui s'enchaînent (appui, passage, autre appui, autre passage). phase : 1 = un cycle complet.
  var FOULEE = [
    POSES.court,
    { bassin: [-2, -300], cou: [34, -422], bombe: -5, tete: 4, mainAv: [40, -300], mainAr: [22, -300], coudeAv: 1, coudeAr: 1, prise: ['poing', 'poing'], piedAv: [-34, -118], piedAr: [4, -26], genouAv: -1, genouAr: -1, angPiedAv: 48, angPiedAr: 0 },
    { bassin: [-4, -290], cou: [34, -412], bombe: -5, tete: 6, mainAv: [122, -390], mainAr: [-62, -330], coudeAv: 1, coudeAr: 1, prise: ['poing', 'poing'], piedAv: [112, -56], piedAr: [-130, -128], genouAv: -1, genouAr: -1, angPiedAv: -18, angPiedAr: 70 },
    { bassin: [-2, -300], cou: [34, -422], bombe: -5, tete: 4, mainAv: [56, -306], mainAr: [30, -312], coudeAv: 1, coudeAr: 1, prise: ['poing', 'poing'], piedAv: [12, -26], piedAr: [-34, -118], genouAv: -1, genouAr: -1, angPiedAv: 0, angPiedAr: 48 }
  ];
  function foulee(phase) { var f = ((phase % 1) + 1) % 1 * 4, i = Math.floor(f), t = f - i; return entre(FOULEE[i], FOULEE[(i + 1) % 4], t * t * (3 - 2 * t) * .5 + t * .5); }

  /* ---------------- Scènes ---------------- */
  /* La passe : un personnage lance le ballon, l'autre l'attrape. La course du ballon est une jauge :
   * part (0 à 1) dit où il en est, et chaque pas de l'objectif (pas) est un point sur sa route.
   * largeur : place entre les deux, en unités ; lance et gagne (0 à 1) : les gestes, pour l'animation. */
  function lisse(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
  function passe(o) {
    var v = o.part || 0, l = lisse(o.lance == null ? (v > 0 ? 1 : 0) : o.lance), g = lisse(o.gagne || 0), L = o.largeur || 1180, X = 176, Y = L - 190, om = o.ombre || CYAN, pan = o.panneau || BLEU;
    var a = [X + 132, -524], b = [Y - 28, -656], haut = 34 + (L - 1180) * .02;
    var A = g ? entre(POSES.lance, POSES.gagne, g) : entre(POSES.tient, POSES.lance, l), B = entre(POSES.attend, POSES.saute, lisse((v - .3) / .62));
    var place = v > 0 ? vol(a, b, haut, Math.min(1, v)) : mele([X + 134, -354], a, l), points = '';
    if (l > .5) for (var n = Math.max(2, Math.min(o.pas || 12, 24)), i = 1; i < n; i++) {
      var t = i / n, q = vol(a, b, haut, t);
      if (Math.abs(q[0] - place[0]) > 62 && q[0] > a[0] + 34 && q[0] < b[0] - 40) points += '<circle cx="' + n1(q[0]) + '" cy="' + n1(q[1]) + '" r="' + (t < v ? 11 : 9) + '" fill="' + (t < v ? CYAN : GRIS) + '"/>';
    }
    var balle = ballon(place[0], place[1], 46, { a: .7, b: .3, tour: o.tour || 0 }), pris = v > .94;
    return panneau([[-10, -436], [372, -452], [386, -64], [4, -56]], pan) + panneau([[L - 350, -404], [L - 14, -424], [L - 42, -60], [L - 376, -70]], pan) + ombre(X, 6, 350, 26) + ombre(Y + 4, 6, 300, 24) +
      bulle(52, -590 - 112 * g, 92, 70, { queue: 1, couleur: pan, contenu: g > .5 ? 'coeur' : 'sourire' }) + points + personnage(A, { x: X, ombre: om, couleurPan: pan }) + (pris ? balle : '') + personnage(B, { x: Y, miroir: true, ombre: om, couleurPan: pan, cheveux: 'chignon' }) + (pris ? '' : balle) +
      (g ? eclat(Y - 118, -716, 2.2 * g) + eclat(Y + 96, -690, 3 * g, BLEU) + eclat(Y + 44, -742, 1.8 * g) + eclat(X + 6, -664 - 40 * g, 1.8 * g) : '');
  }
  // La même, jouée une fois dans un <svg> puis immobile. o : { part, pas, depuis, calme }. Rend une fonction qui l'arrête.
  function jouerPasse(svg, o) {
    var part = Math.max(0, Math.min(1, o.part || 0)), depuis = o.depuis || 0, image = 0, debut = 0, dernier = null;
    function dessine(e) {
      var r = svg.getBoundingClientRect(), L = Math.round(Math.max(1120, Math.min(1760, 790 * (r.width || 1180) / (r.height || 790))));
      e.largeur = L; e.pas = o.pas; e.ombre = o.ombre; e.panneau = o.panneau; dernier = e;
      svg.setAttribute('viewBox', '-30 -752 ' + (L + 20) + ' 790'); svg.innerHTML = passe(e);
    }
    var fin = { part: part, gagne: part >= 1 ? 1 : 0, tour: part * 300 }, duree = 520 + 760 * Math.sqrt(Math.abs(part - depuis));
    if (o.calme || part <= 0 || part === depuis) dessine(fin);
    else image = requestAnimationFrame(function pas(t) {
      debut = debut || t;
      var x = t - debut, l = depuis > 0 ? 1 : Math.min(1, x / 360), k = Math.max(0, Math.min(1, (x - (depuis > 0 ? 0 : 260)) / duree)), v = depuis + (part - depuis) * (1 - Math.pow(1 - k, 2.4)), g = part >= 1 ? Math.max(0, Math.min(1, (x - 260 - duree) / 380)) : 0;
      dessine({ part: v, lance: l, gagne: g, tour: v * 300 });
      if (k < 1 || (part >= 1 && g < 1)) image = requestAnimationFrame(pas); else image = 0;
    });
    var taille = typeof ResizeObserver === 'function' ? new ResizeObserver(function () { if (!image && dernier) dessine(dernier); }) : null;
    if (taille) taille.observe(svg);
    return function () { cancelAnimationFrame(image); if (taille) taille.disconnect(); };
  }

  racine.bsPersonnages = { personnage: personnage, entre: entre, foulee: foulee, ballon: ballon, tete: tete, panneau: panneau, ombre: ombre, bulle: bulle, eclat: eclat, vol: vol, pointille: pointille, passe: passe, jouerPasse: jouerPasse, POSES: POSES, _: { groupe: groupe, trace: trace, trait: trait, pt: pt, n1: n1, MAINS: MAINS, pied: pied, ENCRE: ENCRE, BLEU: BLEU, CYAN: CYAN, BLANC: BLANC, GRIS: GRIS } };
  if (typeof module !== 'undefined' && module.exports) module.exports = racine.bsPersonnages;
})(typeof window !== 'undefined' ? window : globalThis);
