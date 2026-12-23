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
  function ic(name, size) {
    var pl = window.bsIcones && window.bsIcones.plein && window.bsIcones.plein(name);
    var p = pl || (window.bsIcones && window.bsIcones.svg ? window.bsIcones.svg(name) : '');
    return '<svg width="' + (size || 16) + '" height="' + (size || 16) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (p || '<circle cx="12" cy="12" r="8"/>') + '</svg>';
  }
  function n(v) { return (+v || 0).toLocaleString('fr-FR'); }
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
      root.innerHTML = '<div class="page-head"><div class="page-head-text"><h1 class="page-title">Comptes SaaS</h1><p class="page-sub">Disponible dans la version équipe (serveur Blackstart) : les comptes créés sur votre SaaS, à suspendre ou réactiver.</p></div></div>';
      return;
    }
    var ui = { filtre: 'all', q: '', list: [], counts: null, total: 0, offset: 0, charge: false, err: null, admin: false, etat: null };
    var searchT = 0, seq = 0;

    root.innerHTML =
      '<div class="page-head bsk-head"><div class="page-head-text"><h1 class="page-title">Comptes SaaS</h1><p class="page-sub">Les comptes créés par vos prospects sur AI Closer Pro : suspendez ou réactivez l’accès en un clic</p></div>' +
      '<button type="button" class="btn bsk-refresh" title="Actualiser">' + ic('repeat', 15) + '<span>Actualiser</span></button></div>' +
      '<div class="bsk-alert" role="alert" hidden></div>' +
      '<div class="bsk-kpis"></div>' +
      '<section class="card bsk-card"><div class="bsk-tools"><div role="tablist" class="segmented bsk-filtre">' + FILTRES.map(function (f) {
        return '<button type="button" role="tab" class="seg" data-f="' + f[0] + '"><span>' + f[1] + '</span><em class="bsk-n" data-n="' + f[0] + '"></em></button>';
      }).join('') + '</div><label class="bsk-search">' + ic('search', 15) + '<input type="search" placeholder="Nom, e-mail ou espace…" aria-label="Chercher un compte"></label></div>' +
      '<p class="bsk-ro" hidden>' + ic('lock', 14) + ' Lecture seule : seul un administrateur du CRM peut suspendre ou réactiver un compte.</p>' +
      '<div class="bsk-table" role="table" aria-label="Comptes du SaaS"></div><div class="bsk-more" hidden><button type="button" class="btn">Afficher plus</button></div></section>' +
      '<p class="bsk-foot">Un compte suspendu ne peut plus se connecter au SaaS et ses sessions ouvertes sont coupées tout de suite. Ses données (simulations, scores) restent intactes et son abonnement éventuel n’est pas annulé : pensez à l’arrêter dans Stripe si besoin.</p>';

    var $ = function (s) { return root.querySelector(s); };
    var table = $('.bsk-table'), alerte = $('.bsk-alert'), kpis = $('.bsk-kpis'), more = $('.bsk-more');

    function toast(msg, ok) {
      var t = document.createElement('div');
      t.className = 'bsk-toast' + (ok === false ? ' ko' : '');
      t.setAttribute('role', 'status');
      t.innerHTML = ic(ok === false ? 'circle-alert' : 'circle-check', 16) + '<span>' + esc(msg) + '</span>';
      document.body.appendChild(t);
      setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 300); }, 3200);
    }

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
      alerte.innerHTML = ic('triangle-alert', 18) + '<div><b>' + esc(titre) + '</b><span>' + esc(txt) + '</span></div><button type="button" class="btn" data-act="retry">Réessayer</button>';
      alerte.hidden = false;
    }

    function dessinerKpis() {
      var c = ui.counts;
      var items = [
        ['users', 'Comptes', c ? c.all : null, ''],
        ['user-check', 'Actifs', c ? c.active : null, 'ok'],
        ['user-x', 'Suspendus', c ? c.suspended : null, 'ko'],
      ];
      kpis.innerHTML = items.map(function (k) {
        return '<div class="bsk-kpi ' + k[3] + '"><span class="bsk-kic">' + ic(k[0], 18) + '</span><div><b>' + (k[2] == null ? '—' : n(k[2])) + '</b><small>' + k[1] + (ui.q && c ? ' (recherche)' : '') + '</small></div></div>';
      }).join('');
      root.querySelectorAll('.bsk-n').forEach(function (el) {
        var v = c ? c[el.getAttribute('data-n')] : null;
        el.textContent = v == null ? '' : n(v);
      });
    }

    function statut(a) {
      if (a.suspendedAt) {
        var titre = 'Suspendu le ' + dateHeure(a.suspendedAt) + (a.suspendedBy ? ' par ' + a.suspendedBy : '') + (a.suspendedReason ? ' · Motif : ' + a.suspendedReason : '');
        return '<span class="bsk-pill ko" title="' + esc(titre) + '"><i></i>Suspendu</span>' +
          '<small class="bsk-why">' + esc(date(a.suspendedAt)) + (a.suspendedReason ? ' · ' + esc(a.suspendedReason) : '') + '</small>';
      }
      return '<span class="bsk-pill ok"><i></i>Actif</span>';
    }

    function action(a) {
      if (a.protected) return '<span class="bsk-tag ed" title="Compte de l’éditeur : il ne peut pas être suspendu">' + ic('shield-check', 13) + ' Éditeur</span>';
      if (!ui.admin) return '';
      return a.suspendedAt
        ? '<button type="button" class="btn bsk-btn on" data-act="reactiver" data-id="' + esc(a.id) + '">' + ic('lock-open', 14) + '<span>Réactiver</span></button>'
        : '<button type="button" class="btn bsk-btn off" data-act="suspendre" data-id="' + esc(a.id) + '">' + ic('ban', 14) + '<span>Suspendre</span></button>';
    }

    function dessinerTable() {
      root.querySelector('.bsk-ro').hidden = ui.admin || !ui.etat;
      root.querySelectorAll('.bsk-filtre .seg').forEach(function (b) { var on = b.getAttribute('data-f') === ui.filtre; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); });
      var head = '<div class="bsk-tr th" role="row"><span>Compte</span><span>Espace</span><span>Inscrit</span><span>Dernière connexion</span><span>Simulations</span><span>Statut</span><span></span></div>';
      if (!ui.list.length) {
        if (ui.charge) { table.innerHTML = head + '<div class="bsk-skel"></div><div class="bsk-skel"></div><div class="bsk-skel"></div>'; return; }
        table.innerHTML = ui.err ? '' : '<div class="bsk-empty">' + ic(ui.filtre === 'suspended' ? 'user-check' : 'users', 26) + '<p>' +
          (ui.q ? 'Aucun compte ne correspond à « ' + esc(ui.q) + ' »' : ui.filtre === 'suspended' ? 'Aucun compte suspendu' : 'Aucun compte pour l’instant') +
          '</p><small>' + (ui.filtre === 'suspended' && !ui.q ? 'Tous les comptes du SaaS ont accès à l’application.' : 'Les comptes apparaissent ici dès l’inscription sur le SaaS.') + '</small></div>';
        more.hidden = true;
        return;
      }
      table.innerHTML = head + ui.list.map(function (a) {
        var plan = a.unlimited ? 'Illimité' : PLANS[a.plan] || a.plan || '';
        return '<div class="bsk-tr' + (a.suspendedAt ? ' susp' : '') + '" role="row" data-row="' + esc(a.id) + '">' +
          '<span class="bsk-who"><span class="bsk-av" style="--h:' + teinte(a.email + a.name) + '">' + esc(initiales(a.name)) + '</span><span><b>' + esc(a.name || a.email) + '</b><small>' + esc(a.email) + '</small></span></span>' +
          '<span class="bsk-org"><b>' + esc(a.org || '—') + '</b><small>' + (plan ? '<em class="bsk-tag plan">' + esc(plan) + '</em>' : '') + (a.orgKind === 'team' && a.role ? ' ' + esc(ROLES[a.role] || a.role) : '') + '</small></span>' +
          '<span>' + esc(date(a.createdAt)) + '</span>' +
          '<span title="' + esc(a.lastLoginAt ? dateHeure(a.lastLoginAt) : '') + '">' + esc(ilya(a.lastLoginAt)) + '</span>' +
          '<span><b>' + n(a.simulations) + '</b><small> dont ' + n(a.completedCalls) + ' terminées</small></span>' +
          '<span class="bsk-st">' + statut(a) + '</span>' +
          '<span class="bsk-act">' + action(a) + '</span></div>';
      }).join('');
      more.hidden = ui.list.length >= ui.total;
    }

    function dessiner() { dessinerAlerte(); dessinerKpis(); dessinerTable(); }

    // Fenêtre de confirmation dans la page (pas de boîte du navigateur).
    function confirmer(a) {
      var box = document.createElement('div');
      box.className = 'bsk-modal';
      box.innerHTML = '<div class="bsk-mback" data-act="fermer"></div><div class="bsk-mpanel" role="dialog" aria-modal="true" aria-labelledby="bsk-mt">' +
        '<div class="bsk-mic">' + ic('ban', 22) + '</div><h2 id="bsk-mt">Suspendre le compte de ' + esc(a.name || a.email) + ' ?</h2>' +
        '<p class="bsk-mmail">' + esc(a.email) + (a.org ? ' · ' + esc(a.org) : '') + '</p>' +
        '<ul><li>' + ic('log-out', 14) + 'Ses sessions ouvertes sont coupées tout de suite.</li><li>' + ic('lock', 14) + 'Il ne peut plus se connecter : le SaaS lui affiche « compte suspendu ».</li>' +
        '<li>' + ic('database', 14) + 'Ses données sont gardées : vous pouvez le réactiver à tout moment.</li></ul>' +
        '<label class="bsk-motif"><span>Motif (facultatif, gardé dans l’historique)</span><textarea maxlength="300" rows="2" placeholder="Ex. : impayé, abus, demande du client…"></textarea></label>' +
        '<div class="bsk-merr" role="alert" hidden></div>' +
        '<div class="bsk-mbtns"><button type="button" class="btn" data-act="fermer">Annuler</button><button type="button" class="btn bsk-danger" data-act="ok">' + ic('ban', 15) + '<span>Suspendre le compte</span></button></div></div>';
      document.body.appendChild(box);
      var ta = box.querySelector('textarea');
      setTimeout(function () { ta.focus(); }, 30);
      function fermer() { document.removeEventListener('keydown', onKey); box.remove(); }
      function onKey(e) { if (e.key === 'Escape') fermer(); }
      document.addEventListener('keydown', onKey);
      box.addEventListener('click', function (e) {
        var t = e.target.closest('[data-act]');
        if (!t) return;
        if (t.getAttribute('data-act') === 'fermer') return fermer();
        if (t.getAttribute('data-act') !== 'ok' || t.disabled) return;
        t.disabled = true;
        t.querySelector('span').textContent = 'Suspension…';
        appel(encodeURIComponent(a.id) + '/suspendre', { method: 'POST', body: JSON.stringify({ motif: ta.value }) }).then(function (b) {
          fermer();
          remplacer(b.account);
          toast('Compte de ' + (a.name || a.email) + ' suspendu');
        }).catch(function (err) {
          t.disabled = false;
          t.querySelector('span').textContent = 'Suspendre le compte';
          var m = box.querySelector('.bsk-merr'); m.textContent = err.message; m.hidden = false;
        });
      });
    }

    function reactiver(a, btn) {
      btn.disabled = true;
      btn.querySelector('span').textContent = 'Réactivation…';
      appel(encodeURIComponent(a.id) + '/reactiver', { method: 'POST', body: '{}' }).then(function (b) {
        remplacer(b.account);
        toast('Compte de ' + (a.name || a.email) + ' réactivé');
      }).catch(function (err) {
        btn.disabled = false;
        btn.querySelector('span').textContent = 'Réactiver';
        toast(err.message, false);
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
    '.bsk-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap}',
    '.bsk-refresh{display:inline-flex;align-items:center;gap:7px}',
    '.bsk-alert{display:flex;align-items:center;gap:12px;margin:0 0 16px;padding:12px 14px;border-radius:14px;border:1px solid rgb(245 158 11/.4);background:rgb(245 158 11/.1);color:#92400e}',
    '.bsk-alert div{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0}',
    '.bsk-alert b{color:var(--text)}',
    '.bsk-alert span{font-size:13px;color:var(--text)}',
    '.bsk-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin:0 0 16px}',
    '.bsk-kpi{display:flex;align-items:center;gap:14px;padding:16px 18px;border-radius:calc(var(--radius-lg) + 4px);border:1px solid var(--vs-ligne);background:var(--surface);box-shadow:var(--vs-ombre)}',
    '.bsk-kic{display:grid;place-items:center;width:42px;height:42px;border-radius:13px;color:#fff;background:linear-gradient(145deg,#60a5fa,#2563eb);box-shadow:inset 0 1px 0 rgb(255 255 255/.4),0 10px 20px -12px #2563eb}',
    '.bsk-kpi.ok .bsk-kic{background:linear-gradient(145deg,#34d399,#059669);box-shadow:inset 0 1px 0 rgb(255 255 255/.4),0 10px 20px -12px #059669}',
    '.bsk-kpi.ko .bsk-kic{background:linear-gradient(145deg,#fb7185,#e11d48);box-shadow:inset 0 1px 0 rgb(255 255 255/.4),0 10px 20px -12px #e11d48}',
    '.bsk-kpi b{display:block;font-size:26px;line-height:1.1;letter-spacing:-.02em;color:var(--text);font-variant-numeric:tabular-nums}',
    '.bsk-kpi small{font-size:12.5px;font-weight:600;color:var(--text-2)}',
    '.bsk-card{padding-bottom:10px}',
    '.bsk-tools{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px}',
    '.bsk-filtre .seg{display:inline-flex;align-items:center;gap:6px}',
    '.bsk-filtre .seg.active .bsk-n{background:rgb(255 255 255/.24);color:#fff}',
    '.bsk-n{font-style:normal;font-size:11px;font-weight:700;padding:0 6px;border-radius:99px;background:rgb(148 163 184/.18);color:var(--text)}',
    '.bsk-n:empty{display:none}',
    '.bsk-search{display:flex;align-items:center;gap:8px;height:36px;padding:0 12px;border-radius:10px;border:1px solid var(--border);background:var(--surface);color:var(--text-2);min-width:280px}',
    '.bsk-search input{border:0;outline:0;background:transparent;font:inherit;font-size:13px;color:var(--text);width:100%}',
    '.bsk-ro{display:flex;align-items:center;gap:7px;margin:0 0 10px;font-size:12.5px;color:var(--text)}',
    '.bsk-table{display:flex;flex-direction:column}',
    '.bsk-tr{display:grid;grid-template-columns:minmax(230px,2.2fr) minmax(150px,1.4fr) .9fr 1fr .9fr minmax(140px,1.2fr) 128px;gap:12px;align-items:center;padding:11px 8px;border-top:1px solid var(--border);font-size:13px;color:var(--text)}',
    '.bsk-tr:not(.th):hover{background:rgb(37 99 235/.04)}',
    '.bsk-tr.th{border-top:0;font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--text-2)}',
    '.bsk-tr.susp{background:rgb(225 29 72/.035)}',
    '.bsk-tr>span{min-width:0}',
    '.bsk-tr small{display:block;font-size:11.5px;color:var(--text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.bsk-tr b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.bsk-who{display:flex;align-items:center;gap:11px}',
    '.bsk-who>span:last-child{display:flex;flex-direction:column;min-width:0}',
    '.bsk-who b{font-size:13.5px}',
    '.bsk-org{display:flex;flex-direction:column}',
    '.bsk-av{display:inline-grid;place-items:center;flex:none;width:36px;height:36px;border-radius:50%;font-size:13px;font-weight:700;color:#fff;background:linear-gradient(145deg,hsl(var(--h) 70% 55%),hsl(calc(var(--h) + 30) 70% 42%));box-shadow:inset 0 1px 0 rgb(255 255 255/.35),0 6px 14px -8px hsl(var(--h) 70% 40%);text-shadow:0 1px 2px rgb(0 0 0/.18)}',
    '.bsk-tr.susp .bsk-av{filter:grayscale(.85);opacity:.7}',
    '.bsk-tag{display:inline-flex;align-items:center;gap:4px;padding:1px 7px;border-radius:6px;font-style:normal;font-size:11px;font-weight:700;background:rgb(148 163 184/.18);color:var(--text)}',
    '.bsk-tag.plan{background:rgb(245 158 11/.15);color:#92400e}',
    '.bsk-tag.ed{padding:4px 9px;border-radius:8px;background:rgb(37 99 235/.1);color:#1d4ed8}',
    '.bsk-pill{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:700}',
    '.bsk-pill i{width:7px;height:7px;border-radius:50%;background:currentColor}',
    '.bsk-pill.ok{background:rgb(16 185 129/.13);color:#047857}',
    '.bsk-pill.ko{background:rgb(225 29 72/.12);color:#be123c}',
    '.bsk-why{margin-top:3px}',
    '.bsk-act{display:flex;justify-content:flex-end}',
    '.bsk-btn{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border-radius:9px;font-size:12.5px;font-weight:700;cursor:pointer}',
    '.bsk-btn.off{color:#be123c;border:1px solid rgb(225 29 72/.35);background:rgb(225 29 72/.06)}',
    '.bsk-btn.off:hover{background:rgb(225 29 72/.12)}',
    '.bsk-btn.on{color:#047857;border:1px solid rgb(16 185 129/.4);background:rgb(16 185 129/.08)}',
    '.bsk-btn.on:hover{background:rgb(16 185 129/.15)}',
    '.bsk-btn:disabled{opacity:.6;cursor:wait}',
    '[data-scheme=dark] .bsk-pill.ok,[data-scheme=dark] .bsk-btn.on{color:#6ee7b7}',
    '[data-scheme=dark] .bsk-pill.ko,[data-scheme=dark] .bsk-btn.off{color:#fda4af}',
    '[data-scheme=dark] .bsk-tag.plan{color:#fcd34d}',
    '[data-scheme=dark] .bsk-tag.ed{color:#93c5fd}',
    '[data-scheme=dark] .bsk-alert{color:#fcd34d}',
    '.bsk-more{display:flex;justify-content:center;padding:12px 0 4px}',
    '.bsk-empty{display:grid;justify-items:center;gap:6px;padding:34px 10px 28px;text-align:center;color:var(--text-2)}',
    '.bsk-empty p{margin:4px 0 0;font-weight:700;color:var(--text)}',
    '.bsk-empty small{font-size:12.5px;color:var(--text)}',
    '.bsk-skel{height:52px;margin:6px 0;border-radius:12px;background:linear-gradient(90deg,rgb(148 163 184/.12),rgb(148 163 184/.2),rgb(148 163 184/.12))}',
    '.bsk-foot{margin:12px 2px 0;font-size:12px;line-height:1.5;color:var(--text)}',
    '.bsk-modal{position:fixed;inset:0;z-index:2100;display:grid;place-items:center;padding:16px}',
    '.bsk-mback{position:absolute;inset:0;background:rgb(15 23 42/.4);backdrop-filter:blur(4px)}',
    '.bsk-mpanel{position:relative;width:min(460px,100%);padding:24px;border-radius:20px;background:var(--bg,#fff);border:1px solid var(--border);box-shadow:0 40px 80px -30px rgb(15 23 42/.55);color:var(--text);animation:bskIn .25s cubic-bezier(.2,.8,.2,1) both}',
    '.bsk-mic{display:grid;place-items:center;width:46px;height:46px;border-radius:14px;color:#fff;background:linear-gradient(145deg,#fb7185,#e11d48);box-shadow:0 12px 24px -12px #e11d48}',
    '.bsk-mpanel h2{margin:14px 0 2px;font-size:18px;letter-spacing:-.01em;color:var(--text)}',
    '.bsk-mmail{margin:0;font-size:13px;color:var(--text-2)}',
    '.bsk-mpanel ul{list-style:none;margin:16px 0;padding:0;display:flex;flex-direction:column;gap:8px}',
    '.bsk-mpanel li{display:flex;gap:9px;align-items:flex-start;font-size:13px;line-height:1.4;color:var(--text)}',
    '.bsk-mpanel li svg{flex:none;margin-top:2px;color:var(--text-2)}',
    '.bsk-motif{display:flex;flex-direction:column;gap:6px;font-size:12.5px;font-weight:600;color:var(--text)}',
    '.bsk-motif textarea{resize:vertical;padding:9px 11px;border-radius:10px;border:1px solid var(--border);background:var(--surface);font:inherit;font-size:13px;color:var(--text)}',
    '.bsk-merr{margin-top:10px;font-size:12.5px;color:#be123c}',
    '.bsk-mbtns{display:flex;justify-content:flex-end;gap:10px;margin-top:18px}',
    '.bsk-danger{display:inline-flex;align-items:center;gap:7px;color:#fff!important;border:0!important;background:linear-gradient(145deg,#f43f5e,#e11d48)!important;box-shadow:0 10px 22px -12px #e11d48}',
    '.bsk-danger:disabled{opacity:.7;cursor:wait}',
    '.bsk-toast{position:fixed;left:50%;bottom:26px;z-index:2200;display:flex;align-items:center;gap:8px;padding:11px 16px;border-radius:12px;background:#0f172a;color:#fff;font-size:13px;font-weight:600;box-shadow:0 20px 40px -20px rgb(15 23 42/.7);transform:translateX(-50%);animation:bskToast .25s ease both;transition:opacity .3s}',
    '.bsk-toast svg{color:#34d399}',
    '.bsk-toast.ko svg{color:#fb7185}',
    '.bsk-toast.out{opacity:0}',
    '@keyframes bskIn{from{transform:translateY(10px) scale(.98)}to{transform:none}}',
    '@keyframes bskToast{from{transform:translate(-50%,10px)}to{transform:translateX(-50%)}}',
    '[data-motion=reduced] .bsk-mpanel,[data-motion=reduced] .bsk-toast{animation:none!important}',
    '@media (prefers-reduced-motion:reduce){.bsk-mpanel,.bsk-toast{animation:none!important}}',
    '@media (max-width:1100px){.bsk-tr{grid-template-columns:minmax(200px,2fr) minmax(130px,1.3fr) 1fr minmax(120px,1.1fr) 120px}.bsk-tr>span:nth-child(3),.bsk-tr>span:nth-child(5){display:none}}',
    '@media (max-width:760px){.bsk-kpis{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.bsk-kpi{flex-direction:column;align-items:flex-start;padding:12px 14px;gap:6px}.bsk-kic{width:34px;height:34px}.bsk-kpi b{font-size:20px}' +
      '.bsk-search{min-width:0;flex:1}.bsk-tr{grid-template-columns:minmax(0,1fr) auto;row-gap:6px}.bsk-tr.th{display:none}.bsk-tr>span:nth-child(2),.bsk-tr>span:nth-child(4){display:none}.bsk-st{grid-column:1}.bsk-act{grid-column:2;grid-row:1/span 2;align-self:center}}',
  ].join('\n');
  function ensureCss() {
    if (document.getElementById('bs-comptes-css')) return;
    var s = document.createElement('style'); s.id = 'bs-comptes-css'; s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  window.bsComptes = { monter: monter };
})();
