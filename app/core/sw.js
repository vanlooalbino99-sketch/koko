/* Service worker du CRM : une seule tâche, montrer l'écran d'ouverture (/ouverture) quand le serveur dort ou tarde.
   Il ne garde que cet écran, sans donnée : ni pages, ni scripts, ni réponses de l'API. Dès que le serveur répond, c'est
   toujours sa réponse qui s'affiche. EMPREINTE est remplacée par le serveur (server/src/ouverture.js). */
'use strict';
var CACHE = 'blackstart-ouverture-EMPREINTE', ECRAN = '/ouverture', PRET = '/ouverture/pret', PATIENCE = 4000;

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.add(new Request(ECRAN, { cache: 'reload' })); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (cles) {
    return Promise.all(cles.filter(function (c) { return c.indexOf('blackstart-ouverture-') === 0 && c !== CACHE; }).map(function (c) { return caches.delete(c); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var chemin = new URL(e.request.url).pathname;
  if (e.request.mode === 'navigate' && e.request.method === 'GET' && (chemin === '/' || chemin === '/connexion')) e.respondWith(ouvrir(e.request));
});

// Réponse de l'hébergeur et non du CRM : serveur en veille ou en cours de redémarrage.
function endormi(r) { return (r.status === 502 || r.status === 503 || r.status === 504) && !r.headers.get('X-Blackstart'); }

function ouvrir(demande) {
  var reponse = fetch(demande).then(function (r) { return endormi(r) ? null : r; });
  // Marque laissée par l'écran d'ouverture : le serveur vient de lui répondre, on attend donc sa page, même si le réseau
  // est lent. Sans elle, un réseau lent ferait tourner l'écran d'ouverture en boucle.
  var delai = caches.open(CACHE).then(function (c) { return c.delete(PRET); }).then(function (pret) {
    return new Promise(function (ok) { if (!pret) setTimeout(ok, PATIENCE, null); });
  });
  return Promise.race([reponse, delai]).catch(function () { return null; }).then(function (r) {
    return r || caches.match(ECRAN).then(function (ecran) { return ecran || fetch(demande); });
  });
}
