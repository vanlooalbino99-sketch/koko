/* Blackstart CRM, version violette : rien ne change sous la souris.
 *
 * Un bouton, un lien ou une rubrique du menu, survolé ou pressé, garde sa couleur, son ombre et sa place. Les feuilles de
 * style sont communes à toutes les versions du CRM : plutôt que de les recopier sans leurs effets, ce module retire de la
 * page tout ce qui dépend de :hover ou de :active, au chargement puis chaque fois qu'un module ajoute sa propre feuille.
 *
 * Restent : :focus-visible (le repère du clavier), le curseur, l'infobulle des graphiques, et ce qui montre une commande
 * cachée tant que la souris n'est pas sur son bloc (.bsa-tile:hover .bsa-tools), sauf si ce bloc est lui-même un bouton.
 *
 * Chargé en premier, par violette/index.html seulement.
 */
(function () {
  'use strict';
  if (window.bsSansSurvol) return;
  var SOURIS = /:(?:hover|active)(?![-\w])/, FONCTION = /^:(not|is|where|has)\(/, BOUTONS = 'button, a, [role="button"], [role="option"]';

  /* ---------------- Sélecteurs ---------------- */
  // Place de la parenthèse qui ferme celle de la place i.
  function fermeture(s, i) {
    for (var p = 0; i < s.length; i++) { var c = s.charAt(i); if (c === '(') p++; else if (c === ')' && !--p) break; }
    return i;
  }
  // « a, b:is(c, d) » devient ['a', 'b:is(c, d)'] : une virgule entre parenthèses ne sépare rien.
  function couper(liste) {
    var l = [], debut = 0;
    for (var i = 0; i < liste.length; i++) {
      if (liste.charAt(i) === '(') i = fermeture(liste, i);
      else if (liste.charAt(i) === ',') { l.push(liste.slice(debut, i).trim()); debut = i + 1; }
    }
    return l.concat(liste.slice(debut).trim());
  }
  // Le même sélecteur sans la souris, ou '' s'il ne vaut qu'avec elle. « :not(:hover) » devient toujours vrai.
  function libre(s) {
    var d = '', i = 0;
    while (i < s.length) {
      var suite = s.slice(i), f = FONCTION.exec(suite);
      if (suite.search(SOURIS) === 0) return '';
      if (!f) { d += s.charAt(i++); continue; }
      var fin = fermeture(s, i + f[0].length - 1), dedans = couper(s.slice(i + f[0].length, fin)).map(libre).filter(Boolean);
      if (dedans.length) d += f[0] + dedans.join(', ') + ')';
      else if (f[1] !== 'not') return '';
      else if (!d || /[\s>+~]$/.test(d)) d += '*';
      i = fin + 1;
    }
    return d;
  }
  // Le sélecteur qui montre un enfant du bloc survolé, limité aux blocs qui ne sont pas des boutons ; sinon ''.
  function montre(s) {
    if (!/:hover(?![-\w])/.test(s) || /:not\([^)]*:hover/.test(s)) return '';
    var der = s.lastIndexOf(':hover'), p = 0, dehors = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (c === '(') p++; else if (c === ')') p--; else if (i > der + 5 && !p) dehors += c;
    }
    return /[\s>+~]/.test(dehors) ? s.replace(/:hover(?![-\w])/g, ':hover:not(:where(' + BOUTONS + '))') : '';
  }

  /* ---------------- Règles ---------------- */
  var VISIBLE = {
    opacity: function (v) { return +v === 1; }, visibility: function (v) { return v === 'visible'; },
    display: function (v) { return v !== 'none'; }, 'pointer-events': function (v) { return v !== 'none'; }
  };
  function ecrire(style, nom) { return nom + ':' + style.getPropertyValue(nom) + (style.getPropertyPriority(nom) ? '!important' : '') + ';'; }
  function nettoyer(bloc) {
    for (var i = bloc.cssRules.length - 1; i >= 0; i--) {
      var r = bloc.cssRules[i], sel = r.selectorText;
      if (r.cssRules && r.cssRules.length) nettoyer(r); // @media, @supports, @layer
      if (!sel || !SOURIS.test(sel)) continue;
      var restent = [], montrent = [], suivent = [], visibles = '';
      couper(sel).forEach(function (s) {
        var l = libre(s), m = l === s ? '' : montre(s);
        if (l) restent.push(l);
        if (m) montrent.push(m);
        if (l !== s) suivent.push(s);
      });
      for (var n = 0; n < r.style.length; n++) if (VISIBLE[r.style[n]] && VISIBLE[r.style[n]](r.style.getPropertyValue(r.style[n]))) visibles += ecrire(r.style, r.style[n]);
      if (r.style.cursor) bloc.insertRule(suivent.join(',') + '{' + ecrire(r.style, 'cursor') + '}', i + 1);
      if (visibles && montrent.length) bloc.insertRule(montrent.join(',') + '{' + visibles + '}', i + 1);
      if (restent.length) r.selectorText = restent.join(', '); else bloc.deleteRule(i);
    }
  }
  function passer() {
    for (var i = 0; i < document.styleSheets.length; i++) {
      var f = document.styleSheets[i];
      if (f.bsSansSurvol) continue;
      f.bsSansSurvol = true; // une feuille dont le contenu est remplacé est un nouvel objet : elle repasse ici
      try { nettoyer(f); } catch (e) { /* feuille d'un autre site (une police) : illisible, et sans bouton à elle */ }
    }
  }

  /* ---------------- Scripts ---------------- */
  // Certains modules écoutent aussi la souris sur un bouton (la liste des visiteurs déplace la carte, la recherche choisit
  // la ligne survolée). Ces évènements ne leur parviennent plus ; le clic et le clavier, si.
  function taire(e) {
    var t = e.target;
    if (t && t.closest && t.closest(e.type === 'mousemove' ? '[role="option"]' : BOUTONS)) e.stopPropagation();
  }

  passer();
  new MutationObserver(passer).observe(document.head, { childList: true, subtree: true, characterData: true });
  ['mouseenter', 'mouseover', 'mousemove'].forEach(function (n) { document.addEventListener(n, taire, true); });
  window.bsSansSurvol = { passer: passer };
})();
