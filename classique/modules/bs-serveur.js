
/* Blackstart CRM : version équipe (serveur) et Réglages › Équipe & compte.
 *
 * Quand le CRM est servi par le serveur Blackstart (window.BS_SERVER, injecté par le serveur) :
 * - window.storage : les données du CRM (prospects, devis, factures, tâches, réglages) sont enregistrées sur le
 *   serveur et partagées par l'équipe, au lieu du stockage du navigateur. L'interface s'en sert d'elle-même.
 * - Enregistrement en arrière-plan : l'écran ne bloque jamais ; si deux personnes enregistrent en même temps, le
 *   serveur fusionne les deux et l'écran se met à jour. Hors connexion, les modifications attendent dans le
 *   navigateur et partent au retour du réseau (même après avoir fermé l'onglet).
 * - Mises à jour de l'équipe affichées toutes seules (vérification toutes les 20 s et au retour sur l'onglet).
 * - Réglages › Équipe & compte : mon compte, mot de passe, déconnexion ; membres de l'équipe et sauvegardes
 *   (administrateurs).
 * Version autonome (fichier HTML seul) : rien ne change, l'onglet explique la version équipe.
 */
(function () {
  'use strict';
  if (window.bsEquipe) return;

  var CONF = window.BS_SERVER && typeof window.BS_SERVER === 'object' ? window.BS_SERVER : null;
  if (CONF && window.BlackStartLoader) window.BlackStartLoader.garder();
  var USER = CONF && CONF.user ? CONF.user : null;
  var DATA_KEY = 'blackstart-data-v1';
  var POLL_MS = 20000;
  var listeners = [];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function emit() { listeners.slice().forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } }); }
  function fmtDate(iso) {
    if (!iso) return '—';
    try { return new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return iso; }
  }
  function fmtSize(n) { return n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(n / 1024)) + ' Ko'; }

  // ---------------------------------------------------------------- API
  var expired = false;
  function api(method, path, body) {
    var headers = { 'X-Requested-With': 'blackstart' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    return fetch(path, { method: method, credentials: 'same-origin', headers: headers, body: body !== undefined ? JSON.stringify(body) : undefined })
      .then(function (r) {
        if (r.status === 401) { sessionExpired(); var e1 = new Error('Session expirée.'); e1.status = 401; throw e1; }
        if (r.status === 204) return null;
        return r.json().catch(function () { return {}; }).then(function (b) {
          if (!r.ok) { var e = new Error(b.error || ('Erreur ' + r.status)); e.status = r.status; throw e; }
          return b;
        });
      });
  }
  function sessionExpired() {
    if (expired) return;
    expired = true;
    setStatus('expired');
    setTimeout(function () { location.href = '/connexion?retour=' + encodeURIComponent(location.pathname + location.hash); }, 1800);
  }

  // ---------------------------------------------------------------- synchronisation des données
  // Par clé : version du serveur, version d'où part l'état affiché (base), dernière valeur connue du serveur,
  // valeur en attente d'envoi, empreintes des envois restés sans réponse (suite).
  var S = {};
  function st(key) { return S[key] || (S[key] = { version: 0, base: 0, server: null, pending: null, suite: [], pushing: false, retry: 0, timer: 0, at: null }); }
  var userPart = USER ? USER.id : 'anonyme';
  var PENDING_KEY = 'bs-serveur-attente:' + userPart, CACHE_KEY = 'bs-serveur-cache:' + userPart + ':';
  function readPending() { try { return JSON.parse(localStorage.getItem(PENDING_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function writePending(key, entry) {
    var all = readPending();
    if (entry) all[key] = entry; else delete all[key];
    try { localStorage.setItem(PENDING_KEY, JSON.stringify(all)); } catch (e) { /* stockage plein : l'envoi continue sans filet */ }
  }
  function keepPending(key) { var s = st(key); writePending(key, { value: s.pending, baseVersion: s.base, suite: s.suite }); }
  // Empreinte d'un envoi (même calcul dans server/src/merge.js). Si la page se ferme ou si le réseau coupe avant la
  // réponse, elle part avec l'envoi suivant : le serveur, qui l'a peut-être enregistré, sait que la suite part de là.
  function empreinte(v) {
    for (var i = 0, a = 5381, b = 52711; i < v.length; i++) { var c = v.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31 + c) | 0; }
    return v.length + '.' + (a >>> 0) + '.' + (b >>> 0);
  }
  function parti(suite, value) { var e = empreinte(value); return suite.filter(function (x) { return x !== e; }).concat(e).slice(-6); }
  // Reprise de ce qui attendait à la dernière ouverture : c'est peut-être déjà parti, sans réponse.
  function resume(s, saved) { s.pending = saved.value; s.base = saved.baseVersion || 0; s.suite = parti(saved.suite || [], saved.value); }
  // Copie locale de la dernière version du serveur : le CRM s'ouvre même si le réseau tombe.
  var cacheT = {};
  function writeCache(key) {
    clearTimeout(cacheT[key]);
    cacheT[key] = setTimeout(function () {
      var s = st(key);
      try { localStorage.setItem(CACHE_KEY + key, JSON.stringify({ version: s.version, value: s.server })); } catch (e) {}
    }, 1500);
  }
  function readCache(key) { try { return JSON.parse(localStorage.getItem(CACHE_KEY + key) || 'null'); } catch (e) { return null; } }

  function parse(s) { try { return JSON.parse(s); } catch (e) { return undefined; } }
  function deepEqual(a, b) {
    if (a === b) return true;
    if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    var i;
    if (Array.isArray(a)) { if (a.length !== b.length) return false; for (i = 0; i < a.length; i++) if (!deepEqual(a[i], b[i])) return false; return true; }
    var ka = Object.keys(a), kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (i = 0; i < ka.length; i++) if (!Object.prototype.hasOwnProperty.call(b, ka[i]) || !deepEqual(a[ka[i]], b[ka[i]])) return false;
    return true;
  }
  function sameData(a, b) { return a === b || (a != null && b != null && deepEqual(parse(a), parse(b))); }

  // Une modification faite à l'instant attend encore 250 ms dans le cœur : elle part avant que des données reçues ne la
  // remplacent, et le serveur fusionne les deux.
  function flush() { var r = window.__bsStore; if (r && r.flush) r.flush(); }
  // Remplace les données affichées par celles du serveur (fusion ou mise à jour d'un collègue).
  function applyRemote(key, value) {
    if (key !== DATA_KEY || !window.__bsStore) return;
    var d = parse(value);
    if (!d || typeof d !== 'object') return;
    var patch = {};
    Object.keys(d).forEach(function (k) { if (k !== 'version') patch[k] = d[k]; });
    window.__bsStore.set(patch);
  }

  function schedule(key, ms) {
    var s = st(key);
    clearTimeout(s.timer);
    s.timer = setTimeout(function () { push(key); }, ms || 0);
  }
  function push(key) {
    var s = st(key);
    if (s.pushing || s.pending == null || expired) return;
    s.pushing = true;
    var value = s.pending, suite = s.suite;
    s.suite = parti(suite, value);
    api('PUT', '/api/data/' + encodeURIComponent(key), { value: value, baseVersion: s.base, suite: suite }).then(function (b) {
      s.pushing = false; s.retry = 0; s.suite = []; s.version = b.version; s.at = new Date().toISOString();
      if (b.merged) flush();
      var more = s.pending !== value;
      if (!more) { s.pending = null; writePending(key, null); }
      if (b.merged && typeof b.value === 'string') {
        s.server = b.value;
        // Fusion faite par le serveur : l'écran prend le résultat, sauf si l'on a déjà retapé quelque chose
        // (ce nouvel envoi repartira de l'ancienne base et sera fusionné à son tour : rien ne se perd).
        if (!more) { s.base = b.version; applyRemote(key, b.value); }
      } else {
        s.server = value; s.base = b.version;
        if (more) keepPending(key);
      }
      writeCache(key);
      if (s.pending != null) schedule(key, 0); else setStatus('ok');
      if (b.refused) flash('Seul un administrateur peut supprimer : ' + (b.refused > 1 ? b.refused + ' éléments ont été remis.' : 'l’élément a été remis.'));
    }).catch(function (e) {
      s.pushing = false;
      if (e.status === 401) return;
      s.retry = Math.min(30000, (s.retry || 1000) * 2);
      setStatus(!e.status || navigator.onLine === false ? 'offline' : 'error', e.message);
      schedule(key, s.retry);
    });
  }
  function poll() {
    if (expired || document.hidden) return;
    Object.keys(S).forEach(function (key) {
      var s = st(key);
      if (s.pending != null || s.pushing || !s.loaded) return;
      api('GET', '/api/data/' + encodeURIComponent(key) + '?since=' + s.version).then(function (b) {
        if (b.changed) flush();
        if (!b.changed || s.pending != null || s.pushing) return;
        s.version = b.version; s.base = b.version; s.at = new Date().toISOString();
        if (b.value != null && !sameData(b.value, s.server)) {
          s.server = b.value; applyRemote(key, b.value);
          if (b.updatedBy && (!USER || b.updatedBy !== USER.name)) flash('Données mises à jour par ' + b.updatedBy);
        }
        writeCache(key);
        if (status === 'offline' || status === 'error') setStatus('ok');
      }).catch(function (e) { if (e.status !== 401 && !e.status) setStatus('offline'); });
    });
  }

  if (CONF) {
    window.storage = {
      get: function (key) {
        var s = st(key);
        var saved = readPending()[key];
        return api('GET', '/api/data/' + encodeURIComponent(key)).then(function (b) {
          s.loaded = true; s.version = b.version; s.base = b.version; s.server = b.value; s.at = new Date().toISOString();
          writeCache(key);
          if (saved && typeof saved.value === 'string' && !sameData(saved.value, b.value)) {
            // Modifications restées en attente (onglet fermé hors connexion) : renvoyées, le serveur fusionne.
            resume(s, saved); setStatus('pending'); schedule(key, 400);
            return { key: key, value: saved.value };
          }
          if (saved) writePending(key, null);
          return b.value == null ? null : { key: key, value: b.value };
        }).catch(function (e) {
          var c = readCache(key);
          if (e.status === 401 || !c) { setStatus('offline'); throw e; }
          // Hors connexion au démarrage : dernière copie connue (+ ce qui attendait d'être envoyé).
          s.loaded = true; s.version = c.version; s.base = c.version; s.server = c.value;
          if (saved && typeof saved.value === 'string') { resume(s, saved); schedule(key, 3000); }
          setStatus('offline');
          var v = saved && typeof saved.value === 'string' ? saved.value : c.value;
          return v == null ? null : { key: key, value: v };
        });
      },
      set: function (key, value) {
        var s = st(key);
        value = String(value);
        if (s.pending == null && sameData(value, s.server)) return Promise.resolve({ key: key, value: value });
        s.pending = value;
        keepPending(key);
        if (!s.pushing) schedule(key, 0);
        if (status === 'ok') setStatus('pending');
        return Promise.resolve({ key: key, value: value });
      },
    };
    setInterval(poll, POLL_MS);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) poll(); });
    window.addEventListener('online', function () { Object.keys(S).forEach(function (k) { if (st(k).pending != null) schedule(k, 0); }); poll(); });
    window.addEventListener('beforeunload', function (e) {
      var waiting = Object.keys(S).some(function (k) { return st(k).pending != null; });
      if (waiting) { e.preventDefault(); e.returnValue = ''; }
    });
  }

  // ---------------------------------------------------------------- état de la synchronisation
  var status = 'ok', statusMsg = '', pill = null, pillT = 0;
  var CSS = [
    '#bs-sync{position:fixed;left:16px;bottom:16px;z-index:300;display:flex;align-items:center;gap:8px;max-width:min(440px,calc(100vw - 32px));padding:9px 14px;border-radius:999px;font-size:13px;font-weight:600;color:var(--text,#eaf1fb);background:rgb(var(--surface-rgb,15 27 46)/.94);border:1px solid var(--border-2,rgb(148 163 184/.25));box-shadow:0 12px 30px -12px rgb(0 0 0/.55);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);transition:opacity .3s,transform .3s;opacity:0;transform:translateY(8px);pointer-events:none}',
    '#bs-sync.on{opacity:1;transform:none}',
    '#bs-sync i{width:8px;height:8px;border-radius:50%;flex:none;background:var(--c,#60a5fa)}',
    '#bs-sync.pending i{animation:bsSyncP 1s ease-in-out infinite}',
    '@keyframes bsSyncP{50%{opacity:.3}}',
    '@media (max-width:760px){#bs-sync{bottom:84px}}',
    // Réglages › Équipe & compte
    '.bse-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}',
    '.bse-me{display:flex;align-items:center;gap:14px;flex-wrap:wrap}',
    '.bse-av{width:46px;height:46px;border-radius:14px;display:grid;place-items:center;font-weight:800;font-size:17px;color:#fff;background:linear-gradient(135deg,rgb(var(--accent-rgb)),color-mix(in srgb,rgb(var(--accent-rgb)) 60%,#000))}',
    '.bse-me b{display:block;font-size:15.5px}',
    '.bse-me span{color:var(--text-3);font-size:13px}',
    '.bse-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:14px}',
    '.bse-msg{margin-top:10px;font-size:13px;color:var(--text-2)}',
    '.bse-msg.err{color:var(--bad,#f87171)}',
    '.bse-msg.ok{color:var(--good,#34d399)}',
    '.bse-table td,.bse-table th{vertical-align:middle}',
    '.bse-table .select{min-width:130px}',
    // Équipe : chaque membre tient sur deux lignes, avec ses libellés, sans défilement de côté.
    '.bse-eq,.bse-eq tbody{display:block}.bse-eq thead{display:none}',
    '.bse-eq tbody>tr{display:grid;grid-template-columns:minmax(150px,1.15fr) repeat(3,minmax(0,1fr));gap:10px 14px;padding:16px;border-top:1px solid var(--border)}.bse-eq tbody>tr:first-child{border-top:0}',
    '.bse-eq tbody>tr>td{display:flex;flex-direction:column;align-items:flex-start;gap:5px;padding:0;border:0;min-width:0;white-space:normal}',
    '.bse-eq tbody>tr>td:first-child{grid-row:span 2;justify-content:center;gap:2px;overflow-wrap:anywhere}',
    '.bse-l{font-size:12px;font-weight:600;color:var(--text-2)}',
    '.bse-eq td .select{min-width:0;width:100%}.bse-eq td>[data-acces]{margin-left:-10px}',
    '.bse-eq td.bse-eq-act{flex-direction:row;align-items:flex-end;justify-content:flex-end;gap:2px}.bse-eq-act .btn{white-space:nowrap}',
    '.bse-eq tbody>tr.bse-acces-row{display:block;padding:0 16px 16px;border-top:0;background:var(--surface-2,rgba(127,127,127,.06))}.bse-eq tbody>tr.bse-acces-row>td{display:block;background:none}',
    '@media (max-width:760px){.bse-eq tbody>tr{grid-template-columns:1fr 1fr;padding:14px 12px}.bse-eq tbody>tr>td:first-child,.bse-eq td.bse-eq-act{grid-row:auto;grid-column:1/-1;justify-content:flex-start}.bse-eq td.bse-eq-act:empty{display:none}}',
    '.bse-acces-row>td{background:var(--surface-2,rgba(127,127,127,.06))}',
    '.bse-acces-p{display:flex;flex-direction:column;gap:10px;padding:6px 2px;position:sticky;left:0;white-space:normal}',
    '.bse-acces-modes{display:flex;flex-wrap:wrap;gap:8px 20px}',
    '.bse-acces-modes label,.bse-acces label{display:flex;align-items:center;gap:8px;cursor:pointer}',
    '.bse-acces{display:grid;grid-template-columns:repeat(auto-fill,minmax(175px,1fr));gap:12px 18px}',
    '.bse-acces-g{display:flex;flex-direction:column;gap:6px}',
    '.bse-acces-g>b{font-size:12px;text-transform:uppercase;letter-spacing:.04em;opacity:.7}',
    '.bse-acces.off{opacity:.5}',
    '.bse-acces small{font-size:10.5px;opacity:.6;margin-left:2px}',
    '.bse-acces-w{color:var(--danger,#dc2626);font-size:13px}',
    '.bse-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:var(--c)}',
    '.bse-code{font-family:ui-monospace,Menlo,monospace;font-size:12.5px;padding:2px 6px;border-radius:6px;background:rgb(var(--text-rgb)/.07)}',
    '.bse-sep{height:1px;background:var(--border);margin:16px 0}',
    '.bse-sons{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px}',
    '.bse-son{display:flex;align-items:center;gap:8px;padding:6px 6px 6px 12px;border-radius:12px;border:1px solid var(--border);transition:border-color .15s,background .15s}',
    '.bse-son.on{border-color:rgb(var(--accent-rgb)/.7);background:rgb(var(--accent-rgb)/.08)}',
    '.bse-son label{flex:1;display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13.5px;font-weight:600;min-height:32px}',
    '.bse-son input{accent-color:rgb(var(--accent-rgb))}',
    '.bse-vol{display:flex;gap:6px}.bse-vol .btn-primary{background:var(--vs-ba,var(--accent))!important;box-shadow:none!important}',
    '.bse-perso{margin-top:18px;padding-top:16px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:8px}',
    '.bse-perso-h{display:flex;flex-direction:column;gap:2px;margin-bottom:4px}',
    '.bse-perso-h small,.bse-perso-t small{color:var(--text-3,#8a8f98);font-size:12.5px}',
    '.bse-perso-l{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 8px 8px 12px;border-radius:12px;border:1px solid var(--border)}',
    '.bse-perso-t{flex:1;min-width:150px;display:flex;flex-direction:column;gap:1px;font-size:13.5px}',
    '.bse-perso-t small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:260px}',
    '.bse-mp3{cursor:pointer}',
    // Photo de profil : dans Mon compte et en haut à droite.
    '.bse-av.ph,.bs-moi .ph,.bs-moi-tete .ph{background:var(--ph) center/cover no-repeat;color:transparent}',
    '.bse-me .bse-av{width:64px;height:64px;border-radius:50%;font-size:22px;color:#fff}.bse-me .bse-av.ph{color:transparent}',
    '.bse-photo{display:flex;gap:6px;flex-wrap:wrap;margin-left:auto}',
    '.bs-moi{flex:none;display:inline-flex;align-items:center;gap:12px;padding:4px 10px 4px 4px;margin-left:6px;border-radius:16px;border:1px solid transparent;background:none;color:var(--text);font:inherit;font-size:13px;font-weight:600;cursor:pointer;transition:background .15s,border-color .15s;text-align:left}',
    '.bs-moi .nm{display:flex;flex-direction:column;gap:1px;min-width:0;max-width:220px;line-height:1.2}',
    '.bs-moi .nm b{font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.bs-moi .nm small{font-size:12.5px;font-weight:500;color:var(--text-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.bs-moi:hover{background:rgb(var(--text-rgb,148 163 184)/.09);border-color:var(--border-2,var(--border))}',
    '.bs-moi .ph,.bs-moi .ini{width:42px;height:42px;border-radius:12px;display:grid;place-items:center;font-size:12px;font-weight:800;color:#fff;background-color:rgb(var(--accent-rgb));flex:none}',
    '.bs-moi .ph{background-color:transparent}',
    '@media (max-width:760px){.bs-moi{padding:2px;border:0;background:none}.bs-moi .nm{display:none}}',
    '.bs-moi .chev{opacity:.55;transition:transform .2s}',
    '.bs-moi[aria-expanded=true]{border-color:rgb(var(--accent-rgb)/.6);background:rgb(var(--accent-rgb)/.1)}',
    '.bs-moi[aria-expanded=true] .chev{transform:rotate(180deg)}',
    // Menu du compte (clic sur la pastille en haut à droite).
    '.bs-moi-menu{position:fixed;z-index:140;width:268px;padding:6px;border-radius:16px;border:1px solid var(--border-2,var(--border));background:color-mix(in srgb,var(--surface) 82%,transparent);-webkit-backdrop-filter:blur(22px) saturate(1.6);backdrop-filter:blur(22px) saturate(1.6);box-shadow:0 24px 60px -12px rgb(0 0 0/.55),0 0 0 1px rgb(255 255 255/.04) inset;transform-origin:top right;animation:bsMoiIn .18s cubic-bezier(.2,.9,.3,1.2)}',
    '@keyframes bsMoiIn{from{opacity:0;transform:translateY(-6px) scale(.96)}to{opacity:1;transform:none}}',
    '.bs-moi-menu.out{animation:bsMoiOut .14s ease-in forwards}',
    '@keyframes bsMoiOut{to{opacity:0;transform:translateY(-4px) scale(.97)}}',
    '.bs-moi-tete{display:flex;align-items:center;gap:12px;padding:12px 10px 12px}',
    '.bs-moi-tete .ph,.bs-moi-tete .ini{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;font-size:15px;font-weight:800;color:#fff;background-color:rgb(var(--accent-rgb));flex:none;box-shadow:0 0 0 2px var(--surface),0 0 0 3.5px rgb(var(--accent-rgb)/.55)}',

    '.bs-moi-tete div{min-width:0;display:flex;flex-direction:column;gap:1px}',
    '.bs-moi-tete b{font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.bs-moi-tete small{font-size:12px;color:var(--text-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.bs-moi-tete em{font-style:normal;font-size:11.5px;font-weight:700;color:var(--accent-text,rgb(var(--accent-rgb)))}',
    '.bs-moi-sep{height:1px;margin:4px 6px;background:var(--border)}',
    '.bs-moi-menu button{display:flex;align-items:center;gap:11px;width:100%;padding:9px 10px;border:0;border-radius:10px;background:none;color:var(--text);font:inherit;font-size:13.5px;font-weight:600;text-align:left;cursor:pointer}',
    '.bs-moi-menu button svg{flex:none;opacity:.75}',
    '.bs-moi-menu button:hover,.bs-moi-menu button:focus-visible{background:rgb(var(--text-rgb,148 163 184)/.09);outline:none}',
    '.bs-moi-menu button.sortie{color:var(--bad)}',
    '.bs-moi-menu button.sortie svg{opacity:1}',
    '.bs-moi-menu button.sortie:hover,.bs-moi-menu button.sortie:focus-visible{background:rgb(244 63 94/.12)}',
  ].join('\n');
  function ensureCss() {
    if (document.getElementById('bs-serveur-css')) return;
    var s = document.createElement('style'); s.id = 'bs-serveur-css'; s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }
  var STATUS = {
    ok: ['Synchronisé', '#34d399'],
    pending: ['Enregistrement…', '#60a5fa'],
    offline: ['Hors connexion : vos modifications partiront dès le retour du réseau', '#f59e0b'],
    error: ['Échec de l’enregistrement, nouvel essai en cours', '#f87171'],
    expired: ['Session expirée : reconnexion…', '#f87171'],
  };
  function setStatus(s, msg) {
    status = s; statusMsg = msg || '';
    if (!document.body) return;
    ensureCss();
    if (!pill) { pill = document.createElement('div'); pill.id = 'bs-sync'; pill.setAttribute('role', 'status'); document.body.appendChild(pill); }
    var d = STATUS[s] || STATUS.ok;
    pill.className = s;
    pill.style.setProperty('--c', d[1]);
    pill.innerHTML = '<i></i><span>' + esc(d[0]) + '</span>';
    clearTimeout(pillT);
    // « Enregistrement… » ne s'affiche que s'il dure ; « Synchronisé » disparaît vite.
    if (s === 'pending') pillT = setTimeout(function () { pill.classList.add('on'); }, 1500);
    else if (s === 'ok') { if (pill.classList.contains('on')) pillT = setTimeout(function () { pill.classList.remove('on'); }, 1200); }
    else pill.classList.add('on');
    emit();
  }
  function flash(text) {
    if (!document.body) return;
    ensureCss();
    if (!pill) { pill = document.createElement('div'); pill.id = 'bs-sync'; pill.setAttribute('role', 'status'); document.body.appendChild(pill); }
    pill.className = 'ok on'; pill.style.setProperty('--c', '#60a5fa');
    pill.innerHTML = '<i></i><span>' + esc(text) + '</span>';
    clearTimeout(pillT); pillT = setTimeout(function () { pill.classList.remove('on'); }, 3500);
  }

  // ---------------------------------------------------------------- Réglages › Équipe & compte
  // Icône d'une carte : celle de la bibliothèque (en verre quand ce style est actif), sinon le tracé d'ici.
  function icone(n) { return window.bsIcones ? window.bsIcones.icon(n, 16) : ICON[n]; }
  function card(title, sub, body, icon) {
    return '<section class="card"><header class="card-head"><div class="card-title-wrap"><span class="card-icon">' + icone(icon || 'users') + '</span><div><h3 class="card-title">' + title + '</h3>' +
      (sub ? '<p class="card-sub">' + sub + '</p>' : '') + '</div></div></header>' + body + '</section>';
  }
  var ICON = {
    users: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    user: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    cloud: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>',
    history: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/></svg>',
    bell: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
    server: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><path d="M6 6h.01M6 18h.01"/></svg>',
  };
  function initials(n) { return String(n || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('') || '?'; }
  function genPassword() {
    var abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', a = new Uint32Array(12), out = '';
    crypto.getRandomValues(a);
    for (var i = 0; i < a.length; i++) out += abc[a[i] % abc.length];
    return out;
  }
  // ---------------------------------------------------------------- photo de profil
  function photoUrl(id, v) { return '/api/photos/' + encodeURIComponent(id) + '?v=' + encodeURIComponent(v); }
  function pastille(u, cls) {
    return u.photo ? '<span class="' + cls + ' ph" style="--ph:url(&quot;' + esc(photoUrl(u.id, u.photo)) + '&quot;)" role="img" aria-label="' + esc(u.name) + '"></span>'
      : '<span class="' + cls + ' ini">' + esc(initials(u.name)) + '</span>';
  }
  // Recadrée au carré et réduite à 320 px dans le navigateur : le serveur ne garde qu'une petite image.
  function reduire(file) {
    return new Promise(function (ok, ko) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var s = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas');
        c.width = c.height = 320;
        c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 320, 320);
        URL.revokeObjectURL(url);
        ok(c.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = function () { URL.revokeObjectURL(url); ko(new Error('Cette image ne peut pas être lue : essayez une photo JPEG ou PNG.')); };
      img.src = url;
    });
  }
  function choisirPhoto(done) {
    var input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/*';
    input.onchange = function () {
      var f = input.files && input.files[0]; if (!f) return;
      reduire(f).then(function (data) { return api('PUT', '/api/photos/moi', { image: data }); })
        .then(function (b) { majPhoto(b.photo); done(); }).catch(done);
    };
    input.click();
  }
  function ouvrirEquipe() {
    location.hash = '#/settings';
    var n = 0, t = setInterval(function () {
      var tab = [].slice.call(document.querySelectorAll('button,a,[role=tab]')).filter(function (x) { return /^(Équipe & compte|Team & account)$/.test(x.textContent.trim()); })[0];
      if (tab || ++n > 20) { clearInterval(t); if (tab) tab.click(); }
    }, 50);
  }
  function majPhoto(v) {
    if (!USER) return;
    USER.photo = v;
    var b = document.querySelector('.bs-moi'); if (b) b.remove();
    placerMoi();
    window.dispatchEvent(new CustomEvent('bs:profil', { detail: { userId: USER.id, photo: v } }));
  }
  // Pastille du compte en haut à droite (maquette d'albino) : photo carrée arrondie, nom et poste (« Admin » par défaut) ; ouvre le menu du compte.
  function sousTitreMoi() {
    return USER.poste || (USER.role === 'admin' ? 'Admin' : 'Membre');
  }
  var moiAbonne = false;
  function placerMoi() {
    var bar = document.querySelector('.topbar');
    if (!USER || !bar || bar.querySelector('.bs-moi')) return;
    ensureCss();
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'bs-moi'; b.title = 'Mon compte';
    b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false');
    b.innerHTML = pastille(USER, '') + '<span class="nm"><b>' + esc(USER.name) + '</b><small>' + esc(sousTitreMoi()) + '</small></span>' +
      '<svg class="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    b.onclick = function () { if (document.querySelector('.bs-moi-menu')) fermerMenuMoi(); else ouvrirMenuMoi(b); };
    bar.appendChild(b);
    // L'entreprise arrive avec les données du CRM : le sous-titre suit.
    if (!moiAbonne && window.__bsStore && window.__bsStore.subscribe) {
      moiAbonne = true;
      window.__bsStore.subscribe(function () { var x = document.querySelector('.bs-moi .nm small'); if (x && USER) { var t = sousTitreMoi(); if (x.textContent !== t) x.textContent = t; } });
    }
  }
  // Menu du compte : Mon compte, organigramme, déconnexion.
  var MOI_IC = {
    compte: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    organi: '<rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="17" width="6" height="5" rx="1"/><rect x="16" y="17" width="6" height="5" rx="1"/><path d="M12 7v5M5 17v-3a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/>',
    reglages: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    langue: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    sortie: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  };
  function moiIc(n) { return '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + MOI_IC[n] + '</svg>'; }
  function deconnexion() {
    var fin = function () { location.href = '/connexion'; };
    api('POST', '/api/auth/logout').then(fin, fin);
  }
  function fermerMenuMoi(focus) {
    var m = document.querySelector('.bs-moi-menu'), b = document.querySelector('.bs-moi');
    if (b) b.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', menuDehors, true);
    document.removeEventListener('keydown', menuClavier, true);
    window.removeEventListener('resize', fermerMenuMoi);
    if (!m) return;
    m.classList.add('out'); setTimeout(function () { m.remove(); }, 140);
    if (focus && b) b.focus();
  }
  function menuDehors(e) { if (!e.target.closest('.bs-moi-menu,.bs-moi')) fermerMenuMoi(); }
  function menuClavier(e) {
    var m = document.querySelector('.bs-moi-menu');
    if (!m) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fermerMenuMoi(true); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    var items = [].slice.call(m.querySelectorAll('button')), i = items.indexOf(document.activeElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
  }
  function ouvrirMenuMoi(b) {
    ensureCss();
    var r = b.getBoundingClientRect(), m = document.createElement('div');
    m.className = 'bs-moi-menu'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', 'Mon compte');
    m.style.top = Math.round(r.bottom + 8) + 'px';
    m.style.right = Math.max(8, Math.round(window.innerWidth - r.right)) + 'px';
    m.innerHTML = '<div class="bs-moi-tete">' + pastille(USER, '') + '<div><b>' + esc(USER.name) + '</b>' +
      (USER.email ? '<small>' + esc(USER.email) + '</small>' : '') +
      '<em>' + esc(USER.poste || (USER.role === 'admin' ? 'Administrateur' : 'Membre')) + '</em></div></div>' +
      '<div class="bs-moi-sep"></div>' +
      '<button type="button" role="menuitem" data-moi="compte">' + moiIc('compte') + 'Mon compte</button>' +
      (!window.bsAcces || window.bsAcces.peut('messages') ? '<button type="button" role="menuitem" data-moi="organi">' + moiIc('organi') + 'Organigramme</button>' : '') +
      '<button type="button" role="menuitem" data-moi="reglages">' + moiIc('reglages') + 'Réglages</button>' +
      (window.bsLangue ? '<button type="button" role="menuitem" data-moi="langue" translate="no" lang="' + (window.bsLangue.langue === 'en' ? 'fr' : 'en') + '">' + moiIc('langue') +
        (window.bsLangue.langue === 'en' ? 'Passer en français' : 'Switch to English') + '</button>' : '') +
      '<div class="bs-moi-sep"></div>' +
      '<button type="button" role="menuitem" class="sortie" data-moi="sortie">' + moiIc('sortie') + 'Se déconnecter</button>';
    m.addEventListener('click', function (e) {
      var x = e.target.closest('[data-moi]'); if (!x) return;
      var a = x.getAttribute('data-moi');
      fermerMenuMoi();
      if (a === 'compte') ouvrirEquipe();
      else if (a === 'organi') { if (window.bsMessages) window.bsMessages.organigramme(); else ouvrirEquipe(); }
      else if (a === 'reglages') location.hash = '#/settings';
      else if (a === 'sortie') deconnexion();
      else if (a === 'langue') window.bsLangue.choisir(window.bsLangue.langue === 'en' ? 'fr' : 'en');
    });
    document.body.appendChild(m);
    b.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', menuDehors, true);
    document.addEventListener('keydown', menuClavier, true);
    window.addEventListener('resize', fermerMenuMoi);
    m.querySelector('button').focus({ preventScroll: true });
  }
  // Membres non administrateurs : les boutons de suppression ne font rien (le serveur remet de toute façon
  // ce qu'un membre retire).
  var EFFACER = /^(supprimer|tout effacer|delete|clear everything)/i;
  if (USER && USER.role !== 'admin') {
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button,a,[role=menuitem],[role=button]');
      if (!b) return;
      var label = (b.getAttribute('aria-label') || b.getAttribute('title') || b.textContent || '').trim();
      if (!EFFACER.test(label) && !((label === 'Effacer' || label === 'Clear') && !b.classList.contains('search-clear'))) return;
      e.preventDefault(); e.stopImmediatePropagation();
      flash('Suppression réservée aux administrateurs de l’équipe.');
    }, true);
  }
  if (USER) {
    var moiT = 0;
    new MutationObserver(function () { if (!moiT) moiT = requestAnimationFrame(function () { moiT = 0; placerMoi(); }); })
      .observe(document.documentElement, { childList: true, subtree: true });
  }
  function roleBadge(r) { return r === 'admin' ? '<span class="badge tone-accent">Administrateur</span>' : '<span class="badge tone-slate">Membre</span>'; }

  function monterReglages(el) {
    if (!el || el.getAttribute('data-bse')) return;
    el.setAttribute('data-bse', '1');
    ensureCss();
    if (!CONF) {
      el.innerHTML = card('Version autonome', 'Vos données sont enregistrées dans ce navigateur, sur cet appareil.',
        '<p class="sr-hint">La <b>version équipe</b> fonctionne avec le serveur Blackstart (Node.js) : chaque membre a son compte, ' +
        'les prospects, devis, factures, tâches et ambiances sont partagés et synchronisés en direct, avec un historique des sauvegardes. ' +
        'Installation : voir le fichier README du projet (dossier <span class="bse-code">server/</span>, commande <span class="bse-code">npm start</span> ou Docker).</p>' +
        '<p class="sr-hint" style="margin-top:10px">Pour y passer avec vos données : Réglages › Données › Exporter, puis importez le fichier une fois connecté à la version équipe.</p>', 'server');
      return;
    }
    var isAdmin = USER && USER.role === 'admin';
    var ui = { users: null, history: null, msg: {}, newPass: '', clear: {}, postes: [] };
    function setMsg(zone, text, kind) { ui.msg[zone] = { text: text, kind: kind || '' }; render(); }
    function msg(zone) { var m = ui.msg[zone]; return m && m.text ? '<div class="bse-msg ' + m.kind + '">' + (m.kind === 'attente' ? BlackStartLoader.mini(m.text) : esc(m.text)) + '</div>' : ''; }
    function loadUsers() {
      api('GET', '/api/chat').then(function (b) { ui.postes = b.postes || []; var me = (b.users || []).filter(function (u) { return u.id === USER.id; })[0]; if (me) USER.poste = me.poste; render(); }).catch(function () {});
      if (!isAdmin) return;
      api('GET', '/api/users').then(function (b) { ui.users = b.users; render(); }).catch(function (e) { setMsg('team', e.message, 'err'); });
    }
    function patchUser(id, body, ok) {
      api('PATCH', '/api/users/' + encodeURIComponent(id), body).then(function () { setMsg('team', ok, 'ok'); loadUsers(); })
        .catch(function (er) { setMsg('team', er.message, 'err'); loadUsers(); });
    }
    function loadHistory() { if (!isAdmin) return; api('GET', '/api/data/' + DATA_KEY + '/history').then(function (b) { ui.history = b.history; render(); }).catch(function (e) { setMsg('hist', e.message, 'err'); }); }

    var A = window.bsAcces;
    function accesLabel(u) {
      if (u.role === 'admin') return '<span class="badge tone-sky">Tout (admin)</span>';
      var n = Array.isArray(u.acces) ? u.acces.length : -1;
      return '<button type="button" class="btn btn-ghost btn-sm" data-acces="' + esc(u.id) + '">' + (n < 0 ? 'Tout le CRM' : n + ' rubrique' + (n > 1 ? 's' : '') + ' sur ' + A.cles.length) + ' ▾</button>';
    }
    function panneauAcces(u) {
      var b = ui.accesBrouillon, tout = b.mode === 'tout';
      return '<tr class="bse-acces-row"><td colspan="7"><div class="bse-acces-p"><b>Accès de ' + esc(u.name) + '</b>' +
        '<div class="bse-acces-modes"><label><input type="radio" name="bse-acces-mode" value="tout"' + (tout ? ' checked' : '') + '> Tout le CRM (y compris les prochaines rubriques)</label>' +
        '<label><input type="radio" name="bse-acces-mode" value="choix"' + (tout ? '' : ' checked') + '> Seulement les rubriques cochées</label></div>' +
        '<div class="bse-acces' + (tout ? ' off' : '') + '">' + A.rubriques.map(function (g) {
          return '<div class="bse-acces-g"><b>' + esc(g.groupe) + '</b>' + g.items.map(function (r) {
            return '<label><input type="checkbox" data-acces-cle="' + esc(r.id) + '"' + (tout || b.liste.indexOf(r.id) >= 0 ? ' checked' : '') + (tout ? ' disabled' : '') + '> ' + esc(r.label) + '</label>';
          }).join('') + '</div>';
        }).join('') + '<div class="bse-acces-g"><b>Toujours ouvert</b><label><input type="checkbox" checked disabled> Mon compte, mot de passe, apparence, notifications, sons</label></div></div>' +
        (!tout && !b.liste.length ? '<div class="bse-acces-w">Ce membre ne verra que Réglages.</div>' : '') +
        '<div class="bse-actions">' + (tout ? '' : '<button type="button" class="btn btn-ghost btn-sm" data-acces-tout>Tout cocher</button><button type="button" class="btn btn-ghost btn-sm" data-acces-rien>Tout décocher</button>') +
        '<span style="flex:1"></span><button type="button" class="btn btn-ghost btn-sm" data-acces-annuler>Annuler</button>' +
        '<button type="button" class="btn btn-primary btn-sm" data-acces-save="' + esc(u.id) + '">Enregistrer l’accès</button></div>' +
        '<p class="sr-hint" style="margin:0">Les rubriques décochées disparaissent de son menu, de la recherche et des raccourcis, sur ordinateur et téléphone, tout de suite. ' +
        'Messages, groupes, visio, formations et générateur de leads sont aussi refusés par le serveur. Les fiches (prospects, devis, factures, tâches) restent un seul dossier partagé : ' +
        'ne mettez pas dans le CRM une information qu’un membre ne doit jamais voir.</p></div></td></tr>';
    }

    function render() {
      if (!el.isConnected) return;
      var s = st(DATA_KEY), d = STATUS[status] || STATUS.ok;
      var me = card('Mon compte', 'Connecté à la version équipe' + (CONF.version ? ' (v' + esc(CONF.version) + ')' : '') + '.',
        '<div class="bse-me">' + pastille(USER, 'bse-av') + '<div><b>' + esc(USER.name) + '</b><span>' + (USER.poste ? esc(USER.poste) + ' · ' : '') + esc(USER.email) + '</span></div>' + roleBadge(USER.role) +
        '<div class="bse-photo"><button type="button" class="btn btn-secondary btn-sm" data-act="photo">' + (USER.photo ? 'Changer la photo' : 'Ajouter une photo') + '</button>' +
        (USER.photo ? '<button type="button" class="btn btn-ghost btn-sm" data-act="sans-photo">Retirer</button>' : '') + '</div></div>' + msg('photo') +
        '<div class="bse-sep"></div>' +
        '<form data-form="pass"><div class="bse-grid">' +
        '<label class="field"><span class="field-label">Mot de passe actuel</span><input class="input" type="password" name="current" autocomplete="current-password" required></label>' +
        '<label class="field"><span class="field-label">Nouveau mot de passe</span><input class="input" type="password" name="next" autocomplete="new-password" minlength="8" required></label>' +
        '</div><div class="bse-actions"><button type="submit" class="btn btn-secondary btn-md">Changer le mot de passe</button>' +
        '<span style="flex:1"></span><button type="button" class="btn btn-ghost btn-md" data-act="logout">Se déconnecter</button></div>' + msg('pass') + '</form>', 'user');
      var sync = card('Synchronisation', 'Les données du CRM sont enregistrées sur le serveur et partagées avec l’équipe.',
        '<div class="setting-row"><div class="sr-text"><div class="sr-label"><span class="bse-dot" style="--c:' + d[1] + '"></span>' + esc(d[0]) + '</div>' +
        '<div class="sr-hint">Version ' + s.version + (s.at ? ' · vérifiée le ' + esc(fmtDate(s.at)) : '') + (statusMsg && status !== 'ok' ? ' · ' + esc(statusMsg) : '') + '</div></div>' +
        '<button type="button" class="btn btn-secondary btn-md" data-act="sync">Synchroniser maintenant</button></div>', 'cloud');
      var team = '';
      if (isAdmin) {
        var rows = (ui.users || []).map(function (u) {
          var self = u.id === USER.id;
          var postes = ui.postes.slice(); if (u.poste && postes.indexOf(u.poste) < 0) postes.push(u.poste);
          return '<tr><td><b>' + esc(u.name) + '</b>' + (self ? ' <span class="badge tone-sky">vous</span>' : '') + '<div class="sr-hint">' + esc(u.email) + '</div></td>' +
            '<td><span class=\"bse-l\">Poste</span><select class="input select" data-poste="' + esc(u.id) + '"><option value="">— À définir</option>' + postes.map(function (p) { return '<option' + (p === u.poste ? ' selected' : '') + '>' + esc(p) + '</option>'; }).join('') + '</select></td>' +
            '<td><span class=\"bse-l\">Responsable</span><select class="input select" data-chef="' + esc(u.id) + '"><option value="">— Personne</option>' + (ui.users || []).filter(function (x) { return x.id !== u.id; }).map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === u.managerId ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></td>' +
            '<td><span class=\"bse-l\">Rôle</span><select class="input select" data-role="' + esc(u.id) + '"' + (self ? ' disabled' : '') + '><option value="membre"' + (u.role === 'membre' ? ' selected' : '') + '>Membre</option><option value="admin"' + (u.role === 'admin' ? ' selected' : '') + '>Administrateur</option></select></td>' +
            '<td><span class=\"bse-l\">Accès</span>' + (A ? accesLabel(u) : '') + '</td>' +
            '<td><span class=\"bse-l\">Dernière connexion</span>' + esc(fmtDate(u.lastLogin)) + '</td>' +
            '<td class="bse-eq-act">' + (self ? '' : '<button type="button" class="btn btn-ghost btn-sm" data-reset="' + esc(u.id) + '">Nouveau mot de passe</button> <button type="button" class="btn btn-ghost btn-sm" data-del="' + esc(u.id) + '">Retirer</button>') + '</td></tr>' +
            (A && ui.accesOuvert === u.id && u.role !== 'admin' ? panneauAcces(u) : '');
        }).join('');
        team = card('Équipe', 'Les membres voient et modifient les données du CRM dans les rubriques que vous leur ouvrez (colonne Accès) ; les administrateurs ont accès à tout et gèrent aussi l’équipe, les ambiances, les icônes et les sauvegardes.',
          (ui.users ? '<div class="table-wrap"><table class="table bse-table bse-eq"><thead><tr><th>Membre</th><th>Poste</th><th>Responsable</th><th>Rôle</th><th>Accès</th><th>Dernière connexion</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' : BlackStartLoader.zone('Chargement de l’équipe…')) +
          msg('team') + '<div class="bse-actions"><button type="button" class="btn btn-secondary btn-sm" data-act="organigramme">Voir l’organigramme</button></div>' +
          '<div class="bse-sep"></div>' +
          '<form data-form="postes"><div class="sr-label" style="margin-bottom:6px">Postes de l’équipe</div><p class="sr-hint" style="margin:0 0 8px">Un poste par ligne, du plus haut au plus bas : cet ordre range aussi l’organigramme.</p>' +
          '<textarea class="input textarea" name="postes" rows="5" style="width:100%;resize:vertical">' + esc(ui.postes.join('\n')) + '</textarea>' +
          '<div class="bse-actions"><button type="submit" class="btn btn-secondary btn-md">Enregistrer les postes</button></div>' + msg('postes') + '</form>' +
          '<div class="bse-sep"></div>' +
          '<form data-form="add"><div class="sr-label" style="margin-bottom:10px">Ajouter un membre</div><div class="bse-grid">' +
          '<label class="field"><span class="field-label">Nom</span><input class="input" name="name" required maxlength="80" placeholder="Prénom Nom"></label>' +
          '<label class="field"><span class="field-label">E-mail</span><input class="input" type="email" name="email" required placeholder="nom@entreprise.fr"></label>' +
          '<label class="field"><span class="field-label">Mot de passe provisoire</span><input class="input" name="password" required minlength="8" value="' + esc(ui.newPass || (ui.newPass = genPassword())) + '"></label>' +
          '<label class="field"><span class="field-label">Rôle</span><select class="input select" name="role"><option value="membre">Membre</option><option value="admin">Administrateur</option></select></label>' +
          '</div><div class="bse-actions"><button type="submit" class="btn btn-primary btn-md">Ajouter à l’équipe</button><span class="sr-hint">Transmettez-lui l’adresse du CRM, son e-mail et ce mot de passe ; il pourra le changer ici.</span></div>' + msg('add') + '</form>', 'users');
        var hist = (ui.history || []).slice(0, 15).map(function (h, i) {
          return '<tr><td><b>v' + h.version + '</b>' + (i === 0 ? ' <span class="badge tone-emerald">actuelle</span>' : '') + '</td><td>' + esc(fmtDate(h.updatedAt)) + '</td><td>' + esc(h.updatedBy || '—') + '</td><td class="sr-hint">' + fmtSize(h.size) + '</td>' +
            '<td style="text-align:right">' + (i === 0 ? '' : '<button type="button" class="btn btn-ghost btn-sm" data-restore="' + h.version + '">Restaurer</button>') + '</td></tr>';
        }).join('');
        team += card('Sauvegardes', 'Chaque enregistrement est conservé (100 dernières versions). Restaurer remet le CRM de toute l’équipe dans l’état choisi ; la version actuelle reste dans l’historique.',
          (ui.history ? (hist ? '<div class="table-wrap"><table class="table bse-table"><thead><tr><th>Version</th><th>Date</th><th>Par</th><th>Taille</th><th></th></tr></thead><tbody>' + hist + '</tbody></table></div>' : '<p class="sr-hint">Aucune sauvegarde pour l’instant.</p>') : BlackStartLoader.zone('Chargement des sauvegardes…')) +
          '<div class="bse-actions"><button type="button" class="btn btn-ghost btn-sm" data-act="hist">Actualiser</button></div>' + msg('hist'), 'history');
      } else {
        team = card('Équipe', '', '<p class="sr-hint">Seul un administrateur ajoute ou retire des membres de l’équipe, leur attribue un poste et choisit les rubriques ouvertes à chacun.</p>' +
          (!A || A.peut('messages') ? '<div class="bse-actions"><button type="button" class="btn btn-secondary btn-sm" data-act="organigramme">Voir l’organigramme</button></div>' : ''), 'users');
      }
      // La liste peut arriver pendant qu'on tape : la saisie en cours et le curseur sont conservés.
      var keep = {}, act = document.activeElement, focusKey = '';
      Array.prototype.forEach.call(el.querySelectorAll('form[data-form] [name]'), function (i) {
        var k = i.form.getAttribute('data-form') + ':' + i.name;
        if (!ui.clear[i.form.getAttribute('data-form')] && i.value !== i.defaultValue) keep[k] = i.value;
        if (i === act) focusKey = k;
      });
      ui.clear = {};
      var son = '', SN = window.bsMessages && window.bsMessages.sonnerie;
      if (SN) {
        var perso = SN.perso ? '<div class="bse-perso"><div class="bse-perso-h"><b>Vos propres sons</b><small>Choisissez un MP3 sur votre ordinateur. Vos sons vous suivent sur tous vos appareils (3 Mo au plus).</small></div>' +
          SN.perso().map(function (x) {
            return '<div class="bse-perso-l"><div class="bse-perso-t"><b>' + esc(x.nom) + '</b><small>' + (x.fichier ? '🎵 ' + esc(x.fichier) : 'Son du CRM') + '</small></div>' +
              '<button type="button" class="btn btn-ghost btn-sm" data-perso-ecoute="' + x.id + '" aria-label="Écouter le son ' + esc(x.nom) + '">▶ Écouter</button>' +
              '<label class="btn btn-secondary btn-sm bse-mp3">' + (x.fichier ? 'Changer' : 'Choisir un MP3') + '<input type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg" data-perso-fichier="' + x.id + '" hidden></label>' +
              (x.fichier ? '<button type="button" class="btn btn-ghost btn-sm" data-perso-retirer="' + x.id + '">Retirer</button>' : '') + '</div>';
          }).join('') + msg('sons') + '</div>' : '';
        son = card('Sons du CRM', 'Les sons des visios et des messages. La sonnerie et le volume ci-dessous sont propres à cet appareil.',
          '<div class="bse-sons">' + SN.sons().map(function (x) {
            var on = x.id === SN.choix();
            return '<div class="bse-son' + (on ? ' on' : '') + '"><label><input type="radio" name="bse-son" value="' + esc(x.id) + '"' + (on ? ' checked' : '') + '><span>' + esc(x.nom) + '</span></label>' +
              (x.id === 'silence' ? '' : '<button type="button" class="btn btn-ghost btn-sm" data-ecoute="' + esc(x.id) + '" aria-label="Écouter ' + esc(x.nom) + '">▶ Écouter</button>') + '</div>';
          }).join('') + '</div>' +
          '<div class="setting-row" style="margin-top:12px"><div class="sr-text"><div class="sr-label">Volume</div></div><div class="bse-vol">' +
          [['faible', 'Faible'], ['normal', 'Normal'], ['fort', 'Fort']].map(function (v) { return '<button type="button" class="btn btn-sm ' + (SN.volume() === v[0] ? 'btn-primary' : 'btn-secondary') + '" data-vol="' + v[0] + '">' + v[1] + '</button>'; }).join('') +
          '</div></div>' + perso, 'bell');
      }
      el.innerHTML = me + son + sync + team;
      // Le panneau d'accès reste dans la partie visible du tableau (qui défile en largeur).
      var pa = el.querySelector('.bse-acces-p'), tw = pa && pa.closest('.table-wrap');
      if (pa && tw) pa.style.maxWidth = Math.max(260, tw.clientWidth - 28) + 'px';
      Array.prototype.forEach.call(el.querySelectorAll('form[data-form] [name]'), function (i) {
        var k = i.form.getAttribute('data-form') + ':' + i.name;
        if (k in keep) i.value = keep[k];
        if (k === focusKey) i.focus();
      });
    }

    el.addEventListener('submit', function (e) {
      var f = e.target.closest('[data-form]'); if (!f) return;
      e.preventDefault();
      var data = {}; new FormData(f).forEach(function (v, k) { data[k] = v; });
      var kind = f.getAttribute('data-form');
      if (kind === 'pass') {
        api('POST', '/api/auth/password', { current: data.current, next: data.next })
          .then(function () { ui.clear.pass = true; setMsg('pass', 'Mot de passe changé.', 'ok'); })
          .catch(function (er) { setMsg('pass', er.message, 'err'); });
      } else if (kind === 'postes') {
        api('PUT', '/api/chat/postes', { postes: String(data.postes || '').split('\n') }).then(function (b) { ui.postes = b.postes; ui.clear.postes = true; setMsg('postes', 'Postes enregistrés.', 'ok'); })
          .catch(function (er) { setMsg('postes', er.message, 'err'); });
      } else if (kind === 'add') {
        api('POST', '/api/users', data).then(function (b) {
          ui.newPass = ''; ui.clear.add = true;
          setMsg('add', b.user.name + ' peut se connecter avec ' + b.user.email + ' et le mot de passe « ' + data.password + ' ».', 'ok');
          loadUsers();
        }).catch(function (er) { setMsg('add', er.message, 'err'); });
      }
    });
    el.addEventListener('change', function (e) {
      if (e.target.name === 'bse-acces-mode' && ui.accesBrouillon) { ui.accesBrouillon.mode = e.target.value; render(); return; }
      var ak = e.target.getAttribute && e.target.getAttribute('data-acces-cle');
      if (ak && ui.accesBrouillon) {
        var l = ui.accesBrouillon.liste.filter(function (k) { return k !== ak; });
        if (e.target.checked) l.push(ak);
        ui.accesBrouillon.liste = A.cles.filter(function (k) { return l.indexOf(k) >= 0; });
        render(); return;
      }
      var pid = e.target.getAttribute && e.target.getAttribute('data-poste');
      if (pid) { patchUser(pid, { poste: e.target.value }, 'Poste mis à jour.'); return; }
      var cid = e.target.getAttribute && e.target.getAttribute('data-chef');
      if (cid) { patchUser(cid, { managerId: e.target.value || null }, 'Responsable mis à jour.'); return; }
      if (e.target.name === 'bse-son') { var SN = window.bsMessages.sonnerie; SN.choisir(e.target.value); SN.ecouter(e.target.value); render(); return; }
      var pf = e.target.getAttribute && e.target.getAttribute('data-perso-fichier');
      if (pf) {
        var fichier = e.target.files && e.target.files[0], SNp = window.bsMessages.sonnerie;
        if (!fichier) return;
        setMsg('sons', 'Envoi de « ' + fichier.name + ' »…', 'attente');
        SNp.televerser(pf, fichier).then(function () { setMsg('sons', 'Son enregistré : « ' + fichier.name + ' ».', 'ok'); SNp.ecouterPerso(pf); })
          .catch(function (er) { setMsg('sons', er.message, 'err'); });
        return;
      }
      var id = e.target.getAttribute && e.target.getAttribute('data-role'); if (!id) return;
      api('PATCH', '/api/users/' + encodeURIComponent(id), { role: e.target.value })
        .then(function () { setMsg('team', 'Rôle mis à jour.', 'ok'); loadUsers(); })
        .catch(function (er) { setMsg('team', er.message, 'err'); loadUsers(); });
    });
    el.addEventListener('click', function (e) {
      var ab = e.target.closest('[data-acces],[data-acces-tout],[data-acces-rien],[data-acces-annuler],[data-acces-save]');
      if (ab && A) {
        if (ab.hasAttribute('data-acces')) {
          var aid = ab.getAttribute('data-acces'), au = (ui.users || []).filter(function (x) { return x.id === aid; })[0];
          ui.accesOuvert = ui.accesOuvert === aid || !au ? null : aid;
          if (au) ui.accesBrouillon = { mode: Array.isArray(au.acces) ? 'choix' : 'tout', liste: (Array.isArray(au.acces) ? au.acces : A.cles).slice() };
        } else if (ab.hasAttribute('data-acces-tout')) ui.accesBrouillon.liste = A.cles.slice();
        else if (ab.hasAttribute('data-acces-rien')) ui.accesBrouillon.liste = [];
        else if (ab.hasAttribute('data-acces-annuler')) ui.accesOuvert = null;
        else {
          var sid = ab.getAttribute('data-acces-save'), su = (ui.users || []).filter(function (x) { return x.id === sid; })[0], br = ui.accesBrouillon;
          ui.accesOuvert = null;
          patchUser(sid, { acces: br.mode === 'tout' ? null : br.liste }, 'Accès de ' + (su ? su.name : 'ce membre') + ' mis à jour : il s’applique tout de suite sur ses écrans.');
        }
        render(); return;
      }
      var ps = e.target.closest('[data-perso-ecoute],[data-perso-retirer]');
      if (ps) {
        var SNx = window.bsMessages.sonnerie;
        if (ps.hasAttribute('data-perso-ecoute')) SNx.ecouterPerso(ps.getAttribute('data-perso-ecoute'));
        else SNx.retirer(ps.getAttribute('data-perso-retirer')).then(function () { setMsg('sons', 'Son du CRM rétabli.', 'ok'); }).catch(function (er) { setMsg('sons', er.message, 'err'); });
        return;
      }
      var sb = e.target.closest('[data-ecoute],[data-vol]');
      if (sb) {
        var SN = window.bsMessages.sonnerie;
        if (sb.hasAttribute('data-vol')) { SN.regler(sb.getAttribute('data-vol')); render(); SN.ecouter(); } else SN.ecouter(sb.getAttribute('data-ecoute'));
        return;
      }
      var t = e.target.closest('[data-act],[data-reset],[data-del],[data-restore]'); if (!t) return;
      var u = function (id) { return (ui.users || []).filter(function (x) { return x.id === id; })[0] || {}; };
      if (t.hasAttribute('data-reset')) {
        var id = t.getAttribute('data-reset'), pw = genPassword();
        if (!confirm('Donner un nouveau mot de passe à ' + u(id).name + ' ? Ses sessions ouvertes seront fermées.')) return;
        api('PATCH', '/api/users/' + encodeURIComponent(id), { password: pw })
          .then(function () { setMsg('team', 'Nouveau mot de passe de ' + u(id).name + ' : « ' + pw + ' » (à lui transmettre).', 'ok'); })
          .catch(function (er) { setMsg('team', er.message, 'err'); });
      } else if (t.hasAttribute('data-del')) {
        var id2 = t.getAttribute('data-del');
        if (!confirm('Retirer ' + u(id2).name + ' de l’équipe ? Son compte sera supprimé (les données du CRM restent).')) return;
        api('DELETE', '/api/users/' + encodeURIComponent(id2)).then(function () { setMsg('team', 'Membre retiré.', 'ok'); loadUsers(); })
          .catch(function (er) { setMsg('team', er.message, 'err'); });
      } else if (t.hasAttribute('data-restore')) {
        var v = Number(t.getAttribute('data-restore'));
        if (!confirm('Restaurer la version ' + v + ' pour toute l’équipe ?')) return;
        api('POST', '/api/data/' + DATA_KEY + '/restore', { version: v }).then(function (b) {
          var s = st(DATA_KEY);
          s.version = b.version; s.base = b.version; s.server = b.value; s.pending = null; writePending(DATA_KEY, null);
          applyRemote(DATA_KEY, b.value); writeCache(DATA_KEY);
          setMsg('hist', 'Version ' + v + ' restaurée.', 'ok'); loadHistory();
        }).catch(function (er) { setMsg('hist', er.message, 'err'); });
      } else {
        var act = t.getAttribute('data-act');
        if (act === 'logout') deconnexion();
        else if (act === 'sync') { Object.keys(S).forEach(function (k) { if (st(k).pending != null) schedule(k, 0); }); poll(); setTimeout(render, 800); }
        else if (act === 'hist') loadHistory();
        else if (act === 'organigramme' && window.bsMessages) window.bsMessages.organigramme();
        else if (act === 'photo') choisirPhoto(function (er) { if (er) setMsg('photo', er.message, 'err'); else { ui.msg.photo = null; render(); } });
        else if (act === 'sans-photo') api('DELETE', '/api/photos/moi').then(function () { majPhoto(null); render(); }).catch(function (er) { setMsg('photo', er.message, 'err'); });
      }
    });
    var l = function () { if (!el.isConnected) { listeners.splice(listeners.indexOf(l), 1); return; } if (!el.contains(document.activeElement)) render(); };
    listeners.push(l);
    render(); loadUsers(); loadHistory();
  }

  window.bsEquipe = {
    monterReglages: monterReglages,
    utilisateur: function () { return USER ? Object.assign({}, USER) : null; },
    photoUrl: photoUrl,
    ouvrirEquipe: ouvrirEquipe,
    serveur: !!CONF,
    etat: function () { var s = st(DATA_KEY); return { statut: status, version: s.version, enAttente: s.pending != null }; },
  };
})();
