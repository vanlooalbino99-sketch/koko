/* Écran d'ouverture : ce que le navigateur montre pendant que l'hébergeur réveille le serveur du CRM.
   Gardé par le navigateur (app/core/sw.js), il ne contient aucune donnée. Il demande au serveur s'il est prêt, puis
   recharge la page : le chargement continue là où il en était. La durée du réveil n'est pas connue : aucun pourcentage. */
(function () {
  'use strict';
  var L = window.BlackStartLoader, vue = L.plein(L.mot('serveur')), debut = Date.now(), parti = false, demande = false;

  function dire() {
    if (parti) return;
    var s = (Date.now() - debut) / 1000;
    vue.inconnu(L.mot(navigator.onLine === false ? 'coupe' : s < 5 ? 'serveur' : s < 60 ? 'reveil' : 'long'));
  }
  function demander() {
    if (demande || parti || navigator.onLine === false) return;
    demande = true;
    fetch('/healthz', { cache: 'no-store', headers: { accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (r) { demande = false; if (r && r.ok) { parti = true; location.reload(); } }, function () { demande = false; });
  }
  dire(); demander();
  setInterval(function () { dire(); demander(); }, 2500);
  window.addEventListener('online', function () { dire(); demander(); });
  window.addEventListener('offline', dire);
})();
