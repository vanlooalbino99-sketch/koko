import { teinte } from '@/lib/apparence';

// Version bleue (Réglages > Apparence) : script joué en tête de page, avant l'affichage, seulement quand elle est
// choisie. Les couleurs des feuilles de style, des attributs des dessins et des styles en ligne (graphiques, anneaux,
// ondes, tuiles, pastilles) passent du violet et du rose au bleu et au cyan, à luminosité égale (teinte, lib/apparence.ts) :
// un violet foncé donne un bleu foncé, un rose pâle un cyan pâle. Le vert, le rouge, l'orange, les gris et l'encre ne
// bougent pas. Les choix de style plus francs (boutons unis, icônes à plat) sont dans app/bs-apparence.css. Les personnages et leurs scènes (data-sans-teinte) sont laissés tels
// quels : ils sont déjà bleus et se redessinent à chaque image.
export const SCRIPT_TEINTE = `(function () {
  var ATTRIBUTS = ['fill', 'stroke', 'stop-color', 'flood-color', 'style'];
  var memo = {};
  var teinte = ${teinte.toString()};
  function hex(v) {
    return ('0' + v.toString(16)).slice(-2);
  }
  function remplace(v) {
    if (!/#|rgb/i.test(v)) return v;
    if (memo[v] !== undefined) return memo[v];
    var sortie = v
      // #rgb, #rgba, #rrggbb et #rrggbbaa (Tailwind écrit les ombres en 8 chiffres) ; la transparence est gardée.
      .replace(/#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})(?![0-9a-z])/gi, function (tout, h) {
        if (h.length < 6) h = h.replace(/./g, '$&$&');
        var t = teinte(parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16));
        return t ? '#' + hex(t[0]) + hex(t[1]) + hex(t[2]) + h.slice(6) : tout;
      })
      .replace(/(rgba?\\(\\s*)(\\d+(?:\\.\\d+)?)([\\s,]+)(\\d+(?:\\.\\d+)?)([\\s,]+)(\\d+(?:\\.\\d+)?)/gi, function (tout, a, r, s1, g, s2, b) {
        var t = teinte(+r, +g, +b);
        return t ? a + t[0] + s1 + t[1] + s2 + t[2] : tout;
      });
    if (Object.keys(memo).length < 4000) memo[v] = sortie;
    return sortie;
  }
  function traite(el) {
    for (var i = 0; i < ATTRIBUTS.length; i++) {
      var v = el.getAttribute(ATTRIBUTS[i]);
      if (v) {
        var n = remplace(v);
        if (n !== v) el.setAttribute(ATTRIBUTS[i], n);
      }
    }
  }
  function libre(el) {
    return !(el.closest && el.closest('[data-sans-teinte]'));
  }
  function parcours(racine) {
    if (racine.nodeType !== 1 || !libre(racine)) return;
    traite(racine);
    var liste = racine.querySelectorAll('[fill],[stroke],[stop-color],[flood-color],[style]');
    for (var i = 0; i < liste.length; i++) if (libre(liste[i])) traite(liste[i]);
  }
  // Feuilles de style : chaque règle (classes de couleur des pages, ombres, bordures, dégradés) est reprise une fois.
  function regles(liste) {
    for (var i = 0; i < liste.length; i++) {
      var r = liste[i];
      // Les teintes des icônes à plat sont voulues (une couleur par icône sur l'accueil) : on les laisse.
      if (r.selectorText && r.selectorText.indexOf('bs-icone-plate') !== -1) continue;
      if (r.cssRules && r.cssRules.length) regles(r.cssRules);
      var st = r.style;
      if (!st) continue;
      for (var j = 0; j < st.length; j++) {
        var nom = st[j], v = st.getPropertyValue(nom), n = v && remplace(v);
        if (n && n !== v) st.setProperty(nom, n, st.getPropertyPriority(nom));
      }
    }
  }
  function feuilles() {
    for (var i = 0; i < document.styleSheets.length; i++) {
      var f = document.styleSheets[i], liste = null;
      if (f.__bsTeinte) continue;
      try {
        liste = f.cssRules;
      } catch (e) {
        continue;
      }
      if (!liste) continue;
      f.__bsTeinte = true;
      regles(liste);
    }
  }
  function ajout(n) {
    if (n.nodeName === 'LINK') n.addEventListener('load', feuilles);
    else if (n.nodeName === 'STYLE') feuilles();
    else parcours(n);
  }
  new MutationObserver(function (changements) {
    for (var i = 0; i < changements.length; i++) {
      var c = changements[i];
      if (c.type === 'attributes') {
        if (libre(c.target)) traite(c.target);
      } else for (var j = 0; j < c.addedNodes.length; j++) ajout(c.addedNodes[j]);
    }
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ATTRIBUTS });
  var liens = document.querySelectorAll('link[rel="stylesheet"]');
  for (var k = 0; k < liens.length; k++) liens[k].addEventListener('load', feuilles);
  feuilles();
  parcours(document.documentElement);
  document.addEventListener('DOMContentLoaded', feuilles);
  addEventListener('load', feuilles);
})();`;
