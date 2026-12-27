/* Blackstart CRM : rubrique « Visiteurs en direct » (menu › Analyse).
 *
 * Les visites du SaaS (AI Closer Pro, service blackstart-sales), à la manière de la vue « en direct » de Shopify :
 * - combien de personnes sont sur le site en ce moment, qui (client identifié : nom, e-mail, espace, forfait, s'il a
 *   accepté le suivi dans l'application ; sinon visiteur anonyme), où (pays, ville, sur la carte), sur quelle page,
 *   depuis quand et d'où elles viennent ;
 * - les chiffres de la période (aujourd'hui, 7 ou 30 jours) : visiteurs, pages vues, inscriptions, pages, sources,
 *   pays, appareils ;
 * - la traçabilité de chaque personne : ses visites page par page (un client : ses pages vues connecté depuis son
 *   accord ; les pages d'avant restent anonymes, règle de la CNIL pour la mesure d'audience ; s'il retire son accord,
 *   le SaaS efface cet historique), et l'ajout en un clic aux prospects du CRM.
 * Les données restent dans le SaaS : le serveur du CRM les lit à la demande (server/src/routes/visiteurs.js), avec
 * la clé SAAS_ANALYTICS_KEY. Mise à jour toutes les 10 secondes, sans animation en boucle.
 */
(function () {
  'use strict';
  if (window.bsVisiteurs) return;

  var API = '/api/visiteurs/';
  var LIVE_MS = 10000, OVERVIEW_MS = 60000, PEOPLE_MS = 30000;
  var COL = { membre: '#10b981', anonyme: '#3b82f6' };
  // Ce qui est dessiné sur la carte ; les mêmes que --client et --prospect plus bas. Fond sombre : mode sombre et satellite.
  var CLAIR = { client: COL.membre, prospect: COL.anonyme, heat: [37, 99, 235] }, SOMBRE = { client: '#34d399', prospect: '#60a5fa', heat: [56, 189, 248] };
  var PERIODES = [[1, 'Aujourd’hui'], [7, '7 jours'], [30, '30 jours']];
  var PERIODE_KEY = 'bs-visiteurs-periode', STYLE_KEY = 'bs-visiteurs-fond';
  var DEVICES = { desktop: 'Ordinateur', mobile: 'Téléphone', tablet: 'Tablette' };
  var DEVICE_IC = { desktop: 'monitor', mobile: 'smartphone', tablet: 'tablet' };
  var PLANS = { free: 'Gratuit', standard: 'Starter', advanced: 'Pro', premium: 'Team' };
  var CANAL = 'SaaS AI Closer Pro';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ic(name, size) {
    var pl = window.bsIcones && window.bsIcones.plein && window.bsIcones.plein(name);
    var p = pl || (window.bsIcones && window.bsIcones.svg ? window.bsIcones.svg(name) : '');
    return '<svg width="' + (size || 16) + '" height="' + (size || 16) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (p || '<circle cx="12" cy="12" r="8"/>') + '</svg>';
  }
  function n(v) { return (+v || 0).toLocaleString('fr-FR'); }
  var paysNoms = null;
  function pays(code) {
    if (!code) return '';
    try { paysNoms = paysNoms || new Intl.DisplayNames([window.bsLangue ? window.bsLangue.langue : 'fr'], { type: 'region' }); return paysNoms.of(code) || code; } catch (e) { return code; }
  }
  function drapeau(code) {
    if (!/^[A-Z]{2}$/.test(code || '')) return '';
    return String.fromCodePoint(0x1f1e6 + code.charCodeAt(0) - 65, 0x1f1e6 + code.charCodeAt(1) - 65);
  }
  function lieu(o) {
    var parts = [o.city, o.country ? pays(o.country) : ''].filter(Boolean);
    return parts.length ? parts.join(', ') : 'Lieu inconnu';
  }
  function depuis(iso, now) {
    var s = Math.max(0, ((now || Date.now()) - Date.parse(iso)) / 1000);
    if (!isFinite(s)) return '';
    if (s < 60) return Math.round(s) + ' s';
    if (s < 3600) return Math.round(s / 60) + ' min';
    if (s < 86400) return Math.floor(s / 3600) + ' h ' + String(Math.round((s % 3600) / 60)).padStart(2, '0');
    return Math.round(s / 86400) + ' j';
  }
  function ilya(iso) {
    var d = (Date.now() - Date.parse(iso)) / 60000;
    if (!isFinite(d)) return '';
    if (d < 1.2) return 'à l’instant';
    if (d < 60) return 'il y a ' + Math.round(d) + ' min';
    if (d < 1440) return 'il y a ' + Math.round(d / 60) + ' h';
    if (d < 2880) return 'hier';
    return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  }
  function duree(s) {
    s = Math.round(+s || 0);
    if (s < 60) return s + ' s';
    var m = Math.floor(s / 60), r = s % 60;
    return m < 60 ? m + ' min' + (r ? ' ' + String(r).padStart(2, '0') + ' s' : '') : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0');
  }
  function heure(iso) { return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); }
  function jour(iso) { return new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); }
  function initiales(nom) {
    var p = String(nom || '').trim().split(/\s+/).filter(Boolean);
    return ((p[0] || '?').charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase();
  }
  function teinte(key) {
    var h = 0; for (var i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 360;
    return h;
  }
  function avatar(user, key, size) {
    var st = 'width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.38) + 'px';
    if (user) return '<span class="bsv-av" style="' + st + ';--h:' + teinte(user.id || key) + '">' + esc(initiales(user.name)) + '</span>';
    return '<span class="bsv-av anon" style="' + st + '">' + ic('user', Math.round(size * 0.48)) + '</span>';
  }
  function anonNom() { return 'Visiteur anonyme'; }
  function page(p) { return T(p.title || p.path || '/'); }
  // Textes dessinés sur la carte (canevas) : le traducteur de la page ne les voit pas.
  function T(s) { return window.bsLangue && window.bsLangue.t ? window.bsLangue.t(s) : s; }
  function court(s, max) { s = String(s || ''); return s.length > max ? s.slice(0, max - 1).trim() + '…' : s; }
  function pluriel(nb, mot) { return n(nb) + ' ' + mot + (nb > 1 ? 's' : ''); }
  // Lieu le plus précis connu : ville, région, pays (sans répéter la ville quand la région porte le même nom).
  function lieuPrecis(o) {
    var parts = [];
    [o.city, o.region, o.country ? pays(o.country) : ''].forEach(function (x) {
      x = String(x || '').trim();
      if (x && !parts.some(function (y) { return y.toLowerCase() === x.toLowerCase() || x.toLowerCase().indexOf(y.toLowerCase() + ' ') === 0; })) parts.push(x);
    });
    return parts.length ? parts.join(', ') : 'Lieu inconnu';
  }
  function periodeLue() { try { var v = +localStorage.getItem(PERIODE_KEY); return v === 7 || v === 30 ? v : 1; } catch (e) { return 1; } }
  // Fond de la carte : globe satellite (par défaut) ou plan.
  function fondLu() { try { return localStorage.getItem(STYLE_KEY) === 'vecteur' ? 'vecteur' : 'satellite'; } catch (e) { return 'satellite'; } }
  function fuseau() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; } }

  function lire(vue, params) {
    var qs = new URLSearchParams(params || {}).toString();
    return fetch(API + vue + (qs ? '?' + qs : ''), { credentials: 'same-origin', headers: { accept: 'application/json' } }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (b) {
        if (!r.ok) { var e = new Error(b && b.error || 'Erreur ' + r.status); e.code = b && b.code; e.status = r.status; throw e; }
        return b;
      });
    });
  }

  // Fiche déjà dans le CRM (même e-mail) ?
  function ficheCrm(email) {
    if (!email || !window.__bsStore) return null;
    var e = String(email).toLowerCase();
    var l = window.__bsStore.get().prospects || [];
    for (var i = 0; i < l.length; i++) if (String(l[i].email || '').toLowerCase() === e) return l[i];
    return null;
  }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function ajouterProspect(h) {
    var u = h.user, dev = h.devices[0] || {}, d = today(), ts = new Date().toISOString();
    if (ficheCrm(u.email)) return ficheCrm(u.email);
    var notes = [
      'Compte du SaaS AI Closer Pro' + (u.createdAt ? ', inscrit le ' + new Date(u.createdAt).toLocaleDateString('fr-FR') : '') + '.',
      u.org ? 'Espace : ' + u.org + (u.plan ? ' (forfait ' + (PLANS[u.plan] || u.plan) + ')' : '') : '',
      'Simulations : ' + (u.simulations || 0) + ' (dont ' + (u.completedCalls || 0) + ' terminées).',
      dev.firstSource ? 'Venu par : ' + dev.firstSource + '.' : '',
    ].filter(Boolean).join('\n');
    var p = {
      id: newId(), entreprise: u.org && u.org !== u.name ? u.org : u.name, secteur: '', contact: u.name, telephone: '', whatsapp: '', email: u.email,
      ville: dev.city || '', adresse: '', site: '', canal: CANAL, statut: 'a_appeler', priorite: u.plan && u.plan !== 'free' ? 'haute' : 'moyenne',
      tags: ['SaaS'].concat(u.plan ? [PLANS[u.plan] || u.plan] : []), notes: notes, dealValue: 0, mrrValue: 0, signedAt: null, resilieAt: null,
      prochaineRelance: d, prochaineRelanceHeure: '', createdAt: d, updatedAt: d, callLog: [],
      events: [{ id: newId(), ts: ts, date: d, time: new Date().toTimeString().slice(0, 5), type: 'create', text: 'Prospect créé depuis Visiteurs en direct (compte du SaaS)' }],
    };
    window.__bsStore.set(function (s) { return { prospects: [p].concat(s.prospects || []) }; });
    return p;
  }

  function monter(root) {
    if (!root || root.getAttribute('data-bsv')) return;
    root.setAttribute('data-bsv', '1');
    ensureCss();
    // Version autonome (fichier HTML seul) : pas de serveur pour lire le SaaS.
    if (!(window.BS_SERVER && window.BS_SERVER.user)) {
      root.innerHTML = '<div class="page-head"><div class="page-head-text"><h1 class="page-title">Visiteurs en direct</h1><p class="page-sub">Disponible dans la version équipe (serveur Blackstart) : qui visite votre SaaS en ce moment, d’où, et tout son parcours.</p></div></div>';
      return;
    }
    var ui = { periode: periodeLue(), fond: fondLu(), carte: 'live', lieu: null, kind: 'all', q: '', sel: null, hist: null, histErr: '', live: null, ov: null, ppl: null, err: null, etat: null, majLive: 0, more: false, offset: 0 };
    var map = null, timers = [], searchT = 0, premier = true, lieuHtml = '';

    function vivant() { return root.isConnected; }
    function nettoyer() {
      timers.forEach(clearInterval); timers = [];
      if (map) { map.destroy(); map = null; }
      document.documentElement.classList.remove('bsv-noscroll');
      if (drawer.parentNode) drawer.parentNode.removeChild(drawer);
      window.removeEventListener('hashchange', onHash);
      document.removeEventListener('keydown', onKey);
    }

    root.innerHTML =
      '<div class="page-head bsv-head"><div class="page-head-text"><h1 class="page-title">Visiteurs en direct</h1><p class="page-sub">Qui visite votre SaaS en ce moment, d’où, sur quelle page, et tout son parcours</p></div>' +
      '<div class="bsv-headtools"><span class="bsv-status" aria-live="polite"></span><div role="tablist" class="segmented bsv-per">' + PERIODES.map(function (p) {
        return '<button type="button" role="tab" class="seg" data-per="' + p[0] + '"><span>' + p[1] + '</span></button>';
      }).join('') + '</div></div></div>' +
      '<div class="bsv-alert" hidden></div>' +
      '<div class="bsv-kpis"></div>' +
      '<div class="bsv-layout"><div class="bsv-main">' +
      '<div class="card bsv-mapcard' + (ui.fond === 'satellite' ? ' sat' : '') + '"><canvas class="bsv-canvas" role="img" aria-label="Carte des visiteurs : glissez pour déplacer ou faire tourner le globe, Ctrl + molette pour zoomer"></canvas><div class="bsv-tip" hidden></div>' +
      '<div class="bsv-maptop"><div class="bsv-mapmode" role="group" aria-label="Visiteurs affichés"><button type="button" data-carte="live">En ce moment</button><button type="button" data-carte="periode">Sur la période</button></div>' +
      '<div class="bsv-mapright"><div class="bsv-mapmode bsv-mapfond" role="group" aria-label="Fond de carte"><button type="button" data-fond="satellite" aria-pressed="' + (ui.fond === 'satellite') + '" title="Globe et imagerie satellite">' + ic('earth', 15) + '<span>Satellite</span></button><button type="button" data-fond="vecteur" aria-pressed="' + (ui.fond === 'vecteur') + '" title="Carte">' + ic('map', 15) + '<span>Carte</span></button></div>' +
      '<div class="bsv-maptools"><button type="button" data-z="1.6" title="Zoomer" aria-label="Zoomer">+</button><button type="button" data-z="0.62" title="Dézoomer" aria-label="Dézoomer">−</button><button type="button" data-act="cadrer" title="Cadrer sur les visiteurs" aria-label="Cadrer sur les visiteurs">' + ic('target', 15) + '</button><button type="button" data-act="monde" title="Monde entier" aria-label="Monde entier">' + ic('globe', 15) + '</button></div></div></div>' +
      '<div class="bsv-legend"><span><i style="background:var(--client)"></i>Clients identifiés</span><span><i style="background:var(--prospect)"></i>Visiteurs anonymes</span></div><section class="bsv-lieu" hidden></section><div class="bsv-mapempty" hidden></div></div>' +
      '<section class="card bsv-card bsv-chart"></section>' +
      '<div class="bsv-tops"></div>' +
      '</div><aside class="bsv-side"><section class="card bsv-card bsv-now"></section></aside></div>' +
      '<section class="card bsv-card bsv-people"><div class="bsv-ph"><h3>' + ic('footprints', 15) + ' Historique par personne</h3>' +
      '<div class="bsv-ptools"><label class="bsv-search">' + ic('search', 15) + '<input type="search" placeholder="Nom, e-mail, ville, source…" aria-label="Chercher une personne"></label>' +
      '<div role="tablist" class="segmented bsv-kind">' + [['all', 'Tous'], ['members', 'Comptes'], ['anonymous', 'Anonymes']].map(function (k) {
        return '<button type="button" role="tab" class="seg" data-kind="' + k[0] + '"><span>' + k[1] + '</span></button>';
      }).join('') + '</div></div></div><div class="bsv-plist"></div></section>' +
      '<p class="bsv-foot">Localisation à la ville près d’après l’adresse IP (base <a href="https://db-ip.com" target="_blank" rel="noopener">IP Geolocation by DB-IP</a>), jamais l’adresse elle-même. <span>Les navigateurs qui refusent le suivi (Global Privacy Control) ne sont pas comptés, sauf ceux des clients qui l’ont accepté dans l’application.</span></p>';
    // Tiroir du parcours : posé sur la page entière (hors du contenu, qui peut être transformé ou flouté).
    var drawer = document.createElement('div');
    drawer.className = 'bsv-drawer'; drawer.hidden = true;
    drawer.innerHTML = '<div class="bsv-dback" data-act="fermer"></div><aside class="bsv-dpanel" role="dialog" aria-modal="true" aria-label="Parcours de la personne" tabindex="-1"></aside>';
    document.body.appendChild(drawer);
    var panel = drawer.querySelector('.bsv-dpanel');

    var $ = function (s) { return root.querySelector(s); };
    var canvas = $('.bsv-canvas'), tip = $('.bsv-tip');

    // ---------------------------------------------------------------- carte
    function marqueurs() {
      if (ui.carte === 'periode') {
        return ((ui.ov && ui.ov.cities) || []).filter(function (c) { return c.lat != null && c.lon != null; }).map(function (c) {
          return { key: 'c:' + c.city + c.country, lon: c.lon, lat: c.lat, n: c.visitors, clients: c.members, name: c.city, lieu: lieuPrecis(c), sub: T(pluriel(c.visitors, 'visiteur')) + (c.members ? ' · ' + T(pluriel(c.members, 'compte')) : ''), ville: c };
        });
      }
      var by = {};
      ((ui.live && ui.live.visitors) || []).forEach(function (v) {
        if (v.lat == null || v.lon == null) return;
        var k = cleLieu(v);
        var g = by[k] || (by[k] = { key: k, lon: v.lon, lat: v.lat, n: 0, clients: 0, name: v.city || pays(v.country), lieu: lieuPrecis(v), items: [] });
        g.n++; if (v.user) g.clients++; g.items.push(v);
      });
      return Object.keys(by).map(function (k) {
        var g = by[k], v = g.items[0];
        // Une seule personne : qui et sur quelle page ; sinon combien, dont combien de clients identifiés.
        g.sub = g.n === 1 ? (v.user ? v.user.name : T(anonNom())) + ' · ' + court(page(v), 30) : T(g.n + ' en ce moment') + (g.clients ? ' · ' + T(pluriel(g.clients, 'identifié')) : '');
        return g;
      });
    }
    function cleLieu(v) { return 'l:' + v.lat.toFixed(2) + ',' + v.lon.toFixed(2); }
    function couleur(v) { return (document.documentElement.getAttribute('data-scheme') !== 'light' || ui.fond === 'satellite' ? SOMBRE : CLAIR)[v.user ? 'client' : 'prospect']; }
    function cleDe(v) { return v.user ? v.user.id : v.id; }
    // Étiquette ponctuelle au-dessus du lieu d'une personne : qui, et sur quelle page du SaaS.
    function pastille(v, nouveau, duree) {
      if (!map || v.lat == null || v.lon == null) return;
      map.ping(v.lon, v.lat, couleur(v), (v.user ? v.user.name : T(nouveau ? 'Nouveau visiteur' : anonNom())) + ' · ' + court(page(v), 34), duree);
    }
    // Arrivées et changements de page depuis la dernière mise à jour (pas au premier chargement) : 6 au plus.
    var vus = null;
    function annoncer(L) {
      var avant = vus, nb = 0;
      vus = {};
      (L.visitors || []).forEach(function (v) { vus[v.id] = v.path || ''; });
      if (!avant || !map || ui.carte !== 'live') return;
      (L.visitors || []).forEach(function (v) {
        if (nb >= 6 || v.lat == null || v.lon == null) return;
        var nouveau = !(v.id in avant);
        if (nouveau || avant[v.id] !== (v.path || '')) { pastille(v, nouveau, 5); nb++; }
      });
    }
    // Survol (ou focus) d'une personne de la liste « En ce moment » : son lieu s'allume sur la carte.
    var survol = null;
    function montrer(key) {
      if (key === survol) return;
      survol = key;
      if (!map || ui.carte !== 'live') return;
      if (!key) { map.select(null); return; }
      var v = ((ui.live && ui.live.visitors) || []).filter(function (x) { return cleDe(x) === key; })[0];
      if (!v || v.lat == null || v.lon == null) { map.select(null); return; }
      map.select(cleLieu(v));
      pastille(v, false, 2.6);
    }
    function showTip(c, mx, my) {
      if (!c) { tip.hidden = true; return; }
      var lieux = c.items, one = lieux.length === 1 ? lieux[0] : null, list = lieux.reduce(function (a, m) { return a.concat(m.items || []); }, []);
      var name = one ? one.name : T(lieux.length > 2 ? '{0} et {1} autres' : '{0} et {1} autre').replace('{1}', lieux.length - 1).replace('{0}', function () { return lieux[0].name; });
      // En direct, la liste dit déjà qui et quelle page : la bulle donne le nombre de personnes du lieu.
      var sub = !one ? '' : one.items ? T(one.n + ' en ce moment') + (one.clients ? ' · ' + T(pluriel(one.clients, 'identifié')) : '') : one.sub;
      var ou = one && one.lieu;
      tip.innerHTML = '<b>' + esc(name) + '</b>' + (ou ? '<small class="bsv-tipl">' + ic('map-pin', 13) + esc(ou) + '</small>' : '') + (sub ? '<span>' + esc(sub) + '</span>' : '') +
        list.slice(0, 5).map(function (v) { return '<div><i style="background:' + (v.user ? COL.membre : COL.anonyme) + '"></i>' + esc(v.user ? v.user.name : anonNom(v.id)) + ' · ' + esc(page(v)) + '</div>'; }).join('') +
        (list.length > 5 ? '<div class="more">+ ' + (list.length - 5) + (list.length > 6 ? ' autres' : ' autre') + '</div>' : '');
      tip.hidden = false; tip.style.left = 0; // à droite du curseur, ou à gauche près du bord
      tip.style.left = Math.max(8, mx + 22 + tip.offsetWidth > canvas.clientWidth ? mx - 14 - tip.offsetWidth : mx + 14) + 'px';
      tip.style.top = Math.max(8, Math.min(my - 20, canvas.clientHeight - 8 - tip.offsetHeight)) + 'px';
    }
    // Plusieurs personnes au lieu cliqué : qui, sur quelle page, et leur parcours en un clic.
    function rendreLieu() {
      var el = $('.bsv-lieu'), g = ui.lieu && marqueurs().filter(function (m) { return m.key === ui.lieu && m.items && m.items.length > 1; })[0];
      var html = g ? '<header><div><b translate="no">' + esc(g.name) + '</b><small>' + esc(g.sub) + '</small></div><button type="button" data-act="fermer-lieu" title="Fermer" aria-label="Fermer">' + ic('x', 16) + '</button></header><ul>' + g.items.map(function (v) {
        return '<li><button type="button" data-key="' + esc(cleDe(v)) + '">' + avatar(v.user, v.id, 28) + '<span><b>' + esc(v.user ? v.user.name : anonNom(v.id)) + '</b><span>' + esc(page(v)) + '</span></span></button></li>';
      }).join('') + '</ul>' : '';
      if (!g) ui.lieu = null;
      else el.setAttribute('aria-label', T('Personnes à {0}').replace('{0}', function () { return g.name; }));
      el.hidden = !g;
      if (html !== lieuHtml) el.innerHTML = lieuHtml = html; // même liste : on garde l'endroit où elle a défilé
    }
    function creerCarte() {
      if (map || !window.bsCarteMap) return;
      map = window.bsCarteMap.create(canvas, {
        markers: marqueurs(), padding: [84, 64, 84, 64], unit: 'visiteurs', style: ui.fond, globe: true, pins: true, ouverture: .55, // un visiteur seul : son continent, pas sa rue
        zones: '.bsv-mapmode, .bsv-maptools, .bsv-legend, .bsv-lieu, .bsv-mapempty', couleurs: { light: CLAIR, dark: SOMBRE },
        onHover: function (c, mx, my) { showTip(c, mx, my); },
        onPick: function (m) { // une personne : son parcours ; plusieurs au même endroit : on s'approche et on dit qui
          if (m.items && m.items.length === 1) { ouvrir(cleDe(m.items[0])); return; }
          map.focus(m.lon, m.lat, 60); ui.lieu = m.key; rendreLieu();
        },
      });
      map.world();
    }
    function majCarte(cadrer) {
      if (!window.bsCarteMap) return;
      creerCarte();
      var mk = marqueurs();
      map.setMarkers(mk);
      rendreLieu();
      var vide = $('.bsv-mapempty');
      vide.hidden = mk.length > 0 || !ui.live;
      vide.textContent = ui.carte === 'live' ? 'Personne sur le site en ce moment : la carte s’allume dès qu’un visiteur arrive.' : 'Aucune visite localisée sur la période.';
      if (cadrer) { if (mk.length) map.fit(mk.map(function (m) { return { lon: m.lon, lat: m.lat }; }), 900); else map.world(); }
    }

    // ---------------------------------------------------------------- rendu
    function rendreStatut() {
      var el = $('.bsv-status');
      if (ui.err) { el.className = 'bsv-status off'; el.innerHTML = ui.err.code === 'reveil' ? BlackStartLoader.mini('Le SaaS se réveille…') : '<i></i>Hors ligne'; return; }
      if (!ui.live) { el.className = 'bsv-status'; el.innerHTML = BlackStartLoader.mini('Connexion au SaaS…'); return; }
      el.className = 'bsv-status on';
      el.innerHTML = '<i></i>En direct · ' + heure(ui.live.at);
      el.title = 'Actualisé toutes les 10 secondes';
    }
    function rendreAlerte() {
      var el = $('.bsv-alert');
      if (ui.etat && !ui.etat.configure) {
        el.hidden = false; el.className = 'bsv-alert config';
        el.innerHTML = '<b>' + ic('plug', 16) + ' Lien avec le SaaS à brancher</b><p>' + esc(ui.etat.raison || '') + ' Sur Render, ajoutez la même clé (24 caractères au moins) dans <code>ANALYTICS_API_KEY</code> du service <b>blackstart-sales</b> et dans <code>SAAS_ANALYTICS_KEY</code> du CRM.</p>';
        return;
      }
      if (ui.err && ui.err.code !== 'reveil') { el.hidden = false; el.className = 'bsv-alert'; el.innerHTML = '<b>' + ic('triangle-alert', 16) + ' ' + esc(ui.err.message) + '</b>'; return; }
      if (ui.err) { el.hidden = false; el.className = 'bsv-alert soft'; el.innerHTML = '<b>' + ic('clock', 16) + ' Le SaaS se réveille (offre gratuite de l’hébergeur : jusqu’à une minute).</b><p>Les chiffres arrivent tout seuls dès qu’il répond.</p>'; return; }
      el.hidden = true;
    }
    function rendreKpis() {
      var L = ui.live, T = ui.ov && ui.ov.totals, per = ui.periode === 1 ? 'aujourd’hui' : 'sur ' + ui.periode + ' jours';
      var k = [
        ['radar', L ? L.total : '–', 'en ligne maintenant', 'live'],
        ['user-check', L ? L.loggedIn : '–', 'clients identifiés', 'green'],
        ['users', T ? n(T.visitors) : '–', 'visiteurs ' + per, ''],
        ['file-text', T ? n(T.pageviews) : '–', 'pages vues', ''],
        ['user-plus', T ? n(T.signups) : '–', 'inscriptions', 'amber'],
        ['repeat', T ? n(T.returning) : '–', 'visiteurs revenus', ''],
      ];
      $('.bsv-kpis').innerHTML = k.map(function (x, i) {
        return '<div class="bsv-kpi ' + x[3] + (premier ? ' in' : '') + '" style="--i:' + i + '"><span class="bsv-kic">' + ic(x[0], 17) + '</span><div><b>' + x[1] + '</b><span>' + x[2] + '</span></div></div>';
      }).join('');
    }
    function rendreMaintenant() {
      var L = ui.live, el = $('.bsv-now');
      var head = '<h3>' + ic('radio', 15) + ' En ce moment<span class="bsv-h3s">' + (L ? L.total + ' personne' + (L.total > 1 ? 's' : '') : '') + '</span></h3>';
      // Rappel : un client n'apparaît sous son nom que s'il a accepté le suivi dans l'application.
      var note = '<p class="bsv-nownote">' + ic('user-check', 13) + '<span>Nom affiché seulement pour les clients qui ont accepté le suivi dans l’application.</span></p>';
      if (!L) { el.innerHTML = head + BlackStartLoader.zone('Recherche des visiteurs en ligne…'); return; }
      if (!L.visitors.length) { el.innerHTML = head + note + '<div class="bsv-empty">' + ic('moon', 22) + '<p>Personne sur le SaaS pour l’instant.</p><small>Chaque visiteur apparaît ici quelques secondes après son arrivée.</small></div>'; return; }
      var now = Date.parse(L.at);
      var list = L.visitors.slice().sort(function (a, b) { return (b.user ? 1 : 0) - (a.user ? 1 : 0) || Date.parse(b.sessionStartedAt) - Date.parse(a.sessionStartedAt); });
      el.innerHTML = head + note + '<div class="bsv-nowlist">' + list.slice(0, 60).map(function (v) {
        return '<button type="button" class="bsv-nowit" data-key="' + esc(cleDe(v)) + '">' + avatar(v.user, v.id, 38) +
          '<span class="bsv-nowtx"><b>' + esc(v.user ? v.user.name : anonNom(v.id)) + (v.demo ? ' <em class="bsv-tag">démo</em>' : '') + (v.user && v.user.plan && v.user.plan !== 'free' ? ' <em class="bsv-tag plan">' + esc(PLANS[v.user.plan] || v.user.plan) + '</em>' : '') + '</b>' +
          '<span class="bsv-pg">' + ic('file-text', 12) + esc(page(v)) + '</span>' +
          '<small>' + (v.country ? drapeau(v.country) + ' ' : '') + esc(lieu(v)) + ' · ' + ic(DEVICE_IC[v.device] || 'monitor', 11) + ' ' + esc(DEVICES[v.device] || '') + '</small>' +
          '<small>depuis ' + depuis(v.sessionStartedAt, now) + ' · ' + v.sessionPages + ' page' + (v.sessionPages > 1 ? 's' : '') + (v.source ? ' · ' + esc(v.source) : '') + (v.sessions > 1 ? ' · ' + v.sessions + 'ᵉ visite' : ' · 1ʳᵉ visite') + '</small></span>' +
          '<span class="bsv-dot" style="background:' + (v.user ? COL.membre : COL.anonyme) + '"></span></button>';
      }).join('') + '</div>';
    }
    function barres(titre, icone, items, label, val, sub) {
      var max = Math.max(1, items.reduce(function (m, x) { return Math.max(m, val(x)); }, 0));
      return '<section class="card bsv-card"><h3>' + ic(icone, 15) + ' ' + titre + '</h3>' + (items.length ? '<div class="bsv-bars">' + items.slice(0, 8).map(function (x, i) {
        return '<div class="bsv-bar' + (premier ? ' in' : '') + '" style="--i:' + i + '"><span class="bsv-bl">' + label(x) + '</span><b>' + n(val(x)) + '</b><span class="bsv-bt"><i style="width:' + (val(x) / max * 100).toFixed(1) + '%"></i></span>' + (sub ? '<small>' + sub(x) + '</small>' : '') + '</div>';
      }).join('') + '</div>' : '<p class="bsv-none">Pas encore de données sur la période.</p>') + '</section>';
    }
    function rendreTops() {
      var o = ui.ov;
      if (!o) { $('.bsv-tops').innerHTML = '<section class="card bsv-card"><div class="bsv-skel"></div><div class="bsv-skel"></div></section><section class="card bsv-card"><div class="bsv-skel"></div><div class="bsv-skel"></div></section>'; return; }
      var tot = Math.max(1, o.devices.reduce(function (s, d) { return s + d.visitors; }, 0));
      $('.bsv-tops').innerHTML =
        barres('Pages les plus vues', 'file-text', o.pages, function (p) { return '<span class="bsv-pt">' + esc(p.title || p.path) + '</span>' + (p.title ? '<em>' + esc(p.path) + '</em>' : ''); }, function (p) { return p.views; }, function (p) { return n(p.visitors) + ' visiteur' + (p.visitors > 1 ? 's' : ''); }) +
        barres('D’où ils viennent', 'compass', o.sources, function (s) { return esc(s.source); }, function (s) { return s.sessions; }, function (s) { return n(s.sessions) + ' visite' + (s.sessions > 1 ? 's' : '') + ' · ' + n(s.visitors) + ' visiteur' + (s.visitors > 1 ? 's' : ''); }) +
        barres('Pays', 'globe', o.countries, function (c) { return drapeau(c.country) + ' ' + esc(pays(c.country)); }, function (c) { return c.visitors; }, function (c) { return n(c.pageviews) + ' pages'; }) +
        '<section class="card bsv-card"><h3>' + ic('monitor', 15) + ' Appareils</h3>' + (o.devices.length ? '<div class="bsv-dev">' + o.devices.map(function (d) {
          var pc = Math.round(d.visitors / tot * 100);
          return '<div><span class="bsv-dic">' + ic(DEVICE_IC[d.device] || 'monitor', 18) + '</span><b>' + pc + ' %</b><span>' + esc(DEVICES[d.device] || d.device) + '</span><small>' + n(d.visitors) + '</small></div>';
        }).join('') + '</div><div class="bsv-stack">' + o.devices.map(function (d, i) { return '<i style="width:' + (d.visitors / tot * 100) + '%;opacity:' + (1 - i * 0.28) + '"></i>'; }).join('') + '</div>' : '<p class="bsv-none">Pas encore de données sur la période.</p>') +
        (o.totals.avgPageSeconds ? '<p class="bsv-mini">' + ic('clock', 13) + ' ' + duree(o.totals.avgPageSeconds) + ' en moyenne par page · ' + (o.totals.sessions ? (o.totals.pageviews / o.totals.sessions).toFixed(1).replace('.', ',') : '0') + ' pages par visite</p>' : '') + '</section>';
    }
    function rendreCourbe() {
      var o = ui.ov, el = $('.bsv-chart');
      var titre = '<h3>' + ic('chart-column', 15) + (ui.periode === 1 ? ' Visiteurs heure par heure' : ' Visiteurs jour par jour') + '<span class="bsv-h3s">' + (o ? n(o.totals.visitors) + ' visiteurs · ' + n(o.totals.sessions) + ' visites' : '') + '</span></h3>';
      if (!o) { el.innerHTML = titre + BlackStartLoader.zone('Chargement des visites…'); return; }
      // Toutes les heures (ou tous les jours) de la période, même sans visite.
      var by = {}; o.series.forEach(function (s) { by[s.day] = s; });
      var pts = [], start = new Date(o.from), end = new Date(o.to);
      if (o.unit === 'hour') {
        var d0 = today();
        for (var h = 0; h < 24; h++) { var k = d0 + 'T' + String(h).padStart(2, '0'); pts.push({ k: k, l: h + ' h', v: by[k] ? by[k].visitors : 0, p: by[k] ? by[k].pageviews : 0, futur: h > new Date().getHours() }); }
      } else {
        for (var t = new Date(start.getFullYear(), start.getMonth(), start.getDate()); t <= end; t.setDate(t.getDate() + 1)) {
          var key = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
          pts.push({ k: key, l: t.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }), v: by[key] ? by[key].visitors : 0, p: by[key] ? by[key].pageviews : 0 });
        }
      }
      var max = Math.max(1, pts.reduce(function (m, x) { return Math.max(m, x.v); }, 0));
      var step = Math.max(1, Math.ceil(pts.length / 12));
      el.innerHTML = titre + '<div class="bsv-cols' + (premier ? ' in' : '') + '" style="--n:' + pts.length + '">' + pts.map(function (x, i) {
        return '<div class="bsv-col' + (x.futur ? ' fut' : '') + '" title="' + esc(x.l) + ' : ' + x.v + ' visiteur' + (x.v > 1 ? 's' : '') + ', ' + x.p + ' page' + (x.p > 1 ? 's' : '') + '" style="--i:' + i + '"><span class="bsv-cv">' + (x.v ? x.v : '') + '</span><i style="height:' + (x.v ? Math.max(4, x.v / max * 100) : 0) + '%"></i><em>' + (i % step === 0 ? esc(x.l) : '') + '</em></div>';
      }).join('') + '</div>';
    }
    function rendrePersonnes() {
      var el = $('.bsv-plist');
      Array.prototype.forEach.call(root.querySelectorAll('[data-kind]'), function (b) { var on = b.getAttribute('data-kind') === ui.kind; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); });
      if (!ui.ppl) { el.innerHTML = BlackStartLoader.zone('Chargement des visiteurs…'); return; }
      if (!ui.ppl.length) { el.innerHTML = '<p class="bsv-none">' + (ui.q ? T('Personne ne correspond à « {0} ».').replace('{0}', function () { return esc(ui.q); }) : 'Aucune visite enregistrée pour l’instant.') + '</p>'; return; }
      el.innerHTML = '<div class="bsv-table" role="table"><div class="bsv-tr th" role="row"><span>Personne</span><span>Lieu</span><span>Dernière visite</span><span>Visites</span><span>Pages</span><span>Venu par</span></div>' +
        ui.ppl.map(function (p) {
          var crm = p.user && ficheCrm(p.user.email);
          return '<button type="button" class="bsv-tr" role="row" data-key="' + esc(p.key) + '"><span class="bsv-who">' + avatar(p.user, p.key, 32) + '<span><b>' + esc(p.user ? p.user.name : anonNom(p.key)) + (p.live ? ' <i class="bsv-livedot" title="En ce moment sur le site"></i>' : '') + (crm ? ' <em class="bsv-tag crm">CRM</em>' : '') + '</b><small>' + esc(p.user ? p.user.email : T('anonyme') + ' · ' + (DEVICES[p.device] || '')) + '</small></span></span>' +
            '<span>' + (p.country ? drapeau(p.country) + ' ' : '') + esc(p.city || pays(p.country) || '—') + '</span><span>' + esc(p.live ? 'en ce moment' : ilya(p.lastSeenAt)) + '</span><span>' + n(p.sessions) + '</span><span>' + n(p.pageviews) + '</span><span>' + esc(p.firstSource || '—') + '</span></button>';
        }).join('') + '</div>' + (ui.more ? '<div class="bsv-moreb"><button type="button" class="btn btn-secondary btn-sm" data-act="plus">Afficher plus</button></div>' : '');
    }
    function rendrePeriode() {
      Array.prototype.forEach.call(root.querySelectorAll('[data-per]'), function (b) { var on = +b.getAttribute('data-per') === ui.periode; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); });
      Array.prototype.forEach.call(root.querySelectorAll('[data-carte]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-carte') === ui.carte); });
      Array.prototype.forEach.call(root.querySelectorAll('[data-fond]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-fond') === ui.fond); });
      $('.bsv-mapcard').classList.toggle('sat', ui.fond === 'satellite');
    }
    function tout() { rendreStatut(); rendreAlerte(); rendreKpis(); rendreMaintenant(); rendreCourbe(); rendreTops(); rendrePersonnes(); rendrePeriode(); }

    // ---------------------------------------------------------------- tiroir : parcours d'une personne
    function ouvrir(key) {
      ui.sel = key; ui.hist = null; ui.histErr = '';
      if (!drawer.parentNode) document.body.appendChild(drawer);
      drawer.hidden = false; document.documentElement.classList.add('bsv-noscroll');
      rendreTiroir();
      panel.focus({ preventScroll: true });
      lire('person', { key: key }).then(function (h) { if (ui.sel === key) { ui.hist = h; rendreTiroir(); } })
        .catch(function (e) { if (ui.sel === key) { ui.histErr = e.message; rendreTiroir(); } });
    }
    function fermer() { ui.sel = null; ui.hist = null; drawer.hidden = true; document.documentElement.classList.remove('bsv-noscroll'); }
    function rendreTiroir() {
      var el = panel, h = ui.hist;
      var close = '<button type="button" class="bsv-x" data-act="fermer" aria-label="Fermer">' + ic('x', 18) + '</button>';
      if (ui.histErr) { el.innerHTML = close + '<p class="bsv-none">' + esc(ui.histErr) + '</p>'; return; }
      if (!h) { el.innerHTML = close + BlackStartLoader.zone('Chargement du parcours…'); return; }
      var u = h.user, dev = h.devices[0] || {}, crm = u && ficheCrm(u.email);
      var totS = h.devices.reduce(function (s, d) { return s + d.sessions; }, 0), totP = h.devices.reduce(function (s, d) { return s + d.pageviews; }, 0);
      var first = h.devices.reduce(function (m, d) { return !m || d.firstSeenAt < m.firstSeenAt ? d : m; }, null) || {};
      // Visites (regroupées par session), les plus récentes d'abord ; pages dans l'ordre chronologique.
      var sessions = [], byS = {};
      h.views.forEach(function (v) {
        var k = v.device + ':' + v.session, s = byS[k];
        if (!s) { s = byS[k] = { views: [], device: v.device }; sessions.push(s); }
        s.views.unshift(v);
      });
      var devById = {}; h.devices.forEach(function (d) { devById[d.id] = d; });
      el.innerHTML = close +
        '<div class="bsv-dhead">' + avatar(u, h.key, 58) + '<div><h2>' + esc(u ? u.name : anonNom(h.key)) + (h.live ? ' <span class="bsv-status on sm"><i></i>en ce moment</span>' : '') + '</h2>' +
        (u ? '<a href="mailto:' + esc(u.email) + '">' + esc(u.email) + '</a>' : '<p>Visiteur anonyme · ' + esc(lieu(dev)) + '</p>') + '</div></div>' +
        (u ? '<div class="bsv-dfacts"><span>' + ic('building', 13) + esc(u.org || '—') + '</span><span>' + ic('award', 13) + esc(T('Forfait {0}').replace('{0}', PLANS[u.plan] || u.plan || '—')) + '</span><span>' + ic('calendar', 13) + T('Inscrit le {0}').replace('{0}', u.createdAt ? new Date(u.createdAt).toLocaleDateString('fr-FR') : '—') + '</span><span>' + ic('phone-call', 13) + n(u.simulations) + ' simulation' + (u.simulations > 1 ? 's' : '') + ' (' + n(u.completedCalls) + ' terminées)</span></div>' +
          '<div class="bsv-dcrm">' + (crm ? '<span>' + ic('circle-check', 15) + ' Dans le CRM : <b>' + esc(crm.entreprise) + '</b></span><a class="btn btn-secondary btn-sm" href="#/prospects">Voir les prospects</a>' : '<span>' + ic('user-plus', 15) + ' Pas encore dans le CRM</span><button type="button" class="btn btn-primary btn-sm" data-act="ajouter">Ajouter aux prospects</button>') + '</div>' : '') +
        '<div class="bsv-dstats"><div><b>' + n(totS) + '</b><span>visite' + (totS > 1 ? 's' : '') + '</span></div><div><b>' + n(totP) + '</b><span>pages vues</span></div><div><b>' + esc(first.firstSource || '—') + '</b><span>première source</span></div><div><b>' + (first.firstSeenAt ? new Date(first.firstSeenAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '—') + '</b><span>première visite</span></div></div>' +
        '<h4>' + ic('laptop', 14) + ' Appareils</h4><div class="bsv-ddev">' + h.devices.map(function (d) {
          return '<div>' + ic(DEVICE_IC[d.device] || 'monitor', 16) + '<span><b>' + esc([DEVICES[d.device], d.browser, d.os].filter(Boolean).join(' · ')) + '</b><small>' + (d.country ? drapeau(d.country) + ' ' : '') + esc(lieu(d)) + ' · ' + esc(T('vu {0}').replace('{0}', T(ilya(d.lastSeenAt)))) + '</small></span></div>';
        }).join('') + '</div>' +
        '<h4>' + ic('route', 14) + ' Parcours, visite par visite</h4>' +
        (sessions.length ? '<ol class="bsv-tl">' + sessions.map(function (s) {
          var a = s.views[0], tot = s.views.reduce(function (t, v) { return t + v.seconds; }, 0), d = devById[s.device] || {};
          return '<li class="bsv-sess"><div class="bsv-sh"><b>' + esc(jour(a.at)) + ', ' + heure(a.at) + '</b><span>' + s.views.length + ' page' + (s.views.length > 1 ? 's' : '') + (tot ? ' · ' + duree(tot) : '') + (a.source ? ' · ' + esc(T(a.source)) + (a.campaign ? ' (' + esc(a.campaign) + ')' : '') : '') + ' · ' + ic(DEVICE_IC[d.device] || 'monitor', 11) + (a.city ? ' ' + esc(a.city) : '') + '</span></div><ul>' +
            s.views.map(function (v) { return '<li><time>' + heure(v.at) + '</time><span><b>' + esc(page(v)) + '</b>' + (v.title ? '<em>' + esc(v.path) + '</em>' : '') + '</span><small>' + (v.seconds ? duree(v.seconds) : '') + '</small></li>'; }).join('') + '</ul></li>';
        }).join('') + '</ol>' : '<p class="bsv-none">Aucune page vue enregistrée.</p>') +
        (h.views.length >= 400 ? '<p class="bsv-mini">Les 400 dernières pages vues sont affichées.</p>' : '');
    }

    // ---------------------------------------------------------------- données
    function majLive(cadrer) {
      return lire('live').then(function (L) {
        var avant = ui.live ? ui.live.total : -1;
        ui.live = L; ui.err = null;
        rendreStatut(); rendreAlerte(); rendreKpis(); rendreMaintenant();
        if (ui.carte === 'live') majCarte(cadrer || (avant <= 0 && L.total > 0));
        annoncer(L);
      }).catch(function (e) { ui.err = e; rendreStatut(); rendreAlerte(); if (!ui.live) rendreMaintenant(); });
    }
    function majOverview() {
      return lire('overview', { days: ui.periode, tz: fuseau() }).then(function (o) {
        ui.ov = o; rendreKpis(); rendreCourbe(); rendreTops();
        if (ui.carte === 'periode') majCarte(false);
      }).catch(function () {});
    }
    function majPersonnes(reset) {
      if (reset) ui.offset = 0;
      return lire('people', { q: ui.q, kind: ui.kind, offset: 0, limit: 25 + ui.offset }).then(function (r) {
        ui.ppl = r.people; ui.more = r.more; rendrePersonnes();
      }).catch(function () { if (!ui.ppl) { ui.ppl = []; rendrePersonnes(); } });
    }
    function demarrer() {
      lire('etat').then(function (e) {
        ui.etat = e; rendreAlerte();
        if (!e.configure) { ui.live = { at: new Date().toISOString(), total: 0, loggedIn: 0, visitors: [] }; ui.ov = null; ui.ppl = []; tout(); creerCarte(); return; }
        Promise.all([majLive(true), majOverview(), majPersonnes(true)]).then(function () { premier = false; });
        timers.push(setInterval(function () { if (!vivant()) return nettoyer(); if (!document.hidden) majLive(false); }, LIVE_MS));
        timers.push(setInterval(function () { if (!vivant()) return nettoyer(); if (!document.hidden) majOverview(); }, OVERVIEW_MS));
        timers.push(setInterval(function () { if (!vivant()) return nettoyer(); if (!document.hidden && !ui.q) majPersonnes(false); }, PEOPLE_MS));
      }).catch(function (e) { ui.err = e; tout(); });
    }

    // ---------------------------------------------------------------- événements
    function onClick(e) {
      var t = e.target.closest('button, a, [data-act]');
      if (!t || !(root.contains(t) || drawer.contains(t))) return;
      var per = t.getAttribute('data-per'), carte = t.getAttribute('data-carte'), fond = t.getAttribute('data-fond'), kind = t.getAttribute('data-kind'), key = t.getAttribute('data-key'), act = t.getAttribute('data-act'), z = t.getAttribute('data-z');
      if (per) { ui.periode = +per; try { localStorage.setItem(PERIODE_KEY, per); } catch (x) {} ui.ov = null; rendrePeriode(); rendreKpis(); rendreCourbe(); rendreTops(); majOverview(); }
      else if (carte) { ui.carte = carte; ui.lieu = null; showTip(null); rendrePeriode(); majCarte(true); }
      else if (fond) { ui.fond = fond; try { localStorage.setItem(STYLE_KEY, fond); } catch (x) {} rendrePeriode(); if (map) map.setStyle(fond); }
      else if (kind) { ui.kind = kind; ui.ppl = null; rendrePersonnes(); majPersonnes(true); }
      else if (key) ouvrir(key);
      else if (z && map) map.zoomBy(+z);
      else if (act === 'cadrer') majCarte(true);
      else if (act === 'monde' && map) map.world();
      else if (act === 'fermer-lieu') { ui.lieu = null; rendreLieu(); }
      else if (act === 'fermer') fermer();
      else if (act === 'plus') { ui.offset += 25; majPersonnes(false); }
      else if (act === 'ajouter' && ui.hist && ui.hist.user) {
        ajouterProspect(ui.hist);
        rendreTiroir(); rendrePersonnes();
      }
      else if (t.getAttribute('href') === '#/prospects') fermer();
    }
    root.addEventListener('click', onClick);
    drawer.addEventListener('click', onClick);
    // Liste « En ce moment » : survoler ou parcourir au clavier une personne allume son lieu sur la carte.
    function ligne(e) { var it = e.target && e.target.closest ? e.target.closest('.bsv-nowit') : null; return it ? it.getAttribute('data-key') : null; }
    root.addEventListener('mouseover', function (e) { montrer(ligne(e)); });
    root.addEventListener('mouseleave', function () { montrer(null); });
    root.addEventListener('focusin', function (e) { var k = ligne(e); if (k) montrer(k); });
    root.addEventListener('focusout', function (e) { var r = e.relatedTarget; if (!r || !r.closest || !r.closest('.bsv-nowit')) montrer(null); });
    function onKey(e) { if (e.key === 'Escape' && ui.sel) fermer(); }
    function onHash() { if (!/^#\/?visiteurs/.test(location.hash)) nettoyer(); }
    document.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', onHash);
    root.querySelector('.bsv-search input').addEventListener('input', function (e) {
      clearTimeout(searchT);
      var v = e.target.value.trim();
      searchT = setTimeout(function () { ui.q = v; majPersonnes(true); }, 300);
    });

    tout();
    creerCarte();
    demarrer();
    root.bsvRafraichir = function () { return majLive(false); }; // accès depuis la page (tests, captures)
  }

  var CSS = [
    '.bsv-root{display:flex;flex-direction:column;gap:16px;padding-bottom:28px}',
    '.bsv-head{flex-wrap:wrap;gap:12px}',
    '.bsv-headtools{display:flex;align-items:center;gap:12px;flex-wrap:wrap}',
    '.bsv-status{display:inline-flex;align-items:center;gap:8px;height:32px;padding:0 12px;border-radius:999px;border:1px solid var(--border);background:var(--surface);font-size:12.5px;font-weight:600;color:var(--text-2);white-space:nowrap}',
    '.bsv-status i{width:8px;height:8px;border-radius:50%;background:#94a3b8;flex:none}',
    '.bsv-status.on{color:var(--good);border-color:rgb(16 185 129/.45);background:rgb(16 185 129/.08)}',
    '.bsv-status.on i{background:#10b981;box-shadow:0 0 0 3px rgb(16 185 129/.18)}',
    '.bsv-status.off{color:var(--moyen);border-color:rgb(245 158 11/.45);background:rgb(245 158 11/.08)}',
    '.bsv-status.off i{background:#f59e0b}',
    '.bsv-status.sm{height:22px;padding:0 9px;font-size:11px;vertical-align:middle;margin-left:6px}',
    '.bsv-alert{padding:14px 16px;border-radius:14px;border:1px solid rgb(239 68 68/.35);background:rgb(239 68 68/.06);color:var(--text)}',
    '.bsv-alert.soft{border-color:rgb(245 158 11/.4);background:rgb(245 158 11/.07)}',
    '.bsv-alert.config{border-color:rgb(59 130 246/.4);background:rgb(59 130 246/.06)}',
    '.bsv-alert>b{display:flex;align-items:center;gap:8px;font-size:14px}',
    '.bsv-alert p{margin:6px 0 0;font-size:13px;color:var(--text-2);line-height:1.5}',
    '.bsv-alert code{font-size:12px;padding:1px 6px;border-radius:6px;background:var(--surface-2,rgb(148 163 184/.15))}',
    '.bsv-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px}',
    '.bsv-kpi{display:flex;align-items:center;gap:12px;padding:14px 14px;border-radius:16px;background:var(--surface);border:1px solid var(--border);box-shadow:0 1px 2px rgb(15 23 42/.04),0 14px 30px -22px rgb(15 23 42/.25)}',
    '.bsv-kic{display:grid;place-items:center;width:38px;height:38px;border-radius:12px;flex:none;color:#2563eb;background:linear-gradient(145deg,rgb(59 130 246/.16),rgb(59 130 246/.05));box-shadow:inset 0 1px 0 rgb(255 255 255/.6)}',
    '.bsv-kpi.live .bsv-kic,.bsv-kpi.green .bsv-kic{color:#059669;background:linear-gradient(145deg,rgb(16 185 129/.18),rgb(16 185 129/.05))}',
    '.bsv-kpi.amber .bsv-kic{color:#d97706;background:linear-gradient(145deg,rgb(245 158 11/.18),rgb(245 158 11/.05))}',
    '.bsv-kpi b{display:block;font-size:24px;line-height:1.1;letter-spacing:-.02em;font-variant-numeric:tabular-nums;color:var(--text)}',
    '.bsv-kpi.live b{font-size:30px;color:var(--good)}',
    '.bsv-kpi span{font-size:12px;color:var(--text-2)}',
    '.bsv-layout{display:grid;grid-template-columns:minmax(0,1fr) 360px;gap:16px;align-items:start}',
    '.bsv-main{display:flex;flex-direction:column;gap:16px;min-width:0}',
    '.bsv-side{position:sticky;top:76px;min-width:0}',
    '.bsv-mapcard{position:relative;height:440px;padding:0;overflow:hidden;border-radius:18px;background:#e3ecf7;box-shadow:0 24px 50px -30px rgb(30 58 138/.35);--client:' + CLAIR.client + ';--prospect:' + CLAIR.prospect + '}',
    '[data-scheme=dark] .bsv-mapcard,.bsv-mapcard.sat{--client:' + SOMBRE.client + ';--prospect:' + SOMBRE.prospect + '}',
    '[data-scheme=dark] .bsv-mapcard{background:#0b1220}',
    '.bsv-mapcard.sat{background:#03060d}',
    '.bsv-mapcard.sat :is(.bsv-mapmode,.bsv-maptools,.bsv-legend,.bsv-lieu){background:rgb(13 19 46/.62);border-color:rgb(170 190 255/.24);color:#eef3ff;box-shadow:inset 0 1px 0 rgb(255 255 255/.12),0 10px 24px -12px rgb(0 0 0/.8);-webkit-backdrop-filter:blur(12px) saturate(1.4);backdrop-filter:blur(12px) saturate(1.4)}',
    '.bsv-mapcard.sat :is(.bsv-mapmode,.bsv-maptools) button{color:#eef3ff}.bsv-mapcard.sat :is(.bsv-mapmode button:not([aria-pressed=true]),.bsv-maptools button):hover{background:rgb(255 255 255/.12)}',
    '.bsv-canvas{position:absolute;inset:0;width:100%;height:100%;display:block}',
    '.bsv-maptop{position:absolute;top:12px;left:12px;right:12px;display:flex;justify-content:space-between;gap:8px;pointer-events:none}',
    '.bsv-maptop>*{pointer-events:auto}',
    '.bsv-mapright{display:flex;gap:8px}',
    '.bsv-mapmode,.bsv-maptools{display:flex;gap:4px;padding:4px;border-radius:12px;background:rgb(255 255 255/.86);border:1px solid rgb(148 163 184/.45);box-shadow:0 6px 18px -10px rgb(15 23 42/.35);backdrop-filter:blur(10px)}',
    '[data-scheme=dark] .bsv-mapmode,[data-scheme=dark] .bsv-maptools{background:rgb(15 23 42/.8);border-color:rgb(148 163 184/.25)}',
    '.bsv-mapmode button,.bsv-maptools button{height:30px;min-width:30px;padding:0 10px;white-space:nowrap;border:0;border-radius:9px;background:transparent;color:var(--text);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;display:grid;place-items:center}',
    '.bsv-maptools button{padding:0;font-size:17px}',
    '.bsv-mapmode.bsv-mapfond button{display:flex;align-items:center;gap:6px;padding:0 10px 0 8px}',
    '.bsv-mapfond svg{flex:none}',
    '.bsv-mapmode button[aria-pressed=true]{background:var(--vs-ba);color:#fff}',
    '.bsv-mapmode button:hover:not([aria-pressed=true]),.bsv-maptools button:hover{background:rgb(37 99 235/.1)}',
    '.bsv-legend{position:absolute;left:12px;bottom:12px;display:flex;gap:14px;padding:7px 12px;border-radius:10px;background:rgb(255 255 255/.86);border:1px solid rgb(148 163 184/.45);font-size:12px;font-weight:600;color:#0f172a}',
    '[data-scheme=dark] .bsv-legend{background:rgb(15 23 42/.8);color:#e2e8f0;border-color:rgb(148 163 184/.25)}',
    '.bsv-legend span{display:flex;align-items:center;gap:6px}',
    '.bsv-legend i{width:9px;height:9px;border-radius:50%}',
    '.bsv-lieu{position:absolute;z-index:2;left:12px;bottom:56px;width:min(270px,calc(100% - 24px));overflow:hidden;border-radius:14px;background:rgb(255 255 255/.92);border:1px solid rgb(148 163 184/.45);color:#0f172a;box-shadow:0 16px 34px -14px rgb(15 23 42/.4);backdrop-filter:blur(10px)}',
    '[data-scheme=dark] .bsv-lieu{background:rgb(15 23 42/.88);color:#e2e8f0;border-color:rgb(148 163 184/.25)}',
    '.bsv-lieu header{display:flex;align-items:flex-start;gap:8px;padding:10px 8px 8px 14px;border-bottom:1px solid rgb(148 163 184/.35)}',
    '.bsv-lieu header div{flex:1;min-width:0}',
    '.bsv-lieu b,.bsv-lieu small,.bsv-lieu li span span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.bsv-lieu b{font-size:13.5px}',
    '.bsv-lieu small,.bsv-lieu li span span{font-size:12px}',
    '.bsv-lieu button{display:grid;border:0;border-radius:9px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}',
    '.bsv-lieu header button{place-items:center;width:28px;height:28px}',
    '.bsv-lieu ul{list-style:none;margin:0;padding:5px;max-height:196px;overflow:auto;overscroll-behavior:contain}',
    '.bsv-lieu li button{grid-template-columns:28px minmax(0,1fr);align-items:center;gap:10px;width:100%;padding:6px 8px}',
    '.bsv-lieu button:hover{background:rgb(148 163 184/.2)}',
    '.bsv-mapempty{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);max-width:340px;text-align:center;padding:12px 16px;border-radius:12px;background:rgb(255 255 255/.92);border:1px solid rgb(148 163 184/.45);font-size:13px;font-weight:600;color:#0f172a;pointer-events:none}',
    '.bsv-tip{position:absolute;z-index:3;min-width:190px;max-width:260px;padding:10px 12px;border-radius:12px;background:rgb(255 255 255/.97);border:1px solid rgb(148 163 184/.5);box-shadow:0 16px 34px -14px rgb(15 23 42/.4);font-size:12.5px;color:#0f172a;pointer-events:none}',
    '.bsv-tip b{display:block;font-size:13.5px}',
    '.bsv-tip span{display:block;color:#2563eb;margin:2px 0 4px;font-weight:600}',
    '.bsv-tip div{display:flex;align-items:center;gap:6px;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.bsv-tip i{width:7px;height:7px;border-radius:50%;flex:none}',
    '.bsv-tip .more{color:#475569}',
    '.bsv-tip .bsv-tipl{display:flex;align-items:center;gap:4px;margin:2px 0 1px;font-size:11.5px;font-weight:600;color:#1e293b;white-space:normal}',
    '.bsv-tipl svg{flex:none;color:#2563eb}',
    '.bsv-card{padding:16px 16px 14px}',
    '.bsv-card h3{display:flex;align-items:center;gap:8px;margin:0 0 12px;font-size:14.5px;font-weight:700;color:var(--text)}',
    '.bsv-h3s{margin-left:auto;font-size:12px;font-weight:600;color:var(--text-2)}',
    '.bsv-tops{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}',
    '.bsv-bars{display:flex;flex-direction:column;gap:9px}',
    '.bsv-bar{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:3px 10px;align-items:center}',
    '.bsv-bl{min-width:0;font-size:13px;font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.bsv-bl em{font-style:normal;font-weight:500;color:var(--text-2);margin-left:6px;font-size:11.5px}',
    '.bsv-bar b{font-size:13px;font-variant-numeric:tabular-nums;color:var(--text)}',
    '.bsv-bt{grid-column:1/-1;height:7px;border-radius:99px;background:rgb(148 163 184/.18);overflow:hidden}',
    '.bsv-bt i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#2563eb,#38bdf8);box-shadow:inset 0 1px 0 rgb(255 255 255/.35)}',
    '.bsv-bar small{grid-column:1/-1;font-size:11px;color:var(--text-2);margin-top:-1px}',
    '.bsv-bar.in{animation:bsvIn .5s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i)*45ms)}',
    '.bsv-dev{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}',
    '.bsv-dev>div{display:grid;justify-items:start;gap:2px;padding:11px 12px;border-radius:14px;background:color-mix(in srgb,var(--accent) 5%,var(--surface));border:1px solid var(--vs-ligne)}',
    '.bsv-dic{color:#2563eb}',
    '.bsv-dev b{font-size:20px;color:var(--text)}',
    '.bsv-dev span{font-size:12.5px;font-weight:600;color:var(--text)}',
    '.bsv-dev small{font-size:11px;color:var(--text-2)}',
    '.bsv-stack{display:flex;height:8px;margin-top:12px;border-radius:99px;overflow:hidden;background:rgb(148 163 184/.18)}',
    '.bsv-stack i{background:#2563eb}',
    '.bsv-mini{display:flex;align-items:center;gap:6px;margin:12px 0 0;font-size:12px;color:var(--text-2)}',
    '.bsv-cols{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:4px;align-items:end;height:170px;padding-top:16px}',
    '.bsv-col{position:relative;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%}',
    '.bsv-col i{width:100%;max-width:26px}',
    '.bsv-col.fut i{background:var(--vs-rigole);box-shadow:none}',
    '.bsv-cv{font-size:10.5px;font-weight:700;color:var(--text);margin-bottom:5px;font-variant-numeric:tabular-nums}',
    '@media (max-width:760px){.bsv-cv{font-size:9px;letter-spacing:-.04em}}',
    '.bsv-col em{position:absolute;top:100%;margin-top:5px;font-style:normal;font-size:10.5px;color:var(--text-2);white-space:nowrap}',
    '.bsv-chart{padding-bottom:30px}',
    '.bsv-cols.in .bsv-col i{animation:bsvGrow .6s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i)*18ms);transform-origin:bottom}',
    '.bsv-now{padding-bottom:8px}',
    '.bsv-nowlist{display:flex;flex-direction:column;gap:2px;max-height:calc(100vh - 230px);overflow:auto;margin:0 -8px;padding:0 4px}',
    '.bsv-nowit{display:flex;align-items:flex-start;gap:11px;width:100%;padding:10px 8px;border:0;border-radius:12px;background:transparent;text-align:left;font:inherit;color:inherit;cursor:pointer}',
    '.bsv-nowit:hover{background:rgb(37 99 235/.06)}',
    '.bsv-nowtx{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}',
    '.bsv-nowtx b{font-size:13.5px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.bsv-pg{display:flex;align-items:center;gap:5px;font-size:12.5px;font-weight:600;color:var(--accent-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '[data-scheme=dark] .bsv-pg{color:#93c5fd}',
    '.bsv-nowtx small{display:flex;align-items:center;gap:4px;flex-wrap:wrap;font-size:11.5px;color:var(--text-2)}',
    '.bsv-dot{width:9px;height:9px;border-radius:50%;margin-top:6px;flex:none;box-shadow:0 0 0 3px rgb(255 255 255/.9)}',
    '.bsv-av{display:inline-grid;place-items:center;flex:none;border-radius:50%;font-weight:700;color:#fff;background:linear-gradient(145deg,hsl(var(--h) 70% 55%),hsl(calc(var(--h) + 30) 70% 42%));box-shadow:inset 0 1px 0 rgb(255 255 255/.35),0 6px 14px -8px hsl(var(--h) 70% 40%)}',
    '.bsv-av.anon{color:#475569;background:linear-gradient(145deg,#e2e8f0,#cbd5e1);box-shadow:inset 0 1px 0 rgb(255 255 255/.7)}',
    '[data-scheme=dark] .bsv-av.anon{color:#cbd5e1;background:linear-gradient(145deg,#334155,#1e293b)}',
    '.bsv-tag{display:inline-block;padding:1px 6px;border-radius:6px;font-style:normal;font-size:10.5px;font-weight:700;vertical-align:1px;background:rgb(148 163 184/.18);color:var(--text-2)}',
    '.bsv-tag.plan{background:rgb(245 158 11/.15);color:var(--moyen)}',
    '.bsv-tag.crm{background:rgb(16 185 129/.14);color:var(--good)}',
    '.bsv-empty{display:grid;justify-items:center;gap:6px;padding:26px 10px 22px;text-align:center;color:var(--text-2)}',
    '.bsv-empty p{margin:4px 0 0;font-weight:700;color:var(--text)}',
    '.bsv-empty small{font-size:12px;max-width:240px}',
    '.bsv-none{margin:4px 0;font-size:13px;color:var(--text-2)}',
    '.bsv-skel{height:46px;margin:8px 0;border-radius:12px;background:linear-gradient(90deg,rgb(148 163 184/.12),rgb(148 163 184/.2),rgb(148 163 184/.12))}',
    '.bsv-skel.tall{height:150px}',
    '.bsv-people{padding-bottom:10px}',
    '.bsv-ph{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:10px}',
    '.bsv-ph h3{margin:0}',
    '.bsv-ptools{display:flex;gap:10px;flex-wrap:wrap}',
    '.bsv-search{display:flex;align-items:center;gap:8px;height:34px;padding:0 12px;border-radius:10px;border:1px solid var(--border);background:var(--surface);color:var(--text-2);min-width:240px}',
    '.bsv-search input{border:0;outline:0;background:transparent;font:inherit;font-size:13px;color:var(--text);width:100%}',
    '.bsv-table{display:flex;flex-direction:column}',
    '.bsv-tr{display:grid;grid-template-columns:minmax(220px,2.2fr) 1.3fr 1fr .6fr .6fr 1fr;gap:12px;align-items:center;width:100%;padding:9px 8px;border:0;border-top:1px solid var(--border);background:transparent;text-align:left;font:inherit;font-size:13px;color:var(--text);cursor:pointer}',
    '.bsv-tr:hover:not(.th){background:rgb(37 99 235/.05)}',
    '.bsv-tr.th{border-top:0;cursor:default;font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--text-2)}',
    '.bsv-tr>span{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.bsv-who{display:flex;align-items:center;gap:10px}',
    '.bsv-who>span{display:flex;flex-direction:column;min-width:0}',
    '.bsv-who b{font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.bsv-who small{font-size:11.5px;color:var(--text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.bsv-livedot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#10b981;box-shadow:0 0 0 3px rgb(16 185 129/.2);vertical-align:1px}',
    '.bsv-moreb{display:flex;justify-content:center;padding:10px 0 4px}',
    '.bsv-foot{margin:0;font-size:11.5px;color:var(--text-2)}',
    '.bsv-nownote{display:flex;gap:7px;align-items:flex-start;margin:0 0 10px;padding:0 0 10px;border-bottom:1px solid var(--border);font-size:12px;line-height:1.45;color:var(--text-2)}',
    '.bsv-nownote svg{flex:none;margin-top:1px;color:' + COL.membre + '}',
    '.bsv-foot a{color:inherit}',
    'html.bsv-noscroll{overflow:hidden}',
    '.bsv-drawer{position:fixed;inset:0;z-index:2000}',
    '.bsv-dback{position:absolute;inset:0;background:rgb(15 23 42/.35);backdrop-filter:blur(3px)}',
    '.bsv-dpanel{position:absolute;top:0;right:0;bottom:0;width:min(560px,100vw);overflow:auto;padding:24px 24px 40px;background:var(--bg,#fff);box-shadow:-30px 0 60px -30px rgb(15 23 42/.45);animation:bsvSlide .32s cubic-bezier(.2,.8,.2,1) both}',
    '.bsv-x{position:absolute;top:14px;right:14px;width:36px;height:36px;border-radius:10px;border:1px solid var(--border);background:var(--surface);color:var(--text);display:grid;place-items:center;cursor:pointer}',
    '.bsv-dhead{display:flex;align-items:center;gap:14px;padding-right:44px}',
    '.bsv-dhead h2{margin:0;font-size:20px;letter-spacing:-.01em;color:var(--text)}',
    '.bsv-dhead a,.bsv-dhead p{display:block;margin:3px 0 0;font-size:13px;color:#1d4ed8;text-decoration:none}',
    '.bsv-dhead p{color:var(--text-2)}',
    '.bsv-dfacts{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0 0}',
    '.bsv-dfacts span{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;background:rgb(148 163 184/.12);font-size:12px;font-weight:600;color:var(--text)}',
    '.bsv-dcrm{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:14px;padding:10px 12px;border-radius:12px;border:1px solid var(--border);background:var(--surface);font-size:13px;color:var(--text)}',
    '.bsv-dcrm span{display:flex;align-items:center;gap:7px}',
    '.bsv-dstats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:16px 0 6px}',
    '.bsv-dstats div{padding:10px;border-radius:12px;background:var(--surface);border:1px solid var(--border)}',
    '.bsv-dstats b{display:block;font-size:16px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.bsv-dstats span{font-size:11px;color:var(--text-2)}',
    '.bsv-dpanel h4{display:flex;align-items:center;gap:7px;margin:20px 0 8px;font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:var(--text-2)}',
    '.bsv-ddev{display:flex;flex-direction:column;gap:6px}',
    '.bsv-ddev>div{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:rgb(148 163 184/.08);color:#2563eb}',
    '.bsv-ddev span{display:flex;flex-direction:column;color:var(--text)}',
    '.bsv-ddev b{font-size:13px}',
    '.bsv-ddev small{font-size:11.5px;color:var(--text-2)}',
    '.bsv-tl{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px}',
    '.bsv-sess{position:relative;padding:12px 12px 8px;border-radius:14px;border:1px solid var(--border);background:var(--surface)}',
    '.bsv-sh b{display:block;font-size:13.5px;color:var(--text)}',
    '.bsv-sh b::first-letter{text-transform:uppercase}',
    '.bsv-sh span{display:flex;align-items:center;gap:4px;flex-wrap:wrap;font-size:12px;color:var(--text-2);margin-top:2px}',
    '.bsv-sess ul{list-style:none;margin:10px 0 0;padding:0 0 0 14px;border-left:2px solid rgb(37 99 235/.25)}',
    '.bsv-sess ul>li{position:relative;display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:8px;align-items:baseline;padding:5px 0}',
    '.bsv-sess ul>li:before{content:"";position:absolute;left:-19px;top:11px;width:8px;height:8px;border-radius:50%;background:#2563eb;box-shadow:0 0 0 3px var(--surface)}',
    '.bsv-sess time{font-size:11.5px;font-weight:600;color:var(--text-2);font-variant-numeric:tabular-nums}',
    '.bsv-sess ul>li span{min-width:0;display:flex;flex-direction:column}',
    '.bsv-sess ul>li b{font-size:13px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.bsv-sess ul>li em{font-style:normal;font-size:11px;color:var(--text-2)}',
    '.bsv-sess ul>li small{font-size:11.5px;color:var(--text-2)}',
    '.bsv-kpi.in{animation:bsvIn .5s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i)*50ms)}',
    '@keyframes bsvIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}',
    '@keyframes bsvGrow{from{transform:scaleY(0)}to{transform:scaleY(1)}}',
    '@keyframes bsvSlide{from{transform:translateX(30px);opacity:0}to{transform:none;opacity:1}}',
    '[data-motion=reduced] .bsv-root *,[data-motion=reduced] .bsv-drawer *{animation:none!important}',
    '@media (prefers-reduced-motion:reduce){.bsv-root *,.bsv-drawer *{animation:none!important}}',
    '@media (max-width:1280px){.bsv-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}}',
    '@media (max-width:1100px){.bsv-layout{grid-template-columns:minmax(0,1fr)}.bsv-side{position:static}.bsv-nowlist{max-height:420px}}',
    '@media (max-width:760px){.bsv-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.bsv-tops{grid-template-columns:minmax(0,1fr)}.bsv-mapcard{height:380px}.bsv-legend{flex-direction:column;gap:3px;bottom:40px}.bsv-lieu{bottom:40px}.bsv-mapmode button{padding:0 8px;font-size:12px}.bsv-maptools [data-z]{display:none}.bsv-mapfond span,.bsv-mapfond button[aria-pressed=true]{display:none}.bsv-mapmode.bsv-mapfond button{padding:0;justify-content:center;min-width:30px}.bsv-mapright{gap:6px}.bsv-card h3{flex-wrap:wrap}' +
      '.bsv-tr{grid-template-columns:minmax(0,1fr) auto}.bsv-tr>span:nth-child(n+3){display:none}.bsv-tr.th{display:none}.bsv-search{min-width:0;flex:1}.bsv-ptools{width:100%}.bsv-dstats{grid-template-columns:repeat(2,1fr)}.bsv-dpanel{padding:20px 16px 36px}.bsv-dev{grid-template-columns:repeat(3,minmax(0,1fr))}}',
  ].join('\n');
  function ensureCss() {
    if (document.getElementById('bs-visiteurs-css')) return;
    var s = document.createElement('style'); s.id = 'bs-visiteurs-css'; s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  window.bsVisiteurs = { monter: monter };
})();
