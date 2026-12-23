/* Pré-thème : pose le mode clair ou sombre et le type de menu avant le premier affichage, pour éviter tout flash.
   Les couleurs du thème « BlackStart » viennent de styles/jetons.css ; les autres thèmes gardent leur fond en mémoire. */
(function () {
  var d = document.documentElement, c = {};
  try { c = JSON.parse(localStorage.getItem('blackstart-ui-v4') || 'null') || {}; } catch (e) { /* réglages illisibles */ }
  var sombre = c.scheme === 'dark' || (c.scheme === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  d.setAttribute('data-scheme', sombre ? 'dark' : 'light');
  d.setAttribute('data-nav', c.nav === 'horizontal' || c.nav === 'vertical' ? c.nav : 'auto');
  if (c.motion === 'reduced') d.setAttribute('data-motion', 'reduced');
  if (c.v >= 6 && c.preset !== 'blackstart' && c.bgCache) d.style.background = c.bgCache;
})();
