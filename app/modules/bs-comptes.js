/* Blackstart CRM : rubrique « Comptes SaaS » (menu › Analyse).
 *
 * Les comptes que les prospects créent sur le SaaS (AI Closer Pro, service blackstart-sales) : qui, quel espace et
 * quel forfait, inscrit quand, dernière connexion, simulations faites, et l'état du compte. Un administrateur du CRM
 * peut suspendre un compte (motif facultatif) : la personne ne peut plus se connecter et ses sessions ouvertes sont
 * coupées tout de suite ; ses données restent intactes. « Réactiver » lui rend l'accès avec son mot de passe habituel.
 * Les comptes de l'éditeur (vous) ne peuvent pas être suspendus. Les membres sans rôle administrateur voient la liste
 * en lecture seule.
 * Les données restent dans le SaaS : le serveur du CRM les lit et agit à la demande (server/src/routes/comptes.js),
 * avec la clé SAAS_ANALYTICS_KEY, jamais envoyée au navigateur.
 */
(function () {
  'use strict';
  if (window.bsComptes) return;

  var API = '/api/comptes-saas/';
  var PAGE = 50;
  var PLANS = { free: 'Gratuit', standard: 'Starter', advanced: 'Pro', premium: 'Team' };
  var ROLES = { owner: 'Propriétaire', admin: 'Admin', manager: 'Manager', member: 'Membre' };
  var FILTRES = [['all', 'Tous'], ['active', 'Actifs'], ['suspended', 'Suspendus']];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ic(nom, taille) { return window.bsCoquille.svg(nom, taille || 16); }
  function n(v) { return (+v || 0).toLocaleString('fr-FR'); }
  // Le message court du CRM, en bas de l'écran.
  function avis(texte, options) { window.__bsNoyau.avis(texte, options); }
  function date(iso) { return iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'; }
  function dateHeure(iso) { return iso ? new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : ''; }
  function ilya(iso) {
    if (!iso) return 'Jamais';
    var d = (Date.now() - Date.parse(iso)) / 60000;
    if (!isFinite(d)) return '—';
    if (d < 1.2) return 'à l’instant';
    if (d < 60) return 'il y a ' + Math.round(d) + ' min';
    if (d < 1440) return 'il y a ' + Math.round(d / 60) + ' h';
    if (d < 2880) return 'hier';
    if (d < 43200) return 'il y a ' + Math.round(d / 1440) + ' j';
    return date(iso);
  }
  function initiales(nom) {
    var p = String(nom || '').trim().split(/\s+/).filter(Boolean);
    return ((p[0] || '?').charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase();
  }
  function teinte(key) { var h = 0; for (var i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 360; return h; }

  function appel(chemin, init) {
    init = init || {};
    var headers = { accept: 'application/json' };
    if (init.body) { headers['content-type'] = 'application/json'; headers['x-requested-with'] = 'blackstart'; }
    return fetch(API + chemin, { method: init.method || 'GET', credentials: 'same-origin', headers: headers, body: init.body }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (b) {
        if (!r.ok) { var e = new Error(b && b.error || 'Erreur ' + r.status); e.code = b && b.code; e.status = r.status; throw e; }
        return b;
      });
    });
  }

  function monter(root) {
    if (!root || root.getAttribute('data-bsk')) return;
    root.setAttribute('data-bsk', '1');
    ensureCss();
    if (!(window.BS_SERVER && window.BS_SERVER.user)) {
      root.innerHTML = '<div class="page-head"><div class="page-head-text">' + window.bsCoquille.pageIcone() + '<h1 class="page-title">Comptes SaaS</h1><p class="page-sub">Disponible dans la version équipe (serveur Blackstart) : les comptes créés sur votre SaaS, à suspendre ou réactiver.</p></div></div>';
      return;
    }
    var ui = { filtre: 'all', q: '', list: [], counts: null, total: 0, offset: 0, charge: false, err: null, admin: false, etat: null };
    var searchT = 0, seq = 0;

    root.innerHTML =
      '<div class="page-head"><div class="page-head-text">' + window.bsCoquille.pageIcone() + '<h1 class="page-title">Comptes SaaS</h1><p class="page-sub">Les comptes créés par vos prospects sur AI Closer Pro : suspendez ou réactivez l’accès en un clic</p></div>' +
      '<div class="page-actions"><button type="button" class="btn btn-secondary bsk-refresh">' + ic('refresh-cw', 15) + 'Actualiser</button></div></div>' +
      '<div class="bsk-alert" role="alert" hidden></div>' +
      '<div class="kpis bsk-kpis"></div>' +
      '<section class="card bsk-card"><div class="bsk-tools"><div role="tablist" class="segmented bsk-filtre">' + FILTRES.map(function (f) {
        return '<button type="button" role="tab" class="seg" data-f="' + f[0] + '"><span>' + f[1] + '</span><span class="seg-count" data-n="' + f[0] + '"></span></button>';
      }).join('') + '</div><label class="search bsk-search">' + ic('search', 15) + '<input class="search-input" type="search" placeholder="Nom, e-mail ou espace…" aria-label="Chercher un compte"></label></div>' +
      '<p class="bsk-ro" hidden>' + ic('lock', 14) + ' Lecture seule : seul un administrateur du CRM peut suspendre ou réactiver un compte.</p>' +
      '<div class="bsk-table" role="table" aria-label="Comptes du SaaS"></div><div class="bsk-more" hidden><button type="button" class="btn btn-secondary btn-sm">Afficher plus</button></div></section>' +
      '<p class="bsk-foot">Un compte suspendu ne peut plus se connecter au SaaS et ses sessions ouvertes sont coupées tout de suite. Ses données (simulations, scores) restent intactes et son abonnement éventuel n’est pas annulé : pensez à l’arrêter dans Stripe si besoin.</p>';

    var $ = function (s) { return root.querySelector(s); };
    var table = $('.bsk-table'), alerte = $('.bsk-alert'), kpis = $('.bsk-kpis'), more = $('.bsk-more');

    function charger(ajout) {
      var mine = ++seq;
      ui.charge = true;
      if (!ajout) { ui.offset = 0; if (!ui.list.length) dessinerTable(); }
      var qs = new URLSearchParams({ status: ui.filtre, offset: String(ajout ? ui.offset : 0), limit: String(PAGE) });
      if (ui.q) qs.set('q', ui.q);
      return appel('liste?' + qs).then(function (b) {
        if (mine !== seq || !root.isConnected) return;
        ui.err = null;
        ui.list = ajout ? ui.list.concat(b.accounts || []) : (b.accounts || []);
        ui.offset = ui.list.length;
        ui.total = b.total || 0;
        ui.counts = b.counts || null;
      }).catch(function (e) {
        if (mine !== seq || !root.isConnected) return;
        ui.err = e;
      }).then(function () {
        if (mine !== seq || !root.isConnected) return;
        ui.charge = false;
        dessiner();
      });
    }

    function dessinerAlerte() {
      if (!ui.err) { alerte.hidden = true; return; }
      var e = ui.err, titre = 'Lecture impossible', txt = e.message;
      if (e.code === 'config') { titre = 'Lien avec le SaaS non configuré'; txt = 'Ajoutez SAAS_ANALYTICS_KEY sur le serveur du CRM (même valeur que ANALYTICS_API_KEY sur le SaaS).'; }
      else if (e.code === 'reveil') titre = 'Le SaaS se réveille';
      else if (e.code === 'version') titre = 'SaaS à mettre à jour';
      else if (e.code === 'cle') titre = 'Clé refusée par le SaaS';
      alerte.innerHTML = ic('triangle-alert', 18) + '<div><b>' + esc(titre) + '</b><span>' + esc(txt) + '</span></div><button type="button" class="btn btn-secondary btn-sm" data-act="retry">Réessayer</button>';
      alerte.hidden = false;
    }

    function dessinerKpis() {
      var c = ui.counts;
      var items = [
        ['users', 'Comptes', c ? c.all : null, 'créés sur AI Closer Pro'],
        ['user-check', 'Actifs', c ? c.active : null, 'ont accès au SaaS'],
        ['user-x', 'Suspendus', c ? c.suspended : null, 'accès coupé'],
      ];
      kpis.innerHTML = items.map(function (k) {
        return window.bsCoquille.kpi({ icone: k[0], label: k[1], valeur: k[2] == null ? '—' : n(k[2]), sub: ui.q && c ? 'dans la recherche' : k[3] });
      }).join('');
      root.querySelectorAll('.bsk-filtre [data-n]').forEach(function (el) {
        var v = c ? c[el.getAttribute('data-n')] : null;
        el.textContent = v == null ? '' : n(v);
      });
    }

    function statut(a) {
      if (a.suspendedAt) {
        var titre = 'Suspendu le ' + dateHeure(a.suspendedAt) + (a.suspendedBy ? ' par ' + a.suspendedBy : '') + (a.suspendedReason ? ' · Motif : ' + a.suspendedReason : '');
        return '<span class="badge tone-rose" title="' + esc(titre) + '"><span class="badge-dot"></span>Suspendu</span>' +
          '<small class="bsk-why">' + esc(date(a.suspendedAt)) + (a.suspendedReason ? ' · ' + esc(a.suspendedReason) : '') + '</small>';
      }
      return '<span class="badge tone-emerald"><span class="badge-dot"></span>Actif</span>';
    }

    function action(a) {
      if (a.protected) return '<span class="badge tone-blue" title="Compte de l’éditeur : il ne peut pas être suspendu">' + ic('shield-check', 13) + ' Éditeur</span>';
      if (!ui.admin) return '';
      return a.suspendedAt
        ? '<button type="button" class="btn btn-secondary btn-sm bsk-on" data-act="reactiver" data-id="' + esc(a.id) + '">' + ic('lock-open', 14) + '<span>Réactiver</span></button>'
        : '<button type="button" class="btn btn-secondary btn-sm bsk-off" data-act="suspendre" data-id="' + esc(a.id) + '">' + ic('ban', 14) + '<span>Suspendre</span></button>';
    }

    function dessinerTable() {
      root.querySelector('.bsk-ro').hidden = ui.admin || !ui.etat;
      root.querySelectorAll('.bsk-filtre .seg').forEach(function (b) { var on = b.getAttribute('data-f') === ui.filtre; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); });
      var head = '<div class="bsk-tr th" role="row"><span>Compte</span><span>Espace</span><span>Inscrit</span><span>Dernière connexion</span><span>Simulations</span><span>Statut</span><span></span></div>';
      if (!ui.list.length) {
        if (ui.charge) { table.innerHTML = head + BlackStartLoader.zone('Chargement des comptes…'); return; }
        table.innerHTML = ui.err ? '' : '<div class="empty bsk-empty"><span class="empty-icon">' + ic(ui.filtre === 'suspended' ? 'user-check' : 'users', 22) + '</span><div class="empty-title">' +
          (ui.q ? 'Aucun compte ne correspond à « ' + esc(ui.q) + ' »' : ui.filtre === 'suspended' ? 'Aucun compte suspendu' : 'Aucun compte pour l’instant') +
          '</div><p class="empty-text">' + (ui.filtre === 'suspended' && !ui.q ? 'Tous les comptes du SaaS ont accès à l’application.' : 'Les comptes apparaissent ici dès l’inscription sur le SaaS.') + '</p></div>';
        more.hidden = true;
        return;
      }
      table.innerHTML = head + ui.list.map(function (a) {
        var plan = a.unlimited ? 'Illimité' : PLANS[a.plan] || a.plan || '';
        return '<div class="bsk-tr' + (a.suspendedAt ? ' susp' : '') + '" role="row" data-row="' + esc(a.id) + '">' +
          '<span class="bsk-who"><span class="bs-av bsk-av" style="--h:' + teinte(a.email + a.name) + '">' + esc(initiales(a.name)) + '</span><span><b>' + esc(a.name || a.email) + '</b><small>' + esc(a.email) + '</small></span></span>' +
          '<span class="bsk-org"><b>' + esc(a.org || '—') + '</b><small>' + (plan ? '<span class="bsk-plan">' + esc(plan) + '</span>' : '') + (a.orgKind === 'team' && a.role ? ' · ' + esc(ROLES[a.role] || a.role) : '') + '</small></span>' +
          '<span>' + esc(date(a.createdAt)) + '</span>' +
          '<span title="' + esc(a.lastLoginAt ? dateHeure(a.lastLoginAt) : '') + '">' + esc(ilya(a.lastLoginAt)) + '</span>' +
          '<span><b>' + n(a.simulations) + '</b><small>' + n(a.completedCalls) + ' terminées</small></span>' +
          '<span class="bsk-st">' + statut(a) + '</span>' +
          '<span class="bsk-act">' + action(a) + '</span></div>';
      }).join('');
      more.hidden = ui.list.length >= ui.total;
    }

    function dessiner() { dessinerAlerte(); dessinerKpis(); dessinerTable(); }

    // Fenêtre de confirmation dans la page (pas de boîte du navigateur).
    function confirmer(a) {
      var box = document.createElement('div');
      box.className = 'overlay overlay-modal bsk-modal';
      box.innerHTML = '<div class="modal modal-sm bsk-mpanel" role="dialog" aria-modal="true" aria-labelledby="bsk-mt">' +
        '<header class="modal-head"><div class="modal-head-text"><span class="modal-icon bsk-mic">' + ic('ban', 18) + '</span><div class="min-w-0"><h2 class="modal-title" id="bsk-mt">Suspendre le compte de ' + esc(a.name || a.email) + ' ?</h2>' +
        '<p class="modal-sub">' + esc(a.email) + (a.org ? ' · ' + esc(a.org) : '') + '</p></div></div><button type="button" class="icon-btn" data-act="fermer" aria-label="Fermer">' + ic('x', 18) + '</button></header>' +
        '<div class="modal-body"><ul><li>' + ic('log-out', 14) + 'Ses sessions ouvertes sont coupées tout de suite.</li><li>' + ic('lock', 14) + 'Il ne peut plus se connecter : le SaaS lui affiche « compte suspendu ».</li>' +
        '<li>' + ic('database', 14) + 'Ses données sont gardées : vous pouvez le réactiver à tout moment.</li></ul>' +
        '<label class="bsk-motif"><span>Motif (facultatif, gardé dans l’historique)</span><textarea class="input" maxlength="300" rows="2" placeholder="Ex. : impayé, abus, demande du client…"></textarea></label>' +
        '<div class="bsk-merr" role="alert" hidden></div></div>' +
        '<footer class="modal-foot"><button type="button" class="btn btn-secondary" data-act="fermer">Annuler</button><button type="button" class="btn btn-danger" data-act="ok">' + ic('ban', 15) + '<span>Suspendre le compte</span></button></footer></div>';
      document.body.appendChild(box);
      var ta = box.querySelector('textarea');
      setTimeout(function () { ta.focus(); }, 30);
      function fermer() { document.removeEventListener('keydown', onKey); box.remove(); }
      function onKey(e) { if (e.key === 'Escape') fermer(); }
      document.addEventListener('keydown', onKey);
      box.addEventListener('click', function (e) {
        var t = e.target.closest('[data-act]');
        if (e.target === box) return fermer();
        if (!t) return;
        if (t.getAttribute('data-act') === 'fermer') return fermer();
        if (t.getAttribute('data-act') !== 'ok' || t.disabled) return;
        t.disabled = true;
        t.querySelector('span').innerHTML = BlackStartLoader.mini('Suspension…');
        appel(encodeURIComponent(a.id) + '/suspendre', { method: 'POST', body: JSON.stringify({ motif: ta.value }) }).then(function (b) {
          fermer();
          remplacer(b.account);
          avis('Compte de ' + (a.name || a.email) + ' suspendu');
        }).catch(function (err) {
          t.disabled = false;
          t.querySelector('span').textContent = 'Suspendre le compte';
          var m = box.querySelector('.bsk-merr'); m.textContent = err.message; m.hidden = false;
        });
      });
    }

    function reactiver(a, btn) {
      btn.disabled = true;
      btn.querySelector('span').innerHTML = BlackStartLoader.mini('Réactivation…');
      appel(encodeURIComponent(a.id) + '/reactiver', { method: 'POST', body: '{}' }).then(function (b) {
        remplacer(b.account);
        avis('Compte de ' + (a.name || a.email) + ' réactivé');
      }).catch(function (err) {
        btn.disabled = false;
        btn.querySelector('span').textContent = 'Réactiver';
        avis(err.message, { tone: 'error' });
      });
    }

    // Après une action : la ligne change sur place et les compteurs suivent, sans recharger toute la liste.
    function remplacer(acc) {
      if (!acc) return charger();
      var avant = null;
      ui.list = ui.list.map(function (x) { if (x.id === acc.id) { avant = x; return acc; } return x; });
      if (ui.counts && avant && Boolean(avant.suspendedAt) !== Boolean(acc.suspendedAt)) {
        var d = acc.suspendedAt ? 1 : -1;
        ui.counts.suspended += d; ui.counts.active -= d;
      }
      dessinerKpis(); dessinerTable();
    }

    root.addEventListener('click', function (e) {
      var f = e.target.closest('[data-f]');
      if (f) { ui.filtre = f.getAttribute('data-f'); ui.list = []; dessinerTable(); charger(); return; }
      var t = e.target.closest('[data-act]');
      if (!t) {
        if (e.target.closest('.bsk-refresh')) charger();
        else if (e.target.closest('.bsk-more button')) charger(true);
        return;
      }
      var act = t.getAttribute('data-act');
      if (act === 'retry') return charger();
      var a = ui.list.find(function (x) { return x.id === t.getAttribute('data-id'); });
      if (!a) return;
      if (act === 'suspendre') confirmer(a);
      else if (act === 'reactiver') reactiver(a, t);
    });
    $('.bsk-search input').addEventListener('input', function (e) {
      clearTimeout(searchT);
      var v = e.target.value.trim();
      searchT = setTimeout(function () { ui.q = v; ui.list = []; charger(); }, 280);
    });

    dessiner();
    appel('etat').then(function (s) {
      ui.etat = s; ui.admin = Boolean(s.admin);
      if (!s.configure) { ui.err = { code: 'config', message: s.raison || '' }; dessiner(); return; }
      charger();
    }).catch(function (e) { ui.err = e; dessiner(); });
  }

  var CSS = [
    '.bsk-root [hidden],.bsk-modal [hidden]{display:none!important}',
    '.bsk-alert{display:flex;align-items:center;gap:12px;margin:0 0 var(--ecart);padding:12px 14px;border-radius:var(--radius);border:1px solid rgb(var(--warn-rgb)/.4);background:rgb(var(--warn-rgb)/.1);color:var(--warn)}',
    '.bsk-alert div{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0}.bsk-alert b{color:var(--titre)}.bsk-alert span{font-size:var(--t-petit);color:var(--text)}',
    '.bsk-kpis{margin-bottom:var(--ecart)}',
    '.bsk-card{padding:0;overflow:hidden}',
    '.bsk-tools{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:16px 20px}',
    '.bsk-search{min-width:280px}.seg-count:empty{display:none}',
    '.bsk-ro{display:flex;align-items:center;gap:7px;margin:0;padding:0 20px 14px;font-size:var(--t-petit);color:var(--text-2)}',
    '.bsk-table{display:flex;flex-direction:column}',
    '.bsk-tr{display:grid;grid-template-columns:minmax(230px,2.2fr) minmax(150px,1.4fr) .9fr 1fr .9fr minmax(140px,1.2fr) 124px;gap:12px;align-items:center;min-height:58px;padding:9px 20px;border-top:1px solid var(--border);font-size:var(--t-petit);color:var(--text)}',
    '.bsk-tr:not(.th):hover{background:var(--surface-2)}',
    '.bsk-tr.th{min-height:0;background:var(--surface-2);font-size:var(--t-note);font-weight:600;color:var(--text-3)}',
    '.bsk-tr>span{min-width:0}',
    '.bsk-tr small{display:block;font-size:var(--t-note);color:var(--text-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.bsk-tr b{font-weight:600;color:var(--titre);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.bsk-who{display:flex;align-items:center;gap:11px}.bsk-who>span:last-child{display:flex;flex-direction:column;min-width:0}',
    '.bsk-org{display:flex;flex-direction:column;gap:2px}',
    '.bsk-av{width:36px;height:36px;font-size:13px}.bsk-tr.susp .bsk-av{filter:grayscale(1);opacity:.6}',
    '.bsk-why{margin-top:3px}',
    '.bsk-act{display:flex;justify-content:flex-end}.bsk-off,.bsk-off .ic{color:var(--bad)}.bsk-on,.bsk-on .ic{color:var(--good)}',
    '.bsk-more{display:flex;justify-content:center;padding:14px}',
    '.bsk-foot{margin:12px 2px 0;font-size:var(--t-note);line-height:1.55;color:var(--text-2)}',
    '.bsk-mic{background:rgb(var(--bad-rgb)/.12);color:var(--bad)}.bsk-mpanel .modal-title{white-space:normal}',
    '.bsk-mpanel ul{list-style:none;margin:0 0 16px;padding:0;display:flex;flex-direction:column;gap:9px}',
    '.bsk-mpanel li{display:flex;gap:10px;align-items:flex-start;font-size:var(--t-petit);line-height:1.45;color:var(--text)}.bsk-mpanel li svg{flex:none;margin-top:3px;color:var(--icone)}',
    '.bsk-motif{display:flex;flex-direction:column;gap:6px;font-size:var(--t-petit);font-weight:600;color:var(--text)}.bsk-motif textarea{height:auto;padding:9px 12px;resize:vertical;font-weight:400}',
    '.bsk-merr{margin-top:10px;font-size:var(--t-petit);color:var(--bad)}',
    '@media (max-width:1100px){.bsk-tr{grid-template-columns:minmax(200px,2fr) minmax(130px,1.3fr) 1fr minmax(120px,1.1fr) 124px}.bsk-tr>span:nth-child(3),.bsk-tr>span:nth-child(5){display:none}}',
    '@media (max-width:760px){.bsk-tools,.bsk-tr{padding-inline:16px}.bsk-search{min-width:0;flex:1 1 100%}.bsk-tr{grid-template-columns:minmax(0,1fr) auto;row-gap:6px}.bsk-tr.th{display:none}.bsk-tr>span:nth-child(2),.bsk-tr>span:nth-child(4){display:none}.bsk-st{grid-column:1}.bsk-act{grid-column:2;grid-row:1/span 2;align-self:center}}',
  ].join('\n');
  function ensureCss() {
    if (document.getElementById('bs-comptes-css')) return;
    var s = document.createElement('style'); s.id = 'bs-comptes-css'; s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  window.bsComptes = { monter: monter };
})();
