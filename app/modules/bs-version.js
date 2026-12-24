/* Blackstart CRM : choix de la version affichée (Réglages › Apparence).
 *
 * Deux apparences servies par le même serveur, avec les mêmes comptes et les mêmes données : la version actuelle (dossier
 * app/) et la version classique (dossier classique/, l'apparence d'avant la refonte de décembre 2026). Ce module est chargé
 * par les deux. Le choix tient dans le cookie « bs_version », que le serveur lit pour savoir quelle page envoyer
 * (server/src/app.js) : il vaut donc pour cet appareil.
 *
 * La version actuelle peut aussi garder les icônes d'avant : ce second choix est juste en dessous (bs-icones.js).
 *
 * window.bsVersion : { monter(el), choisir('actuelle' | 'classique') }
 */
(function () {
  'use strict';
  var ICI = document.documentElement.getAttribute('data-version') === 'classique' ? 'classique' : 'actuelle';
  var VERSIONS = [
    ['actuelle', 'Nouvelle version', 'Menu clair, graphiques à plat, un personnage par rubrique.'],
    ['classique', 'Version classique', 'Graphiques en verre, icônes 3D, comme avant le 24 décembre.'],
  ];

  function choisir(version) {
    if (version === ICI) return;
    document.cookie = 'bs_version=' + version + '; path=/; max-age=31536000; samesite=lax' + (location.protocol === 'https:' ? '; secure' : '');
    location.reload();
  }
  function choix(v) {
    var ici = v[0] === ICI;
    return '<button type="button" class="ver-choix" data-version="' + v[0] + '" aria-pressed="' + ici + '">' +
      '<img src="/apercu/version-' + v[0] + '.webp?v=1" alt="" width="640" height="400" loading="lazy">' +
      '<span class="ver-nom">' + v[1] + (ici ? '<em>Affichée</em>' : '') + '</span><span class="ver-mot">' + v[2] + '</span></button>';
  }
  function monter(el) {
    if (el.firstChild) return;
    el.innerHTML = '<section class="card"><header class="card-head"><div class="card-title-wrap"><div><h3 class="card-title">Version du CRM</h3>' +
      '<p class="card-sub">Vos données sont les mêmes dans les deux versions. Le choix vaut pour cet appareil.</p></div></div></header>' +
      '<div class="ver-liste">' + VERSIONS.map(choix).join('') + '</div></section>';
    el.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-version]');
      if (b) choisir(b.getAttribute('data-version'));
    });
    if (ICI === 'actuelle' && window.bsIcones) {
      el.className = 'stack';
      window.bsIcones.monterJeux(el.appendChild(document.createElement('div')));
    }
  }
  window.bsVersion = { monter: monter, choisir: choisir };
})();
