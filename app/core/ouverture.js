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
      .then(function (r) { demande = false; if (r && r.ok && !parti) { parti = true; prevenir().then(entrer); } }, function () { demande = false; });
  }
  function entrer() { if (location.pathname === '/ouverture') location.replace('/'); else location.reload(); }
  // Le service worker lit cette marque : il attend alors la page du serveur, même sur un réseau lent (app/core/sw.js).
  function prevenir() {
    if (!window.caches) return Promise.resolve();
    return caches.keys().then(function (cles) {
      return Promise.all(cles.filter(function (c) { return c.indexOf('blackstart-ouverture-') === 0; }).map(function (c) {
        return caches.open(c).then(function (x) { return x.put('/ouverture/pret', new Response('')); });
      }));
    }).catch(function () { /* stockage refusé : on recharge quand même */ });
  }
  dire(); demander();
  setInterval(function () { dire(); demander(); }, 2500);
  window.addEventListener('online', function () { dire(); demander(); });
  window.addEventListener('offline', dire);
})();
