/* Blackstart CRM : rubrique « Visiteurs en direct » (menu › Analyse).
 *
 * Les visites du SaaS (AI Closer Pro, service blackstart-sales) telles qu'elles se passent :
 * - combien de personnes sont là, qui (client identifié s'il a accepté le suivi dans l'application, sinon visiteur
 *   anonyme), où (globe ou plan), sur quelle page, et ce qu'elles viennent de faire (activité récente) ;
 * - les chiffres de la période : visiteurs, pages vues, inscriptions, pages, sources, pays, villes, appareils ;
 * - le parcours de chaque personne, visite par visite, et son ajout aux prospects du CRM en un clic.
 * Rien n'est inventé ni copié : le serveur du CRM lit le SaaS à la demande (server/src/routes/visiteurs.js) avec la clé
 * SAAS_ANALYTICS_KEY. Les pages vues avant l'accord d'un client restent anonymes (règle de la CNIL pour la mesure
 * d'audience) ; s'il retire son accord, le SaaS efface cet historique.
 * L'activité récente vient de deux lectures : à l'ouverture, le parcours des personnes vues depuis 30 minutes ; ensuite, la
 * différence entre deux états du direct, toutes les 10 secondes. Rien ne tourne quand l'onglet est caché.
 * Styles : styles/visiteurs.css. Carte : modules/bs-carte-map.js et bs-carte-globe.js.
 */
(function () {
  'use strict';
  if (window.bsVisiteurs) return;
  var N = null, C = null, K = null, el = null, T = null, mot = null;

  var API = '/api/visiteurs/', DIRECT_MS = 10000, GENS_MS = 30000, PERIODE_MS = 60000, MIN = 60000;
  var FENETRE = 30;        // minutes gardées par l'activité récente et la présence
  var COUPURE = 70000;     // direct interrompu plus longtemps : la mémoire est refaite à partir des parcours
  var PARCOURS_MAX = 24;   // personnes relues à l'ouverture ; au-delà, l'activité commence à l'ouverture
  var LUES = 25, MONTREES = 10; // personnes lues avec le direct, lignes montrées avant « Afficher plus »
  var CLE_PERIODE = 'bs-visiteurs-periode', CLE_FOND = 'bs-visiteurs-fond', CANAL = 'SaaS AI Closer Pro';
  var COULEUR = { membre: '#10b981', anonyme: '#3b82f6' };
  var PERIODES = [[1, 'Aujourd’hui'], [7, '7 jours'], [30, '30 jours']];
  var APPAREILS = { desktop: ['Ordinateur', 'monitor'], mobile: ['Téléphone', 'smartphone'], tablet: ['Tablette', 'tablet'] };
  var FORFAITS = { free: 'Gratuit', standard: 'Starter', advanced: 'Pro', premium: 'Team' };
  // Une source garde sa couleur, quel que soit son rang. Les autres se partagent le gris.
  var SOURCES = { 'Google': 'var(--g-5)', 'LinkedIn': 'var(--g-1)', 'Facebook': 'var(--g-3)', 'Instagram': 'var(--g-2)', 'WhatsApp': 'var(--g-4)', 'Accès direct': 'var(--g-6)' };
  // Le SaaS envoie le titre de la page dans la langue du visiteur : le chemin, lui, dit toujours la même chose.
  var PAGES = [
    [/^\/$/, 'Accueil'], [/^\/pricing/, 'Offres'], [/^\/demo/, 'Démo'], [/^\/signup/, 'Inscription'], [/^\/login/, 'Connexion'], [/^\/onboarding/, 'Premiers pas'],
    [/^\/dashboard/, 'Tableau de bord'], [/^\/scenarios$/, 'Scénarios'], [/^\/scenarios\/new/, 'Nouveau scénario'], [/^\/scenarios\/generate/, 'Générer un scénario'],
    [/^\/scenarios\/[^/]+\/call/, 'Appel d’entraînement'], [/^\/scenarios\/[^/]+\/edit/, 'Modifier un scénario'], [/^\/scenarios\//, 'Fiche scénario'],
    [/^\/simulations$/, 'Simulations'], [/^\/simulations\//, 'Rapport d’appel'], [/^\/billing/, 'Abonnement'], [/^\/team/, 'Équipe'], [/^\/settings/, 'Réglages'],
    [/^\/invite/, 'Invitation'], [/^\/legal/, 'Mentions légales'], [/^\/admin/, 'Administration']
  ];

  /* ---------------- Mots ---------------- */
  function ic(nom, taille, classe) { return C.icone(nom, taille, classe); }
  function nomPage(chemin, titre) { var c = chemin || '/', x = PAGES.filter(function (y) { return y[0].test(c); })[0]; return x ? x[1] : titre || c; }
  function nomDe(v) { return v.user ? v.user.name : 'Visiteur anonyme'; }
  function cleDe(v) { return v.user ? v.user.id : v.id; }
  function appareil(id) { return APPAREILS[id] || APPAREILS.desktop; }
  function court(s, max) { return s.length > max ? s.slice(0, max - 1).trim() + '…' : s; }
  function heure(t) { return new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); }
  function jour(t, o) { return new Date(t).toLocaleDateString('fr-FR', o || { day: 'numeric', month: 'short', year: 'numeric' }); }
  function duree(s) { // 45 s · 4 min · 1 h 05
    s = Math.max(0, Math.round(+s || 0));
    return s < 60 ? s + ' s' : s < 3600 ? Math.round(s / 60) + ' min' : Math.floor(s / 3600) + ' h ' + String(Math.floor(s % 3600 / 60)).padStart(2, '0');
  }
  function dureePrecise(s) { s = Math.round(+s || 0); return s < 60 || s >= 3600 ? duree(s) : Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0'); }
  function ilya(t) {
    var m = (Date.now() - new Date(t)) / MIN;
    if (!isFinite(m)) return '';
    if (m < 1) return mot('à l’instant');
    if (m < 60) return K.texte('il y a {0}', Math.round(m) + ' min');
    if (m < 1440) return K.texte('il y a {0}', Math.round(m / 60) + ' h');
    return m < 2880 ? mot('hier') : jour(t, { day: 'numeric', month: 'short' });
  }
  function lieu(o, precis) { // Ville, région, pays : sans répéter la ville quand la région porte le même nom
    var l = [];
    [o.city, precis ? o.region : '', o.country ? K.pays(o.country) : ''].forEach(function (x) {
      x = String(x || '').trim();
      if (x && !l.some(function (y) { return y.toLowerCase() === x.toLowerCase() || x.toLowerCase().indexOf(y.toLowerCase() + ' ') === 0; })) l.push(x);
    });
    return l.length ? l.join(', ') : mot('Lieu inconnu');
  }

  /* ---------------- Réglages gardés sur cet appareil ---------------- */
  function garde(cle, valeur) { try { localStorage.setItem(cle, valeur); } catch (e) { /* stockage bloqué */ } }
  function periodeLue() { try { var v = +localStorage.getItem(CLE_PERIODE); return v === 7 || v === 30 ? v : 1; } catch (e) { return 1; } }
  function fondLu() { try { return localStorage.getItem(CLE_FOND) === 'vecteur' ? 'vecteur' : 'satellite'; } catch (e) { return 'satellite'; } }
  function fuseau() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; } }

  /* ---------------- Lecture ---------------- */
  function adresse(vue, params) { var q = new URLSearchParams(params || {}).toString(); return vue + (q ? '?' + q : ''); }
  function lire(chemin) {
    return fetch(API + chemin, { credentials: 'same-origin', headers: { accept: 'application/json' } }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (b) {
        if (!r.ok) { var e = new Error(b && b.error || 'Erreur ' + r.status); e.code = b && b.code; e.status = r.status; throw e; }
        return b;
      });
    });
  }
  // Une vue du SaaS, relue toutes les `ms` tant que l'onglet est visible (0 : une seule fois). Une réponse d'anciens
  // paramètres reste dans `avant`, pour ne pas vider l'écran pendant l'attente. `recu` voit chaque réponse avant l'écran.
  function useVue(vue, params, ms, actif, recu) {
    var s = N.useState({}), lu = s[0], poser = s[1], cle = adresse(vue, params), relire = N.useRef(null);
    N.useEffect(function () {
      if (!actif) return;
      var vivant = true, enCours = null;
      function demander() {
        return enCours = enCours || lire(cle).then(function (d) { if (vivant) { if (recu) recu(d); poser({ cle: cle, data: d, a: Date.now() }); } },
          function (e) { if (vivant) poser(function (x) { return { cle: cle, data: x.cle === cle ? x.data : null, a: x.a, avant: x.avant, err: e }; }); })
          .then(function () { enCours = null; });
      }
      function revenir() { if (!document.hidden) demander(); }
      relire.current = demander; demander();
      var t = ms && setInterval(revenir, ms);
      if (ms) document.addEventListener('visibilitychange', revenir);
      return function () { vivant = false; relire.current = null; clearInterval(t); document.removeEventListener('visibilitychange', revenir); };
    }, [cle, actif]);
    var juste = lu.cle === cle;
    return { data: juste ? lu.data : null, avant: lu.data, err: juste ? lu.err : null, a: juste ? lu.a : 0, relire: function () { return relire.current ? relire.current() : Promise.resolve(); } };
  }

  /* ---------------- Mémoire du direct ----------------
   * Les 30 dernières minutes : qui était là, minute par minute, et l'activité. Elle reste en place quand on change de page
   * du CRM, et n'est refaite qu'après une coupure (onglet caché, CRM fermé). */
  var suivi = null;
  function memeSeance(a, b) { return Math.abs(new Date(a) - new Date(b)) < 5000; }
  function presence(id, debut, fin) {
    var d = +new Date(debut), s = suivi.seances.filter(function (x) { return x.id === id && Math.abs(x.de - d) < 5000; })[0];
    if (!s) suivi.seances.push(s = { id: id, de: d, a: d });
    s.a = Math.max(s.a, fin);
  }
  function noter(type, v, t, plus) { // une seule fois, même si le parcours et le direct disent la même chose
    t = +new Date(t);
    if (suivi.fil.some(function (x) { return x.type === type && x.id === v.id && Math.abs(x.t - t) < 20000 && (type !== 'page' || x.page === v.path); })) return;
    suivi.fil.push(Object.assign({ type: type, t: t, id: v.id, user: v.user, page: v.path, titre: v.title, city: v.city, country: v.country }, plus));
  }
  function ranger(t) {
    var limite = t - FENETRE * MIN;
    suivi.seances = suivi.seances.filter(function (s) { return s.a >= limite; });
    suivi.fil = suivi.fil.filter(function (x) { return x.t >= limite; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 80);
  }
  // Un nouvel état du direct : arrivées, pages ouvertes, départs depuis le précédent.
  function suivre(L) {
    var t = +new Date(L.at), avant, vus = {}, neuf = [];
    if (suivi && t === suivi.a) return;
    if (!suivi || t < suivi.a || t - suivi.a > COUPURE) suivi = { a: t, depuis: t, vus: null, absents: {}, seances: [], fil: [], relu: false, neuf: [] };
    avant = suivi.vus;
    L.visitors.forEach(function (v) {
      var x = avant && avant[v.id], absent = suivi.absents[v.id];
      vus[v.id] = v; delete suivi.absents[v.id];
      presence(v.id, v.sessionStartedAt, t);
      if (v.user && v.user.createdAt && t - new Date(v.user.createdAt) < FENETRE * MIN) noter('compte', v, v.user.createdAt);
      if (!avant) return;
      if (!x && absent && memeSeance(absent.v.sessionStartedAt, v.sessionStartedAt)) { x = absent.v; if (absent.dit) noter('retour', v, t); }
      if (!x || !memeSeance(x.sessionStartedAt, v.sessionStartedAt)) { noter('arrivee', v, v.sessionStartedAt, { source: v.source }); neuf.push({ v: v, arrive: true }); }
      else if (x.path !== v.path) { noter('page', v, t); neuf.push({ v: v }); }
    });
    // Un onglet caché quelques secondes n'est pas un départ : on attend le deuxième état sans nouvelles.
    for (var id in avant) if (!vus[id]) suivi.absents[id] = { v: avant[id], fois: 0 };
    for (id in suivi.absents) {
      var a = suivi.absents[id];
      if (++a.fois === 2) { a.dit = true; noter('depart', a.v, a.v.lastSeenAt, { pages: a.v.sessionPages, duree: (new Date(a.v.lastSeenAt) - new Date(a.v.sessionStartedAt)) / 1000 }); }
    }
    suivi.vus = vus; suivi.a = t; suivi.neuf = neuf;
    ranger(t);
  }
  // À l'ouverture : les 30 minutes d'avant se lisent dans le parcours des personnes vues depuis.
  function relire(gens) {
    var s = suivi, limite = s.a - FENETRE * MIN, l = gens.people.filter(function (p) { return +new Date(p.lastSeenAt) >= limite; }), rang = 0;
    s.relu = true;
    if (l.length > PARCOURS_MAX || (gens.more && l.length === gens.people.length)) return Promise.resolve(false);
    function suivant() {
      var p = l[rang++];
      return p ? lire(adresse('person', { key: p.key })).then(function (h) { if (suivi === s) integrer(h, limite); }).then(suivant) : null;
    }
    return Promise.all([suivant(), suivant(), suivant(), suivant()]).then(function () {
      if (suivi !== s) return false;
      s.depuis = limite; ranger(s.a);
      return true;
    }, function () { return false; });
  }
  function visites(h) { // pages vues regroupées par visite : la plus récente d'abord, ses pages dans l'ordre
    var l = [], par = {};
    h.views.forEach(function (v) { var k = v.device + ':' + v.session; if (!par[k]) l.push(par[k] = []); par[k].unshift(v); });
    return l;
  }
  function integrer(h, limite) {
    if (h.user && h.user.createdAt && new Date(h.user.createdAt) >= limite) noter('compte', { id: h.key, user: h.user }, h.user.createdAt);
    var vus = {}; // la visite en cours d'un appareil est sa plus récente
    visites(h).forEach(function (l) {
      var un = l[0], der = l[l.length - 1], fin = +new Date(der.at) + der.seconds * 1000, la = suivi.vus[un.device], ici = la && !vus[un.device];
      vus[un.device] = 1;
      if (fin < limite && !ici) return;
      function v(x) { return { id: un.device, user: h.user, path: x.path, title: x.title, city: x.city, country: x.country }; }
      presence(un.device, ici ? la.sessionStartedAt : un.at, ici ? suivi.a : fin);
      l.forEach(function (x, i) {
        if (new Date(x.at) < limite) return;
        if (!i) noter('arrivee', v(x), x.at, { source: x.source });
        else if (x.path !== l[i - 1].path) noter('page', v(x), x.at);
      });
      if (!ici) noter('depart', v(der), fin, { pages: l.length, duree: (fin - new Date(un.at)) / 1000 });
    });
  }
  // Personnes vues pendant chacune des 30 dernières minutes ; null = avant l'ouverture de la page, on ne sait pas.
  function parMinute() {
    var l = [];
    for (var i = FENETRE - 1; suivi && i >= 0; i--) {
      var a = suivi.a - (i + 1) * MIN, b = a + MIN, ids = {};
      suivi.seances.forEach(function (s) { if (s.de < b && s.a > a) ids[s.id] = 1; });
      l.push(b <= suivi.depuis && i ? null : Object.keys(ids).length);
    }
    return l;
  }

  /* ---------------- Prospects ---------------- */
  function ficheCrm(email) {
    var e = String(email || '').toLowerCase();
    return e ? N.donnees.get().prospects.filter(function (p) { return String(p.email || '').toLowerCase() === e; })[0] || null : null;
  }
  function numero() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function ajouterProspect(h) {
    var u = h.user, ici = h.devices[0] || {}, d = N.aujourdhui(), forfait = FORFAITS[u.plan] || u.plan, deja = ficheCrm(u.email);
    if (deja) return deja;
    var p = {
      id: numero(), entreprise: u.org && u.org !== u.name ? u.org : u.name, secteur: '', contact: u.name, telephone: '', whatsapp: '', email: u.email,
      ville: ici.city || '', adresse: '', site: '', canal: CANAL, statut: 'a_appeler', priorite: u.plan && u.plan !== 'free' ? 'haute' : 'moyenne',
      tags: ['SaaS'].concat(u.plan ? [forfait] : []), dealValue: 0, mrrValue: 0, signedAt: null, resilieAt: null,
      notes: [
        'Compte du SaaS AI Closer Pro' + (u.createdAt ? ', inscrit le ' + new Date(u.createdAt).toLocaleDateString('fr-FR') : '') + '.',
        u.org ? 'Espace : ' + u.org + (u.plan ? ' (forfait ' + forfait + ')' : '') : '',
        'Simulations : ' + (u.simulations || 0) + ' (dont ' + (u.completedCalls || 0) + ' terminées).',
        ici.firstSource ? 'Venu par : ' + ici.firstSource + '.' : ''
      ].filter(Boolean).join('\n'),
      prochaineRelance: d, prochaineRelanceHeure: '', createdAt: d, updatedAt: d, callLog: [],
      events: [{ id: numero(), ts: new Date().toISOString(), date: d, time: new Date().toTimeString().slice(0, 5), type: 'create', text: 'Prospect créé depuis Visiteurs en direct (compte du SaaS)' }]
    };
    N.donnees.set(function (s) { return { prospects: [p].concat(s.prospects || []) }; });
    return p;
  }

  /* ---------------- Petites pièces ---------------- */
  function Portrait(p) { // compte identifié : ses initiales ; visiteur anonyme : une silhouette ; en ligne : un point
    return el('span', { class: 'bsv-portrait' }, p.user ? el(N.Avatar, { name: p.user.name, size: p.size }) : el('span', { class: 'bsv-anonyme', style: { width: p.size, height: p.size } }, ic('user', Math.round(p.size * .5))),
      p.live ? el('i', { style: { background: p.user ? COULEUR.membre : COULEUR.anonyme } }) : null);
  }
  function Ou(p) { return el('span', { class: 'bsv-ou' }, el(K.Drapeau, { code: p.o.country }), el('span', { translate: 'no' }, lieu(p.o, p.precis))); }
  function Etat(p) {
    var d = p.direct, e = d.err;
    if (e && e.code !== 'reveil') return el('span', { class: 'bsv-status off' }, el('i', {}), 'Hors ligne');
    if (e || !d.data) return el('span', { class: 'bsv-status', 'aria-live': 'polite', dangerouslySetInnerHTML: { __html: window.BlackStartLoader.mini(mot(e ? 'Le SaaS se réveille…' : 'Connexion au SaaS…')) } });
    return el('span', { class: 'bsv-status on', title: 'Actualisé toutes les 10 secondes' }, el('i', {}), 'En direct', el('b', {}, heure(d.data.at)));
  }
  function Alerte(p) {
    var e = p.err, reveil = e.code === 'reveil';
    return el('div', { class: 'callout tone-' + (reveil ? 'amber' : 'rose') + ' bsv-alerte', role: 'status' }, ic(reveil ? 'clock' : 'alert', 18), el('div', {},
      el('b', {}, reveil ? 'Le SaaS se réveille : jusqu’à une minute' : e.message),
      el('p', {}, reveil ? 'Son hébergement gratuit s’endort après 15 minutes sans visite. Les chiffres arrivent tout seuls dès qu’il répond.' : 'Nouvel essai automatique dans quelques secondes.')));
  }
  function Lignes(p) { // la forme d'une liste pendant qu'elle arrive
    var l = []; for (var i = 0; i < p.n; i++) l.push(el('div', { key: i, class: 'bsv-attente' }, p.rond === false ? null : el('span', { class: 'sk sk-rond', style: { width: 36, height: 36 } }), el('div', {}, el('span', { class: 'sk sk-ligne', style: { width: 62 - i * 7 % 30 + '%' } }), el('span', { class: 'sk sk-ligne', style: { width: 38 + i * 11 % 30 + '%' } }))));
    return el('div', { 'aria-hidden': 'true' }, l);
  }

  /* ---------------- Chiffres clés ---------------- */
  function EnLigne(p) {
    var L = p.direct, l = L ? parMinute() : [], max = Math.max.apply(null, [3].concat(l.map(function (n) { return n || 0; })));
    return el('div', { class: 'kpi chiffre bsv-enligne' },
      el('div', { class: 'kpi-label' }, 'En ligne maintenant'),
      el('div', { class: 'kpi-value' }, L ? el(K.Nombre, { value: L.total }) : '–'),
      el('div', { class: 'kpi-foot' }, el('span', { class: 'kpi-sub' }, !L ? 'Connexion au SaaS…' : L.loggedIn ? T(L.loggedIn > 1 ? 'dont {0} clients identifiés' : 'dont {0} client identifié', L.loggedIn) : L.total ? 'aucun client identifié' : 'personne pour l’instant')),
      L ? el('div', { class: 'bsv-minutes', role: 'img', 'aria-label': K.texte('Personnes en ligne, minute par minute : {0} au plus haut des 30 dernières minutes', Math.max.apply(null, [0].concat(l))) },
        el('div', { class: 'bsv-barres' }, l.map(function (n, i) {
          var m = FENETRE - 1 - i;
          return el('span', { key: i, class: n == null ? 'nd' : '', title: (m ? K.texte('il y a {0}', m + ' min') : mot('Maintenant')) + ' : ' + (n == null ? mot('avant l’ouverture de la page') : N.pluriel(n, 'personne')) }, el('i', { style: { height: (n ? Math.max(12, n / max * 100) : 0) + '%' } }));
        })),
        el('div', { class: 'bsv-axe' }, el('span', {}, '30 min'), el('span', {}, 'maintenant'))) : null);
  }
  function Chiffres(p) {
    var t = p.periode && p.periode.totals, vide = !t, dec = function (v) { return v.toLocaleString('fr-FR', { maximumFractionDigits: 1 }); };
    return el('div', { class: 'bsv-kpis' }, el(EnLigne, { direct: p.direct }),
      el(K.Chiffre, { icone: 'users', label: 'Visiteurs', value: vide ? '–' : N.nombre(t.visitors), sub: vide ? '' : t.returning ? T(t.returning > 1 ? 'dont {0} déjà venus' : 'dont {0} déjà venu', t.returning) : t.visitors ? 'tous nouveaux' : 'aucune visite' }),
      el(K.Chiffre, { icone: 'file-text', label: 'Pages vues', value: vide ? '–' : N.nombre(t.pageviews), sub: vide ? '' : t.sessions ? T('{0} par visite', dec(t.pageviews / t.sessions)) : 'aucune page ouverte' }),
      el(K.Chiffre, { icone: 'clock', label: 'Temps moyen', value: vide ? '–' : t.avgPageSeconds ? dureePrecise(t.avgPageSeconds) : '—', sub: 'par page' }),
      el(K.Chiffre, { icone: 'user-plus', label: 'Inscriptions', value: vide ? '–' : N.nombre(t.signups), sub: vide ? '' : t.visitors ? T('{0} des visiteurs', K.part(t.signups, t.visitors)) : 'aucun visiteur' }));
  }

  /* ---------------- Carte ---------------- */
  function cleLieu(v) { return 'l:' + v.lat.toFixed(2) + ',' + v.lon.toFixed(2); }
  function situe(v) { return v.lat != null && v.lon != null; }
  function reperesDirect(L) {
    var par = {}, l = [];
    ((L && L.visitors) || []).filter(situe).forEach(function (v) {
      var k = cleLieu(v), g = par[k];
      if (!g) l.push(g = par[k] = { key: k, lon: v.lon, lat: v.lat, n: 0, clients: 0, name: v.city || K.pays(v.country), lieu: lieu(v, true), items: [] });
      g.n++; if (v.user) g.clients++; g.items.push(v);
    });
    // Une seule personne : qui et sur quelle page ; sinon combien, dont combien de clients identifiés.
    l.forEach(function (g) {
      g.resume = K.texte('{0} en ce moment', g.n) + (g.clients ? ' · ' + mot(N.pluriel(g.clients, 'identifié')) : '');
      g.sub = g.n === 1 ? mot(nomDe(g.items[0])) + ' · ' + court(mot(nomPage(g.items[0].path, g.items[0].title)), 30) : g.resume;
    });
    return l;
  }
  function reperesPeriode(o) {
    return ((o && o.cities) || []).filter(situe).map(function (c) {
      var s = mot(N.pluriel(c.visitors, 'visiteur')) + (c.members ? ' · ' + mot(N.pluriel(c.members, 'compte')) : '');
      return { key: 'c:' + c.city + c.country, lon: c.lon, lat: c.lat, n: c.visitors, clients: c.members, name: c.city, lieu: lieu(c), sub: s, resume: s };
    });
  }
  function Bulle(p) { // le lieu survolé : où, combien, et qui sur quelle page
    var b = p.bulle, l = b.c.items, un = l.length === 1 ? l[0] : null, gens = l.reduce(function (a, m) { return a.concat(m.items || []); }, []);
    return el('div', { class: 'bsv-tip', style: { left: b.x, top: b.y } },
      el('b', { translate: 'no' }, un ? un.name : K.texte(l.length > 2 ? '{0} et {1} autres' : '{0} et {1} autre', l[0].name, l.length - 1)),
      un ? el('small', { translate: 'no' }, un.lieu) : null, un ? el('span', { class: 'bsv-tip-n' }, un.resume) : null,
      gens.slice(0, 5).map(function (v) { return el('div', { key: v.id }, el('i', { style: { background: v.user ? COULEUR.membre : COULEUR.anonyme } }), el('span', {}, nomDe(v)), el('em', {}, nomPage(v.path, v.title))); }),
      gens.length > 5 ? el('small', {}, K.texte('et {0} de plus', gens.length - 5)) : null);
  }
  function Lieu(p) { // le lieu cliqué où se trouvent plusieurs personnes : qui, sur quelle page, et leur parcours en un clic
    return el('section', { class: 'bsv-lieu', 'aria-label': K.texte('Personnes à {0}', p.lieu.name) },
      el('header', {}, el('div', {}, el('b', { translate: 'no' }, p.lieu.name), el('small', {}, p.lieu.resume)), el('button', { type: 'button', title: 'Fermer', 'aria-label': 'Fermer', onClick: p.fermer }, ic('x', 16))),
      el('ul', {}, p.lieu.items.map(function (v) {
        return el('li', { key: v.id }, el('button', { type: 'button', onClick: function () { p.ouvrir(cleDe(v)); } }, el(Portrait, { user: v.user, size: 28 }),
          el('span', { class: 'bsv-qui' }, el('b', { translate: v.user ? 'no' : undefined }, nomDe(v)), el('span', {}, nomPage(v.path, v.title)))));
      })));
  }
  function Carte(p) {
    var toile = N.useRef(null), boite = N.useRef(null), carte = N.useRef(null), cadre = N.useRef(''), ici = N.useRef(p);
    var m = N.useState('live'), mode = m[0], f = N.useState(fondLu), fond = f[0], b = N.useState(null), bulle = b[0], g = N.useState(false), grand = g[0], o = N.useState(null);
    var source = mode === 'live' ? p.direct : p.periode, reperes = N.useMemo(function () { return mode === 'live' ? reperesDirect(source) : reperesPeriode(source); }, [mode, source]);
    var ouvert = o[0] && reperes.filter(function (r) { return r.key === o[0] && r.items && r.items.length > 1; })[0];
    ici.current = p;

    function cadrer() { if (reperes.length) carte.current.fit(reperes, 900); else carte.current.world(); }
    function etiquette(v, nouveau, temps) { // qui, sur quelle page : une pastille au-dessus de son lieu
      if (situe(v)) carte.current.ping(v.lon, v.lat, v.user ? COULEUR.membre : COULEUR.anonyme, mot(nouveau && !v.user ? 'Nouveau visiteur' : nomDe(v)) + ' · ' + court(mot(nomPage(v.path, v.title)), 34), temps);
    }
    N.useEffect(function () {
      var c = carte.current = window.bsCarteMap.create(toile.current, {
        markers: [], padding: [84, 92, 84, 64], unit: 'visiteurs', style: fond, globe: true, pins: true, ouverture: .55, // un visiteur seul : son continent, pas sa rue
        zones: '.bsv-choix, .bsv-outils, .bsv-legende, .bsv-lieu, .bsv-grand, .bsv-personne',
        onHover: function (c, x, y) { // l'infobulle, à droite du curseur, ou à gauche près du bord
          var t = toile.current, gens = c ? c.items.reduce(function (n, r) { return n + (r.items ? r.items.length : 0); }, 0) : 0, h = 92 + Math.min(gens, 5) * 25 + (gens > 5 ? 20 : 0);
          b[1](c ? { c: c, x: Math.max(8, x + 272 > t.clientWidth ? x - 264 : x + 14), y: Math.max(8, Math.min(y - 20, t.clientHeight - h)) } : null);
        },
        onPick: function (r) { // une personne : son parcours ; plusieurs au même endroit : on s'approche et on dit qui
          if (r.items && r.items.length === 1) { ici.current.ouvrir(cleDe(r.items[0])); return; }
          c.focus(r.lon, r.lat, 60); o[1](r.key);
        }
      });
      c.world();
      function plein() { g[1](document.fullscreenElement === boite.current); }
      document.addEventListener('fullscreenchange', plein);
      return function () { document.removeEventListener('fullscreenchange', plein); carte.current = null; c.destroy(); };
    }, []);
    // La vue se cadre sur les visiteurs à leur arrivée et au changement de liste, jamais pendant qu'on explore la carte.
    N.useEffect(function () {
      var cle = mode + (reperes.length ? ':visiteurs' : ':vide');
      carte.current.setMarkers(reperes);
      if (source && cadre.current !== cle) { cadre.current = cle; cadrer(); }
    }, [reperes]);
    N.useEffect(function () { if (mode === 'live' && suivi) suivi.neuf.filter(function (x) { return situe(x.v); }).slice(0, 6).forEach(function (x) { etiquette(x.v, x.arrive, 5); }); }, [p.direct]);
    // Une personne survolée dans la liste allume son lieu.
    N.useEffect(function () {
      var v = mode === 'live' && p.vise && p.direct && p.direct.visitors.filter(function (x) { return cleDe(x) === p.vise && situe(x); })[0];
      carte.current.select(v ? cleLieu(v) : null);
      if (v) etiquette(v, false, 2.6);
    }, [p.vise]);

    function outil(attributs, nom, icone, agir) { return el('button', Object.assign({ type: 'button', title: nom, 'aria-label': nom, onClick: agir }, attributs), ic(icone, 16)); }
    function choix(attribut, valeur, courant, nom, icone, agir) {
      var a = { type: 'button', 'aria-pressed': String(courant === valeur), onClick: agir }; a['data-' + attribut] = valeur;
      return el('button', a, icone ? ic(icone, 15) : null, el('span', {}, nom));
    }
    function basculer(v) { return function () { b[1](null); o[1](null); m[1](v); }; }
    function habiller(v) { return function () { f[1](v); garde(CLE_FOND, v); carte.current.setStyle(v); }; }
    return el('section', { ref: boite, class: N.classes('card bsv-mapcard', fond === 'satellite' && 'sat', grand && 'plein'), 'aria-label': 'Carte des visiteurs' },
      el('canvas', { ref: toile, class: 'bsv-canvas', role: 'img', 'aria-label': 'Carte des visiteurs : glissez pour déplacer ou faire tourner le globe, Ctrl + molette pour zoomer' }),
      bulle ? el(Bulle, { bulle: bulle }) : null,
      el('div', { class: 'bsv-commandes' },
        el('div', { class: 'bsv-choix', role: 'group', 'aria-label': 'Visiteurs affichés' }, choix('carte', 'live', mode, 'En ce moment', null, basculer('live')), choix('carte', 'periode', mode, 'Sur la période', null, basculer('periode'))),
        el('div', { class: 'bsv-choix bsv-fonds', role: 'group', 'aria-label': 'Fond de carte' }, choix('fond', 'satellite', fond, 'Satellite', 'globe', habiller('satellite')), choix('fond', 'vecteur', fond, 'Carte', 'map', habiller('vecteur')))),
      el('div', { class: 'bsv-outils' },
        outil({ 'data-z': '1.6' }, 'Zoomer', 'plus', function () { carte.current.zoomBy(1.6); }), outil({ 'data-z': '0.62' }, 'Dézoomer', 'minus', function () { carte.current.zoomBy(.62); }),
        outil({ 'data-act': 'cadrer' }, 'Cadrer sur les visiteurs', 'target', cadrer), outil({ 'data-act': 'monde' }, 'Monde entier', 'globe', function () { carte.current.world(); }),
        document.fullscreenEnabled ? outil({ 'data-act': 'plein' }, grand ? 'Quitter le plein écran' : 'Plein écran', grand ? 'minimize' : 'maximize', function () { if (grand) document.exitFullscreen(); else boite.current.requestFullscreen(); }) : null),
      el('div', { class: 'bsv-legende' }, el('span', {}, el('i', { style: { background: COULEUR.membre } }), 'Clients identifiés'), el('span', {}, el('i', { style: { background: COULEUR.anonyme } }), 'Visiteurs anonymes')),
      ouvert ? el(Lieu, { lieu: ouvert, ouvrir: p.ouvrir, fermer: function () { o[1](null); } }) : null,
      grand && p.direct ? el('div', { class: 'bsv-grand' }, el('strong', {}, el(K.Nombre, { value: p.direct.total })), el('span', {}, p.direct.total > 1 ? 'personnes en ligne' : 'personne en ligne')) : null,
      source && !reperes.length ? el('p', { class: 'bsv-personne' }, mode === 'live' ? 'Le globe s’allume dès qu’un visiteur arrive.' : 'Aucune visite localisée sur la période.') : null);
  }

  /* ---------------- En ce moment ---------------- */
  function Dernieres(p) { // peu de monde en ligne : les dernières personnes venues complètent la liste
    var l = (p.gens && p.gens.people || []).filter(function (x) { return !x.live; }).slice(0, p.n);
    return l.length ? el('div', { class: 'bsv-derniers' }, el('h3', {}, 'Dernières visites'), l.map(function (x) {
      return el('button', { key: x.key, type: 'button', class: 'bsv-dernier', onClick: function () { p.ouvrir(x.key); } }, el(Portrait, { user: x.user, size: 32 }),
        el('span', { class: 'bsv-qui' }, el('b', { translate: x.user ? 'no' : undefined }, nomDe(x)), el('span', { class: 'bsv-meta' }, el(Ou, { o: x }), el('span', {}, nomPage(x.lastPath)))), el('time', {}, ilya(x.lastSeenAt)));
    })) : null;
  }
  function Maintenant(p) {
    var L = p.direct, l = L ? L.visitors.slice().sort(function (a, b) { return (b.user ? 1 : 0) - (a.user ? 1 : 0) || new Date(b.sessionStartedAt) - new Date(a.sessionStartedAt); }) : [];
    var arrives = {}; if (suivi) suivi.neuf.forEach(function (x) { if (x.arrive) arrives[x.v.id] = 1; });
    var t = L && +new Date(L.at);
    return el(K.Carte, { icone: 'eye', titre: 'En ce moment', class: 'card-flush bsv-now', puce: L && L.total ? N.pluriel(L.total, 'personne') : null },
      !L ? el('div', { class: 'bsv-defile' }, el(Lignes, { n: 5 }))
        : l.length ? el('div', { class: 'bsv-defile', onMouseLeave: function () { p.viser(null); } }, l.slice(0, 60).map(function (v) {
          var cle = cleDe(v), a = appareil(v.device);
          return el('button', { key: v.id, type: 'button', class: N.classes('bsv-nowit', arrives[v.id] && 'neuf'), 'data-key': cle, onClick: function () { p.ouvrir(cle); }, onMouseEnter: function () { p.viser(cle); }, onFocus: function () { p.viser(cle); }, onBlur: function () { p.viser(null); } },
            el(Portrait, { user: v.user, size: 38, live: true }),
            el('span', { class: 'bsv-qui' },
              el('span', { class: 'bsv-nom' }, el('b', { translate: v.user ? 'no' : undefined }, nomDe(v)), v.user && v.user.plan && v.user.plan !== 'free' ? el(N.Badge, { tone: 'violet' }, FORFAITS[v.user.plan] || v.user.plan) : null, v.demo ? el(N.Badge, { tone: 'slate' }, 'Démo') : null),
              el('span', { class: 'bsv-page' }, nomPage(v.path, v.title)),
              el('span', { class: 'bsv-meta' }, el(Ou, { o: v }), el('span', { class: 'bsv-app', title: a[0] }, ic(a[1], 13))),
              el('span', { class: 'bsv-meta' }, el('span', {}, N.pluriel(v.sessionPages, 'page')), v.source ? el('span', {}, v.source) : null, v.sessions > 1 ? el('span', {}, N.pluriel(v.sessions, 'visite')) : null)),
            el('time', { title: K.texte('Arrivée à {0}', heure(v.sessionStartedAt)) }, duree((t - new Date(v.sessionStartedAt)) / 1000)));
        }), l.length < 3 ? el(Dernieres, { key: 'd', gens: p.gens, n: 5 - l.length, ouvrir: p.ouvrir }) : null)
          : el('div', { class: 'bsv-defile' },
            el(N.Vide, { compact: true, icon: 'moon', title: 'Personne sur le SaaS pour l’instant', text: 'Chaque visiteur apparaît ici quelques secondes après son arrivée.' }),
            el(Dernieres, { gens: p.gens, n: 4, ouvrir: p.ouvrir })),
      el('p', { class: 'bsv-note' }, ic('shield', 14), el('span', {}, 'Nom affiché seulement pour les clients qui ont accepté le suivi dans l’application.')));
  }

  /* ---------------- Activité récente ---------------- */
  var GENRES = { arrivee: ['arrowRight', 'blue'], page: ['fileText', 'slate'], retour: ['refresh', 'blue'], depart: ['log-out', 'slate'], compte: ['userPlus', 'emerald'] };
  function raconter(x) {
    var page = mot(nomPage(x.page, x.titre));
    if (x.type === 'arrivee') return x.source && x.source !== 'Accès direct' ? T('Arrivée par {0}, sur {1}', x.source, page) : T('Arrivée directe, sur {0}', page);
    if (x.type === 'page') return T('Ouvre {0}', page);
    if (x.type === 'retour') return T('De retour sur {0}', page);
    if (x.type === 'compte') return 'Compte créé';
    return T(x.pages > 1 ? 'Fin de visite : {0} pages en {1}' : 'Fin de visite : {0} page en {1}', x.pages, duree(x.duree));
  }
  function Activite(p) {
    var l = suivi ? suivi.fil : [], gens = (p.gens && p.gens.people || []).slice(0, 8), partiel = suivi && suivi.depuis > suivi.a - (FENETRE - 1) * MIN;
    return el(K.Carte, { icone: 'activity', titre: 'Activité récente', class: 'card-flush bsv-activite', sous: p.pret && partiel ? K.texte('Depuis {0}', heure(suivi.depuis)) : '30 dernières minutes' },
      !p.direct || !p.pret ? el('div', { class: 'bsv-defile' }, el(Lignes, { n: 5 }))
        : l.length ? el('ol', { class: 'bsv-defile bsv-fil' }, l.map(function (x) {
          var g = GENRES[x.type];
          return el('li', { key: x.type + x.id + x.t }, el('button', { type: 'button', class: N.classes('bsv-fait', 'tone-' + g[1], x.t > p.ouvert && 'neuf'), onClick: function () { p.ouvrir(x.user ? x.user.id : x.id); } },
            el('span', { class: 'bsv-genre' }, ic(g[0], 15)),
            el('span', { class: 'bsv-qui' }, el('b', { translate: x.user ? 'no' : undefined }, nomDe(x)), el('span', {}, raconter(x))),
            el('span', { class: 'bsv-quand' }, el('time', { title: heure(x.t) }, ilya(x.t)), el(K.Drapeau, { code: x.country }))));
        }))
          : gens.length ? el('div', { class: 'bsv-defile' }, el('p', { class: 'bsv-calme' }, partiel ? 'Le fil commence maintenant. Vues juste avant :' : 'Rien depuis 30 minutes. Les dernières personnes venues :'), gens.map(function (x) {
            return el('button', { key: x.key, type: 'button', class: 'bsv-fait tone-slate', onClick: function () { p.ouvrir(x.key); } }, el('span', { class: 'bsv-genre' }, ic('clock', 15)),
              el('span', { class: 'bsv-qui' }, el('b', { translate: x.user ? 'no' : undefined }, nomDe(x)), el('span', {}, T('Dernière page : {0}', mot(nomPage(x.lastPath))))),
              el('span', { class: 'bsv-quand' }, el('time', {}, ilya(x.lastSeenAt)), el(K.Drapeau, { code: x.country })));
          }))
            : el(N.Vide, { compact: true, icon: 'activity', title: 'Aucune activité pour l’instant', text: 'Arrivées, pages ouvertes et inscriptions s’affichent ici au fil de l’eau.' }));
  }

  /* ---------------- Pages, sources ---------------- */
  function Pages(p) { // les plus vues de la période ; le point vert compte les personnes qui s'y trouvent
    var o = p.periode, par = {}, l = [];
    function page(x) { var n = nomPage(x.path, x.title); if (!par[n]) l.push(par[n] = { label: n, value: 0, ici: 0 }); return par[n]; }
    (o ? o.pages : []).forEach(function (x) { page(x).value += x.views; });
    if (o && p.direct) p.direct.visitors.forEach(function (v) { page(v).ici++; });
    l.sort(function (a, b) { return b.value - a.value || b.ici - a.ici; });
    l.forEach(function (x) { if (x.ici) x.apres = el('span', { class: 'bsv-ici', title: K.texte(x.ici > 1 ? '{0} personnes sur cette page' : '{0} personne sur cette page', x.ici) }, el('i', {}), x.ici); });
    return el(K.Carte, { icone: 'file-text', titre: 'Pages consultées', class: 'bsv-pages', actions: l.some(function (x) { return x.ici; }) ? el('span', { class: 'bsv-ici' }, el('i', {}), 'en ce moment') : null },
      !o ? el(Lignes, { n: 6, rond: false })
        : l.length ? el(N.Classement, { data: l.slice(0, 8), format: function (n) { return N.pluriel(n, 'vue'); } })
          : el(N.Vide, { compact: true, icon: 'fileText', title: 'Aucune page vue sur la période', text: p.jours < 30 ? 'Choisissez une période plus longue.' : 'Les pages les plus lues s’affichent ici.' }));
  }
  function Sources(p) {
    var o = p.periode, l = [], autres = 0;
    (o ? o.sources : []).forEach(function (s) { if (SOURCES[s.source]) l.push({ id: s.source, nom: s.source, couleur: SOURCES[s.source], n: s.sessions }); else autres += s.sessions; });
    if (autres) l.push({ id: 'autres', nom: 'Autres sites', couleur: 'var(--g-reste)', n: autres });
    return el(K.Carte, { icone: 'target', titre: 'Sources de trafic', class: 'bsv-sources' }, !o ? el('div', { class: 'bsv-anneau-attente' }, el('span', { class: 'sk sk-rond' })) : [
      el(K.Anneau, { key: 'a', large: !!l.length, parts: l, label: 'Visites par source', unite: 'visites', unite1: 'visite' }),
      l.length ? null : el('p', { key: 'v', class: 'bsv-calme' }, 'Partagez le lien du SaaS : la source de chaque visite s’affiche ici.')]);
  }

  /* ---------------- Heure par heure, jour par jour ---------------- */
  function points(o) { // toutes les heures (ou tous les jours) de la période, même sans visite
    var par = {}, l = [], h, d, fin = new Date(o.to);
    o.series.forEach(function (s) { par[s.day] = s; });
    function deux(n) { return String(n).padStart(2, '0'); }
    function cle(x) { return x.getFullYear() + '-' + deux(x.getMonth() + 1) + '-' + deux(x.getDate()); }
    function point(k, p) { p.visitors = par[k] ? par[k].visitors : 0; p.pageviews = par[k] ? par[k].pageviews : 0; l.push(p); }
    if (o.unit === 'hour') for (h = 0; h < 24; h++) point(cle(fin) + 'T' + deux(h), { label: h % 2 ? '' : h + ' h', tipLabel: K.texte('De {0} à {1}', h + ' h', h + 1 + ' h'), fort: h === fin.getHours() });
    else for (d = new Date(o.from), d = new Date(d.getFullYear(), d.getMonth(), d.getDate()); d <= fin; d.setDate(d.getDate() + 1)) {
      point(cle(d), { label: o.days > 7 ? String(d.getDate()) : d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }), tipLabel: d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }), fort: cle(d) === cle(fin) });
    }
    return l;
  }
  function Courbe(p) {
    var o = p.periode, l = N.useMemo(function () { return o ? points(o) : []; }, [o]);
    return el(K.Carte, { icone: 'chart-column', titre: p.jours === 1 ? 'Visiteurs heure par heure' : 'Visiteurs jour par jour', class: 'bsv-chart', sous: o ? N.pluriel(o.totals.visitors, 'visiteur') + ' · ' + N.pluriel(o.totals.sessions, 'visite') : '' },
      !o ? el('span', { class: 'sk', style: { height: 262 } }) : o.totals.visitors ? el(N.Barres, { data: l, height: 262, tendance: false, series: [{ key: 'visitors', label: 'Visiteurs', unit: 'visiteurs', color: 'var(--accent)' }], detail: function (x) { return [{ color: 'var(--g-attenue)', value: N.nombre(x.pageviews), label: 'pages vues' }]; } })
        : el(N.Vide, { compact: true, icon: 'barChart', title: p.jours === 1 ? 'Aucune visite aujourd’hui' : 'Aucune visite sur la période', text: 'Le graphique se remplit à la première visite.' },
          p.jours < 30 ? el(N.Bouton, { size: 'sm', variant: 'soft', onClick: function () { p.choisir(30); } }, 'Voir 30 jours') : null));
  }
  function Repartition(p) {
    var c = N.useState('pays'), vue = c[0], o = p.periode, l = [], total;
    if (o && vue === 'pays') l = o.countries.map(function (x) { return { label: K.pays(x.country), avant: el(K.Drapeau, { code: x.country }), value: x.visitors }; });
    if (o && vue === 'villes') l = o.cities.map(function (x) { return { label: x.city, avant: el(K.Drapeau, { code: x.country }), value: x.visitors }; });
    if (o && vue === 'appareils') l = o.devices.map(function (x) { var a = appareil(x.device); return { label: a[0], avant: ic(a[1], 15), value: x.visitors }; });
    total = N.somme(l, function (x) { return x.value; });
    l.forEach(function (x) { x.sub = K.part(x.value, total); });
    return el(K.Carte, { icone: vue === 'appareils' ? 'smartphone' : 'map-pin', titre: vue === 'appareils' ? 'Leurs appareils' : 'D’où ils viennent', class: 'bsv-repartition', actions: el(N.Segments, { size: 'sm', value: vue, onChange: c[1], options: [{ value: 'pays', label: 'Pays' }, { value: 'villes', label: 'Villes' }, { value: 'appareils', label: 'Appareils' }] }) },
      !o ? el(Lignes, { n: 5, rond: false }) : l.length ? el(N.Classement, { data: l.slice(0, 6) }) : el(N.Vide, { compact: true, icon: 'mapPin', title: 'Aucune visite sur la période' }));
  }

  /* ---------------- Historique ---------------- */
  function Historique(p) {
    var g = N.useState('all'), genre = g[0], q = N.useState(''), saisie = q[0], r = N.useState(''), cherche = r[0], n = N.useState(MONTREES), combien = n[0];
    N.useEffect(function () { var t = setTimeout(function () { r[1](saisie.trim()); n[1](MONTREES); }, 300); return function () { clearTimeout(t); }; }, [saisie]);
    var defaut = genre === 'all' && !cherche && combien <= LUES, autre = useVue('people', { q: cherche, kind: genre, offset: 0, limit: combien }, GENS_MS, p.actif && !defaut);
    var d = defaut ? p.gens : autre.data || autre.avant, attente = !defaut && !autre.data && !autre.err, err = defaut ? p.err : autre.err;
    N.useStore(N.donnees, function (s) { return s.prospects; });
    function vider() { q[1](''); r[1](''); g[1]('all'); }
    return el(K.Carte, { icone: 'users', titre: 'Toutes les personnes', class: 'card-flush bsv-people', sous: 'Chaque compte et chaque visiteur, avec son parcours complet', actions: [
      el('label', { key: 'q', class: 'search bsv-search' }, ic('search', 16), el('input', { class: 'search-input', type: 'search', value: saisie, placeholder: 'Nom, e-mail, ville, source…', 'aria-label': 'Chercher une personne', onInput: function (e) { q[1](e.target.value); } })),
      el('div', { key: 'k', class: 'segmented', role: 'group', 'aria-label': 'Personnes affichées' }, [['all', 'Tous'], ['members', 'Comptes'], ['anonymous', 'Anonymes']].map(function (k) {
        return el('button', { key: k[0], type: 'button', 'data-kind': k[0], 'aria-pressed': String(genre === k[0]), class: N.classes('seg', genre === k[0] && 'active'), onClick: function () { g[1](k[0]); n[1](MONTREES); } }, k[1]);
      }))] },
    !d ? err ? el(N.Vide, { compact: true, icon: 'wifi', title: 'Historique indisponible', text: 'Le SaaS n’a pas répondu. Nouvel essai automatique dans quelques secondes.' }) : el('div', { class: 'bsv-defile' }, el(Lignes, { n: 4 }))
      : d.people.length ? [el('div', { key: 't', class: N.classes('table-wrap', attente && 'bsv-attend') }, el('table', { class: 'table bsv-table' },
        el('thead', {}, el('tr', {}, ['Personne', 'Lieu', 'Dernière page', 'Dernière visite', 'Visites', 'Pages', 'Première source'].map(function (x, i) { return el('th', { key: i, class: i === 4 || i === 5 ? 'right' : '' }, x); }))),
        el('tbody', {}, d.people.slice(0, combien).map(function (x) {
          var fiche = x.user && ficheCrm(x.user.email), a = appareil(x.device);
          return el('tr', { key: x.key, class: 'clickable bsv-tr', 'data-key': x.key, onClick: function () { p.ouvrir(x.key); } },
            el('td', {}, el('span', { class: 'bsv-ligne' }, el(Portrait, { user: x.user, size: 34, live: x.live }), el('span', { class: 'bsv-qui' },
              el('span', { class: 'bsv-nom' }, el('button', { type: 'button', class: 'cell-main', translate: x.user ? 'no' : undefined, onClick: function (e) { e.stopPropagation(); p.ouvrir(x.key); } }, nomDe(x)), x.live ? el(N.Badge, { tone: 'emerald', dot: true }, 'En ligne') : null, fiche ? el(N.Badge, { tone: 'violet' }, 'Prospect') : null),
              el('span', { class: 'cell-sub', translate: x.user ? 'no' : undefined }, x.user ? x.user.email : a[0]),
              el('span', { class: 'bsv-etroit' }, el(Ou, { o: x }), el('span', {}, N.pluriel(x.pageviews, 'page')))))),
            el('td', { 'data-large': '' }, el(Ou, { o: x })), el('td', { 'data-large': '' }, x.lastPath ? nomPage(x.lastPath) : '—'), el('td', { class: 'bsv-quand-td' }, x.live ? 'en ce moment' : ilya(x.lastSeenAt)),
            el('td', { class: 'right', 'data-large': '' }, N.nombre(x.sessions)), el('td', { class: 'right', 'data-large': '' }, N.nombre(x.pageviews)), el('td', { 'data-large': '' }, x.firstSource || '—'));
        })))),
      d.more || d.people.length > combien ? el('div', { key: 'p', class: 'bsv-plus' }, el(N.Bouton, { size: 'sm', variant: 'secondary', loading: attente, onClick: function () { n[1](combien < LUES ? LUES : combien + 50); } }, 'Afficher plus')) : null]
        : cherche || genre !== 'all' ? el(N.Vide, { compact: true, icon: 'search', title: 'Personne ne correspond', text: 'Essayez un nom, un e-mail, une ville ou une source.' }, el(N.Bouton, { size: 'sm', variant: 'secondary', onClick: vider }, 'Tout afficher'))
          : el(N.Vide, { compact: true, icon: 'users', title: 'Aucune visite enregistrée pour l’instant', text: 'La liste commence avec le premier visiteur du SaaS.' }));
  }

  /* ---------------- Parcours d'une personne ---------------- */
  function Fait(p) { return el('div', {}, el('dt', {}, p.nom), el('dd', { translate: p.brut ? 'no' : undefined }, p.children)); }
  function Parcours(p) {
    var v = useVue('person', { key: p.cle }, 20000, true), h = v.data, u = h && h.user, tous = h ? visites(h) : [], par = {};
    N.useStore(N.donnees, function (s) { return s.prospects; });
    if (h) h.devices.forEach(function (d) { par[d.id] = d; });
    var ici = h && h.devices[0] || {}, premier = h && h.devices.reduce(function (m, d) { return !m || d.firstSeenAt < m.firstSeenAt ? d : m; }, null) || {}, fiche = u && ficheCrm(u.email), plafond = h && h.views.length >= 400;
    function ouvrirFiche(id) { return function () { p.fermer(); N.ouvrir('prospect', { id: id }); }; }
    function ajouter() { var x = ajouterProspect(h); N.avis('Ajouté à vos prospects', { actionLabel: 'Ouvrir la fiche', action: ouvrirFiche(x.id) }); }
    return el(K.Tiroir, { onClose: p.fermer, width: 520, class: 'bsv-drawer', label: 'Parcours de la personne', tete: !h ? el('b', { class: 'modal-title' }, 'Parcours') : el('div', { class: 'bsv-dhead' }, el(Portrait, { user: u, size: 44, live: h.live }), el('div', { class: 'min-w-0' },
      el('div', { class: 'bsv-nom' }, el('b', { class: 'modal-title', translate: u ? 'no' : undefined }, u ? u.name : 'Visiteur anonyme'), h.live ? el(N.Badge, { tone: 'emerald', dot: true }, 'En ligne') : null),
      u ? el('a', { class: 'bsv-mail', href: 'mailto:' + u.email, translate: 'no' }, u.email) : el('span', { class: 'bsv-meta' }, el(Ou, { o: ici, precis: true })))) },
    el('div', { class: 'bsv-dpanel' }, !h ? v.err ? el(N.Vide, { icon: 'alert', title: 'Parcours indisponible', text: v.err.message }, el(N.Bouton, { size: 'sm', variant: 'secondary', onClick: v.relire }, 'Réessayer')) : el('div', { dangerouslySetInnerHTML: { __html: window.BlackStartLoader.zone(mot('Chargement du parcours…')) } }) : [
      u && N.autorise('prospects') ? el('div', { key: 'crm', class: 'bsv-dcrm' }, fiche ? [ic('check-circle', 18), el('div', { key: 'x' }, el('b', {}, 'Déjà dans vos prospects'), el('small', { translate: 'no' }, fiche.entreprise)), el(N.Bouton, { key: 'b', size: 'sm', variant: 'secondary', onClick: ouvrirFiche(fiche.id) }, 'Ouvrir la fiche')]
        : [ic('userPlus', 18), el('div', { key: 'x' }, el('b', {}, 'Pas encore dans vos prospects'), el('small', {}, 'Son compte, son forfait et sa source sont repris dans la fiche.')), el(N.Bouton, { key: 'a', size: 'sm', variant: 'primary', icon: 'plus', onClick: ajouter }, 'Ajouter')]) : null,
      el('div', { key: 'n', class: 'bsv-dstats' }, [
        [N.nombre(N.somme(h.devices, function (d) { return d.sessions; })), 'visites'], [N.nombre(N.somme(h.devices, function (d) { return d.pageviews; })), 'pages vues'],
        [premier.firstSource || '—', 'première source'], [premier.firstSeenAt ? jour(premier.firstSeenAt, { day: 'numeric', month: 'short' }) : '—', 'première visite']
      ].map(function (x, i) { return el('div', { key: i }, el('b', {}, x[0]), el('span', {}, x[1])); })),
      u ? el('dl', { key: 'c', class: 'bsv-faits' }, el(Fait, { nom: 'Espace', brut: true }, u.org || '—'), el(Fait, { nom: 'Forfait' }, FORFAITS[u.plan] || u.plan || '—'), el(Fait, { nom: 'Inscription' }, u.createdAt ? jour(u.createdAt) : '—'),
        el(Fait, { nom: 'Dernière connexion' }, u.lastLoginAt ? ilya(u.lastLoginAt) : '—'), el(Fait, { nom: 'Simulations' }, N.nombre(u.simulations)), el(Fait, { nom: 'Appels terminés' }, N.nombre(u.completedCalls))) : null,
      h.devices.length ? el('section', { key: 'd' }, el('h3', {}, 'Appareils'), el('ul', { class: 'bsv-ddev' }, h.devices.map(function (d) {
        var a = appareil(d.device);
        return el('li', { key: d.id }, ic(a[1], 18), el('span', { class: 'bsv-qui' }, el('b', {}, [mot(a[0]), d.browser, d.os].filter(Boolean).join(' · ')), el('span', { class: 'bsv-meta' }, el(Ou, { o: d }))), el('time', {}, ilya(d.lastSeenAt)));
      }))) : null,
      el('section', { key: 'v' }, el('h3', {}, 'Parcours, visite par visite'), tous.length ? el('ol', { class: 'bsv-tl' }, tous.map(function (l) {
        var un = l[0], total = N.somme(l, function (x) { return x.seconds; }), haut = Math.max.apply(null, l.map(function (x) { return x.seconds; }).concat(1)), d = par[un.device] || {};
        return el('li', { key: un.device + un.session, class: 'bsv-sess' },
          el('div', { class: 'bsv-sh' }, el('b', {}, jour(un.at, { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + heure(un.at)),
            el('span', { class: 'bsv-meta' }, el('span', {}, N.pluriel(l.length, 'page')), total ? el('span', {}, duree(total)) : null, un.source ? el('span', {}, un.source + (un.campaign ? ' (' + un.campaign + ')' : '')) : null, el('span', { class: 'bsv-app', title: appareil(d.device)[0] }, ic(appareil(d.device)[1], 13)))),
          el('ul', {}, l.map(function (x, i) {
            return el('li', { key: i, style: { '--p': Math.round(x.seconds / haut * 100) + '%' } }, el('time', {}, heure(x.at)), el('span', { class: 'bsv-vue' }, el('b', {}, nomPage(x.path, x.title)), el('i', {})), el('small', {}, x.seconds ? dureePrecise(x.seconds) : ''));
          })));
      })) : el('p', { class: 'bsv-calme' }, 'Aucune page vue enregistrée.')),
      plafond ? el('p', { key: 'm', class: 'bsv-calme' }, 'Les 400 dernières pages vues sont affichées.') : null
    ]));
  }

  /* ---------------- Lien à brancher ---------------- */
  function Brancher(p) {
    function cle() {
      var o = new Uint8Array(24), s = ''; crypto.getRandomValues(o); o.forEach(function (x) { s += String.fromCharCode(x); });
      s = btoa(s).replace(/\+/g, '-').replace(/\//g, '_');
      navigator.clipboard.writeText(s).then(function () { N.avis('Clé copiée : collez la même aux deux endroits'); }, function () { N.avis('Copie refusée par le navigateur', { tone: 'error' }); });
    }
    return el('section', { class: 'card bsv-brancher' },
      el('span', { class: 'empty-icon' }, ic('plug', 22)), el('h2', {}, 'Reliez votre SaaS pour voir ses visiteurs'), el('p', {}, 'Une clé secrète partagée entre les deux services, et le direct s’allume. Elle reste sur les serveurs, jamais dans le navigateur.'),
      el('ol', {},
        el('li', {}, el('div', {}, el('b', {}, 'Créez une clé'), el('span', {}, 'Une suite de lettres et de chiffres impossible à deviner.')), el(N.Bouton, { size: 'sm', variant: 'soft', icon: 'copy', onClick: cle }, 'Créer et copier')),
        el('li', {}, el('div', {}, el('b', {}, 'Dans le service du SaaS'), el('span', {}, 'Collez-la dans cette variable d’environnement :')), el('code', { translate: 'no' }, 'ANALYTICS_API_KEY')),
        el('li', {}, el('div', {}, el('b', {}, 'Dans le service du CRM'), el('span', {}, 'Collez la même clé ici, puis rechargez la page :')), el('code', { translate: 'no' }, 'SAAS_ANALYTICS_KEY'))),
      p.raison ? el('p', { class: 'bsv-raison' }, ic('info', 15), p.raison) : null);
  }

  /* ---------------- Page ---------------- */
  function exporter(o, jours) {
    function colonnes(l) { return l.map(function (x) { return { key: x[0], label: mot(x[1]) }; }); }
    function fichier(nom, lignes, l) { N.telecharger(nom + '-' + N.aujourdhui() + '.csv', N.csv(lignes, colonnes(l)), 'text/csv;charset=utf-8'); }
    function toutes(debut, l) {
      return lire(adresse('people', { q: '', kind: 'all', offset: debut, limit: 200 })).then(function (r) { l = l.concat(r.people); return r.more && l.length < 2000 ? toutes(debut + 200, l) : l; });
    }
    return [
      { label: 'Personnes et visites (CSV)', icon: 'download', onClick: function () {
        toutes(0, []).then(function (l) {
          fichier('visiteurs', l.map(function (x) { return { nom: mot(nomDe(x)), email: x.user ? x.user.email : '', ville: x.city || '', pays: x.country ? K.pays(x.country) : '', premiere: x.firstSeenAt, derniere: x.lastSeenAt, visites: x.sessions, pages: x.pageviews, source: mot(x.firstSource || '') }; }),
            [['nom', 'Nom'], ['email', 'E-mail'], ['ville', 'Ville'], ['pays', 'Pays'], ['premiere', 'Première visite'], ['derniere', 'Dernière visite'], ['visites', 'Visites'], ['pages', 'Pages vues'], ['source', 'Première source']]);
        }, function (e) { N.avis(e.message, { tone: 'error' }); });
      } },
      { label: jours === 1 ? 'Chiffres heure par heure (CSV)' : 'Chiffres jour par jour (CSV)', icon: 'download', disabled: !o, onClick: function () {
        fichier('visites', points(o).map(function (x) { return { quand: x.tipLabel, visiteurs: x.visitors, pages: x.pageviews }; }), [['quand', jours === 1 ? 'Heure' : 'Jour'], ['visiteurs', 'Visiteurs'], ['pages', 'Pages vues']]);
      } }
    ];
  }
  function EnTete(p) { return el(N.EnTete, { title: 'Visiteurs en direct', subtitle: 'Qui est sur votre SaaS en ce moment, d’où, et ce que chacun y fait' }, p.children); }
  function Direct() {
    var racine = N.useRef(null), j = N.useState(periodeLue), jours = j[0], s = N.useState(null), ouvert = s[0], w = N.useState(null), vise = w[0], z = N.useState(0), debut = N.useRef(Date.now());
    var etat = useVue('etat', null, 0, true), actif = !!(etat.data && etat.data.configure);
    var direct = useVue('live', null, DIRECT_MS, actif, suivre), periode = useVue('overview', { days: jours, tz: fuseau() }, PERIODE_MS, actif);
    var gens = useVue('people', { q: '', kind: 'all', offset: 0, limit: LUES }, GENS_MS, actif), L = direct.data, err = etat.err || direct.err;
    // Les 30 minutes d'avant l'ouverture, dès que le direct et la liste des personnes sont là tous les deux.
    N.useEffect(function () { if (L && suivi && !suivi.relu && gens.data && Date.now() - gens.a < 40000) relire(gens.data).then(function () { z[1](function (x) { return x + 1; }); }); }, [L, gens.data]);
    function choisir(v) { j[1](v); garde(CLE_PERIODE, String(v)); }
    function rafraichir() { return Promise.all([direct.relire(), periode.relire(), gens.relire()]); }
    var plus = [{ label: 'Actualiser maintenant', icon: 'refresh', onClick: rafraichir }].concat(exporter(periode.data, jours));
    N.useEffect(function () { racine.current.bsvRafraichir = direct.relire; }, []); // accès depuis la page (tests, captures)

    if (etat.data && !actif) return el('div', { class: 'bsv-root', ref: racine }, el(EnTete, {}), el(Brancher, { raison: etat.data.raison }));
    return el('div', { class: 'bsv-root', 'data-bsv': '', ref: racine },
      el(EnTete, {}, el(Etat, { direct: etat.err ? etat : direct }), el(N.Segments, { value: jours, onChange: choisir, options: PERIODES.map(function (x) { return { value: x[0], label: x[1] }; }) }),
        el(N.MenuDeroulant, { width: 268, items: plus, trigger: el(N.BoutonIcone, { icon: 'more', size: 20, label: 'Actions de la page' }) })),
      err ? el(Alerte, { err: err }) : null,
      el(Chiffres, { direct: L, periode: periode.data }),
      el('div', { class: 'bsv-direct' }, el(Carte, { direct: L, periode: periode.data, vise: vise, ouvrir: s[1] }), el(Maintenant, { direct: L, gens: gens.data, ouvrir: s[1], viser: w[1] })),
      el('div', { class: 'bsv-trois' }, el(Activite, { direct: L, gens: gens.data, pret: !!(suivi && (suivi.relu || gens.err)), ouvert: debut.current, ouvrir: s[1] }), el(Pages, { direct: L, periode: periode.data, jours: jours }), el(Sources, { periode: periode.data })),
      el('div', { class: 'bsv-deux' }, el(Courbe, { periode: periode.data, jours: jours, choisir: choisir }), el(Repartition, { periode: periode.data })),
      el(Historique, { gens: gens.data, err: gens.err, actif: actif, ouvrir: s[1] }),
      el('p', { class: 'bsv-pied' }, 'Lieu donné à la ville près d’après l’adresse IP, jamais l’adresse elle-même : ', el('a', { href: 'https://db-ip.com', target: '_blank', rel: 'noopener' }, 'IP Geolocation by DB-IP'), '. ', el('span', {}, 'Les navigateurs qui refusent le suivi (Global Privacy Control) ne sont pas comptés, sauf ceux des clients qui l’ont accepté dans l’application.')),
      ouvert ? el(Parcours, { key: ouvert, cle: ouvert, fermer: function () { s[1](null); } }) : null);
  }
  function Page() {
    if (window.BS_SERVER && window.BS_SERVER.user) return el(Direct, {});
    return el('div', { class: 'bsv-root' }, el(EnTete, {}), el('section', { class: 'card' }, el(N.Vide, { icon: 'radio', title: 'Disponible dans la version équipe', text: 'Le direct a besoin du serveur Blackstart, qui lit les visites de votre SaaS. Ce fichier seul ne peut pas le joindre.' })));
  }

  window.bsVisiteurs = {
    brancher: function (noyau) { N = noyau; C = window.bsCoquille; K = window.bsKit; el = C.el; T = K.phrase; mot = K.mot; },
    Page: Page
  };
})();
