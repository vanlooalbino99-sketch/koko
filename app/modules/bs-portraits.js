/* Blackstart CRM : un même personnage, un geste par rubrique.
 *
 * Devant le titre de chaque page, la personne au casque fait le geste de la rubrique : elle regarde à la loupe les
 * nouveaux leads, signe un devis, crie dans le mégaphone des campagnes… Coupée à la taille par son panneau bleu, elle
 * reste lisible à 80 pixels de haut. Le geste se joue une fois à l'ouverture de la page, puis tout reste immobile ; il
 * se rejoue quand on passe la souris dessus. Aucun mot, aucune image : du tracé, net à toutes les tailles.
 *
 * window.bsPortraits : { a(rubrique), dessine(rubrique, t), svg(rubrique, options), pose(rubrique), brancher(noyau, calme) }
 * - t en secondes depuis l'arrivée ; sans t : le dessin posé.
 * - pose() rend toujours le dessin posé, à placer devant le titre (bsCoquille.pageIcone) : une page qui se redessine garde le
 *   même texte, et c'est brancher() qui joue le geste à l'ouverture, sur le dessin présent dans la page à cet instant.
 */
(function (racine) {
  'use strict';
  if (racine.bsPortraits || !racine.bsScenes) return;
  var P = racine.bsPersonnages, S = racine.bsScenes, O = P._, A = S._, B = S.objets, POSES = P.POSES;
  var ENCRE = O.ENCRE, BLEU = O.BLEU, CYAN = O.CYAN, BLANC = O.BLANC, GRIS = O.GRIS, PALE = A.PALE;
  var trace = O.trace, trait = O.trait, n1 = O.n1, pt = O.pt, piece = B.piece, carre = B.carre, coche = B.coche, en = A.en, pousse = A.pousse, disque = A.disque, barre = A.barre, doux = A.doux, ressort = A.ressort;
  var VUE = [-184, -640, 432, 352], DUREE = 2.5, REPRISE = 1.16, HAUT = ['brasAr', 'buste', 'tete', 'objet', 'brasAv'];

  /* ---------------- Objets ---------------- */
  function calendrier(k) {
    var s = piece(carre(-76, -66, 152, 138, 18), BLANC, { ombre: CYAN, decale: -8 }) + trace(carre(-70, -60, 140, 34, 13), BLEU) + trait('M-36-80V-52M36-80V-52', 10), i;
    for (i = 0; i < 12; i++) s += trace(carre(-60 + i % 4 * 32, -14 + Math.floor(i / 4) * 27, 23, 18, 5), i === 6 ? BLEU : GRIS);
    return s + pousse(k, 15, 21, disque(0, 0, 25, ENCRE) + disque(0, 0, 20, CYAN) + coche(-2, 1, 1, ENCRE, 6));
  }
  function feuille(l, h, dessin, o) { return piece(carre(-l / 2, -h / 2, l, h, 14), BLANC, o || { ombre: CYAN, decale: -8 }) + dessin; }
  function lignes(x, y, l) { return l.map(function (v, i) { return barre(x, y + i * 19, v, 9, i ? GRIS : ENCRE); }).join(''); }
  function coeur(k, c) { return '<path d="M0 30C-46 0-40-34-18-34C-8-34-2-27 0-18C2-27 8-34 18-34C40-34 46 0 0 30Z" transform="scale(' + n1(k * 100) / 100 + ')" fill="' + (c || CYAN) + '" stroke="' + ENCRE + '" stroke-width="' + n1(6 / k) + '" stroke-linejoin="round"/>'; }
  function carteBancaire() { return piece(carre(-74, -47, 148, 94, 15), CYAN, { ombre: BLANC, decale: -7 }) + trace('M-71-22H71V0H-71Z', ENCRE) + trace(carre(-56, 13, 40, 20, 5), BLANC) + disque(34, 23, 12, BLANC) + disque(48, 23, 12, BLEU); }
  function engrenage(r, n) {
    var d = [], i, a, q = Math.PI / n;
    for (i = 0; i < n; i++) { a = i * 2 * q; [[-.62, .8], [-.4, 1.06], [.4, 1.06], [.62, .8]].forEach(function (z) { d.push([Math.cos(a + z[0] * q) * r * z[1], Math.sin(a + z[0] * q) * r * z[1]]); }); }
    return trace(A.ferme(d), CYAN, ' stroke="' + ENCRE + '" stroke-width="6" stroke-linejoin="round"') + disque(0, 0, n1(r * .42), ENCRE) + disque(0, 0, n1(r * .3), BLANC);
  }
  function eclair(k) { return en(0, 0, 0, trace('M10-52L-34 8H-6L-14 52L34-12H4Z', CYAN, ' stroke="' + ENCRE + '" stroke-width="7" stroke-linejoin="round"') + trace('M10-52L4-12H34L8 22L14-6L-20-4Z', BLANC, ' opacity=".55"'), k || 1); }
  function clef() { return trait('M0 0V96M0 62H26M0 88H34', 27) + disque(0, -30, 41, ENCRE) + disque(0, -30, 33, CYAN) + disque(0, -30, 18, ENCRE) + disque(0, -30, 11, BLEU) + trait('M0 8V94M4 62H24M4 88H32', 13, CYAN) + trait('M-25-38A27 27 0 0 1-9-55', 5, BLANC); }
  function cleMolette() {
    var d = 'M-15 100V-6C-40-16-48-44-36-68L-14-46L12-52L18-78L-4-98C26-104 52-78 48-48C46-28 34-12 17-6V100C17 120-15 120-15 100Z';
    return trace(d, BLEU, ' transform="translate(-8 5)"') + trace(d, BLANC, ' stroke="' + ENCRE + '" stroke-width="7" stroke-linejoin="round"') + trace('M-11 100V-2L1-2V112C-7 112-11 107-11 100Z', CYAN) + disque(1, 96, 6, ENCRE);
  }
  function aimant() { return trait('M52-34H0A34 34 0 0 0 0 34H52', 40) + trait('M50-34H0A34 34 0 0 0 0 34H50', 27, BLEU) + trait('M4-40A40 40 0 0 0-34-14', 6, CYAN) + trace('M36-48H63Q66-48 66-45V-23Q66-20 63-20H36Z', BLANC) + trace('M36 20H63Q66 20 66 23V45Q66 48 63 48H36Z', BLANC) + trait('M36-50V-18M36 18V50', 5); }
  function jumelles() {
    function tube(y, c) { return trace('M-34 ' + (y - 13) + 'H8L36 ' + (y - 22) + 'H52Q58 ' + (y - 22) + ' 58 ' + (y - 16) + 'V' + (y + 16) + 'Q58 ' + (y + 22) + ' 52 ' + (y + 22) + 'H36L8 ' + (y + 13) + 'H-34Q-40 ' + (y + 13) + '-40 ' + (y + 7) + 'V' + (y - 7) + 'Q-40 ' + (y - 13) + '-34 ' + (y - 13) + 'Z', c, ' stroke="' + ENCRE + '" stroke-width="6" stroke-linejoin="round"'); }
    return en(8, -13, 0, tube(0, CYAN)) + tube(8, BLANC) + trace('M40-11H52V27H40Z', BLEU) + '<ellipse cx="57" cy="8" rx="7" ry="20" fill="' + CYAN + '" stroke="' + ENCRE + '" stroke-width="5"/>' + trait('M-24-2V18', 5, CYAN);
  }
  function camera() { return piece(carre(-62, -40, 124, 88, 17), BLANC, { ombre: CYAN, decale: -8 }) + trace('M-30-42L-21-60H21L30-42Z', ENCRE, ' stroke="' + ENCRE + '" stroke-width="6" stroke-linejoin="round"') + trace('M-59-14H59V6H-59Z', BLEU) + disque(0, 4, 33, ENCRE) + disque(0, 4, 26, CYAN) + disque(0, 4, 15, ENCRE) + disque(-5, -2, 5, BLANC) + disque(45, -25, 6, BLEU); }
  function micro() { return trait('M0 26L8 92', 25) + trait('M0 30L7 88', 13, BLEU) + '<rect x="-27" y="-40" width="54" height="72" rx="27" fill="' + ENCRE + '"/><rect x="-20" y="-33" width="40" height="58" rx="20" fill="' + CYAN + '"/>' + trait('M-18-12H18M-19 2H19', 4.5) + trait('M-10-22C-7-27-3-29 2-29', 5, BLANC); }
  function plan(k) { // une carte dépliée, et son repère
    return trace('M-84-34L-28-52L28-34L84-52V44L28 62L-28 44L-84 62Z', CYAN, ' transform="translate(-8 6)"') + trace('M-84-34L-28-52L28-34L84-52V44L28 62L-28 44L-84 62Z', BLANC, ' stroke="' + ENCRE + '" stroke-width="6" stroke-linejoin="round"') + trace('M-26-49L26-32V58L-26 41Z', PALE) + trait('M-28-50V43M28-34V60', 4.5) +
      '<path d="M-68 34C-50 6-22 30-4 12S30-6 48 2" fill="none" stroke="' + BLEU + '" stroke-width="7" stroke-linecap="round" stroke-dasharray=".1 15"/>' + B.epingle(54, 4, k, BLEU);
  }
  function cible(r) { return disque(0, 0, r + 6, ENCRE) + disque(0, 0, r, BLANC) + disque(0, 0, n1(r * .74), BLEU) + disque(0, 0, n1(r * .48), BLANC) + disque(0, 0, n1(r * .24), CYAN); }
  function fleche(x, y, k) { return trait('M' + pt([x, y]) + 'L' + pt([x + 92 * k, y - 58 * k]), 15) + trait('M' + pt([x + 6, y - 4]) + 'L' + pt([x + 88 * k, y - 55 * k]), 6, CYAN) + trace('M0 0L2-30L38-48L34-22L66-20L32 0Z', BLANC, ' transform="translate(' + pt([x + 62 * k, y - 40 * k]) + ')" stroke="' + ENCRE + '" stroke-width="6" stroke-linejoin="round"'); }
  function toque() { return trace('M-34 4V34C-20 48 20 48 34 34V4Z', BLEU, ' stroke="' + ENCRE + '" stroke-width="6" stroke-linejoin="round"') + trace('M0-34L74-4L0 26L-74-4Z', BLANC, ' stroke="' + ENCRE + '" stroke-width="6" stroke-linejoin="round"') + trace('M-66-4L0-31L18-24L-44 4Z', CYAN) + trait('M0-4L52 14V44', 5) + disque(52, 50, 9, CYAN); }
  function mobile() { return piece(carre(-25, -46, 50, 92, 13), ENCRE, { ombre: CYAN, decale: -5, bas: 3 }) + trace(carre(-19, -38, 38, 76, 7), BLANC) + barre(-12, -26, 19, 9, BLEU) + barre(-5, -11, 18, 9, CYAN) + barre(-12, 4, 24, 9, BLEU) + barre(-1, 19, 14, 9, CYAN); }
  function combine() { return trace('M-24-22C-28-12-20 6-6 18C8 30 22 32 28 22L18 8L8 13C0 9-9 1-13-8L-6-17L-15-32C-18-31-22-27-24-22Z', BLANC); }
  function soleil(k) { var r = '', i, a; for (i = 0; i < 9; i++) { a = i * Math.PI * 2 / 9; r += 'M' + pt([Math.cos(a) * 60, Math.sin(a) * 60]) + 'L' + pt([Math.cos(a) * (60 + 17 * k), Math.sin(a) * (60 + 17 * k)]); } return trait(r, 9, CYAN) + disque(0, 0, 46, ENCRE) + disque(0, 0, 39, CYAN) + trait('M-22-8A25 25 0 0 1-6-24', 6, BLANC); }
  function bulle(x, y, k, dessin, l, h, c) { return pousse(k, x, y, P.bulle(0, 0, l || 104, h || 76, { queue: -1, contenu: dessin, couleur: c || CYAN })); }

  /* ---------------- Les rubriques ----------------
   * p : la position ; bouge(q, z) : le petit mouvement, z = amplitude (1, puis 0 quand la personne se pose) et o = onde ;
   * fond : derrière la personne ; tenu : dans sa main, sous les doigts ; devant : par-dessus. Chacun reçoit m (la main), k (l'objet
   * apparaît, de 0 à 1) et t. */
  function pose(o) { var q = { bassin: [0, -276], cou: [2, -408], bombe: 1, tete: 0, mainAv: [58, -254], mainAr: [-58, -254], coudeAv: 1, coudeAr: 1, prise: ['paume', 'poing'], ordre: HAUT }; for (var k in o) q[k] = o[k]; return q; }
  var REPOS = pose({});
  var RUBRIQUES = {
    // Bonjour : la main levée, et le jour qui se lève
    today: { p: pose({ mainAv: [146, -512], prise: ['ouverte', 'poing'], angAv: -80, tete: -4, yeux: 'plisses', bouche: 'ouverte' }), bouge: function (q, o) { q.angAv += o(.5, 18); q.mainAv[0] += o(.5, 9); },
      fond: function (m, k) { return en(-108, -532 + 120 * (1 - k), 0, soleil(k), .92); } },
    // Un micro et une voix : les simulations d'appel
    entrainement: { p: pose({ mainAv: [92, -404], prise: ['poing', 'poing'], angAv: -96, bouche: 'ouverte', tete: -2 }), bouge: function (q, o) { q.tete += o(.7, 3); },
      tenu: function (m) { return en(m[0] - 4, m[1] - 62, 0, micro()); },
      devant: function (m, k, t) { var s = '', h = [26, 54, 84, 50, 70, 30]; h.forEach(function (v, i) { var z = k * (v + A.onde(t, .42 + i * .05, 16 * (1 - doux(t, 1.6, .7)), i * .23)); s += trait('M' + pt([134 + i * 15, -492 - z / 2]) + 'V' + n1(-492 + z / 2), 9, i % 2 ? CYAN : BLANC); }); return s; } },
    agenda: { p: pose({ mainAv: [84, -318], mainAr: [146, -330], prise: ['paume', 'paume'], angAv: 4, angAr: -6, tete: 6 }), bouge: function (q, o) { q.tete += o(1.1, 3); },
      tenu: function (m, k) { return pousse(k, 142, -410, calendrier(doux(k, .7, .3))); } },
    // Une fiche de contact à la main
    prospects: { p: pose({ mainAv: [92, -352], prise: ['paume', 'poing'], angAv: -20, tete: -2 }), bouge: function (q, o) { q.mainAv[1] += o(1.2, 5); },
      tenu: function (m, k) { return pousse(k, m[0] + 34, m[1] - 86, en(0, 0, 5, fiche())); } },
    // L'œil derrière la loupe
    leads: { p: pose({ cou: [14, -404], bombe: -2, mainAv: [108, -340], prise: ['poing', 'poing'], angAv: -70, tete: 4 }), bouge: function (q, o) { q.mainAv[0] += o(1, 10); q.cou[0] += o(1, 4); },
      devant: function (m, k, t) { var x = m[0] + 18, y = m[1] - 126; return pousse(k, m[0], m[1], en(-m[0], -m[1], 0, B.loupe(x, y, 64, 6, oeil(t)))) + B.main(m[0], m[1], -70); } },
    // Une affaire avance d'une colonne
    pipeline: { p: pose({ mainAv: [118, -392], prise: ['index', 'poing'], angAv: -34, tete: 0 }), bouge: function (q, o) { q.mainAv[1] += o(1, 4); },
      devant: function (m, k, t) {
        var v = isFinite(t) ? doux(t, .9, .7) : 1;
        function c(x, y, l) { return trace(carre(x, y, 36, 24, 6), l[0]) + barre(x + 6, y + 9, 20, 6, l[1]); }
        return pousse(k, 150, -330, en(-150, 330, 0, piece(carre(70, -574, 160, 172, 17), BLANC, { ombre: ENCRE, decale: -7 }) + [0, 1, 2].map(function (i) { return trace(carre(80 + i * 48, -562, 44, 148, 8), PALE) + barre(86 + i * 48, -554, 26, 8, [ENCRE, BLEU, CYAN][i]); }).join('') + c(84, -536, [BLANC, GRIS]) + c(84, -505, [BLANC, GRIS]) + c(180, -536, [CYAN, BLANC]) + c(180, -505, [CYAN, BLANC]) + c(132, -536, [BLEU, BLANC]))) +
          (k > .6 ? trace(carre(84 + 46 * v, -472 - 34 * v, 42, 30, 8), BLEU, ' stroke="' + ENCRE + '" stroke-width="5"') + barre(92 + 46 * v, -461 - 34 * v, 24, 7, BLANC) : '') + B.main(m[0], m[1], -34, 'index'); } },
    // Une liste que l'on coche
    tasks: { p: pose({ mainAv: [104, -338], prise: ['paume', 'poing'], angAv: -16, tete: 4 }), bouge: function (q, o) { q.mainAv[1] += o(1.1, 4); },
      tenu: function (m, k, t) { return pousse(k, m[0] + 34, m[1] - 88, en(0, 0, 4, piece(carre(-64, -78, 128, 162, 16), BLANC, { ombre: CYAN, decale: -8 }) + trace(carre(-28, -95, 56, 28, 10), ENCRE) + disque(0, -84, 5, CYAN) + [0, 1, 2].map(function (i) { return trace(carre(-49, -52 + i * 43, 30, 30, 8), BLEU) + coche(-36, -37 + i * 43, isFinite(t) ? doux(t, .8 + i * .35, .25) : 1, BLANC, 6.5) + barre(-8, -42 + i * 43, 54 - i * 8, 11, i ? GRIS : ENCRE); }).join(''))); },
      devant: function (m, k, t) { return pousse(isFinite(t) ? ressort(t, 1.7, .5) : 1, 222, -512, P.eclat(0, 0, 2.3) + P.eclat(-14, -40, 1.4)); } },
    // En ligne, la main au casque
    telephone: { p: pose({ cou: [-2, -408], bombe: 2, mainAv: [-18, -428], mainAr: [138, -360], coudeAv: -1, prise: ['paume', 'ouverte'], angAv: -84, angAr: -24, bouche: 'ouverte' }), bouge: function (q, o) { q.tete += o(.9, 4); q.mainAr[1] += o(.9, 8); },
      devant: function (m, k, t) { return bulle(150, -520, k, en(0, 0, A.onde(t, .22, 9 * (1 - doux(t, 1.5, .5))), combine(), .8), 116, 92); } },
    // Un avion de papier
    mail: { p: pose({ cou: [10, -404], bombe: -2, mainAv: [128, -456], prise: ['ouverte', 'poing'], angAv: -30, tete: -8 }), bouge: function (q, o) { q.mainAv[1] += o(1, 5); },
      devant: function (m, k, t) { var v = isFinite(t) ? doux(t, .7, .8) : 1, q = P.vol([m[0] - 40, m[1] + 10], [186, -566], 6, v); return (v > .1 ? P.pointille([m[0] - 30, m[1] - 6], [160, -552], 2, 0, v * .82) : '') + (k ? B.avion(q[0], q[1], -18 + A.onde(t, 1.2, 5 * (1 - doux(t, 1.7, .6))), 1.06) : ''); } },
    // Un devis, un stylo
    devis: { p: pose({ mainAv: [170, -386], prise: ['poing', 'poing'], angAv: -118, tete: 6 }), bouge: function (q, o) { q.mainAv[0] += o(.45, 9); q.mainAv[1] += o(.9, 3); },
      tenu: function (m, k, t) { return pousse(k, 132, -446, en(0, 0, 4, feuille(136, 164, lignes(-50, -62, [58, 98, 84]) + trace(carre(-50, 0, 98, 6, 3), PALE) + '<path d="M-48 48C-40 22-32 24-33 46C-34 60-24 34-17 38C-10 42-16 54-5 47C4 41 8 44 16 43" pathLength="1" stroke-dasharray="1" stroke-dashoffset="' + n1((isFinite(t) ? 1 - doux(t, .8, 1.2) : 0) * 100) / 100 + '" fill="none" stroke="' + BLEU + '" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>'))); },
      devant: function (m) { return B.stylo([m[0] - 25, m[1] - 10], [m[0] + 4, m[1] - 42], 124) + B.main(m[0], m[1], -118); } },
    // Un cœur pour les clients
    clients: { p: pose({ mainAv: [98, -364], prise: ['paume', 'poing'], angAv: -28, yeux: 'plisses' }), bouge: function (q, o) { q.mainAv[1] += o(.8, 5); },
      tenu: function (m, k, t) { return en(m[0] + 20, m[1] - 62, 8, coeur(1.62 * k * (1 + A.onde(t, .55, .06 * (1 - doux(t, 1.6, .6)))) || .01)); } , devant: function (m, k) { return P.eclat(200, -510, 2.2 * k, BLANC) + P.eclat(52, -548, 1.8 * k); } },
    // Une carte, et une pièce qui tourne
    payments: { p: pose({ mainAv: [102, -372], prise: ['paume', 'poing'], angAv: -36, tete: -2 }), bouge: function (q, o) { q.mainAv[1] += o(.9, 5); },
      tenu: function (m, k) { return pousse(k, m[0] + 26, m[1] - 60, en(0, 0, -9, carteBancaire())); },
      devant: function (m, k, t) { var e = isFinite(t) ? 1 - doux(t, 1, 1.2) : 0; return pousse(k, -106, -524 - Math.sin(e * Math.PI) * 60, B.piecette(0, 0, 38, e * Math.PI * 4)); } },
    // Le mégaphone
    campagnes: { p: pose({ cou: [-8, -406], bombe: 3, mainAv: [96, -424], prise: ['poing', 'poing'], angAv: -84, tete: -8, bouche: 'ouverte' }), bouge: function (q, o) { q.mainAv[1] += o(.4, 6); q.tete += o(.4, 2); },
      devant: function (m, k, t) { return pousse(k, m[0], m[1], en(-m[0], -m[1], 0, en(m[0] - 48, m[1] - 24, -14, B.megaphone(0, 0, 0, CYAN), .86))) + B.main(m[0], m[1], -84); } },
    // Deux modèles l'un sur l'autre
    modeles: { p: pose({ mainAv: [94, -322], mainAr: [146, -336], prise: ['paume', 'paume'], angAv: 0, angAr: -8, tete: 4 }), bouge: function (q, o) { q.mainAv[1] += o(1, 4); q.mainAr[1] += o(1, 4); },
      tenu: function (m, k) { return pousse(k, 142, -412, en(-18 * k, -20 * k, -10, feuille(116, 142, '', { ombre: BLANC, decale: 0 }) + trace(carre(-58, -71, 116, 142, 14), CYAN, ' stroke="' + ENCRE + '" stroke-width="6"')) + en(6, 4, 5, feuille(120, 146, trace(carre(-44, -57, 88, 42, 9), BLEU) + lignes(-44, 2, [60, 88, 74])))); } },
    // La photo
    contenu: { p: pose({ mainAv: [104, -372], mainAr: [146, -368], prise: ['paume', 'paume'], angAv: -10, angAr: -20, tete: -2, yeux: 'plisses' }), bouge: function (q, o) { q.mainAv[1] += o(1, 3); q.mainAr[1] += o(1, 3); },
      tenu: function (m, k) { return pousse(k, 138, m[1] - 58, en(0, 0, -5, camera(), 1.08)); },
      devant: function (m, k, t) { var f = isFinite(t) ? Math.sin(Math.min(1, Math.max(0, (t - 1.1) / .4)) * Math.PI) : 0; return P.eclat(206, -522, (2.8 + 3.4 * f) * k, BLANC) + P.eclat(172, -560, 1.7 * k); } },
    // Un aimant qui attire les contacts
    sources: { p: pose({ mainAv: [84, -396], prise: ['poing', 'poing'], angAv: -20, tete: 0 }), bouge: function (q, o) { q.mainAv[0] += o(.5, 5); },
      devant: function (m, k, t) {
        var s = [[204, -520, 0], [196, -398, .25], [208, -456, .5], [170, -560, .7]].map(function (c, i) { var v = isFinite(t) ? 1 - doux(t, .8 + c[2], .7) : 0; return disque(n1(c[0] + 90 * v), n1(c[1] + (c[1] + 456) * v * .6), 15, ENCRE) + disque(n1(c[0] + 90 * v), n1(c[1] + (c[1] + 456) * v * .6), 10, i % 2 ? BLANC : CYAN); }).join('');
        return pousse(k, m[0], m[1], en(16, -48, -12, aimant(), .98)) + B.main(m[0], m[1], -20) + s; } },
    // Le robot, poing contre poing
    assistants: { p: pose({ mainAv: [96, -400], prise: ['poing', 'poing'], angAv: -4, yeux: 'plisses' }), bouge: function (q, o) { q.mainAv[0] += o(.7, 7); },
      devant: function (m, k, t) { return pousse(k, 168, -262, en(0, A.onde(t, 1.1, 6 * (1 - doux(t, 1.6, .6))), 0, B.robot(0, 0, { mainG: [-62, -196], mainD: [76, -112], tete: CYAN }), .74)) + P.eclat(112, -462, 2.2 * k, BLANC); } },
    // Un engrenage qui tourne sur le doigt
    automatisations: { p: pose({ mainAv: [120, -432], prise: ['index', 'poing'], angAv: -84, tete: -6 }), bouge: function (q, o) { q.mainAv[0] += o(.9, 5); },
      devant: function (m, k, t) { return pousse(k, m[0] + 8, m[1] - 104, en(0, 0, isFinite(t) ? doux(t, .5, 1.9) * 240 : 240, engrenage(56, 9))) + pousse(k, -112, -520, eclair(.94)); } },
    // Un message arrive sur le téléphone
    messages: { p: pose({ mainAv: [92, -372], prise: ['poing', 'poing'], angAv: -64, tete: 6 }), bouge: function (q, o) { q.mainAv[1] += o(1, 4); },
      tenu: function (m, k) { return pousse(k, m[0] + 12, m[1] - 40, en(0, 0, 10, mobile())); },
      devant: function (m, k, t) { return bulle(184, -520, isFinite(t) ? ressort(t, .8, .6) : 1, 'points', 108, 78) + bulle(-104, -540, isFinite(t) ? ressort(t, 1.1, .6) : 1, 'coeur', 96, 74, ENCRE); } },
    // À trois
    groupes: { p: pose({ tete: -2, yeux: 'plisses' }), bouge: function (q, o) { q.tete += o(1.1, 3); },
      fond: function (m, k) { var p = pose({ mainAv: [46, -214], mainAr: [-44, -214] }); return en(-88, 44 + 160 * (1 - k), 0, qui(p, { cheveux: 'chignon' }), .94) + en(134, 44 + 160 * (1 - k), 0, qui(p, { cheveux: 'court', miroir: true }), .94); } },
    // L'appel en vidéo : on se fait signe
    visio: { p: pose({ mainAv: [116, -474], prise: ['ouverte', 'poing'], angAv: -84, yeux: 'plisses', bouche: 'ouverte' }), bouge: function (q, o) { q.angAv += o(.5, 18); q.mainAv[0] += o(.5, 7); },
      fond: function (m, k) { return pousse(k, -112, -540, piece(carre(-56, -50, 112, 100, 18), CYAN, { ombre: ENCRE, decale: -6 }) + '<svg x="-53" y="-47" width="106" height="94" viewBox="-53 -47 106 94">' + en(-4, 60, 0, trace('M-66 40C-62-2-34-8-14-10L18-10C40-8 62 0 68 40Z', BLANC, ' stroke="' + ENCRE + '" stroke-width="5"') + P.tete({ cheveux: 'carre', ombre: BLEU, yeux: 'plisses' }), .82) + '</svg>'); },
      devant: function (m, k) { return pousse(k, 34, -324, trace(carre(-86, -26, 172, 52, 26), ENCRE) + disque(-50, 0, 16, BLANC) + disque(0, 0, 16, CYAN) + disque(50, 0, 16, BLEU)); } },
    // Le ballon tourne sur le doigt
    dashboard: { p: pose({ mainAv: [118, -440], prise: ['index', 'poing'], angAv: -84, tete: -8 }), bouge: function (q, o) { q.mainAv[0] += o(.9, 5); },
      devant: function (m, k, t) { return pousse(k, m[0] + 8, m[1] - 98, P.ballon(0, 0, 50, { a: .7, b: .3, tour: isFinite(t) ? doux(t, .5, 1.9) * 360 : 0 })); } },
    // Des barres qui montent
    reports: { p: pose({ mainAv: [92, -448], prise: ['index', 'poing'], angAv: -24, tete: 0 }), bouge: function (q, o) { q.mainAv[1] += o(1, 6); },
      devant: function (m, k, t) { return [70, 112, 164, 226].map(function (h, i) { var z = h * (isFinite(t) ? ressort(t, .5 + i * .12, .8) : 1); return z > 4 ? trace(carre(62 + i * 40, -288 - z, 33, z + 20, 8), [BLANC, CYAN, BLANC, CYAN][i], ' stroke="' + ENCRE + '" stroke-width="6"') : ''; }).join(''); } },
    // Une carte dépliée et son repère
    carte: { p: pose({ mainAv: [84, -326], mainAr: [146, -342], prise: ['paume', 'paume'], angAv: -4, angAr: -12, tete: 6 }), bouge: function (q, o) { q.tete += o(1.1, 4); },
      tenu: function (m, k, t) { return pousse(k, 136, -396, plan(isFinite(t) ? ressort(t, .9, .7) : 1)); } },
    // Aux jumelles
    visiteurs: { p: pose({ cou: [4, -406], mainAv: [86, -424], mainAr: [112, -424], prise: ['poing', 'poing'], angAv: -80, angAr: -80, tete: 0, bouche: 'ouverte' }), bouge: function (q, o) { q.tete += o(1.4, 3); q.mainAv[1] += o(1.4, 4); q.mainAr[1] += o(1.4, 4); },
      tenu: function (m, k) { return pousse(k, 96, m[1] - 52, en(0, 0, -5, jumelles(), 1.26)); },
      devant: function (m, k, t) { return [0, 1].map(function (i) { return trait('M' + pt([186 + i * 22, -528 - i * 12]) + 'Q' + pt([206 + i * 30, -494]) + ' ' + pt([190 + i * 22, -456 + i * 12]), 9, i ? CYAN : BLANC).replace('<path', '<path opacity="' + (isFinite(t) ? n1(doux(t, .8 + i * .2, .3)) : 1) + '"'); }).join(''); } },
    // La clé des accès
    comptes: { p: pose({ mainAv: [118, -400], prise: ['poing', 'poing'], angAv: -80, tete: -2 }), bouge: function (q, o) { q.angAv += o(.8, 8); },
      devant: function (m, k, t) { return pousse(k, m[0] + 3, m[1] - 14, en(0, 0, 14 + A.onde(t, .8, 8 * (1 - doux(t, 1.6, .6))), en(0, -48, 0, clef()), 1.06)) + B.main(m[0], m[1], -80); } },
    // La cible
    marche: { p: pose({ mainAv: [84, -404], prise: ['index', 'poing'], angAv: -20, tete: -2 }), bouge: function (q, o) { q.mainAv[0] += o(.9, 4); },
      devant: function (m, k, t) { var v = isFinite(t) ? 1 - doux(t, .85, .22) : 0; return pousse(k, 140, -448, cible(58)) + (k > .9 ? fleche(140 + 150 * v, -448 - 95 * v, .74) : ''); } },
    // La toque en l'air
    formations: { p: pose({ cou: [-2, -410], bombe: 3, mainAv: [116, -512], prise: ['ouverte', 'poing'], angAv: -76, tete: -10, yeux: 'plisses', bouche: 'ouverte' }), bouge: function (q, o) { q.mainAv[1] += o(.9, 6); },
      devant: function (m, k, t) { var v = isFinite(t) ? Math.sin(Math.min(1, Math.max(0, (t - .7) / 1.1)) * Math.PI) : 0; return pousse(k, m[0] + 14, m[1] - 62 - v * 60, en(0, 0, 10 + v * 24, toque(), .92)); } },
    // La clé à molette
    tools: { p: pose({ mainAv: [120, -402], prise: ['poing', 'poing'], angAv: -80, tete: -2 }), bouge: function (q, o) { q.angAv += o(.7, 10); },
      devant: function (m, k, t) { return pousse(k, m[0] + 4, m[1] - 10, en(0, 0, 16 + A.onde(t, .7, 12 * (1 - doux(t, 1.6, .6))), en(0, -74, 0, cleMolette()), 1)) + B.main(m[0], m[1], -80); } },
    // Trois curseurs
    settings: { p: pose({ mainAv: [100, -384], prise: ['index', 'poing'], angAv: -34, tete: 2 }), bouge: function (q, o) { q.mainAv[0] += o(1, 8); },
      devant: function (m, k, t) { var v = isFinite(t) ? doux(t, .8, .8) : 1; return pousse(k, 158, -456, piece(carre(-62, -76, 124, 152, 18), BLANC, { ombre: ENCRE, decale: -7 }) + [[-40, .72], [2, .3], [44, .6]].map(function (c, i) { var x = -40 + 80 * (.5 + (c[1] - .5) * v); return barre(-42, c[0] - 5, 84, 10, GRIS) + barre(-42, c[0] - 5, Math.max(10, x + 42), 10, i % 2 ? CYAN : BLEU) + disque(n1(x), c[0], 14, ENCRE) + disque(n1(x), c[0], 8.5, BLANC); }).join('')) + B.main(m[0], m[1], -34, 'index'); } }
  };
  function fiche() { return piece(carre(-62, -72, 124, 146, 17), BLANC, { ombre: CYAN, decale: -8 }) + '<svg x="-36" y="-62" width="72" height="72" viewBox="-36 -36 72 72"><circle r="36" fill="' + ENCRE + '"/><circle r="31" fill="' + CYAN + '"/>' + en(-2, 26, 0, trace('M-52 40C-50 0-30-6-14-8L18-8C36-6 52 4 56 40Z', BLANC) + P.tete({ cheveux: 'carre', casque: false, ombre: BLEU }), .5) + '</svg>' + barre(-38, 26, 76, 11, ENCRE) + barre(-38, 46, 52, 10, BLEU); }
  function oeil(t) { var c = isFinite(t) ? Math.abs(Math.cos(doux(t, 1.35, .3) * Math.PI)) * .9 + .1 : 1; return '<g transform="scale(1 ' + n1(c * 100) / 100 + ')">' + trace('M-46 2C-26-34 26-34 46 2C26 34-26 34-46 2Z', BLANC, ' stroke="' + ENCRE + '" stroke-width="7" stroke-linejoin="round"') + disque(6, 0, 22, BLEU) + disque(6, 0, 11, ENCRE) + disque(12, -7, 5, BLANC) + '</g>'; }

  function qui(p, o) { return P.personnage(p, { cheveux: (o || {}).cheveux || 'boucles', miroir: (o || {}).miroir, tient: { objet: (o || {}).objet || '' }, ombre: CYAN, couleurPan: BLEU }); }

  function dessine(nom, t) {
    var r = RUBRIQUES[nom]; if (!r) return '';
    if (t == null) t = Infinity;
    var fixe = !isFinite(t), z = fixe ? 0 : 1 - doux(t, 1.6, .7), k = fixe ? 1 : ressort(t, .3, .8), monte = fixe ? 1 : ressort(t, .06, .7), sort = fixe ? 1 : ressort(t, .5, .65), fond = fixe ? 1 : ressort(t, 0, .55), q = k >= 1 ? pose(r.p) : P.entre(REPOS, r.p, k);
    q.ordre = HAUT; ['mainAv', 'mainAr', 'cou'].forEach(function (c) { q[c] = q[c].slice(); });
    if (r.bouge && z) r.bouge(q, function (periode, amplitude) { return A.onde(t, periode, amplitude * z * Math.min(1, k)); });
    var m = q.mainAv, y = 230 * (1 - monte);
    return pousse(fond, 20, -288, en(-20, 288, 0, P.panneau([[-166, -506], [234, -550], [218, -288], [-150, -288]], BLEU, 30))) +
      en(0, y, 0, (r.fond ? r.fond(m, sort, t) : '') + qui(q, { objet: r.tenu ? r.tenu(m, sort, t) : '' }) + (r.devant ? r.devant(m, sort, t) : ''));
  }
  function svg(nom, o) { o = o || {}; return '<svg viewBox="' + VUE.join(' ') + '" class="bs-portrait' + (o.classe ? ' ' + o.classe : '') + '" aria-hidden="true" focusable="false">' + dessine(nom, o.t) + '</svg>'; }

  function a(nom) { return !!RUBRIQUES[nom]; }
  // Le dessin posé, gardé en mémoire : une page se redessine souvent.
  var poses = {};
  function posee(nom) { return (poses[nom] = poses[nom] || svg(nom)); }

  /* ---------------- À l'ouverture d'une page, et au survol ---------------- */
  var jeu = { image: 0 };
  function joue(nom, de) { // de : l'instant de départ (0 : l'arrivée ; REPRISE : le geste seul)
    cancelAnimationFrame(jeu.image);
    if (!RUBRIQUES[nom]) return;
    var t = de || 0, avant = 0, attente = 0;
    function pas(x) {
      var cibles = document.getElementById('splash') ? [] : document.querySelectorAll('.page-perso[data-perso="' + nom + '"] > svg');
      // La page n'est pas encore là (chargement, données) : l'animation l'attend, dix secondes au plus.
      if (!cibles.length) { if (++attente < 600) jeu.image = requestAnimationFrame(pas); return; }
      if (avant) t += Math.min(.06, (x - avant) / 1000);
      avant = x;
      var dessin = t < DUREE ? dessine(nom, t) : dessine(nom);
      for (var i = 0; i < cibles.length; i++) S.peint(cibles[i], dessin);
      if (t < DUREE) jeu.image = requestAnimationFrame(pas);
    }
    jeu.image = requestAnimationFrame(pas);
  }
  function brancher(noyau, calme) {
    var page = null;
    function suis(e) { if (e.page === page) return; page = e.page; if (!calme()) joue(page); }
    noyau.ecran.subscribe(suis); suis(noyau.ecran.get());
    document.addEventListener('mouseover', function (e) {
      var c = e.target.closest && e.target.closest('.page-perso'); if (!c || c.contains(e.relatedTarget) || calme()) return;
      joue(c.getAttribute('data-perso'), REPRISE);
    });
  }

  racine.bsPortraits = { a: a, noms: Object.keys(RUBRIQUES), dessine: dessine, svg: svg, pose: posee, brancher: brancher };
})(typeof window !== 'undefined' ? window : globalThis);
