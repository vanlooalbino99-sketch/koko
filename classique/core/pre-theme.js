
/* Pré-thème : applique immédiatement le fond enregistré pour éviter tout flash. */
(function () {
  try {
    var c = JSON.parse(localStorage.getItem('blackstart-ui-v4') || 'null');
    var d = document.documentElement;
    var dark = true;
    if (c && c.scheme === 'light') dark = false;
    if (c && c.scheme === 'auto') dark = !(window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches);
    d.setAttribute('data-scheme', dark ? 'dark' : 'light');
    d.setAttribute('data-nav', (c && (c.nav === 'horizontal' || c.nav === 'vertical')) ? c.nav : 'auto');
    // Le fond de cette version a son propre réglage (les autres sont communs avec la version actuelle).
    var f = JSON.parse(localStorage.getItem('blackstart-ui-classique') || 'null') || (c && !c.v ? c : null);
    if (f && f.bgCache && f.scheme === (c && c.scheme)) d.style.background = f.bgCache;
  } catch (e) {}
})();
