
/* Blackstart CRM : rubrique « Carte clients » (menu › Analyse).
 *
 * Deux vues de votre territoire : une carte vectorielle nette (bs-carte-map : pays, départements teintés selon le
 * nombre de fiches, bulles par ville, cadrage automatique) et la planète animée (bs-globe), à la manière de la vue
 * « en direct » de Shopify. Le choix est gardé dans ce navigateur.
 * - un point lumineux par ville (taille = nombre de fiches), vert pour les clients, bleu pour les prospects ;
 * - des arcs partent du siège de l'entreprise (Réglages › Entreprise) vers chaque ville ;
 * - l'activité récente (appels, rendez-vous, signatures…) s'allume tour à tour sur la planète ;
 * - glisser pour tourner, Ctrl + molette ou boutons pour zoomer, clic sur une ville pour voir ses fiches.
 * Localisation : la ville (ou le code postal) de chaque fiche, d'après un annuaire intégré, hors ligne (France et grandes
 * villes du monde). Les autres peuvent être cherchées sur OpenStreetMap, à la demande (résultat gardé dans ce navigateur).
 * Quand une fiche change, la page se refait autour de la même carte : l'endroit regardé et la recherche restent.
 */
(function () {
  'use strict';
  if (window.bsCarte) return;

  var GEO_KEY = 'bs-geo-cache';
  // Clients, prospects et siège : les couleurs des graphiques, pour ce qui est dessiné sur la carte ; les mêmes que carte.css
  // (--client, --prospect, --siege). Le fond est sombre en mode sombre, en satellite et sur la planète.
  var CLAIR = { client: '#0EA894', prospect: '#0468FF' }, SOMBRE = { client: '#25B8A2', prospect: '#3D8BFF', hub: '#E3ECFA' };
  var STATUTS = { a_appeler: 'À appeler', injoignable: 'Injoignable', rdv_pris: 'RDV pris', audit_realise: 'Audit réalisé', proposition_envoyee: 'Proposition envoyée', client_signe: 'Client actif', resilie: 'Résilié', perdu: 'Perdu' };
  var EVT = { call: 'Appel', appel: 'Appel', email: 'Email', sms: 'SMS', rdv: 'Rendez-vous', status: 'Statut', note: 'Note', devis: 'Devis', facture: 'Facture', whatsapp: 'WhatsApp' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ic(nom, taille) { return window.bsCoquille.svg(nom, taille || 16); }
  // Un mot dessiné sur la carte n'est pas dans la page : il est traduit ici.
  function mot(s) { return window.bsLangue ? window.bsLangue.t(s) : s; }
  function fiches(n) { return n + (n > 1 ? ' fiches' : ' fiche'); }
  function tete(icone, titre, sous, action) {
    return '<header class="card-head"><div class="card-title-wrap"><span class="card-icon">' + ic(icone, 28) + '</span><div class="min-w-0"><h2 class="card-title">' + titre + '</h2>' + (sous ? '<p class="card-sub">' + sous + '</p>' : '') + '</div></div>' + (action || '') + '</header>';
  }
  var VUE_KEY = 'bs-carte-vue';
  function readVue() { try { var v = localStorage.getItem(VUE_KEY); return v === 'globe' || !window.bsCarteMap ? 'globe' : v === 'reel' ? 'reel' : 'carte'; } catch (e) { return 'carte'; } }
  // Mode réaliste : clé Google Maps facultative, fournie par le serveur (variable GOOGLE_MAPS_KEY).
  function googleKey() { var c = window.BS_SERVER && window.BS_SERVER.carte; return c && c.google || null; }
  function writeVue(v) { try { localStorage.setItem(VUE_KEY, v); } catch (e) {} }
  function readCache() { try { return JSON.parse(localStorage.getItem(GEO_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function writeCache(c) { try { localStorage.setItem(GEO_KEY, JSON.stringify(c)); } catch (e) {} }
  function ago(iso) {
    var d = (Date.now() - Date.parse(iso)) / 60000;
    if (!isFinite(d)) return '';
    if (d < 60) return 'il y a ' + Math.max(1, Math.round(d)) + ' min';
    if (d < 1440) return 'il y a ' + Math.round(d / 60) + ' h';
    return 'il y a ' + Math.round(d / 1440) + ' j';
  }
  function isClient(p) { return p.statut === 'client_signe'; }
  function isProspect(p) { return ['perdu', 'resilie', 'client_signe'].indexOf(p.statut) < 0; }

  function monter(root) {
    if (!root || root.getAttribute('data-bsc')) return;
    root.setAttribute('data-bsc', '1');
    var ui = { filtre: 'tous', sel: null, busy: false, msg: '', vue: readVue() };
    var eng = null, cache = readCache(), places = [], unlocated = [], feed = [], feedIdx = 0, feedTimer = 0, hub = null, unsub = null;

    function teinte(client) { return (window.__bsNoyau.sombre() || ui.vue !== 'carte' ? SOMBRE : CLAIR)[client ? 'client' : 'prospect']; }
    function store() { return window.__bsStore ? window.__bsStore.get() : { prospects: [] }; }
    function compute() {
      var st = store(), list = (st.prospects || []).filter(function (p) {
        return ui.filtre === 'clients' ? isClient(p) : ui.filtre === 'prospects' ? isProspect(p) : (isClient(p) || isProspect(p));
      });
      var by = {};
      unlocated = [];
      list.forEach(function (p) {
        var loc = window.bsGlobe.locate(p.ville, p.adresse, cache);
        if (!loc) { unlocated.push(p); return; }
        var k = loc.lat.toFixed(2) + ',' + loc.lon.toFixed(2);
        var g = by[k] || (by[k] = { key: k, lat: loc.lat, lon: loc.lon, name: (p.ville || loc.name || '').trim() || loc.name, approx: loc.approx, items: [], clients: 0 });
        g.items.push(p); if (isClient(p)) g.clients++;
      });
      places = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.items.length - a.items.length; });
      var ci = st.companyInfo || {};
      var h = window.bsGlobe.locate(ci.ville, ci.adresse, cache);
      hub = h ? { lon: h.lon, lat: h.lat, name: ci.nom || 'Siège' } : null;
      // Activité récente : derniers événements des fiches localisées.
      feed = [];
      list.forEach(function (p) {
        var loc = window.bsGlobe.locate(p.ville, p.adresse, cache);
        if (!loc) return;
        (p.events || []).slice(0, 6).forEach(function (ev) {
          var ts = ev && (ev.ts || (ev.date ? ev.date + 'T' + (ev.time || '09:00') + ':00' : ''));
          if (ts) feed.push({ ts: ts, type: ev.type, label: EVT[ev.type] || 'Action', p: p, loc: loc });
        });
        // Journal d'appels et signatures (fiches créées avant l'historique détaillé, ou données de démonstration).
        (p.callLog || []).slice(0, 4).forEach(function (c) {
          if (c && c.date) feed.push({ ts: c.date + 'T' + (c.time || '09:00') + ':00', type: 'call', label: 'Appel' + (STATUTS[c.outcome] ? ' · ' + STATUTS[c.outcome] : ''), p: p, loc: loc });
        });
        if (p.signedAt) feed.push({ ts: p.signedAt + 'T12:00:00', type: 'signature', label: 'Client signé', p: p, loc: loc });
      });
      feed.sort(function (a, b) { return a.ts < b.ts ? 1 : -1; });
      var seenKey = {};
      feed = feed.filter(function (f) { var k = f.p.id + f.ts; if (seenKey[k]) return false; seenKey[k] = 1; return Date.parse(f.ts) <= Date.now() + 60000; }).slice(0, 12);
    }
    function markers() {
      var max = Math.max(1, places.reduce(function (m, g) { return Math.max(m, g.items.length); }, 1));
      var out = places.map(function (g) {
        var cl = g.clients >= g.items.length - g.clients;
        return { lon: g.lon, lat: g.lat, color: teinte(cl), size: 0.75 + 0.9 * Math.sqrt(g.items.length / max),
          name: g.name, label: g.name, always: true, place: g };
      });
      if (hub) out.push({ lon: hub.lon, lat: hub.lat, color: SOMBRE.hub, size: 1.2, label: hub.name + ' · ' + mot('siège'), hub: true, always: true });
      return out;
    }
    // Vue de départ : centrée sur vos fiches, zoomée selon leur étalement.
    function initialView() {
      if (!places.length) return { lon: 2.3, lat: 46.5, zoom: 1.6 };
      var x = 0, y = 0, z = 0, n = 0;
      places.forEach(function (g) { var c = Math.cos(g.lat * Math.PI / 180), w = g.items.length; x += c * Math.sin(g.lon * Math.PI / 180) * w; y += Math.sin(g.lat * Math.PI / 180) * w; z += c * Math.cos(g.lon * Math.PI / 180) * w; n += w; });
      var lon = Math.atan2(x, z) * 180 / Math.PI, lat = Math.atan2(y, Math.hypot(x, z)) * 180 / Math.PI, spread = 0.3;
      places.forEach(function (g) { spread = Math.max(spread, Math.hypot(g.lat - lat, (g.lon - lon) * Math.cos(lat * Math.PI / 180))); });
      return { lon: lon, lat: lat, zoom: Math.max(1, Math.min(14, 0.32 / Math.sin(spread * Math.PI / 180))) };
    }

    // ---------------------------------------------------------------- affichage
    function pastille(client) { return '<i style="background:var(' + (client ? '--client' : '--prospect') + ')"></i>'; }
    function euro(v) { return window.__bsNoyau.argent(v || 0); }
    function initials(s) { return String(s || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase() || '?'; }
    function hue(s) { var h = 0; String(s || '').split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) % 360; }); return h; }
    function mrr(list) { return list.reduce(function (s, p) { return s + (isClient(p) ? +p.mrrValue || 0 : 0); }, 0); }
    function pipe(list) { return list.reduce(function (s, p) { return s + (isProspect(p) ? +p.dealValue || 0 : 0); }, 0); }
    function frDate(d) { if (!d) return ''; var x = new Date(d + 'T12:00:00'); return isNaN(x) ? '' : x.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }); }
    function openFiche(id) { if (window.__bsY) window.__bsY.set(function (s) { return { overlays: (s.overlays || []).concat([{ key: 'bsc' + Date.now(), type: 'prospect', id: id }]) }; }); }
    function placeOf(key) { return places.filter(function (x) { return x.key === key; })[0]; }
    // Zoom qui montre une ville et ses voisines, sans perdre le relief de la planète.
    function cityZoom() { return Math.max(5, Math.min(12, initialView().zoom * 0.8)); }
    // Vue carte : largeur (km) qui montre une ville et ses voisines les plus proches.
    function nearSpan(g) {
      var d = places.filter(function (o) { return o !== g; }).map(function (o) { return Math.hypot(o.lat - g.lat, (o.lon - g.lon) * Math.cos(g.lat * Math.PI / 180)) * 111; }).sort(function (a, b) { return a - b; });
      return Math.max(14, Math.min(160, (d[Math.min(2, d.length - 1)] || 20) * 2.4));
    }

    function feedHtml() {
      return '<section class="card bsc-feedcard">' + tete('activity', 'Activité récente', 'Chaque évènement s’allume à son tour sur la carte') + (feed.length ? '<div class="bsc-feed">' + feed.slice(0, 9).map(function (f, i) {
        return '<div class="bsc-ev" data-ev="' + i + '"><span class="bsc-evi">' + ic(f.type === 'call' || f.type === 'appel' ? 'phone' : f.type === 'email' ? 'mail' : f.type === 'rdv' ? 'calendar' : f.type === 'signature' ? 'award' : 'file-text', 20) + '</span><div><b>' + esc(f.p.entreprise) + '</b><span>' + esc(f.label + ' · ' + (f.p.ville || f.loc.name)) + '</span></div><em>' + esc(ago(f.ts)) + '</em></div>';
      }).join('') + '</div>' : '<p class="sr-hint">Les appels, emails et rendez-vous s’afficheront ici et s’allumeront sur la carte.</p>') + '</section>';
    }
    // Le reste de la page est refait, pas la carte : elle garde l'endroit qu'on regarde. recadrer : revenir sur les fiches.
    function render(recadrer) {
      var champ = root.querySelector('.bsc-search input'), saisie = champ && { v: champ.value, actif: document.activeElement === champ, a: champ.selectionStart, b: champ.selectionEnd };
      if (eng && eng.vue !== (ui.vue === 'globe' ? 'planete' : 'carte')) { eng.destroy(); eng = null; }
      clearInterval(feedTimer); stopTour(true);
      var isMap = (ui.vue === 'carte' || ui.vue === 'reel') && !!window.bsCarteMap, isSat = isMap && ui.vue === 'reel';
      compute();
      var st = store(), all = (st.prospects || []), nbClients = all.filter(isClient).length;
      var located = places.reduce(function (s, g) { return s + g.items.length; }, 0), total = located + unlocated.length;
      var max = Math.max(1, places.length ? places[0].items.length : 1);
      var listed = places.reduce(function (a, g) { return a.concat(g.items); }, []).concat(unlocated);
      var C = window.bsCoquille, enJeu = listed.filter(function (p) { return isProspect(p) && +p.dealValue; }).length;
      var kpis = [
        { icone: 'map-pin', label: 'Fiches localisées', valeur: located, sub: 'sur ' + fiches(total) },
        { icone: 'globe', label: 'Villes', valeur: places.length, sub: 'sur votre territoire' },
        { icone: 'award', label: 'Clients actifs', valeur: nbClients, sub: all.length ? Math.round(nbClients / all.length * 100) + ' % de vos fiches' : '' },
        { icone: 'trending-up', label: 'Abonnements', valeur: euro(mrr(listed)), sub: 'par mois' },
        { icone: 'target', label: 'En négociation', valeur: euro(pipe(listed)), sub: enJeu + (enJeu > 1 ? ' projets chiffrés' : ' projet chiffré') },
      ];
      root.innerHTML =
        '<div class="page-head"><div class="page-head-text">' + window.bsCoquille.pageIcone() + '<h1 class="page-title">Carte clients</h1><p class="page-sub">Votre territoire en direct : qui, où, combien, et ce qui bouge en ce moment</p></div>' +
        '<div class="page-actions"><label class="search bsc-search">' + ic('search', 15) + '<input class="search-input" type="search" placeholder="Trouver un client ou une ville…" aria-label="Trouver un client ou une ville" list="bsc-dl"><datalist id="bsc-dl">' +
        listed.slice(0, 400).map(function (p) { return '<option value="' + esc(p.entreprise) + '">'; }).join('') + places.map(function (g) { return '<option value="' + esc(g.name) + '">'; }).join('') + '</datalist></label>' +
        '<div role="tablist" class="segmented">' + [['tous', 'Tous'], ['clients', 'Clients'], ['prospects', 'Prospects']].map(function (f) {
          return '<button type="button" role="tab" aria-selected="' + (ui.filtre === f[0]) + '" class="seg' + (ui.filtre === f[0] ? ' active' : '') + '" data-f="' + f[0] + '"><span>' + f[1] + '</span></button>';
        }).join('') + '</div></div></div>' +
        '<div class="kpis">' + kpis.map(C.kpi).join('') + '</div>' +
        '<div class="bsc-layout"><div class="bsc-main"><div class="card bsc-globe-card' + (isMap ? ' map' : '') + (isSat ? ' sat' : '') + '"><canvas class="bsc-canvas" aria-label="' + (isMap ? 'Carte des clients : glissez pour déplacer, Ctrl + molette pour zoomer' : 'Planète des clients : glissez pour la faire tourner') + '"></canvas>' +
        (isMap ? '' : '<div class="bsc-vignette" aria-hidden="true"></div>') +
        '<div class="bsc-tip" hidden></div>' +
        '<div class="bsc-topbar"><div class="bsc-live"><i></i>En direct</div><div class="bsc-mode" role="group" aria-label="Type de vue">' +
        [['carte', 'map', 'Carte', 'Carte vectorielle'], ['reel', 'satellite', 'Réaliste', 'Mode réaliste : vue satellite avec routes et noms'], ['globe', 'globe', 'Globe 3D', 'Globe 3D']].map(function (v) { return '<button type="button" data-vue="' + v[0] + '" aria-pressed="' + (ui.vue === v[0]) + '" title="' + v[3] + '">' + ic(v[1], 15) + '<span>' + v[2] + '</span></button>'; }).join('') +
        '</div><button type="button" class="bsc-tour" data-act="tour" aria-pressed="false">' + ic('play', 14) + '<span>Visite guidée</span></button></div>' +
        '<div class="bsc-tools">' + fsButton() + '<button type="button" data-z="1.5" title="Zoomer" aria-label="Zoomer">+</button><button type="button" data-z="0.67" title="Dézoomer" aria-label="Dézoomer">−</button><button type="button" data-act="home" title="Recentrer sur mes fiches" aria-label="Recentrer">' + ic('target', 17) + '</button><button type="button" data-act="world" title="Vue du monde" aria-label="Vue du monde">' + ic('globe', 17) + '</button></div>' +
        '<div class="bsc-spot" hidden></div>' +
        '<div class="bsc-legend"><span>' + pastille(true) + 'Clients</span><span>' + pastille(false) + 'Prospects</span>' + (hub ? '<span><i class="hub"></i>Siège</span>' : '') +
        (isMap ? '<span class="bsc-lg-heat"' + (isSat ? ' hidden' : '') + ' title="Teinte des départements selon le nombre de fiches"><b></b>Fiches par département</span>' : '') + '</div>' +
        (isMap ? '' : '<div class="bsc-hint">Glissez pour tourner · Ctrl + molette pour zoomer · clic sur une ville</div>') + '</div>' +
        feedHtml() + '</div>' +
        '<div class="bsc-side">' +
        '<div class="bsc-selwrap">' + (ui.sel ? selHtml() : '') + '</div>' +
        '<section class="card bsc-villes">' + tete('map-pin', 'Top villes', 'Clients et prospects par ville') + (places.length ? '<div class="bsc-places">' + places.slice(0, 10).map(function (g, i) {
          var c = g.clients, pr = g.items.length - c, m = mrr(g.items);
          return '<button type="button" class="bsc-place' + (ui.sel === g.key ? ' on' : '') + '" data-p="' + i + '"><span class="bsc-rank">' + (i + 1) + '</span><span class="bsc-pn">' + esc(g.name) + (g.approx ? ' <em>(département)</em>' : '') +
            '<small>' + (m ? euro(m) + '/mois' : fiches(g.items.length)) + '</small></span>' +
            '<span class="bsc-pbar" title="' + c + ' client(s), ' + pr + ' prospect(s)"><i class="c" style="width:' + (c / max * 100) + '%"></i><i class="p" style="width:' + (pr / max * 100) + '%"></i></span><b>' + g.items.length + '</b></button>';
        }).join('') + '</div>' : '<p class="sr-hint">Aucune fiche localisée pour l’instant. Renseignez la ville de vos prospects.</p>') + '</section>' +
        (unlocated.length ? '<section class="card">' + tete('search', 'Non localisées', fiches(unlocated.length)) + '<p class="sr-hint">Ville absente ou inconnue de l’annuaire intégré : ' + esc(unlocated.slice(0, 6).map(function (p) { return p.entreprise + (p.ville ? ' (' + p.ville + ')' : ''); }).join(', ')) + (unlocated.length > 6 ? '…' : '') + '</p>' +
          '<div class="mt-12"><button type="button" class="btn btn-secondary btn-sm" data-act="osm"' + (ui.busy ? ' disabled' : '') + '>' + ic('globe', 15) + ' Chercher sur OpenStreetMap</button></div>' +
          '<p class="sr-hint mt-12">Envoie seulement le nom de la ville (ou l’adresse) au service public OpenStreetMap, une à la fois. Résultat gardé dans ce navigateur.</p>' + (ui.msg ? '<p class="bsc-msg">' + (ui.busy ? BlackStartLoader.mini(ui.msg) : esc(ui.msg)) + '</p>' : '') + '</section>' : '') +
        '</div></div>';
      if (saisie) {
        champ = root.querySelector('.bsc-search input'); champ.value = saisie.v;
        if (saisie.actif) { champ.focus({ preventScroll: true }); champ.setSelectionRange(saisie.a, saisie.b); }
      }
      var canvas = root.querySelector('.bsc-canvas'), view = initialView();
      // Infobulle : une ville, ou un groupe de villes voisines (vue carte, avant de zoomer).
      function showTip(list, mx, my) {
        var tip = root.querySelector('.bsc-tip');
        if (!list || !list.length) { tip.hidden = true; return; }
        var items = list.reduce(function (a, g) { return a.concat(g.items); }, []), cl = list.reduce(function (s, g) { return s + g.clients; }, 0), mm = mrr(items);
        tip.innerHTML = '<b>' + esc(list.length > 1 ? mot(list.length > 2 ? '{0} et {1} villes proches' : '{0} et {1} ville proche').replace('{1}', list.length - 1).replace('{0}', function () { return list[0].name; }) : list[0].name) + '</b><span>' + fiches(items.length) + ' · ' + cl + ' client' + (cl > 1 ? 's' : '') + (mm ? ' · ' + euro(mm) + '/mois' : '') + '</span>' +
          (list.length > 1 ? list.slice(0, 5).map(function (g) { return '<div>' + pastille(g.clients) + esc(g.name) + ' · ' + g.items.length + '</div>'; }).join('') + '<div class="more">Cliquez pour zoomer</div>'
            : items.slice(0, 5).map(function (p) { return '<div>' + pastille(isClient(p)) + esc(p.entreprise) + '</div>'; }).join('') + (items.length > 5 ? '<div class="more">+ ' + (items.length - 5) + (items.length > 6 ? ' autres' : ' autre') + '</div>' : ''));
        tip.hidden = false; tip.style.left = 0; // à droite du curseur, ou à gauche près du bord
        tip.style.left = Math.max(8, mx + 22 + tip.offsetWidth > canvas.clientWidth ? mx - 14 - tip.offsetWidth : mx + 14) + 'px'; tip.style.top = Math.max(8, Math.min(my - 20, canvas.clientHeight - 8 - tip.offsetHeight)) + 'px';
      }
      function lieux() {
        return places.map(function (g) {
          var m = mrr(g.items);
          return { key: g.key, lon: g.lon, lat: g.lat, n: g.items.length, clients: g.clients, name: g.name, place: g, argent: !!m, sub: mot(fiches(g.items.length)) + (m ? ' · ' + mot(euro(m) + '/mois') : '') };
        });
      }
      function pick(g) { stopTour(); select(g, true); }
      if (eng) { // la même carte, avec les fiches à jour
        canvas.replaceWith(eng.toile); canvas = eng.toile; showTip(null);
        eng.maj();
        if (recadrer) eng.home();
      } else if (isMap) {
        var map = window.bsCarteMap.create(canvas, {
          markers: lieux(), hub: hub, style: isSat ? 'satellite' : 'vecteur', google: googleKey(), zones: '.bsc-topbar > *, .bsc-tools, .bsc-legend, .bsc-spot-in',
          onHover: function (c, mx, my) { showTip(c ? c.items.map(function (m) { return m.place; }) : null, mx, my); },
          onPick: function (m) { if (m.place) pick(m.place); },
        });
        eng = {
          vue: 'carte', toile: canvas, maj: function () { map.setMarkers(lieux()); map.setHub(hub); },
          home: function () { map.fit(places.length ? places : null); },
          city: function (g) { map.focus(g.lon, g.lat, nearSpan(g)); },
          at: function (lon, lat) { map.focus(lon, lat, 30); },
          world: function () { map.world(); },
          ping: map.ping, zoomBy: map.zoomBy, select: map.select, plein: map.plein, destroy: map.destroy, setStyle: map.setStyle,
        };
        // Entrée en scène : vue de la France, puis cadrage sur vos fiches.
        map.fit([], 0);
        setTimeout(function () { var g = placeOf(ui.sel); if (eng) { if (g) eng.city(g); else if (places.length) eng.home(); } }, 350);
      } else {
        var gl = window.bsGlobe.create(canvas, {
          background: 'space', center: [0.5, 0.52], radius: 0.38, lon: view.lon - 70, lat: view.lat * 0.4, autoRotate: 0, maxZoom: 40, markers: markers(), hub: hub, labels: false,
          onHover: function (m, mx, my) { showTip(m && m.place ? [m.place] : null, mx, my); },
          onPick: function (m) { if (m.place) pick(m.place); },
        });
        eng = {
          vue: 'planete', toile: canvas, maj: function () { gl.setMarkers(markers()); gl.setHub(hub); },
          home: function () { var v = initialView(); gl.focus(v.lon, v.lat, Math.min(v.zoom, 5.5)); },
          city: function (g) { gl.focus(g.lon, g.lat, cityZoom()); },
          at: function (lon, lat) { gl.focus(lon, lat, cityZoom()); },
          world: function () { var w = initialView(); gl.focus(w.lon, w.lat * 0.5, 0.8); },
          ping: gl.ping, zoomBy: gl.zoomBy, select: function () {}, plein: gl.plein, destroy: gl.destroy,
        };
        // Entrée en scène : la planète arrive de loin en tournant, puis plonge sur vos fiches.
        setTimeout(function () { var g = placeOf(ui.sel); if (eng) { if (g) eng.city(g); else eng.home(); } }, 700);
      }
      var g0 = ui.sel && placeOf(ui.sel); // la ville choisie, si ses fiches y sont toujours
      if (g0) spot(g0); else ui.sel = null;
      eng.select(ui.sel);
      // Activité en direct : chaque événement s'allume tour à tour.
      feedIdx = 0;
      feedTimer = setInterval(function () {
        if (!root.isConnected) { cleanup(); return; }
        if (!feed.length || document.hidden || !eng || tour) return;
        var n = Math.min(feed.length, 9), f = feed[feedIdx++ % n];
        eng.ping(f.loc.lon, f.loc.lat, teinte(f.type === 'signature' || isClient(f.p)), mot(f.label) + ' · ' + f.p.entreprise);
        Array.prototype.forEach.call(root.querySelectorAll('.bsc-ev'), function (el) { el.classList.toggle('on', +el.getAttribute('data-ev') === (feedIdx - 1) % n); });
      }, 3800);
    }
    function personHtml(p, i) {
      var val = isClient(p) ? (+p.mrrValue ? euro(p.mrrValue) + '<small>/mois</small>' : '') : (+p.dealValue ? euro(p.dealValue) + '<small> en jeu</small>' : '');
      var tel = String(p.telephone || '').replace(/[^\d+]/g, '');
      return '<article class="bsc-person" data-pid="' + esc(p.id) + '">' +
        '<span class="bsc-av bs-av" style="--h:' + hue(p.entreprise) + '">' + esc(initials(p.entreprise)) + '</span>' +
        '<div class="bsc-pm"><b>' + esc(p.entreprise) + '</b><span>' + esc([p.contact, p.secteur].filter(Boolean).join(' · ')) + '</span>' +
        '<div class="bsc-tags"><span class="badge tone-' + ((window.__bsNoyau.STATUTS[p.statut] || {}).tone || 'slate') + '">' + esc(STATUTS[p.statut] || 'Prospect') + '</span>' + (p.prochaineRelance ? '<span class="badge tone-slate">' + ic('calendar', 12) + esc(frDate(p.prochaineRelance) + (p.prochaineRelanceHeure ? ' · ' + p.prochaineRelanceHeure : '')) + '</span>' : '') + (p.priorite === 'haute' ? '<span class="badge tone-rose">Priorité haute</span>' : '') + '</div></div>' +
        '<div class="bsc-pv">' + (val ? '<strong>' + val + '</strong>' : '') + '<div class="bsc-pa">' + (tel ? '<a class="icon-btn icon-btn-secondary" href="tel:' + esc(tel) + '" title="Appeler ' + esc(p.contact || p.entreprise) + '" aria-label="Appeler">' + ic('phone', 14) + '</a>' : '') +
        '<button type="button" class="icon-btn icon-btn-secondary" data-open="' + esc(p.id) + '" title="Ouvrir la fiche" aria-label="Ouvrir la fiche de ' + esc(p.entreprise) + '">' + ic('external-link', 14) + '</button></div></div></article>';
    }
    function selHtml() {
      var g = placeOf(ui.sel);
      if (!g) return '';
      var items = g.items.slice().sort(function (a, b) { return (isClient(b) - isClient(a)) || ((+b.mrrValue || +b.dealValue || 0) - (+a.mrrValue || +a.dealValue || 0)); });
      var m = mrr(g.items), pv = pipe(g.items);
      var np = g.items.length - g.clients;
      return '<section class="card bsc-sel">' + tete('map-pin', esc(g.name), g.clients + ' client' + (g.clients > 1 ? 's' : '') + ' · ' + np + ' prospect' + (np > 1 ? 's' : ''), '<button type="button" class="icon-btn" data-act="unsel" title="Toutes les villes" aria-label="Toutes les villes">' + ic('x', 18) + '</button>') +
        '<div class="bsc-selk"><div><b>' + euro(m) + '</b><span>par mois</span></div><div><b>' + euro(pv) + '</b><span>en jeu</span></div></div>' +
        '<div class="bsc-people">' + items.map(personHtml).join('') + '</div></section>';
    }
    // Carte flottante sur la planète : la ville en cours (sélection ou visite guidée).
    function spot(g) {
      var el = root.querySelector('.bsc-spot'); if (!el) return;
      if (!g) { el.hidden = true; return; }
      var m = mrr(g.items), top = g.items.slice().sort(function (a, b) { return (isClient(b) - isClient(a)); }).slice(0, 3);
      el.innerHTML = '<div class="bsc-spot-in"><span class="bsc-spot-k">' + (tour ? 'Visite · ' + (tourIdx) + '/' + Math.min(places.length, 8) : 'Ville sélectionnée') + '</span><b>' + esc(g.name) + '</b>' +
        '<p>' + g.clients + ' client' + (g.clients > 1 ? 's' : '') + ' · ' + (g.items.length - g.clients) + ' prospect' + (g.items.length - g.clients > 1 ? 's' : '') + (m ? ' · <strong>' + euro(m) + '/mois</strong>' : '') + '</p>' +
        '<ul>' + top.map(function (p) { return '<li>' + pastille(isClient(p)) + esc(p.entreprise) + '</li>'; }).join('') + '</ul></div>';
      el.hidden = false; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
    }
    function select(g, fly) {
      ui.sel = g.key;
      if (fly && eng) eng.city(g);
      if (eng) { eng.ping(g.lon, g.lat, teinte(g.clients), g.name); eng.select(g.key); }
      refreshSide(); spot(g);
      Array.prototype.forEach.call(root.querySelectorAll('.bsc-place'), function (b) { b.classList.toggle('on', places[+b.getAttribute('data-p')] === g); });
    }
    // Mise à jour du panneau sans recréer la planète.
    function refreshSide() {
      var w = root.querySelector('.bsc-selwrap'); if (w) w.innerHTML = ui.sel ? selHtml() : '';
      if (!ui.sel) spot(null);
    }
    // Visite guidée : la caméra survole vos principales villes, une à une.
    var tour = 0, tourIdx = 0;
    function startTour() {
      if (!places.length || !eng) return;
      tourIdx = 0; step();
      tour = setInterval(step, 5200);
      var b = root.querySelector('.bsc-tour'); if (b) { b.setAttribute('aria-pressed', 'true'); b.innerHTML = ic('pause', 14) + '<span>Arrêter la visite</span>'; }
      function step() {
        if (!root.isConnected || !eng) { stopTour(true); return; }
        var n = Math.min(places.length, 8);
        if (tourIdx >= n) { stopTour(); eng.home(); return; }
        var g = places[tourIdx++]; select(g, true);
      }
    }
    function stopTour(silent) {
      if (!tour) return;
      clearInterval(tour); tour = 0;
      if (silent) return;
      var b = root.querySelector('.bsc-tour'); if (b) { b.setAttribute('aria-pressed', 'false'); b.innerHTML = ic('play', 14) + '<span>Visite guidée</span>'; }
    }
    function find(q) {
      q = window.bsGlobe.norm ? window.bsGlobe.norm(q) : String(q).toLowerCase(); if (!q) return;
      var hit = null, pid = null;
      places.some(function (g) {
        if ((window.bsGlobe.norm ? window.bsGlobe.norm(g.name) : g.name.toLowerCase()).indexOf(q) === 0) { hit = g; return true; }
        return g.items.some(function (p) { var n = window.bsGlobe.norm ? window.bsGlobe.norm(p.entreprise + ' ' + (p.contact || '')) : (p.entreprise + ' ' + (p.contact || '')).toLowerCase(); if (n.indexOf(q) >= 0) { hit = g; pid = p.id; return true; } return false; });
      });
      if (!hit) { ui.msg = ''; var s = root.querySelector('.bsc-search'); if (s) { s.classList.remove('miss'); void s.offsetWidth; s.classList.add('miss'); } return; }
      stopTour(); select(hit, true);
      if (pid) { var el = root.querySelector('.bsc-person[data-pid="' + (window.CSS && CSS.escape ? CSS.escape(pid) : pid) + '"]'); if (el) { el.classList.add('flash'); el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }
    }
    function cleanup() { clearInterval(feedTimer); stopTour(true); if (eng) eng.destroy(); eng = null; if (unsub) unsub(); unsub = null; if (!root.isConnected) fsOff(); }

    // Recherche en ligne des villes inconnues, une par seconde.
    function osm() {
      var todo = {}, keys;
      unlocated.forEach(function (p) { var q = (p.ville || '').trim() || (p.adresse || '').trim(); if (q) todo[window.bsGlobe.norm(q)] = q; });
      keys = Object.keys(todo).filter(function (k) { return !(k in cache); });
      if (!keys.length) { ui.msg = 'Rien de plus à chercher : complétez la ville des fiches restantes.'; render(); return; }
      ui.busy = true; ui.msg = 'Recherche de ' + keys.length + ' lieu(x)…'; render();
      var found = 0, i = 0;
      (function next() {
        if (i >= keys.length) { writeCache(cache); ui.busy = false; ui.msg = found + ' lieu(x) trouvé(s) sur ' + keys.length + '.'; render(found > 0); return; }
        var k = keys[i++], q = todo[k];
        window.bsGlobe.geocodeOnline(q).then(function (r) {
          cache[k] = r ? { name: q, lat: r.lat, lon: r.lon } : false; if (r) found++;
        }).catch(function () { /* hors ligne : on réessaiera plus tard */ }).then(function () { setTimeout(next, 1100); });
      })();
    }

    // Plein écran : toute la rubrique passe en plein écran (la carte occupe l'écran, le reste est masqué), pour que
    // changer de vue ou de filtre n'en fasse pas sortir. Sans l'API (iPhone), la carte couvre la fenêtre.
    var pseudoFs = false;
    function isFs() { return pseudoFs || document.fullscreenElement === root || document.webkitFullscreenElement === root; }
    function fsSvg(on) {
      var d = on ? ['M8 3v3a2 2 0 0 1-2 2H3', 'M21 8h-3a2 2 0 0 1-2-2V3', 'M3 16h3a2 2 0 0 1 2 2v3', 'M16 21v-3a2 2 0 0 1 2-2h3']
        : ['M8 3H5a2 2 0 0 0-2 2v3', 'M21 8V5a2 2 0 0 0-2-2h-3', 'M3 16v3a2 2 0 0 0 2 2h3', 'M16 21h3a2 2 0 0 0 2-2v-3'];
      return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d.map(function (x) { return '<path d="' + x + '"/>'; }).join('') + '</svg>';
    }
    function fsButton() {
      var on = isFs(), lab = on ? 'Quitter le plein écran (Échap)' : 'Plein écran';
      return '<button type="button" class="bsc-fsbtn" data-act="fs" title="' + lab + '" aria-label="' + lab + '" aria-pressed="' + on + '">' + fsSvg(on) + '</button>';
    }
    function syncFs() {
      if (!root.isConnected) { fsOff(); return; }
      var on = isFs();
      root.classList.toggle('bsc-is-fs', on);
      root.classList.toggle('bsc-fs', pseudoFs);
      document.documentElement.classList.toggle('bsc-noscroll', pseudoFs);
      var b = root.querySelector('[data-act=fs]');
      if (b) b.outerHTML = fsButton();
      if (eng) eng.plein(on);
    }
    function pseudoOn() { pseudoFs = true; syncFs(); }
    function enterFs() {
      var req = root.requestFullscreen || root.webkitRequestFullscreen;
      if (!req) { pseudoOn(); return; }
      try { var pr = req.call(root); if (pr && pr.catch) pr.catch(pseudoOn); } catch (err) { pseudoOn(); }
    }
    function exitFs() {
      if (pseudoFs) { pseudoFs = false; syncFs(); return; }
      var ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (ex && (document.fullscreenElement || document.webkitFullscreenElement)) { try { var pr = ex.call(document); if (pr && pr.catch) pr.catch(function () {}); } catch (err) {} }
    }
    function onFsKey(e) { if (e.key === 'Escape' && pseudoFs) exitFs(); }
    function fsOff() {
      document.removeEventListener('fullscreenchange', syncFs); document.removeEventListener('webkitfullscreenchange', syncFs);
      document.removeEventListener('keydown', onFsKey);
      if (pseudoFs) { pseudoFs = false; document.documentElement.classList.remove('bsc-noscroll'); }
    }
    document.addEventListener('fullscreenchange', syncFs); document.addEventListener('webkitfullscreenchange', syncFs);
    document.addEventListener('keydown', onFsKey);

    root.addEventListener('click', function (e) {
      var t = e.target.closest('[data-f],[data-z],[data-act],[data-p],[data-ev],[data-open],[data-vue]'); if (!t || t.disabled) return;
      if (t.hasAttribute('data-open')) { var oid = t.getAttribute('data-open'); if (isFs()) { exitFs(); setTimeout(function () { openFiche(oid); }, 150); } else openFiche(oid); return; }
      if (t.getAttribute('data-act') === 'fs') { if (isFs()) exitFs(); else enterFs(); return; }
      if (t.hasAttribute('data-f')) { ui.filtre = t.getAttribute('data-f'); ui.sel = null; render(true); return; }
      if (t.hasAttribute('data-vue')) {
        var nv = t.getAttribute('data-vue'); if (nv === ui.vue) return;
        var flat = function (v) { return v === 'carte' || v === 'reel'; };
        // Carte ⇄ Réaliste : même vue, seul le fond change (pas de rechargement ni de recadrage).
        if (flat(nv) && flat(ui.vue) && eng && eng.setStyle) {
          ui.vue = nv; writeVue(nv); eng.setStyle(nv === 'reel' ? 'satellite' : 'vecteur');
          Array.prototype.forEach.call(root.querySelectorAll('[data-vue]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-vue') === nv)); });
          var card = root.querySelector('.bsc-globe-card'); if (card) card.classList.toggle('sat', nv === 'reel');
          var heat = root.querySelector('.bsc-lg-heat'); if (heat) heat.hidden = nv === 'reel';
          return;
        }
        ui.vue = nv; writeVue(nv); render(); return;
      }
      stopTour();
      if (!eng) return;
      if (t.hasAttribute('data-z')) { eng.zoomBy(+t.getAttribute('data-z')); return; }
      if (t.hasAttribute('data-p')) { select(places[+t.getAttribute('data-p')], true); return; }
      if (t.hasAttribute('data-ev')) { var f = feed[+t.getAttribute('data-ev')]; if (f) { eng.at(f.loc.lon, f.loc.lat); eng.ping(f.loc.lon, f.loc.lat, teinte(isClient(f.p)), f.p.entreprise); } return; }
      var act = t.getAttribute('data-act');
      if (act === 'home') eng.home();
      else if (act === 'world') eng.world();
      else if (act === 'tour') { if (t.getAttribute('aria-pressed') === 'true') stopTour(); else startTour(); }
      else if (act === 'unsel') { ui.sel = null; eng.select(null); refreshSide(); Array.prototype.forEach.call(root.querySelectorAll('.bsc-place'), function (b) { b.classList.remove('on'); }); }
      else if (act === 'osm') osm();
    });
    // Recherche : Entrée, ou choix dans la liste proposée.
    root.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches('.bsc-search input')) { e.preventDefault(); find(e.target.value); } });
    root.addEventListener('change', function (e) { if (e.target.matches('.bsc-search input')) find(e.target.value); });
    // Toucher la planète arrête la visite guidée.
    root.addEventListener('pointerdown', function (e) { if (e.target.classList && e.target.classList.contains('bsc-canvas')) stopTour(); });
    // Les fiches changent (nouveau client, ville corrigée, collègue) : la carte suit.
    if (window.__bsStore && window.__bsStore.subscribe) {
      var lastSig = '', tm = 0;
      var sub = window.__bsStore.subscribe(function (s) {
        if (!root.isConnected) { cleanup(); return; }
        var sig = (s.prospects || []).map(function (p) { return p.id + p.statut + (p.ville || '') + ((p.events || [])[0] || {}).ts; }).join('|');
        if (sig === lastSig) return;
        lastSig = sig; clearTimeout(tm); tm = setTimeout(function () { if (!ui.busy) render(); }, 400);
      });
      unsub = typeof sub === 'function' ? sub : null;
      lastSig = (store().prospects || []).map(function (p) { return p.id + p.statut + (p.ville || '') + ((p.events || [])[0] || {}).ts; }).join('|');
    }
    render();
  }

  window.bsCarte = { monter: monter };
})();
