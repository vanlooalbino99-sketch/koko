/* Pré-thème : pose le mode clair ou sombre et le type de menu avant le premier affichage, pour éviter tout flash.
   Les couleurs du thème « BlackStart » viennent de styles/jetons.css ; les autres thèmes gardent leur fond en mémoire. */
(function () {
  var d = document.documentElement;
  function lire(cle) { try { return JSON.parse(localStorage.getItem(cle) || 'null') || {}; } catch (e) { return {}; /* réglages illisibles */ } }
  // La version violette a ses propres couleurs ; le mode, le menu et le reste sont communs avec la version actuelle.
  var c = lire('blackstart-ui-v4'), f = d.getAttribute('data-version') === 'violette' ? lire('blackstart-ui-violette') : c;
  var sombre = c.scheme === 'dark' || (c.scheme === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  d.setAttribute('data-scheme', sombre ? 'dark' : 'light');
  d.setAttribute('data-nav', c.nav === 'horizontal' || c.nav === 'vertical' ? c.nav : 'auto');
  if (c.motion === 'reduced') d.setAttribute('data-motion', 'reduced');
  if (f.v >= 6 && f.preset !== 'blackstart' && f.bgCache && f.scheme === c.scheme) d.style.background = f.bgCache;
})();
