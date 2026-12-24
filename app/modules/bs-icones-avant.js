/* Blackstart CRM : les icônes d'avant la refonte de décembre 2026, au choix dans les Réglages (Apparence et Icônes du menu).
 *
 * Trois styles, les mêmes que dans la version classique :
 * - « Verre 3D » : images calculées dans Blender (/verre/v1) dans le menu, les titres de cartes et les chiffres ; les petites
 *   icônes des boutons sont pleines ;
 * - « Pleines » : deux tons, tables d'Iconsax lues à la demande dans /icones ;
 * - « Traits » : les tracés simples.
 * Ce module dessine seulement : le choix et son enregistrement sont dans bs-icones.js, qui l'appelle. Une icône ajoutée
 * depuis la refonte, inconnue ici, garde le dessin de la nouvelle famille. La version classique ne lui demande que l'image
 * de chaque rubrique (imageMenu), pour montrer le même menu.
 */
(function () {
  'use strict';
  if (window.bsIconesAvant) return;

  var URL_VERRE = '/verre/v1/';
  // Images en verre, par nom d'icône : i/ en couleur (64 px pour le menu, 192 px ailleurs), n/ en verre neutre à teinter.
  var IMAGES = {};
  ('activity award badge-check banknote bell book-open bookmark bot brain briefcase building calendar-check calendar-clock calendar-days calendar-plus ' +
    'camera chart-column chart-line chart-pie chart-spline circle-alert circle-check circle-dollar-sign circle-play circle-plus circle-x clipboard-list ' +
    'clock coins contact copy cpu credit-card crown database download dumbbell ear euro eye file-pen-line file-text flag flame folder-open funnel gauge ' +
    'gem gift globe graduation-cap hand-coins handshake headphones headset heart hourglass images inbox infinity key-round languages layout-dashboard ' +
    'layout-grid layout-template library lightbulb link list-checks lock mail map map-pinned megaphone message-circle messages-square mic monitor network ' +
    'package palette panel-left percent phone phone-call phone-incoming phone-off phone-outgoing plug plus presentation printer radar receipt refresh-cw ' +
    'repeat rocket rotate-ccw search send settings shapes shield-check sliders-horizontal sparkles square-check-big square-kanban square-pen star sun tag ' +
    'target thumbs-up ticket timer trending-down trending-up triangle-alert trophy upload user user-round user-round-cog user-round-plus user-round-search ' +
    'user-round-x users users-round video volume-2 wallet workflow wrench zap audio-lines door-open drama heart-handshake message-circle-question-mark ' +
    'message-square-quote package-open play shuffle sprout layers alarm-clock snowflake moon pencil log-out user-round-minus satellite id-card audio-waveform ' +
    'smartphone tablet compass footprints radio cloud server keyboard').split(' ').forEach(function (n) { IMAGES[n] = n; });
  // Autres noms des mêmes images dans le CRM.
  var ALIAS = {
    tel: 'phone', phoneCall: 'phone-call', phoneOff: 'phone-off', sms: 'message-circle', 'message-square': 'message-circle', calendar: 'calendar-days', calendrier: 'calendar-days',
    calendarClock: 'calendar-clock', 'cal-plus': 'calendar-plus', userPlus: 'user-round-plus', 'user-plus': 'user-round-plus', 'user-search': 'user-round-search', 'user-check': 'user-round',
    'user-cog': 'user-round-cog', batiment: 'building', 'building-2': 'building', fileText: 'file-text', doc: 'file-text', file: 'file-text', fileSheet: 'file-text', files: 'copy',
    card: 'credit-card', checkSquare: 'square-check-big', 'square-check': 'square-check-big', 'check-circle': 'circle-check', history: 'rotate-ccw', telecharger: 'download', 'ia-send': 'send',
    alert: 'triangle-alert', info: 'circle-alert', micro: 'mic', play: 'circle-play', lecture: 'circle-play', folder: 'folder-open', filter: 'funnel', 'list-filter': 'funnel', list: 'list-checks',
    table: 'layout-dashboard', kanban: 'square-kanban', grid: 'layout-grid', etoile: 'star', barChart: 'chart-column', 'chart-bar': 'chart-column', lineChart: 'chart-line',
    dashboard: 'layout-dashboard', sliders: 'sliders-horizontal', mapPin: 'map-pinned', 'map-pin': 'map-pinned', lien: 'link', book: 'book-open', medal: 'award', note: 'square-pen', 'sticky-note': 'square-pen', 'clipboard-check': 'clipboard-list',
    refresh: 'refresh-cw', 'rap-pourcent': 'percent', hierarchy: 'network', volume: 'volume-2', box: 'package', key: 'key-round', trendingUp: 'trending-up', trendingDown: 'trending-down', trendUp: 'trending-up', trendDown: 'trending-down',
    logout: 'log-out', check: 'circle-check', check2: 'circle-check', 'user-x': 'user-round-x', 'user-minus': 'user-round-minus', flocon: 'snowflake',
    panelLeft: 'panel-left', landmark: 'building', 'external-link': 'link',
    // Icônes des packs et de la bibliothèque deux tons.
    'wand-sparkles': 'sparkles', school: 'graduation-cap', toolbox: 'wrench', hammer: 'wrench', cog: 'settings', 'settings-2': 'sliders-horizontal', 'circle-check-big': 'circle-check',
    'scroll-text': 'file-text', 'briefcase-business': 'briefcase', 'chart-no-axes-column': 'chart-column', 'calendar-heart': 'calendar-check',
    'video-circle': 'circle-play', 'play-circle': 'circle-play', 'chat-circle-text': 'message-circle', envelope: 'mail', 'envelope-simple': 'mail', gear: 'settings', 'gear-six': 'settings',
    'map-pin-area': 'map-pinned', 'head-circuit': 'brain', waveform: 'audio-waveform', stack: 'layers',
  };
  // Image de chaque rubrique du menu.
  var MENU = {
    today: 'sun', agenda: 'calendar-days', prospects: 'users-round', leads: 'sparkles', pipeline: 'square-kanban', tasks: 'list-checks', telephone: 'phone', mail: 'mail', devis: 'file-text',
    clients: 'briefcase', payments: 'wallet', campagnes: 'megaphone', modeles: 'layout-template', contenu: 'images', sources: 'chart-pie', assistants: 'bot', automatisations: 'workflow',
    messages: 'message-circle', groupes: 'messages-square', visio: 'video', entrainement: 'mic', dashboard: 'gauge', reports: 'chart-line', carte: 'map-pinned', visiteurs: 'radar',
    comptes: 'user-round-cog', marche: 'trending-up', formations: 'circle-play', tools: 'wrench', settings: 'settings',
  };
  // Images de 64 px, assez lisibles pour le sommaire des Réglages et les onglets.
  var PETITES = 'building target palette sparkles shapes users bell database keyboard mic folder-open book-open mail file-text globe receipt'.split(' ');

  function image(nom, taille) { return URL_VERRE + 'i/' + nom + '-' + taille + '.webp'; }
  function deuxTons(nom) { return /^(ix|ph)-/.test(nom); }
  // Image en verre d'une icône : par son nom, sinon par une icône du CRM qui a le même dessin dans la nouvelle famille.
  var jumelles = null;
  function verre(nom) {
    var court = nom.replace(/^(ix|ph)-/, '');
    if (ALIAS[court] || IMAGES[court]) return ALIAS[court] || court;
    var noms = (window.bsIconesUi || {}).noms || {};
    if (!jumelles) {
      jumelles = {};
      Object.keys(noms).forEach(function (n) { var v = ALIAS[n] || IMAGES[n]; if (v && !jumelles[noms[n]]) jumelles[noms[n]] = v; });
    }
    return jumelles[nom.indexOf('ph-') === 0 ? court : noms[nom]] || '';
  }
  // Image du menu : celle de l'icône choisie si elle existe en verre, sinon celle de la rubrique. Une icône deux tons choisie
  // sans image ('') reste telle quelle.
  function imageMenu(id, choisie) { return choisie ? verre(choisie) || (deuxTons(choisie) ? '' : MENU[id]) : MENU[id]; }

  // ---------------------------------------------------------------- tables des icônes pleines
  var pleines = {}, pleinesUi = { noms: {}, svg: {} }, demande = false;
  function charger(fini) {
    if (demande || !window.BS_SERVER) return;
    demande = true;
    var reste = 2;
    ['pleines', 'pleines-ui'].forEach(function (f) {
      var s = document.createElement('script');
      s.src = '/icones/' + f + '.js?v=1';
      s.onload = s.onerror = function () {
        if (--reste) return;
        pleines = window.bsIconesPleines || pleines; pleinesUi = window.bsIconesPleinesUi || pleinesUi;
        fini();
      };
      document.head.appendChild(s);
    });
  }

  // ---------------------------------------------------------------- dessin
  // Nom de l'icône d'une rubrique : celle qui a été choisie si ce style sait la dessiner, sinon celle de la rubrique.
  function nav(id, def, choisie, forme) {
    if (choisie && (forme === 'trait' || deuxTons(choisie) || (forme === 'verre' ? verre(choisie) : pleinesUi.noms[choisie]))) return choisie;
    return forme !== 'trait' && pleines[id] ? 'pleine-' + id : def;
  }
  // Tracé d'une icône, `trace` étant celui du style « Traits ». En verre, il porte le nom de l'image que les emplacements
  // assez grands (ZONES) affichent à sa place ; ailleurs le tracé reste. '' si ce jeu ne connaît pas l'icône.
  function dessin(nom, forme, trace) {
    var rubrique = nom.indexOf('pleine-') === 0 ? nom.slice(7) : '', n = forme !== 'trait' && pleinesUi.noms[nom];
    return habiller(rubrique ? MENU[rubrique] : nom, forme, rubrique ? pleines[rubrique] : (n && pleinesUi.svg[n]) || trace);
  }
  function habiller(nom, forme, traces) {
    var v = forme === 'verre' && traces && nom && verre(nom);
    return v ? '<g data-v="' + v + '">' + traces + '</g>' : traces || '';
  }

  // ---------------------------------------------------------------- styles
  var VERRE = 'html[data-bsi-jeu="avant"][data-bsi-forme="verre"] ', BLANC = 'filter:grayscale(1) contrast(.5) brightness(2.1)';
  // Emplacements assez grands pour une image, avec sa taille (0 : celle de l'icône) et la marge qui garde la mise en page en place.
  var ZONES = [
    ['.card-icon:not(.tuile)', 40, -6], ['.avec-icone:not(.chiffre) > .kpi-icon', 42, -7], ['.chiffre.avec-icone > .kpi-icon', 48, -7],
    ['.card-icon.tuile', 40, -2], ['.modal-icon', 42, -3], ['.empty-icon', 56, -4], ['.bsau-ic', 34, -4], ['.bsm-av-grp', 0, 0], ['.bsi-cur', 26, 0], ['.bsi-big', 52, 0], ['.bsi-pk-s i', 16, 0],
    ['.sb-replier', 28, -4], ['.bsas-tete', 36, -4], ['.bsas-intro', 60, 0], ['.bsasp-carte', 34, -5], ['.bsent-tuile', 32, -5], ['.bscal-stats li', 32, -2], ['.rec-orb', 52, 0],
  ];
  var TOUTES = ':is(' + ZONES.map(function (z) { return z[0]; }).join(',') + ')';
  function css() {
    var petites = VERRE + ':is(.sn-item,.tab)>svg:has(>:is(' + PETITES.map(function (n) { return '[data-v="' + n + '"]'; }).join(',') + '))';
    return [
      // Icônes de la nouvelle famille affichées dans ce jeu : en deux tons, comme les pleines.
      'html[data-bsi-jeu="avant"]:not([data-bsi-forme="trait"]) .ph-ton{display:inline;opacity:.35}',
      VERRE + TOUTES + '>svg:has(>[data-v]){flex:none;background:var(--u) center/contain no-repeat}',
      VERRE + TOUTES + '>svg>[data-v]{display:none}',
      // L'image remplace la tuile qui entoure l'icône.
      VERRE + ':is(.card-icon.tuile,.modal-icon,.empty-icon,.bsm-av-grp,.bsi-cur,.bsi-big,.bsi-pk-s i):has(>svg>[data-v]){background:none;border-color:transparent}',
      VERRE + '.bsm-av-grp>svg:has(>[data-v]){width:88%;height:88%}',
      petites + '{width:22px;height:22px;margin:-2px;background:var(--u) center/contain no-repeat}', petites + '>[data-v]{display:none}',
      // Menu : un peu plus grandes que les tracés qu'elles remplacent, blanches sur la pastille de la page ouverte.
      VERRE + '.sidebar .nav-item[data-nav] .ic{width:28px;height:28px;margin:0 -4px}',
      VERRE + '.bottom-nav .bn-item .ic{width:28px;height:28px;margin:-2px}', VERRE + '.mm-item .ic{width:32px;height:32px;margin:-4px 0 -6px}',
    ].concat(ZONES.filter(function (z) { return z[1]; }).map(function (z) {
      return VERRE + z[0] + '>svg:has(>[data-v]){width:' + z[1] + 'px;height:' + z[1] + 'px;margin:' + z[2] + 'px}';
    }), [
      '@media (max-width:700px){' + VERRE + '.chiffre.avec-icone > .kpi-icon>svg:has(>[data-v]){width:40px;height:40px;margin:-6px}}',
    ], Object.keys(IMAGES).map(function (n) {
      return VERRE + TOUTES + '>svg:has(>[data-v="' + n + '"]){--u:url(' + image(n, 192) + ')}';
    }), PETITES.map(function (n) {
      return VERRE + ':is(.sn-item,.tab)>svg:has(>[data-v="' + n + '"]){--u:url(' + image(n, 64) + ')}';
    })).join('\n');
  }
  // Menu en verre. Une couleur choisie (accent, multicolore, personnalisée ou par rubrique) teinte le verre neutre.
  function cssMenu(choisies, couleur) {
    var regles = [], menu = VERRE + ':is(.sidebar,.bottom-nav,.mobile-menu-grid) ';
    Object.keys(MENU).forEach(function (id) {
      var img = imageMenu(id, choisies[id]), c = couleur(id), ic = menu + '[data-nav="' + id + '"] .ic';
      if (!img) return;
      regles.push(ic + '>*{display:none}' + ic + '{background:url(' + image(img, 64) + ') center/contain no-repeat}');
      if (c) regles.push(ic + '{--u:url(' + URL_VERRE + 'n/' + img + '-64.webp);--c:' + c + ';background:var(--u) center/contain no-repeat,linear-gradient(45deg,color-mix(in srgb,var(--c) 82%,#1b1464),var(--c) 45%,color-mix(in srgb,var(--c) 70%,#fff));background-blend-mode:hard-light;-webkit-mask:var(--u) center/contain no-repeat;mask:var(--u) center/contain no-repeat}');
      regles.push(VERRE + '.sidebar [data-nav="' + id + '"].active .ic{background:url(' + URL_VERRE + 'n/' + img + '-64.webp) center/contain no-repeat;-webkit-mask:none;mask:none;' + BLANC + '}');
    });
    // Téléphone : le bouton « Menu » n'a pas de rubrique à lui.
    var plus = VERRE + '.bottom-nav .bn-item:not([data-nav]) .ic';
    return regles.concat(plus + '{background:url(' + image('layout-grid', 64) + ') center/contain no-repeat}', plus + '>*{display:none}').join('\n');
  }

  window.bsIconesAvant = {
    nav: nav, dessin: dessin, charger: charger, css: css, cssMenu: cssMenu, imageMenu: imageMenu,
    image: function (id, choisie) { var i = imageMenu(id, choisie); return i ? image(i, 64) : ''; },
  };
})();
