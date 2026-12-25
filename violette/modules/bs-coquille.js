/* Blackstart CRM : coquille de l'interface (menu, barre du haut, téléphone, recherche, notifications, infobulles).
 *
 * Le cœur (core/app.min.js) affiche les pages et les fenêtres ; tout ce qui les entoure est ici. Il transmet ses outils
 * (h, états, composants) à brancher(), puis affiche Menu, Entete, Onglets, MenuMobile et Recherche.
 * Styles : styles/coquille.css.
 *
 * Pour les pages :
 *   bsCoquille.actionsPage('reports', function () { return [{ label, icon, onClick }]; })  ajoute des lignes au menu « … »
 *   #tb-contexte                                                                          place réservée aux filtres de la page
 */
(function () {
  'use strict';
  if (window.bsCoquille) return;
  var N = null;
  var CLE_GROUPES = 'bs-menu-groupes', CLE_LUES = 'bs-notifs-lues', CLE_RECENTS = 'bs-recents';
  // Groupes repliés tant que la personne n'a rien choisi : le menu reste court, tout reste à un clic.
  var FERMES = { 'Marketing': 1, 'Automatisation': 1, 'Équipe': 1 };
  // Compteurs qui demandent une action (retards, messages) ; les autres informent seulement.
  var URGENTS = { agenda: 1, tasks: 1, payments: 1, messages: 1, groupes: 1, visio: 1 };
  var B = 'M2.25 0H17.84C25.59 0 29.98 -4.08 29.98 -9.87C29.98 -14.81 26.62 -18 22.27 -18.28V-18.33C26.2 -19.2 28.76 -22.03 28.76 -26.06C28.76 -31.29 24.54 -34.92 16.78 -34.92H2.25ZM10.48 -6.47V-14.6H16.5C19.52 -14.6 21.38 -13.01 21.38 -10.48C21.38 -7.97 19.5 -6.47 16.45 -6.47ZM10.48 -20.74V-28.45H15.98C18.68 -28.45 20.34 -26.95 20.34 -24.61C20.34 -22.24 18.68 -20.74 15.98 -20.74Z';

  /* ---------------- Outils ---------------- */
  // el('div', { class: 'x' }, enfant, enfant…) : le cœur attend les enfants dans les propriétés et la clé à part.
  function el(type, props) {
    var p = {}, cle, enfants = Array.prototype.slice.call(arguments, 2);
    for (var k in props) { if (k === 'key') cle = props[k]; else p[k] = props[k]; }
    if (enfants.length) p.children = enfants.length === 1 ? enfants[0] : enfants;
    return N.h(type, p, cle);
  }
  function ic(nom, taille, classe) { return el(N.Icone, { name: nom, size: taille || 18, class: classe || '' }); }
  // Les mêmes, pour les modules de app/ qui écrivent leur page en HTML. Dans cette version, un titre de page n'a pas d'icône.
  function svg(nom, taille, classe) {
    var x = N.dessinIcone({ name: nom, size: taille || 18, class: classe || '' }).props;
    return '<svg class="' + x.class.trim() + '" width="' + x.width + '" height="' + x.height + '" viewBox="' + x.viewBox + '" fill="none" stroke="currentColor" stroke-width="' + x['stroke-width'] + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + x.dangerouslySetInnerHTML.__html + '</svg>';
  }
  function pageIcone() { return ''; }
  function PageIcone() { return null; }
  // Page vide (N.Vide) : l'icône, dans une pastille.
  function DessinVide(p) { return el('span', { class: 'empty-icon' }, ic(p.icon, 22)); }
  // Une carte de chiffre en HTML, comme N.Kpi. « cle » la garde en place d'un dessin à l'autre.
  function kpi(o) {
    return '<div class="kpi' + (o.icone ? ' avec-icone' : '') + '"' + (o.cle ? ' data-kpi="' + o.cle + '"' : '') + '>' +
      (o.icone ? '<span class="kpi-icon">' + svg(o.icone, 28) + '</span>' : '') + '<div class="kpi-corps"><span class="kpi-label">' + o.label + '</span><div class="kpi-value">' + o.valeur + '</div>' +
      (o.sub ? '<div class="kpi-foot"><span class="kpi-sub">' + o.sub + '</span></div>' : '') + '</div></div>';
  }
  function lire(cle, defaut) { try { return JSON.parse(localStorage.getItem(cle)) || defaut; } catch (e) { return defaut; } }
  function garder(cle, valeur) { try { localStorage.setItem(cle, JSON.stringify(valeur)); } catch (e) { /* stockage bloqué */ } }
  function anglais(s) { return window.bsLangue ? window.bsLangue.t(s) : s; }
  function touche(k) { return (/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ ' : 'Ctrl ') + k; }

  var PALIERS = window.matchMedia ? [matchMedia('(min-width: 768px)'), matchMedia('(min-width: 1024px)')] : null;
  function formatActuel() { return !PALIERS || PALIERS[1].matches ? 'ordinateur' : PALIERS[0].matches ? 'tablette' : 'telephone'; }
  function useFormat() {
    var e = N.useState(formatActuel()), poser = e[1];
    N.useEffect(function () {
      if (!PALIERS) return;
      function suivre() { poser(formatActuel()); }
      PALIERS.forEach(function (m) { m.addEventListener('change', suivre); });
      return function () { PALIERS.forEach(function (m) { m.removeEventListener('change', suivre); }); };
    }, []);
    return e[0];
  }
  // Redessine quand un évènement de la fenêtre arrive (photo changée, droits modifiés…).
  function useEvenement(nom) {
    var e = N.useState(0), poser = e[1];
    N.useEffect(function () {
      function suivre() { poser(function (n) { return n + 1; }); }
      window.addEventListener(nom, suivre);
      return function () { window.removeEventListener(nom, suivre); };
    }, [nom]);
  }

  /* ---------------- Rubriques ---------------- */
  // L'ordre du menu dans cette version ; une rubrique qui n'y est pas garde le groupe que le cœur lui donne.
  var ORDRE = {
    'Pilotage': ['dashboard', 'today', 'agenda', 'tasks'],
    'Prospection': ['prospects', 'leads', 'pipeline', 'telephone', 'mail', 'entrainement'],
    'Ventes': ['devis', 'clients', 'payments']
  };
  function groupes() {
    var liste = Object.keys(ORDRE).map(function (nom) { return { nom: nom, pages: [] }; }), nom = '';
    function dans(n) { var g = liste.filter(function (x) { return x.nom === n; })[0]; if (!g) liste.push(g = { nom: n, pages: [] }); return g; }
    N.menuAutorise(N.rubriques).forEach(function (r) {
      if (r.group) { nom = r.group; dans(nom); return; }
      dans(Object.keys(ORDRE).filter(function (n) { return ORDRE[n].indexOf(r.id) >= 0; })[0] || nom).pages.push(r);
    });
    liste.forEach(function (g) {
      var o = ORDRE[g.nom]; if (!o) return;
      function rang(r) { var i = o.indexOf(r.id); return i < 0 ? o.length : i; }
      g.pages.sort(function (a, b) { return rang(a) - rang(b); });
    });
    liste = liste.filter(function (g) { return g.pages.length; });
    var bas = N.rubriquesBas.filter(function (r) { return N.autorise(r.id); });
    if (bas.length) liste.push({ nom: 'Ressources', pages: bas });
    return liste;
  }
  function groupeDe(page) {
    var g = groupes().filter(function (x) { return x.pages.some(function (r) { return r.id === page; }); })[0];
    return g ? g.nom : '';
  }
  function pages() { return groupes().reduce(function (l, g) { return l.concat(g.pages); }, []); }
  function utiliserRubriques() { N.useStore(N.ecran, function (r) { return r.bsIc; }); N.useStore(N.ecran, function (r) { return r.bsAcces; }); }

  /* ---------------- Compte ---------------- */
  function profil() {
    var u = window.bsEquipe && window.bsEquipe.utilisateur ? window.bsEquipe.utilisateur() : null;
    var soc = N.donnees.get().companyInfo || {};
    var nom = u ? u.name : (String(soc.expediteur || '').split(/\s[—-]\s/)[0].trim() || soc.nom || 'Mon espace');
    var role = u ? (u.poste || (u.role === 'admin' ? 'Admin' : 'Membre')) : 'Sur cet appareil';
    return { nom: nom, role: role, societe: soc.nom || '', photo: u && u.photo ? window.bsEquipe.photoUrl(u.id, u.photo) : '' };
  }
  function initiales(n) { return String(n || '?').trim().split(/\s+/).slice(0, 2).map(function (m) { return m.charAt(0).toUpperCase(); }).join('') || '?'; }
  function Photo(p) {
    return el('span', { class: 'photo-moi', style: p.profil.photo ? { backgroundImage: 'url("' + p.profil.photo + '")' } : undefined, 'aria-hidden': 'true' }, p.profil.photo ? '' : initiales(p.profil.nom));
  }
  function ouvrirCompte(ev) { if (window.bsEquipe && window.bsEquipe.menuCompte) window.bsEquipe.menuCompte(ev.currentTarget); }
  function useProfil() { useEvenement('bs:profil'); useEvenement('bs:acces-change'); N.useStore(N.donnees, function (d) { return d.companyInfo; }); return profil(); }

  /* ---------------- Menu ---------------- */
  function Marque() {
    return el('button', { type: 'button', class: 'brand', onClick: function () { N.aller(window.bsAcces ? window.bsAcces.accueil() : 'today'); }, 'aria-label': 'Blackstart AI' },
      el('span', { class: 'brand-mark' }, el('svg', { viewBox: '0 -36 32 37', 'aria-hidden': 'true' },
        el('defs', {}, el('linearGradient', { id: 'bsB', x1: '0', y1: '0', x2: '1', y2: '1' },
          el('stop', { offset: '.08', 'stop-color': '#4A4CFF' }), el('stop', { offset: '.6', 'stop-color': '#8B50F2' }), el('stop', { offset: '1', 'stop-color': '#CF5BC4' }))),
        el('path', { d: B, fill: 'url(#bsB)' }))),
      el('span', { class: 'brand-text', translate: 'no' }, el('span', { class: 'brand-name' }, 'BlackStart'), el('span', { class: 'brand-sub' }, 'AI CRM')));
  }

  function Rubrique(p) {
    var r = p.rubrique, n = p.compte, active = p.active, chaud = URGENTS[r.id];
    return el('button', {
      type: 'button', class: N.classes('nav-item', active && 'active'), 'data-nav': r.id, onClick: p.onClick, 'aria-current': active ? 'page' : undefined,
      title: p.replie ? r.label : undefined, 'data-cote': p.replie ? 'droite' : undefined
    }, ic(N.icone(r), 18), el('span', { class: 'nav-label' }, r.label),
    n > 0 ? el('span', { class: N.classes('nav-count', chaud && 'hot') }, n > 99 ? '99+' : n) : null,
    n > 0 ? el('span', { class: N.classes('nav-dot', !chaud && 'calme') }) : null);
  }

  function Menu() {
    utiliserRubriques();
    var page = N.useStore(N.ecran, function (r) { return r.page; }), dessus = N.useStore(N.ecran, function (r) { return !!r.menuOuvert; });
    var reglages = N.useStore(N.apparence), format = useFormat(), compte = N.compteurs();
    var m = N.useState(function () { return lire(CLE_GROUPES, {}); }), memoire = m[0], poserMemoire = m[1];
    var liste = N.useRef(null);
    var absent = format === 'telephone' && reglages.nav !== 'vertical';
    var haut = format === 'ordinateur' && reglages.nav === 'horizontal';
    var parDessus = format === 'tablette' && dessus;
    var replie = !haut && !parDessus && (format === 'ordinateur' ? reglages.sidebar === 'collapsed' : true);

    // La rubrique ouverte est amenée à l'écran, sans défilement animé.
    N.useLayoutEffect(function () {
      var boite = liste.current, a = boite && boite.querySelector('.nav-item.active');
      if (!a) return;
      function montrer() {
        if (haut) { if (a.scrollIntoView) a.scrollIntoView({ block: 'nearest', inline: 'center' }); return; }
        var y = a.getBoundingClientRect().top - boite.getBoundingClientRect().top + boite.scrollTop, marge = 46;
        if (y - marge < boite.scrollTop || y + a.offsetHeight + marge > boite.scrollTop + boite.clientHeight) boite.scrollTop = y - boite.clientHeight / 2;
      }
      montrer();
      var t = setTimeout(function () { if (a.isConnected) montrer(); }, 260); // groupe qui vient de s'ouvrir
      return function () { clearTimeout(t); };
    }, [page, absent, haut, parDessus]);

    // Ouvert par-dessus la page (tablette), le menu se referme en touchant la page ou avec Échap.
    N.useEffect(function () {
      if (!parDessus) return;
      function clavier(e) { if (e.key === 'Escape') N.ecran.set({ menuOuvert: false }); }
      document.addEventListener('keydown', clavier);
      return function () { document.removeEventListener('keydown', clavier); };
    }, [parDessus]);

    if (absent) return null;
    function basculer(nom, ouvert) { var s = {}; for (var k in memoire) s[k] = memoire[k]; s[nom] = !ouvert; poserMemoire(s); garder(CLE_GROUPES, s); }
    function ouvrirPage(id) { return function () { N.ecran.set({ menuOuvert: false }); N.aller(id); }; }
    var menu = el('aside', { key: 'menu', class: N.classes('sidebar', replie && 'collapsed', parDessus && 'par-dessus') },
      el('div', { class: 'sb-brand' }, el(Marque, {})),
      el('nav', { class: 'sb-scroll', ref: liste, 'aria-label': 'Navigation principale' }, groupes().map(function (g) {
        var ici = g.pages.some(function (r) { return r.id === page; });
        var ouvert = replie || haut || ici || (memoire[g.nom] == null ? !FERMES[g.nom] : memoire[g.nom]);
        var attente = g.pages.reduce(function (s, r) { return s + (compte[r.id] || 0); }, 0);
        var urgent = g.pages.some(function (r) { return URGENTS[r.id] && compte[r.id] > 0; });
        return el('div', { class: 'sb-groupe', key: g.nom },
          el('button', { type: 'button', class: 'nav-group-label', 'aria-expanded': String(!!ouvert), tabIndex: replie ? -1 : undefined, onClick: function () { basculer(g.nom, ouvert); } },
            el('span', {}, g.nom), !ouvert && attente > 0 ? el('span', { class: N.classes('nav-count', urgent && 'hot') }, attente) : null, ic('chevronDown', 12, 'nav-chevron')),
          el('div', { class: N.classes('sb-liste', !ouvert && 'ferme') }, el('div', {}, g.pages.map(function (r) {
            return el(Rubrique, { key: r.id, rubrique: r, active: r.id === page, compte: compte[r.id] || 0, replie: replie, onClick: ouvrirPage(r.id) });
          }))));
      })),
      el(Objectif, {}), el(CarteCompte, { replie: replie }));
    if (!parDessus) return menu;
    return [el('div', { key: 'place', class: 'sb-place' }), el('div', { key: 'voile', class: 'sb-voile', onClick: function () { N.ecran.set({ menuOuvert: false }); } }), menu];
  }

  // Bas du menu : où en est la semaine, avec le bouton qui fait avancer.
  function Objectif() {
    var d = N.useStore(N.donnees), jour = N.aujourdhui();
    var appels = N.useMemo(function () { return N.periode(d.prospects, 'week').appels; }, [d.prospects, jour]);
    var cible = Number(d.settings.targetCallsWeek) || 0, file = N.aAppeler(d.prospects).length;
    if (!cible || !N.autorise('today')) return null;
    var part = Math.min(100, Math.round(appels / cible * 100));
    return el('div', { class: 'sb-pied' }, el('section', { class: 'sb-objectif' },
      el('div', { class: 'sb-obj-tete' },
        el('svg', { class: 'ic', width: 26, height: 26, viewBox: '0 0 26 26', fill: 'none', 'aria-hidden': 'true' },
          el('defs', {}, el('linearGradient', { id: 'bsObj', x1: '0', y1: '0', x2: '1', y2: '1' }, el('stop', { offset: '0', 'stop-color': '#5B8BFF' }), el('stop', { offset: '.5', 'stop-color': '#9A6BFF' }), el('stop', { offset: '1', 'stop-color': '#E070C8' }))),
          el('g', { stroke: 'url(#bsObj)', 'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
            el('path', { d: 'M22.6 9.3A10.4 10.4 0 1 1 16.7 3.4' }), el('path', { d: 'M17.6 11.4A5 5 0 1 1 14.6 8.4' }), el('path', { d: 'M13 13 20 6m0 0V2.6M20 6h3.4' }))),
        el('div', {}, el('b', {}, part >= 100 ? 'Objectif atteint' : 'Objectif de la semaine'), el('span', {}, appels + ' / ' + cible + ' appels'))),
      el('div', { class: 'sb-obj-barre', role: 'progressbar', 'aria-label': 'Objectif de la semaine', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': part }, el('i', { style: { width: part + '%' } })),
      file ? el(N.Bouton, { variant: 'primary', size: 'sm', onClick: function () { N.session(); }, title: N.pluriel(file, 'prospect') + ' à appeler' }, 'Lancer la session')
        : el(N.Bouton, { variant: 'primary', size: 'sm', onClick: function () { N.ouvrir('prospectForm'); } }, 'Nouveau prospect'),
      N.autorise('dashboard') ? el('button', { type: 'button', class: 'sb-obj-lien', onClick: function () { N.aller('dashboard'); } }, el('span', {}, 'Voir le tableau de bord'), ic('arrowRight', 13)) : null));
  }

  function CarteCompte(p) {
    var moi = useProfil();
    return el('button', { type: 'button', class: 'bs-moi', onClick: ouvrirCompte, 'aria-haspopup': 'menu', 'aria-expanded': 'false', title: p.replie ? moi.nom : undefined, 'aria-label': 'Mon compte', 'data-cote': 'droite' },
      el(Photo, { profil: moi }),
      el('span', { class: 'nm' }, el('b', { translate: 'no' }, moi.nom), el('small', {}, el('span', {}, moi.role), moi.societe ? el('span', { translate: 'no' }, ' · ' + moi.societe) : null)),
      ic('moreV', 18));
  }

  /* ---------------- Barre du haut ---------------- */
  var ETATS = {
    ok: ['Synchronisé', 'Toutes les modifications sont enregistrées'],
    pending: ['Enregistrement…', 'Vos dernières modifications partent vers le serveur'],
    offline: ['Hors connexion', 'Vos modifications partiront dès le retour du réseau'],
    error: ['Échec de l’enregistrement', 'Nouvel essai en cours'],
    expired: ['Session expirée', 'Reconnexion en cours'],
    local: ['Enregistré', 'Les données sont gardées dans ce navigateur']
  };
  function useEtat() {
    var probleme = N.useStore(N.donnees, function (d) { return d.saveError; });
    function actuel() { return window.bsEquipe && window.bsEquipe.serveur ? window.bsEquipe.etat().statut : 'local'; }
    var e = N.useState(actuel()), poser = e[1];
    N.useEffect(function () {
      if (!window.bsEquipe || !window.bsEquipe.ecouter) return;
      var t = 0;
      // « Enregistrement… » seulement s'il dure : sinon la pastille clignoterait à chaque modification.
      var fin = window.bsEquipe.ecouter(function () {
        var s = actuel(); clearTimeout(t);
        if (s === 'pending') t = setTimeout(function () { poser(actuel()); }, 900); else poser(s);
      });
      return function () { clearTimeout(t); fin(); };
    }, []);
    if (probleme) return { cle: 'error', texte: 'Sauvegarde', detail: probleme };
    var s = ETATS[e[0]] || ETATS.ok;
    return { cle: e[0] === 'local' ? 'ok' : e[0], texte: s[0], detail: s[1] };
  }

  var ACTIONS_PAGE = {};
  function copierLien() {
    var lien = location.origin === 'null' ? location.href : location.origin + location.pathname + location.hash;
    var fait = function () { N.avis('Lien copié'); }, rate = function () { N.avis('Copie impossible dans ce navigateur', { tone: 'error' }); };
    if (navigator.clipboard) navigator.clipboard.writeText(lien).then(fait, rate); else rate();
  }
  function pleinEcran() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () { N.avis('Plein écran refusé par le navigateur', { tone: 'error' }); });
  }
  function menuPage(page) {
    var propres = [];
    try { propres = ACTIONS_PAGE[page] ? ACTIONS_PAGE[page]() || [] : []; } catch (e) { console.error(e); }
    return propres.concat(propres.length ? ['-'] : [], outilsPage());
  }
  function outilsPage() {
    return [
      { label: 'Copier le lien de la page', icon: 'link', onClick: copierLien },
      { label: 'Imprimer la page', icon: 'printer', onClick: function () { window.print(); } },
      { label: 'Plein écran', icon: 'maximize', onClick: pleinEcran }
    ];
  }
  // Quand la barre du haut est trop étroite pour le menu « … », le menu du compte reprend ses lignes (bs-serveur.js).
  function outils() {
    var b = document.querySelector('.tb-page');
    return b && b.offsetParent ? [] : outilsPage();
  }
  function creations() {
    return [
      { label: 'Nouveau prospect', icon: 'userPlus', hint: 'N', onClick: function () { N.ouvrir('prospectForm'); } },
      { label: 'Nouveau devis', icon: 'fileText', onClick: function () { N.ouvrir('devisForm'); } },
      { label: 'Nouvelle facture', icon: 'receipt', onClick: function () { N.ouvrir('factureForm'); } },
      { label: 'Nouvelle tâche', icon: 'checkSquare', hint: 'T', onClick: function () { N.ouvrir('taskForm'); } },
      { label: 'Planifier un créneau', icon: 'calendarClock', onClick: function () { N.ouvrir('schedule', {}); } },
      '-',
      { label: 'Importer des leads', icon: 'upload', onClick: function () { N.ouvrir('import'); } }
    ];
  }

  function Entete() {
    var page = N.useStore(N.ecran, function (r) { return r.page; }), notifs = N.useStore(N.ecran, function (r) { return r.notifs; }), dessus = N.useStore(N.ecran, function (r) { return !!r.menuOuvert; });
    var reglages = N.useStore(N.apparence), format = useFormat(), etat = useEtat(), moi = useProfil();
    utiliserRubriques();
    var liste = useNotifications(), nouveaux = liste.filter(function (n) { return !n.lue; }).length, sombre = N.sombre();
    function replier() {
      if (format === 'ordinateur') N.regler({ sidebar: reglages.sidebar === 'collapsed' ? 'expanded' : 'collapsed' });
      else N.ecran.set({ menuOuvert: !dessus });
    }
    var ferme = format === 'ordinateur' ? reglages.sidebar === 'collapsed' : !dessus;
    var horizontal = format === 'ordinateur' && reglages.nav === 'horizontal';
    return el('header', { class: 'topbar' }, el('div', { class: 'tb-ligne' },
      el('div', { class: 'tb-gauche' },
        horizontal || format === 'telephone' ? null : el(N.BoutonIcone, { class: 'tb-replier', icon: 'panelLeft', size: 18, label: ferme ? 'Déplier le menu' : 'Replier le menu', 'aria-expanded': String(!ferme), onClick: replier }),
        format === 'telephone' ? el('span', { class: 'tb-titre' }, N.libelles[page]) : null,
        el('nav', { class: 'tb-fil', 'aria-label': 'Emplacement' }, el('span', {}, groupeDe(page)), el('i', { 'aria-hidden': 'true' }, '/'), el('b', {}, N.libelles[page])),
        el('span', { class: N.classes('tb-etat', etat.cle), title: etat.detail, 'data-cote': etat.cle === 'ok' ? undefined : 'bas', role: 'status' }, el('i', {}), el('span', {}, etat.texte)),
        el('span', { class: 'tb-page' }, el(N.MenuDeroulant, { align: 'left', width: 236, items: menuPage(page), trigger: el(N.BoutonIcone, { icon: 'more', size: 18, label: 'Actions de la page' }) }))),
      el('div', { class: 'tb-droite' },
        el('button', { type: 'button', class: 'topbar-search', onClick: function () { N.ecran.set({ palette: true }); }, 'aria-label': 'Rechercher' }, ic('search', 16), el('span', {}, 'Rechercher un prospect, un devis, une action…'), el(N.Touche, {}, touche('K'))),
        el(N.BoutonIcone, { class: 'tb-petite', icon: 'search', size: 19, label: 'Rechercher', onClick: function () { N.ecran.set({ palette: true }); } }),
        el('div', { class: 'tb-contexte', id: 'tb-contexte' }),
        el('button', {
          type: 'button', class: 'icon-btn tb-cloche', 'aria-haspopup': 'dialog', 'aria-expanded': String(!!notifs), title: nouveaux ? N.pluriel(nouveaux, 'nouvelle notification', 'nouvelles notifications') : 'Notifications', 'aria-label': 'Notifications',
          onClick: function (ev) { var r = ev.currentTarget.getBoundingClientRect(); N.ecran.set({ notifs: notifs ? null : { droite: Math.max(12, window.innerWidth - r.right - 60), haut: r.bottom + 10 } }); }
        }, ic('bell', 19), nouveaux ? el('span', { class: 'tb-point' }) : null),
        el(N.BoutonIcone, { class: 'tb-theme', icon: sombre ? 'sun' : 'moon', size: 19, label: sombre ? 'Passer en mode clair' : 'Passer en mode sombre', onClick: function () { N.regler({ scheme: sombre ? 'light' : 'dark' }); } }),
        el('span', { class: 'tb-aide' }, el(N.MenuDeroulant, {
          width: 230, trigger: el(N.BoutonIcone, { icon: 'help', size: 19, label: 'Aide' }), items: [
            { label: 'Raccourcis clavier', icon: 'keyboard', hint: '?', onClick: function () { N.ouvrir('shortcuts'); } },
            N.autorise('formations') ? { label: 'Formations', icon: 'graduation-cap', onClick: function () { N.aller('formations'); } } : null,
            { label: 'Personnaliser l’apparence', icon: 'palette', onClick: function () { N.aller('settings'); } }
          ]
        })),
        el('span', { class: 'tb-creer' }, el(N.MenuDeroulant, { width: 232, items: creations(), trigger: el(N.Bouton, { variant: 'primary', icon: 'plus' }, 'Créer') })),
        el('button', { type: 'button', class: 'tb-moi', onClick: ouvrirCompte, 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'Mon compte' }, el(Photo, { profil: moi })))),
    notifs ? el(Notifications, { place: notifs, liste: liste }) : null);
  }

  /* ---------------- Notifications ---------------- */
  // Uniquement ce qui existe dans le CRM : retards, rendez-vous du jour, impayés, devis expirés, messages non lus.
  function notifications(d, compte, lues) {
    var jour = N.aujourdhui(), l = [];
    function ajouter(id, groupe, ton, icone, titre, texte, action) { l.push({ id: id, groupe: groupe, ton: ton, icone: icone, titre: titre, texte: texte, action: action, lue: !!lues[id] }); }
    function parties() { return Array.prototype.filter.call(arguments, Boolean).join(' · '); }
    if (N.autorise('prospects')) N.aAppeler(d.prospects).forEach(function (p) {
      var fiche = function () { N.ouvrir('prospect', { id: p.id }); };
      if (p.prochaineRelance < jour) ajouter('r' + p.id + p.prochaineRelance, 'En retard', 'rose', 'alarm-clock', p.entreprise, parties('Relance en retard', N.relatif(p.prochaineRelance)), fiche);
      else if (p.prochaineRelanceHeure) ajouter('r' + p.id + p.prochaineRelance + p.prochaineRelanceHeure, 'Aujourd’hui', 'violet', 'phoneCall', p.entreprise, parties('Appel prévu', p.prochaineRelanceHeure, p.contact), fiche);
    });
    if (N.autorise('tasks')) d.tasks.forEach(function (t) {
      if (t.done || !t.due || t.due > jour) return;
      var retard = t.due < jour;
      ajouter('t' + t.id + t.due, retard ? 'En retard' : 'Aujourd’hui', retard ? 'orange' : 'blue', 'checkSquare', t.title, parties(retard ? 'Tâche en retard' : 'Tâche du jour', retard ? N.relatif(t.due) : t.heure), function () { N.ouvrir('taskForm', { id: t.id }); });
    });
    if (N.autorise('devis')) {
      d.factures.forEach(function (f) {
        if (N.enRetard(f)) ajouter('f' + f.id + f.dateEcheance, 'En retard', 'amber', 'receipt', f.numero + ' : ' + (f.clientNom || ''), parties('Facture impayée', N.argentExact(N.total(f.lignes, f.remise).totalTTC, f), N.relatif(f.dateEcheance)), function () { N.ouvrir('facture', { id: f.id }); });
      });
      d.devisList.forEach(function (q) {
        if (q.statut === 'envoye' && q.dateValidite && q.dateValidite < jour) ajouter('q' + q.id + q.dateValidite, 'En retard', 'slate', 'fileText', q.numero + ' : ' + (q.clientNom || ''), parties('Devis expiré', N.relatif(q.dateValidite)), function () { N.ouvrir('devis', { id: q.id }); });
      });
    }
    function equipe(id, n, icone, un, plusieurs, page) { if (n > 0 && N.autorise(page)) ajouter(id + n, 'Équipe et automatisations', 'violet', icone, N.pluriel(n, un, plusieurs), 'Ouvrir', function () { N.aller(page); }); }
    equipe('m', compte.messages, 'message-circle', 'message non lu', 'messages non lus', 'messages');
    equipe('g', compte.groupes, 'users-round', 'message de groupe non lu', 'messages de groupe non lus', 'groupes');
    equipe('v', compte.visio, 'video', 'visio en cours', 'visios en cours', 'visio');
    equipe('c' + jour, compte.campagnes, 'megaphone', 'e-mail de campagne à envoyer', 'e-mails de campagne à envoyer', 'campagnes');
    return l;
  }
  function useNotifications() {
    var d = N.useStore(N.donnees), compte = N.compteurs(), lues = N.useStore(N.ecran, function (r) { return r.notifsLues; });
    N.useStore(N.ecran, function (r) { return r.bsAcces; });
    return N.useMemo(function () { return notifications(d, compte, lues); }, [d, lues, compte.messages, compte.groupes, compte.visio, compte.campagnes, N.aujourdhui()]);
  }
  function marquer(liste, ids) {
    var lues = {}, avant = N.ecran.get().notifsLues || {};
    // On n'oublie que ce qui n'est plus d'actualité.
    liste.forEach(function (n) { if (avant[n.id]) lues[n.id] = 1; });
    ids.forEach(function (id) { lues[id] = 1; });
    garder(CLE_LUES, lues); N.ecran.set({ notifsLues: lues });
  }
  function Notifications(p) {
    var o = N.useState('toutes'), onglet = o[0], boite = N.useRef(null), liste = p.liste;
    var nouvelles = liste.filter(function (n) { return !n.lue; }), vues = onglet === 'nouvelles' ? nouvelles : liste, max = 40;
    function fermer() { N.ecran.set({ notifs: null }); }
    N.useEffect(function () {
      if (boite.current) boite.current.focus({ preventScroll: true });
      function dehors(e) { if (boite.current && !boite.current.contains(e.target) && !(e.target.closest && e.target.closest('.tb-cloche'))) fermer(); }
      function clavier(e) { if (e.key === 'Escape') { e.stopPropagation(); fermer(); var c = document.querySelector('.tb-cloche'); if (c) c.focus(); } }
      document.addEventListener('pointerdown', dehors, true); document.addEventListener('keydown', clavier, true); window.addEventListener('resize', fermer);
      return function () { document.removeEventListener('pointerdown', dehors, true); document.removeEventListener('keydown', clavier, true); window.removeEventListener('resize', fermer); };
    }, []);
    var groupe = null;
    return N.portail(el('section', { class: 'notifs', ref: boite, role: 'dialog', 'aria-label': 'Notifications', tabIndex: -1, style: { top: p.place.haut + 'px', right: p.place.droite + 'px' } },
      el('header', { class: 'notifs-tete' }, el('h2', {}, 'Notifications'),
        nouvelles.length ? el(N.Bouton, { size: 'sm', variant: 'ghost', icon: 'check', onClick: function () { marquer(liste, liste.map(function (n) { return n.id; })); } }, 'Tout marquer comme lu') : null),
      el('div', { class: 'notifs-onglets' }, el(N.Segments, { size: 'sm', value: onglet, onChange: o[1], options: [{ value: 'toutes', label: 'Toutes', count: liste.length }, { value: 'nouvelles', label: 'Nouvelles', count: nouvelles.length }] })),
      el('div', { class: 'notifs-liste' }, vues.length ? vues.slice(0, max).map(function (n) {
        var titre = n.groupe !== groupe ? (groupe = n.groupe) : null;
        return el('div', { key: n.id }, titre ? el('div', { class: 'notifs-groupe' }, titre) : null,
          el('button', { type: 'button', class: N.classes('notif', !n.lue && 'nouveau'), onClick: function () { marquer(liste, [n.id]); fermer(); n.action(); } },
            el('span', { class: 'notif-ic tone-' + n.ton }, ic(n.icone, 17)), el('span', { class: 'grow min-w-0' }, el('span', { class: 'notif-t' }, n.titre), el('span', { class: 'notif-s' }, n.texte))));
      }) : el(N.Vide, { compact: true, icon: 'bell', title: 'Tout est à jour', text: 'Les relances en retard, les rendez-vous du jour et les impayés arrivent ici.' }),
      vues.length > max ? el('div', { class: 'notifs-groupe' }, 'et ' + (vues.length - max) + ' autres') : null),
      N.autorise('agenda') || N.autorise('today') ? el('footer', { class: 'notifs-pied' },
        N.autorise('agenda') ? el(N.Bouton, { size: 'sm', icon: 'calendar', onClick: function () { fermer(); N.aller('agenda'); } }, 'Ouvrir le calendrier') : null,
        N.autorise('today') && N.aAppeler(N.donnees.get().prospects).length ? el(N.Bouton, { size: 'sm', variant: 'primary', icon: 'zap', onClick: function () { fermer(); N.session(); } }, 'Lancer la session') : null) : null), document.body);
  }

  /* ---------------- Téléphone ---------------- */
  var RACCOURCIS = ['today', 'prospects', 'agenda', 'messages', 'dashboard', 'pipeline', 'devis'];
  function Onglets() {
    utiliserRubriques();
    var page = N.useStore(N.ecran, function (r) { return r.page; }), nav = N.useStore(N.apparence, function (r) { return r.nav; }), format = useFormat(), compte = N.compteurs();
    if (format !== 'telephone' || nav === 'vertical') return null;
    var toutes = pages(), choix = RACCOURCIS.filter(N.autorise).slice(0, 3);
    function onglet(id) {
      var r = toutes.filter(function (x) { return x.id === id; })[0], n = compte[id] || 0;
      if (!r) return null;
      return el('button', { key: id, type: 'button', class: N.classes('bn-item', page === id && 'active'), 'data-nav': id, 'aria-current': page === id ? 'page' : undefined, onClick: function () { N.aller(id); } },
        el('span', { class: 'bn-icon' }, ic(N.icone(r), 22), n > 0 ? el('span', { class: 'bn-badge' }, n > 99 ? '99+' : n) : null), el('span', {}, r.label));
    }
    var ailleurs = choix.indexOf(page) < 0, attente = Object.keys(URGENTS).filter(function (k) { return choix.indexOf(k) < 0; }).reduce(function (s, k) { return s + (compte[k] || 0); }, 0);
    return el('nav', { class: 'bottom-nav', 'aria-label': 'Navigation principale' },
      onglet(choix[0]), onglet(choix[1]),
      el(N.MenuDeroulant, { key: 'creer', width: 240, items: creations(), trigger: el('button', { type: 'button', class: 'bn-creer', 'aria-label': 'Créer' }, ic('plus', 24)) }),
      onglet(choix[2]),
      el('button', { key: 'menu', type: 'button', class: N.classes('bn-item', ailleurs && 'active'), onClick: function () { N.ecran.set({ mobileMenu: true }); }, 'aria-haspopup': 'dialog' },
        el('span', { class: 'bn-icon' }, ic('menu', 22), attente > 0 ? el('span', { class: 'bn-badge' }, attente > 99 ? '99+' : attente) : null), el('span', {}, 'Menu')));
  }
  function MenuMobile() {
    utiliserRubriques();
    var page = N.useStore(N.ecran, function (r) { return r.page; }), compte = N.compteurs(), moi = useProfil(), sombre = N.sombre();
    N.useStore(N.apparence);
    function fermer() { N.ecran.set({ mobileMenu: false }); }
    N.useEffect(function () { document.body.classList.add('no-scroll'); return function () { if (!document.querySelector('.overlay,.call-screen')) document.body.classList.remove('no-scroll'); }; }, []);
    return el('div', { class: 'feuille-fond', onClick: function (e) { if (e.target === e.currentTarget) fermer(); } }, el('div', { class: 'feuille', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Menu' },
      el('header', { class: 'feuille-tete' },
        el('div', { class: 'row' },
          el('button', { type: 'button', class: 'feuille-compte', onClick: ouvrirCompte, 'aria-haspopup': 'menu' }, el(Photo, { profil: moi }), el('span', { class: 'nm' }, el('b', { translate: 'no' }, moi.nom), el('small', {}, moi.role))),
          el(N.BoutonIcone, { icon: sombre ? 'sun' : 'moon', size: 20, label: sombre ? 'Passer en mode clair' : 'Passer en mode sombre', onClick: function () { N.regler({ scheme: sombre ? 'light' : 'dark' }); } }),
          el(N.BoutonIcone, { icon: 'x', size: 20, label: 'Fermer', onClick: fermer })),
        el('button', { type: 'button', class: 'feuille-recherche', onClick: function () { N.ecran.set({ mobileMenu: false, palette: true }); } }, ic('search', 17), el('span', {}, 'Rechercher un prospect, un devis, une action…'))),
      el('div', { class: 'feuille-corps' }, groupes().map(function (g) {
        return el('div', { key: g.nom }, el('div', { class: 'feuille-groupe' }, g.nom), el('div', { class: 'mobile-menu-grid' }, g.pages.map(function (r) {
          var n = compte[r.id] || 0;
          return el('button', { key: r.id, type: 'button', class: N.classes('mm-item', page === r.id && 'active'), 'data-nav': r.id, onClick: function () { fermer(); N.aller(r.id); } }, ic(N.icone(r), 22), el('span', {}, r.label), n > 0 ? el('span', { class: 'bn-badge' }, n) : null);
        })));
      }), el('div', { class: 'feuille-actions' },
        el(N.Bouton, { icon: 'upload', onClick: function () { fermer(); N.ouvrir('import'); } }, 'Importer'),
        el(N.Bouton, { icon: 'checkSquare', onClick: function () { fermer(); N.ouvrir('taskForm'); } }, 'Nouvelle tâche')))));
  }

  /* ---------------- Recherche ---------------- */
  // Mots qui mènent à une page, en plus de son nom français et anglais.
  var MOTS = {
    dashboard: 'overview performance statistiques kpi objectifs goals accueil', today: 'file appels queue call session relances', agenda: 'calendar rendez-vous rdv meeting planning creneau',
    tasks: 'todo a faire rappel', prospects: 'contacts fiches leads base', leads: 'generer trouver entreprises linkedin sirene', pipeline: 'kanban etapes stages affaires deals', telephone: 'phone ringover appeler dialer',
    mail: 'email inbox gmail boite', entrainement: 'training roleplay pitch entrainement jeu de role', devis: 'quote invoice facture proposition', clients: 'customers mrr abonnements', payments: 'payment stripe paypal encaissement impaye',
    campagnes: 'campaign sequence emailing', modeles: 'template', contenu: 'content posts publications', sources: 'roi budget canal', assistants: 'ai agents claude equipe ia', automatisations: 'automation workflow scenario',
    messages: 'chat messagerie', groupes: 'group channel', visio: 'video meeting reunion', reports: 'report rapport statistiques tendances', carte: 'map globe carte', visiteurs: 'visitors traffic trafic analytics temps reel',
    comptes: 'accounts saas utilisateurs suspendre', marche: 'market concurrence', formations: 'courses training cours', tools: 'tools scripts', settings: 'settings parametres theme icones langue equipe'
  };
  var FILTRES = [['tout', 'Tout'], ['prospects', 'Prospects'], ['devis', 'Devis & factures'], ['taches', 'Tâches'], ['pages', 'Pages']];

  function mots(q) { return N.normaliser(q).split(/\s+/).filter(Boolean); }
  // 0 = absent ; plus haut quand le mot commence le texte, puis quand il commence un mot.
  function note(texte, liste) {
    var t = N.normaliser(texte), s = 0;
    for (var i = 0; i < liste.length; i++) {
      var k = t.indexOf(liste[i]);
      if (k < 0) return 0;
      s += k === 0 ? 4 : /[\s\-_.@'’(]/.test(t[k - 1]) ? 2.5 : 1;
    }
    return s / liste.length;
  }
  function surligner(texte, liste) {
    var brut = String(texte), t = brut.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), marques = [];
    if (t.length !== brut.length || !liste.length) return brut;
    liste.forEach(function (m) { var k = t.indexOf(m); if (k >= 0) marques.push([k, k + m.length]); });
    marques.sort(function (a, b) { return a[0] - b[0]; });
    var r = [], fin = 0;
    marques.forEach(function (m) { if (m[0] < fin) return; if (m[0] > fin) r.push(brut.slice(fin, m[0])); r.push(el('mark', {}, brut.slice(m[0], m[1]))); fin = m[1]; });
    if (fin < brut.length) r.push(brut.slice(fin));
    return r;
  }
  function retenir(type, id) {
    var l = lire(CLE_RECENTS, []).filter(function (x) { return x.id !== id; });
    l.unshift({ type: type, id: id }); garder(CLE_RECENTS, l.slice(0, 8));
  }
  // Chiffres du CRM donnés directement dans la recherche (« mrr », « appels », « impayés »…).
  function reponses(d, liste) {
    if (!liste.length || liste.join('').length < 3) return [];
    var sem = N.periode(d.prospects, 'week'), b = N.bilan(d.prospects), impayees = d.factures.filter(N.enRetard);
    return [
      ['mrr revenu recurrent recurring abonnement', 'MRR actuel', N.argent(b.mrr), 'dashboard', 'trendUp'],
      ['ca chiffre d affaires revenue signe mois', 'CA signé ce mois', N.argent(b.caMonth), 'dashboard', 'euro'],
      ['appels calls semaine week objectif', 'Appels cette semaine', sem.appels + ' / ' + d.settings.targetCallsWeek, 'today', 'phoneCall'],
      ['rdv rendez-vous meetings semaine', 'RDV cette semaine', sem.rdv + ' / ' + d.settings.targetRdvWeek, 'agenda', 'calendar'],
      ['pipeline valeur value affaires', 'Valeur du pipeline', N.argent(N.valeurPipeline(d.prospects)), 'pipeline', 'kanban'],
      ['retard relances overdue late follow-up', 'Relances en retard', String(N.retards(d.prospects)), 'agenda', 'alarm-clock'],
      ['impaye factures retard overdue unpaid invoices', 'Factures en retard', impayees.length + ' · ' + N.argent(N.somme(impayees, function (f) { return window.bsDevise.total(f); })), 'payments', 'receipt']
    ].filter(function (r) { return N.autorise(r[3]) && note(r[0] + ' ' + r[1], liste) > 1; }).slice(0, 3).map(function (r) {
      return { titre: r[1], valeur: r[2], icone: r[4], faire: function () { N.aller(r[3]); } };
    });
  }
  function resultats(q, filtre, d) {
    var liste = mots(q), chiffres = N.chiffres(q), sombre = N.sombre(), tout = filtre === 'tout', max = tout ? 6 : 60, r = [];
    function avis(titre, l) { if (l.length) r.push({ titre: titre, lignes: l }); }
    function trier(l, texte, ligne) {
      return l.map(function (x) { return { x: x, n: note(texte(x), liste) || (chiffres.length >= 3 && x.telephone && N.chiffres(x.telephone).indexOf(chiffres) >= 0 ? 3 : 0) }; }).filter(function (y) { return y.n > 0; })
        .sort(function (a, b) { return b.n - a.n; }).slice(0, max).map(function (y) { return ligne(y.x); });
    }
    function prospect(p) {
      return { titre: p.entreprise, sous: [p.contact, N.telephone(p.telephone), p.ville].filter(Boolean).join(' · '), avatar: p.entreprise, statut: p.statut, appel: p.telephone ? p.id : null, brut: true, faire: function () { retenir('prospect', p.id); N.ouvrir('prospect', { id: p.id }); } };
    }
    function piece(type) {
      return function (x) { return { titre: x.numero + ' — ' + (x.clientNom || 'Sans client'), sous: N.argentExact(N.total(x.lignes, x.remise).totalTTC, x) + window.bsDevise.libelle(' TTC'), icone: type === 'devis' ? 'fileText' : 'receipt', faire: function () { retenir(type, x.id); N.ouvrir(type, { id: x.id }); } }; };
    }
    function tache(t) { return { titre: t.title, sous: N.relatif(t.due), icone: t.done ? 'check2' : 'checkSquare', faire: function () { N.ouvrir('taskForm', { id: t.id }); } }; }
    var actions = creations().filter(function (a) { return a !== '-'; }).map(function (a) { return { titre: a.label, icone: a.icon, hint: a.hint, faire: a.onClick, cles: 'creer ajouter new create add' }; });
    actions.splice(1, 0, { titre: "Lancer la session d'appels (" + N.aAppeler(d.prospects).length + ')', icone: 'zap', faire: function () { N.session(); }, cles: 'appeler file call start' });
    actions.push({ titre: sombre ? 'Passer en mode clair' : 'Passer en mode sombre', icone: sombre ? 'sun' : 'moon', faire: function () { N.regler({ scheme: sombre ? 'light' : 'dark' }); }, cles: 'theme dark light clair sombre' },
      { titre: 'Raccourcis clavier', icone: 'keyboard', hint: '?', faire: function () { N.ouvrir('shortcuts'); }, cles: 'aide help keyboard' },
      { titre: 'Copier le lien de la page', icone: 'link', faire: copierLien, cles: 'copy url partager' });
    var allers = pages().map(function (p) { return { titre: p.label, sous: groupeDe(p.id), icone: N.icone(p), faire: function () { N.aller(p.id); }, cles: MOTS[p.id] || '' }; });

    if (!liste.length) {
      if (tout) {
        avis('Récents', lire(CLE_RECENTS, []).map(function (x) {
          var source = x.type === 'prospect' ? d.prospects : x.type === 'devis' ? d.devisList : d.factures, o = source.filter(function (y) { return y.id === x.id; })[0];
          return o && N.autorise(x.type === 'prospect' ? 'prospects' : 'devis') ? (x.type === 'prospect' ? prospect(o) : piece(x.type)(o)) : null;
        }).filter(Boolean).slice(0, 4));
        avis('Actions rapides', actions.slice(0, 6));
      }
      if (filtre === 'prospects') avis('À appeler', N.aAppeler(d.prospects).slice(0, 30).map(prospect));
      if (filtre === 'devis') avis('Les plus récents', d.devisList.map(piece('devis')).concat(d.factures.map(piece('facture'))).slice(0, 30));
      if (filtre === 'taches') avis('À faire', d.tasks.filter(function (t) { return !t.done; }).slice(0, 30).map(tache));
      if (tout || filtre === 'pages') avis('Aller à', allers);
      return r;
    }
    if (tout) avis('Réponse', reponses(d, liste));
    var trouves = 0;
    if ((tout || filtre === 'prospects') && N.autorise('prospects')) {
      var l = trier(d.prospects, function (p) { return [p.entreprise, p.contact, p.ville, p.email, p.secteur].join(' '); }, prospect);
      trouves = l.length; avis('Prospects', l);
    }
    if ((tout || filtre === 'devis') && N.autorise('devis')) avis('Devis & factures', trier(d.devisList, function (x) { return x.numero + ' ' + x.clientNom; }, piece('devis')).concat(trier(d.factures, function (x) { return x.numero + ' ' + x.clientNom; }, piece('facture'))));
    if ((tout || filtre === 'taches') && N.autorise('tasks')) avis('Tâches', trier(d.tasks, function (t) { return t.title; }, tache));
    if (tout || filtre === 'pages') {
      var cherche = function (x) { return x.titre + ' ' + anglais(x.titre) + ' ' + x.cles; };
      avis('Pages', trier(allers, cherche, function (x) { return x; }));
      avis('Actions', trier(actions, cherche, function (x) { return x; }));
    }
    if (!trouves && (tout || filtre === 'prospects') && q.trim().length > 1 && N.autorise('prospects')) {
      var debut = chiffres.length >= 8 ? { telephone: q.trim() } : { entreprise: q.trim() };
      avis('Créer', [{ titre: 'Créer le prospect « ' + q.trim() + ' »', icone: 'plus', faire: function () { N.ouvrir('prospectForm', { initial: debut }); } }]);
    }
    return r;
  }
  function Recherche() {
    var a = N.useState(''), q = a[0], b = N.useState(0), i = b[0], poserI = b[1], f = N.useState('tout'), filtre = f[0], champ = N.useRef(null), boite = N.useRef(null), d = N.useStore(N.donnees);
    N.useStore(N.apparence);
    var groupesR = N.useMemo(function () { return resultats(q, filtre, d); }, [q, filtre, d, N.sombre()]);
    var lignes = groupesR.reduce(function (l, g) { return l.concat(g.lignes); }, []), liste = mots(q), rang = -1;
    function fermer() { N.ecran.set({ palette: false }); }
    function choisir(l) { fermer(); if (l) l.faire(); }
    N.useEffect(function () { var t = setTimeout(function () { if (champ.current) champ.current.focus(); }, 20); return function () { clearTimeout(t); }; }, []);
    N.useEffect(function () { poserI(0); if (boite.current) boite.current.scrollTop = 0; }, [q, filtre]);
    N.useEffect(function () { var x = boite.current && boite.current.querySelector('.palette-item.active'); if (x && i) x.scrollIntoView({ block: 'nearest' }); }, [i]);
    function clavier(e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); poserI(Math.min(lignes.length - 1, i + 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); poserI(Math.max(0, i - 1)); }
      else if (e.key === 'Enter') { e.preventDefault(); choisir(lignes[i]); }
      else if (e.key === 'Escape') { e.stopPropagation(); fermer(); }
      else if (e.key === 'Tab') { e.preventDefault(); var k = FILTRES.map(function (x) { return x[0]; }).indexOf(filtre); f[1](FILTRES[(k + (e.shiftKey ? FILTRES.length - 1 : 1)) % FILTRES.length][0]); }
    }
    return el('div', { class: 'overlay overlay-palette', onMouseDown: function (e) { if (e.target === e.currentTarget) fermer(); } }, el('div', { class: 'palette', role: 'dialog', 'aria-label': 'Recherche et commandes' },
      el('div', { class: 'palette-input' }, ic('search', 19), el('input', { ref: champ, value: q, onInput: function (e) { a[1](e.target.value); }, onKeyDown: clavier, placeholder: 'Rechercher un prospect, un devis, une action…', 'aria-label': 'Rechercher', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'palette-liste', autocomplete: 'off', spellcheck: 'false' }),
        q ? el(N.BoutonIcone, { icon: 'x', label: 'Effacer', onClick: function () { a[1](''); champ.current.focus(); } }) : null, el('button', { type: 'button', onClick: fermer, 'aria-label': 'Fermer' }, el(N.Touche, {}, 'Échap'))),
      el('div', { class: 'palette-filtres', role: 'group', 'aria-label': 'Chercher dans' }, FILTRES.map(function (x) { return el('button', { key: x[0], type: 'button', 'aria-pressed': String(filtre === x[0]), onClick: function () { f[1](x[0]); champ.current.focus(); } }, x[1]); })),
      el('div', { class: 'palette-list', ref: boite, id: 'palette-liste', role: 'listbox' }, groupesR.map(function (g) {
        return el('div', { key: g.titre, role: 'group', 'aria-label': g.titre }, el('div', { class: 'palette-group' }, g.titre), g.lignes.map(function (l) {
          var k = ++rang;
          return el('div', { class: N.classes('palette-item', k === i && 'active'), role: 'option', 'aria-selected': String(k === i), onMouseMove: function () { if (k !== i) poserI(k); }, onClick: function () { choisir(l); } },
            l.avatar ? el(N.Avatar, { name: l.avatar, size: 32 }) : el('span', { class: 'pi-icon' }, ic(l.icone, 17)),
            el('span', { class: 'grow min-w-0' }, el('span', { class: 'pi-title truncate', style: { display: 'block' }, translate: l.brut ? 'no' : undefined }, surligner(l.brut ? l.titre : anglais(l.titre), liste)), l.sous ? el('span', { class: 'pi-sub truncate', style: { display: 'block' } }, l.sous) : null),
            l.valeur ? el('span', { class: 'pi-valeur' }, l.valeur) : null,
            l.statut ? el('span', { class: 'hide-mobile' }, el(N.Statut, { statut: l.statut, short: true })) : null,
            l.appel ? el(N.BoutonIcone, { icon: 'phone', label: 'Appeler ' + l.titre, onClick: function (e) { e.stopPropagation(); fermer(); N.ouvrir('call', { id: l.appel, mode: 'live' }); } }) : null,
            l.hint ? el(N.Touche, {}, l.hint) : ic('arrowRight', 15, 'pi-entree'));
        }));
      }), lignes.length ? null : el(N.Vide, { compact: true, icon: 'search', title: 'Aucun résultat', text: 'Essayez un nom, une ville, un numéro de téléphone ou de facture.' })),
      el('div', { class: 'palette-foot hide-mobile' }, el('span', {}, el(N.Touche, {}, '↑'), el(N.Touche, {}, '↓'), ' naviguer'), el('span', {}, el(N.Touche, {}, 'Entrée'), ' ouvrir'), el('span', {}, el(N.Touche, {}, 'Tab'), ' filtrer'))));
  }

  /* ---------------- Infobulles ----------------
   * Une seule bulle pour tout le CRM : elle reprend l'attribut title de l'élément survolé, après un court délai. Le title
   * est remis dès que la souris part ou appuie. */
  // La bulle ne redit pas ce qui se lit déjà : elle vaut pour un bouton réduit à une icône ou à des initiales, un bouton
  // grisé, un texte coupé, et ce qui la demande par data-cote.
  function coupe(x) {
    var s = getComputedStyle(x);
    return s.textOverflow === 'ellipsis' && x.scrollWidth > x.clientWidth + 1 || s.webkitLineClamp > 0 && x.scrollHeight > x.clientHeight + 1;
  }
  function muet(t) {
    if (t.disabled || t.hasAttribute('data-cote') || (t.innerText || '').trim().length < 4) return false;
    return !coupe(t) && !Array.prototype.some.call(t.querySelectorAll('*'), coupe);
  }
  function infobulles() {
    var cible = null, bulle = null, minuteur = 0;
    function rendre() {
      clearTimeout(minuteur);
      if (bulle) { bulle.remove(); bulle = null; }
      if (cible) { var t = cible.getAttribute('data-titre'); if (t && !cible.hasAttribute('title')) cible.setAttribute('title', t); cible.removeAttribute('data-titre'); cible = null; }
    }
    function montrer() {
      if (!cible || !cible.isConnected) return rendre();
      var r = cible.getBoundingClientRect(), cote = cible.getAttribute('data-cote');
      bulle = document.createElement('div'); bulle.className = 'bulle'; bulle.textContent = cible.getAttribute('data-titre');
      document.body.appendChild(bulle);
      var b = bulle.getBoundingClientRect(), x = r.left + r.width / 2 - b.width / 2, y = r.bottom + 8;
      if (cote === 'droite') { x = r.right + 10; y = r.top + r.height / 2 - b.height / 2; } else if (y + b.height > window.innerHeight - 8) y = r.top - b.height - 8;
      bulle.style.left = Math.round(Math.max(8, Math.min(x, window.innerWidth - b.width - 8))) + 'px';
      bulle.style.top = Math.round(Math.max(8, y)) + 'px';
    }
    document.addEventListener('pointerover', function (e) {
      if (e.pointerType === 'touch' || !e.target.closest) return;
      var t = e.target.closest('[title],[data-titre]');
      if (t && t.tagName === 'IFRAME') t = null;
      if (t === cible) return;
      var enchaine = !!bulle; // on passe d'un bouton au suivant : la bulle suit sans attendre
      rendre();
      var texte = t && t.getAttribute('title');
      if (!texte || !texte.trim()) return;
      cible = t; t.setAttribute('data-titre', texte); t.removeAttribute('title');
      if (!muet(t)) minuteur = setTimeout(montrer, enchaine ? 40 : 420);
    });
    ['pointerdown', 'keydown', 'blur', 'wheel'].forEach(function (n) { window.addEventListener(n, rendre, { capture: true, passive: true }); });
    document.addEventListener('pointerleave', rendre);
  }
  if (window.matchMedia && matchMedia('(hover: hover)').matches) infobulles();

  window.bsCoquille = {
    brancher: function (noyau) { N = noyau; N.ecran.set({ notifsLues: lire(CLE_LUES, {}) }); },
    outils: outils,
    Menu: Menu, Entete: Entete, Onglets: Onglets, MenuMobile: MenuMobile, Recherche: Recherche,
    actionsPage: function (page, fn) { ACTIONS_PAGE[page] = fn; },
    el: el, icone: ic, svg: svg, pageIcone: pageIcone, PageIcone: PageIcone, DessinVide: DessinVide, kpi: kpi, lire: lire, garder: garder,
    calme: function () { return document.documentElement.getAttribute('data-motion') === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches; },
    useFormat: useFormat
  };
})();
