
/* Blackstart CRM : icônes du menu (Réglages › Icônes du menu).
 *
 * - Chaque rubrique du menu (Aujourd'hui, Agenda, Formations…) peut recevoir une autre icône, choisie parmi
 *   près de 1 000 icônes classées par thème (bibliothèque bs-icones-lib.js), avec une recherche en français
 *   et des idées adaptées à chaque rubrique.
 * - Le choix est rangé avec les réglages d'ambiance : dans ce navigateur pour la version autonome, sur le
 *   serveur (partagé avec l'équipe, modifiable par les administrateurs) pour la version équipe.
 * - Couleurs : neutre (blanc en mode sombre), accent, multicolore ou une couleur personnalisée pour tout le
 *   menu ; chaque rubrique peut aussi recevoir sa propre couleur (pastilles ou nuancier), qui prime sur le reste.
 * - Animation des icônes du menu (choix personnel, gardé dans ce navigateur) : désactivée, au survol (et à
 *   l'ouverture d'une rubrique) ou « fun » (une vague parcourt le menu de temps en temps). Chaque rubrique a
 *   son geste : le téléphone sonne, l'enveloppe s'envole, la pièce tourne… Coupée si l'appareil ou les
 *   réglages demandent moins d'animations.
 * - L'interface appelle window.bsIcones.nav(id, icôneParDéfaut) pour dessiner le menu, et le composant
 *   d'icône de l'interface se sert de window.bsIcones.svg(nom) pour les icônes qu'il ne connaît pas.
 */
(function () {
  'use strict';
  if (window.bsIcones) return;

  var LIB = window.bsIconesLib || { d: {}, t: {}, g: [], s: '', i: {} };
  var PLEINES = window.bsIconesPleines || {};
  var PLEINES_UI = window.bsIconesPleinesUi || { noms: {}, svg: {} };
  var SERVER = !!window.BS_SERVER;
  var CACHE_KEY = 'bs-icones-avant';   // { icones, style }
  var NAV = [
    { group: 'Prospection' },
    { id: 'today', label: 'Aujourd’hui', def: 'phone' },
    { id: 'agenda', label: 'Calendrier', def: 'calendar' },
    { id: 'prospects', label: 'Prospects', def: 'users' },
    { id: 'leads', label: 'Nouveaux leads', def: 'sparkles' },
    { id: 'pipeline', label: 'Pipeline', def: 'kanban' },
    { id: 'tasks', label: 'Tâches', def: 'checkSquare' },
    { group: 'Ventes' },
    { id: 'telephone', label: 'Téléphone', def: 'phoneCall' },
    { id: 'mail', label: 'Mail', def: 'mail' },
    { id: 'devis', label: 'Devis & factures', def: 'fileText' },
    { id: 'clients', label: 'Clients', def: 'briefcase' },
    { id: 'payments', label: 'Paiements', def: 'wallet' },
    { group: 'Marketing' },
    { id: 'campagnes', label: 'Campagnes', def: 'megaphone' },
    { id: 'modeles', label: 'Modèles', def: 'library' },
    { id: 'contenu', label: 'Contenu', def: 'calendar-days' },
    { id: 'sources', label: 'Sources & ROI', def: 'chart-pie' },
    { group: 'Automatisation' },
    { id: 'assistants', label: 'Assistants IA', def: 'bot' },
    { id: 'automatisations', label: 'Automatisations', def: 'workflow' },
    { group: 'Équipe' },
    { id: 'messages', label: 'Messages', def: 'message-circle' },
    { id: 'groupes', label: 'Groupes', def: 'users' },
    { id: 'visio', label: 'Visio', def: 'video' },
    { id: 'entrainement', label: 'Simulations IA', def: 'target' },
    { group: 'Analyse' },
    { id: 'dashboard', label: 'Tableau de bord', def: 'dashboard' },
    { id: 'reports', label: 'Rapports', def: 'lineChart' },
    { id: 'carte', label: 'Carte clients', def: 'globe' },
    { id: 'visiteurs', label: 'Visiteurs en direct', def: 'radar' },
    { id: 'comptes', label: 'Comptes SaaS', def: 'user-cog' },
    { id: 'marche', label: 'Marché', def: 'trending-up' },
    { group: 'Bas du menu' },
    { id: 'formations', label: 'Formations', def: 'play' },
    { id: 'tools', label: 'Outils', def: 'wrench' },
    { id: 'settings', label: 'Réglages', def: 'settings' },
  ];
  var GROUPS = {
    education: 'Éducation & savoir', business: 'Business & finance', graphiques: 'Graphiques & analyse',
    communication: 'Communication', personnes: 'Personnes & équipe', temps: 'Temps & agenda', ia: 'IA & technologie',
    fichiers: 'Fichiers & documents', outils: 'Outils & réglages', lieux: 'Lieux & voyages', transport: 'Transport',
    securite: 'Sécurité', medias: 'Médias & photo', nature: 'Nature & météo', sante: 'Santé & sport',
    loisirs: 'Loisirs & cuisine', divers: 'Divers',
  };
  // Recherche en français : chaque mot est traduit vers les mots-clés (anglais) de la bibliothèque.
  var FR = {
    formation: 'graduation school education learn lesson training teach study presentation', former: 'education teach learn',
    apprendre: 'learn education study school', apprentissage: 'learn education study', ecole: 'school education',
    universite: 'university graduation school college', diplome: 'diploma graduation certificate award',
    cours: 'lesson class education presentation graduation', classe: 'class school', eleve: 'student school', etudiant: 'student school graduation',
    livre: 'book read library', lire: 'read book', bibliotheque: 'library book', etude: 'study education', etudier: 'study education',
    savoir: 'knowledge education book brain', connaissance: 'knowledge education book', idee: 'idea lightbulb', ampoule: 'lightbulb',
    cerveau: 'brain', ia: 'bot brain ai robot cpu circuit artificial intelligence wand', intelligence: 'ai intelligence brain bot',
    artificielle: 'ai artificial robot bot', robot: 'robot bot', automatisation: 'bot workflow automation zap', magie: 'magic sparkles wand',
    etoile: 'star sparkles', telephone: 'phone call', appel: 'phone call', appeler: 'phone call', casque: 'headset headphones',
    agenda: 'calendar date schedule', calendrier: 'calendar date schedule', rendez: 'calendar appointment meeting', rdv: 'calendar appointment meeting',
    reunion: 'meeting users presentation', date: 'calendar date', heure: 'clock time watch', horloge: 'clock time', temps: 'clock time hourglass timer',
    minuteur: 'timer stopwatch', chrono: 'timer stopwatch', alarme: 'alarm', reveil: 'alarm clock', sablier: 'hourglass',
    client: 'user users contact briefcase customer', prospect: 'user target search users contact', contact: 'contact user phone mail address',
    equipe: 'users team group', personne: 'user person account', utilisateur: 'user account', profil: 'user profile account',
    pipeline: 'kanban workflow funnel columns', entonnoir: 'funnel filter', tache: 'check task todo list clipboard', liste: 'list',
    valider: 'check done', coche: 'check done', fait: 'check done', devis: 'file text receipt document quote calculator',
    facture: 'receipt invoice bill file', document: 'file document text', fichier: 'file', dossier: 'folder',
    signature: 'signature pen sign', signer: 'signature pen sign', contrat: 'file signature handshake scroll',
    paiement: 'wallet credit card payment money banknote', payer: 'wallet credit card payment money', argent: 'money banknote coins wallet euro dollar piggy',
    banque: 'bank landmark vault', euro: 'euro', dollar: 'dollar', portefeuille: 'wallet', epargne: 'piggy savings', tirelire: 'piggy',
    prix: 'tag price award', tarif: 'tag price', promo: 'percent tag discount', reduction: 'percent tag discount',
    achat: 'shopping cart bag', acheter: 'shopping cart bag', panier: 'shopping cart basket', boutique: 'store shop', magasin: 'store shop',
    vente: 'sale shopping trending handshake', affaire: 'handshake deal briefcase', accord: 'handshake deal agreement',
    entreprise: 'building briefcase factory company', societe: 'building briefcase company', bureau: 'building briefcase office desk', travail: 'briefcase work',
    tableau: 'dashboard layout gauge', bord: 'dashboard gauge', statistique: 'chart graph analytics trending', stat: 'chart graph analytics',
    analyse: 'chart graph analytics trending', rapport: 'chart report presentation file', graphique: 'chart graph', courbe: 'chart line spline',
    croissance: 'trending growth rocket sprout', hausse: 'trending up', baisse: 'trending down', objectif: 'target goal flag',
    cible: 'target crosshair', but: 'target goal', reussite: 'trophy award medal crown star', succes: 'trophy award medal success',
    victoire: 'trophy medal crown', gagner: 'trophy award medal', recompense: 'award trophy medal gift', fusee: 'rocket launch', lancement: 'rocket launch',
    outil: 'wrench tool hammer toolbox', reglage: 'settings cog sliders', parametre: 'settings cog sliders', configuration: 'settings cog sliders',
    maison: 'house home', accueil: 'house home', jour: 'sun calendar today', soleil: 'sun', lune: 'moon', nuit: 'moon night',
    meteo: 'cloud sun weather rain', nature: 'leaf tree flower', plante: 'sprout leaf plant flower', arbre: 'tree', fleur: 'flower',
    montagne: 'mountain', mer: 'waves sea', plage: 'beach waves', vague: 'waves', voyage: 'plane travel luggage map', avion: 'plane',
    voiture: 'car', camion: 'truck', livraison: 'truck delivery package', colis: 'package box', paquet: 'package box',
    carte: 'map card credit', plan: 'map', lieu: 'map pin location', adresse: 'map pin location', monde: 'globe world earth',
    international: 'globe world', boussole: 'compass', message: 'message chat', discussion: 'message chat messages', chat: 'message chat',
    mail: 'mail inbox', email: 'mail inbox', courriel: 'mail inbox', notification: 'bell notification', alerte: 'bell alert siren',
    cloche: 'bell', envoyer: 'send', partager: 'share', lien: 'link', recherche: 'search', chercher: 'search', loupe: 'search zoom',
    oeil: 'eye', voir: 'eye view', securite: 'lock shield security', cadenas: 'lock', verrou: 'lock', cle: 'key', bouclier: 'shield',
    coeur: 'heart', amour: 'heart', favori: 'heart star bookmark', sourire: 'smile', content: 'smile happy', pouce: 'thumbs',
    feu: 'flame fire', flamme: 'flame', eclair: 'zap bolt', energie: 'zap battery energy', diamant: 'gem diamond', couronne: 'crown',
    cadeau: 'gift', fete: 'party celebration cake', video: 'video film clapperboard play', film: 'film clapperboard video',
    jouer: 'play gamepad', musique: 'music', micro: 'mic microphone', photo: 'camera image', image: 'image picture',
    couleur: 'palette paint color', peinture: 'paint brush palette', design: 'palette pen brush', ecrire: 'pen pencil write',
    stylo: 'pen', crayon: 'pencil', note: 'notebook note sticky', carnet: 'notebook', presentation: 'presentation screen',
    ecran: 'monitor screen', ordinateur: 'monitor laptop computer', portable: 'laptop smartphone', mobile: 'smartphone mobile',
    puce: 'cpu chip microchip', processeur: 'cpu chip', donnee: 'database data server', base: 'database', serveur: 'server',
    nuage: 'cloud', code: 'code terminal braces', science: 'flask atom microscope', labo: 'flask microscope', atome: 'atom',
    sante: 'heart pulse stethoscope medical', medecin: 'stethoscope medical', sport: 'dumbbell trophy bike', cafe: 'coffee',
    repas: 'utensils food', restaurant: 'utensils chef', manger: 'utensils food', calcul: 'calculator', calculatrice: 'calculator',
    pourcentage: 'percent', drapeau: 'flag', signet: 'bookmark', etiquette: 'tag label', historique: 'history',
    telecharger: 'download', importer: 'upload import', exporter: 'download export share', imprimer: 'printer',
    supprimer: 'trash delete', poubelle: 'trash', ajouter: 'plus add', annonce: 'megaphone announcement', marketing: 'megaphone target',
    publicite: 'megaphone ad', reseau: 'network share wifi link', connexion: 'link wifi plug log', satellite: 'satellite',
    infini: 'infinity', aide: 'help question', question: 'help question', info: 'info', attention: 'alert triangle warning',
    animal: 'dog cat bird fish paw', chien: 'dog', chat2: 'cat', oiseau: 'bird', poisson: 'fish', jeu: 'gamepad dice puzzle',
    puzzle: 'puzzle', cle2: 'key', medaille: 'medal award', trophee: 'trophy', etoiles: 'sparkles star',
  };

  // ---------------------------------------------------------------- icônes en verre 3D (style « Verre 3D », par défaut)
  // Images calculées dans Blender, servies par le CRM depuis /verre/v1 : i/ en couleur (64 px pour le menu, 192 px pour
  // les en-têtes, les tuiles et les cartes), n/ en verre neutre pour prendre une couleur choisie. La version HTML
  // autonome n'a pas de serveur : elle garde les icônes deux tons.
  var VERRE_URL = '/verre/v1/';
  var VERRE = {};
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
    'smartphone tablet compass footprints radio cloud server keyboard').split(' ').forEach(function (n) { VERRE[n] = n; });
  // Autres noms des mêmes icônes dans le CRM.
  var VERRE_ALIAS = {
    tel: 'phone', phoneCall: 'phone-call', phoneOff: 'phone-off', sms: 'message-circle', 'message-square': 'message-circle', calendar: 'calendar-days', calendrier: 'calendar-days',
    calendarClock: 'calendar-clock', 'cal-plus': 'calendar-plus', userPlus: 'user-round-plus', 'user-plus': 'user-round-plus', 'user-search': 'user-round-search', 'user-check': 'user-round',
    'user-cog': 'user-round-cog', batiment: 'building', 'building-2': 'building', fileText: 'file-text', doc: 'file-text', file: 'file-text', fileSheet: 'file-text', files: 'copy',
    card: 'credit-card', checkSquare: 'square-check-big', 'square-check': 'square-check-big', 'check-circle': 'circle-check', history: 'rotate-ccw', telecharger: 'download', 'ia-send': 'send',
    alert: 'triangle-alert', info: 'circle-alert', micro: 'mic', play: 'circle-play', lecture: 'circle-play', folder: 'folder-open', filter: 'funnel', 'list-filter': 'funnel', list: 'list-checks',
    table: 'layout-dashboard', kanban: 'square-kanban', grid: 'layout-grid', etoile: 'star', barChart: 'chart-column', 'chart-bar': 'chart-column', lineChart: 'chart-line',
    dashboard: 'layout-dashboard', sliders: 'sliders-horizontal', mapPin: 'map-pinned', 'map-pin': 'map-pinned', lien: 'link', book: 'book-open', medal: 'award', note: 'square-pen', 'sticky-note': 'square-pen', 'clipboard-check': 'clipboard-list',
    refresh: 'refresh-cw', 'rap-pourcent': 'percent', hierarchy: 'network', volume: 'volume-2', box: 'package', key: 'key-round', trendingUp: 'trending-up', trendingDown: 'trending-down', trendUp: 'trending-up', trendDown: 'trending-down',
    logout: 'log-out', check: 'circle-check', check2: 'circle-check', 'user-x': 'user-round-x', 'user-minus': 'user-round-minus', flocon: 'snowflake',
  };
  // Tracé des icônes de verre que la bibliothèque n'a pas, pour les petites tailles.
  var TRACES = {
    'phone-off': 'M10.1 13.9a14 14 0 0 0 3.732 2.668 1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2 18 18 0 0 1-12.728-5.272|M22 2 2 22|M4.76 13.582A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 .244.473',
  };
  var VERRE_NAV = {
    today: 'sun', agenda: 'calendar-days', prospects: 'users-round', leads: 'sparkles', pipeline: 'square-kanban', tasks: 'list-checks', telephone: 'phone', mail: 'mail', devis: 'file-text',
    clients: 'briefcase', payments: 'wallet', campagnes: 'megaphone', modeles: 'layout-template', contenu: 'images', sources: 'chart-pie', assistants: 'bot', automatisations: 'workflow',
    messages: 'message-circle', groupes: 'messages-square', visio: 'video', entrainement: 'mic', dashboard: 'gauge', reports: 'chart-line', carte: 'map-pinned', visiteurs: 'radar',
    comptes: 'user-round-cog', marche: 'trending-up', formations: 'circle-play', tools: 'wrench', settings: 'settings',
  };
  // Emplacements assez grands pour une icône en verre. Tuiles : l'image remplace la tuile ; titres et vides : seulement le tracé.
  // styles/verre.css donne la taille de chacun (--vt, --vm).
  var VERRE_TUILES = '.kpi-icon,.card-icon,.modal-icon,.empty-icon,.file-ic,.bsceo-kpi-ic,.bsceo-obj-ic,.bsceo-dep-ic,.bsceo-logo,.bsaj-kpi-ic,.bsaj-acts-ic,.bscal-logo,.bscal-st-ic,.bsas-pastille,.bsau-ic,' +
    '.bsent-tuile,.bsent-vx-ic,.bsr-logo,.bsr-kpi-ic,.bsr-tic,.bsr-act-ic,.bsr-reco-logo,.bsc-kic,.bsc-evi,.bsv-kic,.bsk-kic,.bsmar-kic,.bsau-kic,.bsi-cur,.bsi-big,.bsi-pk-s i,.bsm-av-grp,.bsas-logo';
  var VERRE_ZONES = ':is(' + VERRE_TUILES + ',.dropzone,.bsmail-accueil,.bsceo-tete,.bsent-h3,.bsaj-tic,.bsc-card h3,.bsv-card h3,.bsv-dic,.bsv-empty,.bsl-empty,.bsk-empty,.bsmar-vide,.rec-orb)';

  // Sommaire des Réglages et onglets : petites images de 64 px, en couleur au repos et en verre blanc sur la pastille active.
  var VERRE_PETITES = 'building target palette sparkles shapes users bell database keyboard mic folder-open book-open mail file-text globe receipt'.split(' ');

  // Les icônes d'avant ont leurs réglages à elles (« iconesAncien »), partagés avec la version actuelle quand elle les affiche.
  var lu = readCache();
  var map = lu.icones;     // id de rubrique -> nom d'icône de la bibliothèque
  var style = lu.style;    // { forme: verre | pleine | trait, trait: fin | normal | gras, couleur: neutre | accent | multi | perso, perso: #hex, teintes: { rubrique: #hex } }
  // Nuancier proposé pour les icônes (le sélecteur de couleur permet n'importe quelle autre teinte).
  var NUANCIER = ['#ffffff', '#cbd5e1', '#94a3b8', '#60a5fa', '#3b82f6', '#6366f1', '#8b5cf6', '#d946ef', '#ec4899', '#f43f5e', '#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16', '#22c55e', '#10b981', '#14b8a6', '#06b6d4', '#0ea5e9'];
  // Couleur propre à chaque rubrique en style « Multicolore ».
  var TEINTES = { today: '#3b82f6', agenda: '#8b5cf6', prospects: '#06b6d4', leads: '#14b8a6', pipeline: '#6366f1', tasks: '#10b981', devis: '#f59e0b', clients: '#f97316', payments: '#22c55e', messages: '#38bdf8', groupes: '#a78bfa', visio: '#fb7185', entrainement: '#8b5cf6', telephone: '#14b8a6', mail: '#ef4444', campagnes: '#f97316', modeles: '#0ea5e9', contenu: '#d946ef', sources: '#22c55e', assistants: '#8b5cf6', automatisations: '#f59e0b', dashboard: '#0ea5e9', reports: '#f43f5e', carte: '#22d3ee', visiteurs: '#34d399', comptes: '#f59e0b', marche: '#10b981', formations: '#eab308', tools: '#94a3b8', settings: '#a1a1aa' };
  // Packs : un jeu complet d'icônes cohérentes, appliqué en un clic (l'ordre suit celui du menu).
  var ORDRE = ['today', 'agenda', 'prospects', 'pipeline', 'tasks', 'devis', 'clients', 'payments', 'dashboard', 'reports', 'formations', 'tools', 'settings'];
  var PACKS = [
    { id: 'origine', nom: 'Origine', desc: 'Les icônes livrées avec le CRM', noms: '' },
    { id: 'moderne', nom: 'Moderne', desc: 'Lignes nettes, esprit produit tech', noms: 'sun calendar-days radar workflow list-checks file-pen-line gem credit-card gauge chart-spline graduation-cap wand-sparkles sliders-horizontal' },
    { id: 'business', nom: 'Business', desc: 'Classique et rassurant pour la vente', noms: 'phone-call calendar-clock target funnel clipboard-check receipt handshake banknote chart-pie presentation school toolbox cog' },
    { id: 'energie', nom: 'Énergie', desc: 'Dynamique et motivant pour l’équipe', noms: 'rocket calendar-heart magnet route circle-check-big scroll-text crown piggy-bank compass trending-up lightbulb bot settings-2' },
    { id: 'epure', nom: 'Épuré', desc: 'Formes simples, lecture immédiate', noms: 'house calendar user search square-check-big file briefcase-business euro layout-grid chart-no-axes-column book-open hammer settings' },
  ];
  PACKS.forEach(function (pk) {
    pk.map = {};
    if (pk.noms) pk.noms.split(' ').forEach(function (n, i) { if (LIB.d[n]) pk.map[ORDRE[i]] = n; });
  });
  // Mots (français) qui complètent les idées de chaque rubrique avec les meilleurs résultats de recherche.
  var IDEES_MOTS = {
    today: 'telephone appel jour objectif fusee', agenda: 'agenda calendrier heure rendez minuteur', prospects: 'prospect cible recherche annonce', leads: 'aimant cible etoile magie recherche',
    pipeline: 'pipeline entonnoir croissance', tasks: 'tache valider liste note', devis: 'devis facture signature contrat calcul',
    clients: 'client accord couronne entreprise', payments: 'paiement argent banque epargne', dashboard: 'tableau bord statistique ecran',
    reports: 'rapport graphique croissance analyse', carte: 'monde carte lieu voyage', visiteurs: 'visite oeil direct radar trafic personnes', comptes: 'compte utilisateur client abonne suspendre bloquer acces', marche: 'croissance hausse cible analyse', formations: 'formation diplome livre savoir idee video', tools: 'outil ia automatisation magie',
    settings: 'reglage securite cle profil',
  };
  var rev = 0;
  var svgCache = {};

  // ---------------------------------------------------------------- bibliothèque deux tons (Iconsax et Phosphor)
  // 2 405 icônes deux tons (noms « ix-… » et « ph-… »), chargées à la demande depuis /icones/deux-tons.js : quand on ouvre
  // l'écran de choix, ou quand une rubrique du menu en utilise une. Les icônes du menu sont gardées dans ce navigateur
  // pour ne pas recharger toute la bibliothèque à chaque visite.
  var DEUX_URL = '/icones/deux-tons.js?v=2405';
  var DEUX_CACHE = 'bs-icones-2t';
  var DEUX = null, deuxEtat = '';
  var deuxCache = (function () { try { var c = JSON.parse(localStorage.getItem(DEUX_CACHE) || '{}'); return c && typeof c === 'object' ? c : {}; } catch (e) { return {}; } })();
  function estDeux(n) { return typeof n === 'string' && /^(ix|ph)-[a-z0-9-]+$/.test(n); }
  function svgSur(v) { return typeof v === 'string' && /^<(path|g|circle|rect|ellipse|polygon|line|polyline)[\s>]/.test(v) && !/<(script|foreignObject|image|use)|\son[a-z]+=|javascript:|href=/i.test(v); }
  function chargerDeux() {
    if (deuxEtat) return;
    // Version autonome (un seul fichier HTML) : pas de serveur pour fournir la bibliothèque.
    if (!SERVER) { deuxEtat = 'absent'; return; }
    deuxEtat = 'charge';
    var sc = document.createElement('script');
    sc.src = DEUX_URL; sc.async = true;
    sc.onload = function () { DEUX = window.bsIcones2Tons || null; deuxEtat = DEUX ? 'ok' : 'erreur'; index.deux = null; ideasCache = {}; garderDeux(); refresh(); };
    sc.onerror = function () { deuxEtat = 'erreur'; refresh(); };
    (document.head || document.documentElement).appendChild(sc);
  }
  function garderDeux() {
    if (!DEUX) return;
    var c = {};
    Object.keys(map).forEach(function (k) { var n = map[k]; if (estDeux(n) && DEUX.d[n]) c[n] = DEUX.d[n]; });
    deuxCache = c;
    try { localStorage.setItem(DEUX_CACHE, JSON.stringify(c)); } catch (e) {}
  }
  function svgDeux(name) {
    if (DEUX && DEUX.d[name]) return DEUX.d[name];
    if (svgSur(deuxCache[name])) return deuxCache[name];
    chargerDeux();
    return '';
  }

  // ---------------------------------------------------------------- animation des icônes du menu
  var ANIM_KEY = 'bs-icones-anim';
  // Gestes : étapes [pourcentage, transformation, opacité?], et point d'appui.
  var GESTES = {
    sonne: { o: '50% 15%', k: [[0, 'rotate(0)'], [12, 'rotate(-18deg)'], [24, 'rotate(16deg)'], [36, 'rotate(-12deg)'], [48, 'rotate(10deg)'], [62, 'rotate(-5deg)'], [76, 'rotate(2deg)'], [100, 'rotate(0)']] },
    saute: { o: '50% 100%', k: [[0, 'translateY(0) scale(1)'], [20, 'translateY(0) scale(1.12,.86)'], [45, 'translateY(-6px) scale(.94,1.08)'], [70, 'translateY(0) scale(1.08,.92)'], [85, 'translateY(-1px) scale(1)'], [100, 'translateY(0) scale(1)']] },
    tourne: { o: '50% 50%', k: [[0, 'rotate(0)'], [100, 'rotate(360deg)']] },
    pop: { o: '50% 50%', k: [[0, 'scale(1)'], [30, 'scale(1.35)'], [55, 'scale(.88)'], [75, 'scale(1.1)'], [100, 'scale(1)']] },
    brille: { o: '50% 50%', k: [[0, 'rotate(0) scale(1)'], [35, 'rotate(30deg) scale(1.35)'], [65, 'rotate(-12deg) scale(.9)'], [100, 'rotate(0) scale(1)']] },
    penche: { o: '50% 10%', k: [[0, 'rotate(0)'], [20, 'rotate(20deg)'], [45, 'rotate(-16deg)'], [65, 'rotate(9deg)'], [82, 'rotate(-4deg)'], [100, 'rotate(0)']] },
    vole: { o: '50% 50%', k: [[0, 'translate(0,0) rotate(0)', 1], [40, 'translate(11px,-9px) rotate(-14deg)', 0], [41, 'translate(-11px,9px) rotate(0)', 0], [75, 'translate(1px,-1px)', 1], [100, 'translate(0,0)', 1]] },
    glisse: { o: '50% 50%', k: [[0, 'translateX(0)'], [25, 'translateX(-4px)'], [55, 'translateX(5px)'], [80, 'translateX(-1px)'], [100, 'translateX(0)']] },
    pivote: { o: '50% 50%', k: [[0, 'perspective(60px) rotateY(0)'], [100, 'perspective(60px) rotateY(360deg)']] },
    feuillette: { o: '50% 50%', k: [[0, 'perspective(60px) rotateX(0)'], [60, 'perspective(60px) rotateX(370deg)'], [80, 'perspective(60px) rotateX(350deg)'], [100, 'perspective(60px) rotateX(360deg)']] },
    secoue: { o: '30% 50%', k: [[0, 'translateX(0) rotate(0)'], [12, 'translateX(-2px) rotate(-10deg)'], [24, 'translateX(2px) rotate(10deg)'], [36, 'translateX(-2px) rotate(-8deg)'], [48, 'translateX(2px) rotate(6deg)'], [64, 'translateX(-1px) rotate(-3deg)'], [100, 'translateX(0) rotate(0)']] },
    gelee: { o: '50% 50%', k: [[0, 'scale(1,1)'], [25, 'scale(1.28,.72)'], [37, 'scale(.75,1.25)'], [50, 'scale(1.15,.85)'], [65, 'scale(.95,1.05)'], [78, 'scale(1.04,.96)'], [100, 'scale(1,1)']] },
    pousse: { o: '50% 100%', k: [[0, 'scaleY(1)'], [28, 'scaleY(.35)'], [62, 'scaleY(1.2)'], [80, 'scaleY(.95)'], [100, 'scaleY(1)']] },
    bat: { o: '50% 50%', k: [[0, 'scale(1)'], [14, 'scale(1.28)'], [28, 'scale(1)'], [42, 'scale(1.2)'], [70, 'scale(1)'], [100, 'scale(1)']] },
  };
  var GESTE = {
    today: 'sonne', agenda: 'feuillette', prospects: 'saute', leads: 'brille', pipeline: 'glisse', tasks: 'pop',
    telephone: 'sonne', mail: 'vole', devis: 'gelee', clients: 'saute', payments: 'pivote',
    campagnes: 'secoue', modeles: 'gelee', contenu: 'feuillette', sources: 'pousse', assistants: 'brille', automatisations: 'tourne',
    messages: 'saute', groupes: 'gelee', visio: 'bat', entrainement: 'bat',
    dashboard: 'pop', reports: 'pousse', carte: 'tourne', visiteurs: 'pop', comptes: 'penche', marche: 'pousse', formations: 'bat', tools: 'penche', settings: 'tourne',
  };
  var ANIMS = [['non', 'Désactivée'], ['survol', 'Au survol'], ['fun', 'Fun']];
  var anim = readAnim();
  function readAnim() { var v = ''; try { v = localStorage.getItem(ANIM_KEY) || ''; } catch (e) {} return ANIMS.some(function (a) { return a[0] === v; }) ? v : 'non'; }
  function applyAnim() { document.documentElement.setAttribute('data-bsi-anim', anim); }
  function saveAnim(v) {
    anim = ANIMS.some(function (a) { return a[0] === v; }) ? v : 'non';
    try { localStorage.setItem(ANIM_KEY, anim); } catch (e) {}
    applyAnim(); listeners.forEach(function (l) { l(); });
  }
  function moinsDAnimations() {
    return document.documentElement.getAttribute('data-motion') === 'reduced' || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  // Une rubrique joue son geste une fois (survol, ouverture) ; en « fun », une vague parcourt aussi le menu.
  function animCss() {
    if (document.getElementById('bs-icones-anim')) return;
    var st = document.createElement('style'); st.id = 'bs-icones-anim';
    var CYCLE = 9, PART = 0.11, PAS = 0.3;
    var css = [], ids = NAV.filter(function (n) { return n.id; }).map(function (n) { return n.id; });
    function etapes(k, f) {
      return k.map(function (e) { return (Math.round(e[0] * f * 100) / 100) + '%{transform:' + e[1] + (e.length > 2 ? ';opacity:' + e[2] : '') + '}'; }).join('');
    }
    Object.keys(GESTES).forEach(function (g) {
      var k = GESTES[g].k, fin = k[k.length - 1];
      css.push('@keyframes bsi-' + g + '{' + etapes(k, 1) + '}');
      css.push('@keyframes bsi-' + g + '-v{' + etapes(k, PART) + '100%{transform:' + fin[1] + (fin.length > 2 ? ';opacity:' + fin[2] : '') + '}}');
    });
    var on = 'html[data-bsi-anim="survol"] ', fun = 'html[data-bsi-anim="fun"] ';
    css.push('html[data-bsi-anim="survol"] button[data-nav] .ic,html[data-bsi-anim="fun"] button[data-nav] .ic{will-change:transform}');
    ids.forEach(function (id, i) {
      var g = GESTE[id] || 'pop', G = GESTES[g], b = 'button[data-nav="' + id + '"]';
      var une = 'animation:bsi-' + g + ' .85s cubic-bezier(.3,.7,.4,1) both;transform-origin:' + G.o;
      css.push([on + b + ':hover .ic', on + b + ':focus-visible .ic', on + b + '.active .ic', fun + b + ':hover .ic', fun + b + ':focus-visible .ic'].join(',') + '{' + une + '}');
      css.push(fun + b + ':not(:hover):not(:focus-visible) .ic{animation:bsi-' + g + '-v ' + CYCLE + 's cubic-bezier(.3,.7,.4,1) ' + (1 + i * PAS).toFixed(2) + 's infinite both;transform-origin:' + G.o + '}');
      // Aperçu dans Réglages › Icônes du menu.
      css.push('html:not([data-bsi-anim="non"]) [data-navsel="' + id + '"]:hover .bsi-cur .ic{' + une + '}');
    });
    css.push('@media (prefers-reduced-motion:reduce){html[data-bsi-anim] button[data-nav] .ic,html[data-bsi-anim] [data-navsel] .ic{animation:none!important}}');
    css.push('html[data-motion="reduced"][data-bsi-anim] button[data-nav] .ic,html[data-motion="reduced"][data-bsi-anim] [data-navsel] .ic{animation:none!important}');
    st.textContent = css.join('\n');
    document.head.insertBefore(st, document.getElementById('bs-main'));
  }

  function isHex(c) { return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c); }
  function cleanStyle(st) {
    st = st && typeof st === 'object' ? st : {};
    var teintes = {};
    if (st.teintes && typeof st.teintes === 'object') NAV.forEach(function (n) { if (n.id && isHex(st.teintes[n.id])) teintes[n.id] = st.teintes[n.id].toLowerCase(); });
    // Style enregistré avant l'arrivée du verre (sans « v ») : « Pleines » était le seul choix par défaut, il passe au verre.
    // Un choix « Traits », ou tout choix fait depuis, est gardé.
    var forme = ['verre', 'pleine', 'trait'].indexOf(st.forme) >= 0 ? st.forme : '';
    if (!forme || (forme === 'pleine' && st.v !== 2)) forme = SERVER ? 'verre' : 'pleine';
    if (forme === 'verre' && !SERVER) forme = 'pleine';
    return {
      v: 2,
      forme: forme,
      trait: ['fin', 'normal', 'gras'].indexOf(st.trait) >= 0 ? st.trait : 'normal',
      couleur: ['neutre', 'accent', 'multi', 'perso'].indexOf(st.couleur) >= 0 ? st.couleur : 'neutre',
      perso: isHex(st.perso) ? st.perso.toLowerCase() : '#60a5fa',
      teintes: teintes,
    };
  }
  // Couleur effective d'une rubrique ('' = couleur par défaut du thème).
  function teinte(id) {
    return style.teintes[id] || (style.couleur === 'multi' ? TEINTES[id] : style.couleur === 'perso' ? style.perso : '');
  }
  function applyStyle() {
    var h = document.documentElement;
    h.setAttribute('data-bsi-forme', style.forme); h.setAttribute('data-bsi-trait', style.trait); h.setAttribute('data-bsi-couleur', style.couleur);
    h.style.setProperty('--bsi-perso', style.perso);
    // Couleur choisie pour une rubrique : elle prime sur le style du menu, même sur la rubrique active.
    var el = document.getElementById('bs-icones-teintes');
    if (!el) { el = document.createElement('style'); el.id = 'bs-icones-teintes'; document.head.insertBefore(el, document.getElementById('bs-main')); }
    el.textContent = Object.keys(style.teintes).map(function (id) {
      return '.sidebar [data-nav="' + id + '"] .ic,.bottom-nav [data-nav="' + id + '"] .ic{color:' + style.teintes[id] + '!important}';
    }).concat(style.forme === 'verre' ? reglesVerre() : []).join('\n');
  }
  // Menu et en-têtes de page en verre. Une couleur choisie (accent, multicolore, personnalisée ou par rubrique) teinte le
  // verre neutre ; la page active est en verre blanc sur sa pastille. Une icône choisie dans la bibliothèque prend son image
  // en verre ; seule une icône deux tons sans image reste un tracé, et le titre de la page garde alors l'image de la rubrique.
  function reglesVerre() {
    var css = [], menu = 'html[data-bsi-forme="verre"] :is(.sidebar,.bottom-nav) ';
    Object.keys(VERRE_NAV).forEach(function (id) {
      var img = window.bsIconesAvant.imageMenu(id, map[id]);
      css.push('html[data-bsi-forme="verre"][data-bs-page="' + id + '"]{--bs-page:url(' + VERRE_URL + 'i/' + (img || VERRE_NAV[id]) + '-192.webp)}');
      if (!img) return;
      var z = menu + '[data-nav="' + id + '"]', c = teinte(id) || (style.couleur === 'accent' ? 'var(--accent)' : '');
      css.push(z + ' .ic{--u:url(' + VERRE_URL + (c ? 'n/' : 'i/') + img + '-64.webp)}');
      css.push(z + ' .ic,' + z + ' .ic:hover{background:var(--u) center/contain no-repeat}' + z + ' .ic>*{display:none}');
      if (c) css.push(z + ' .ic{--c:' + c + ';background:var(--u) center/contain no-repeat,linear-gradient(45deg,color-mix(in srgb,var(--c) 82%,#1b1464),var(--c) 45%,color-mix(in srgb,var(--c) 70%,#fff));background-blend-mode:hard-light;-webkit-mask:var(--u) center/contain no-repeat;mask:var(--u) center/contain no-repeat}');
      if (!style.teintes[id]) css.push(z + '.active .ic{--u:url(' + VERRE_URL + 'n/' + img + '-64.webp);background:var(--u) center/contain no-repeat;-webkit-mask:none;mask:none;filter:grayscale(1) contrast(.5) brightness(2.1)}');
    });
    // Téléphone : le bouton « Plus » n'a pas de rubrique à lui.
    var plus = 'html[data-bsi-forme="verre"] .bottom-nav .bn-item:not([data-nav])';
    css.push(plus + ' .ic{background:url(' + VERRE_URL + 'i/layout-grid-64.webp) center/contain no-repeat}' + plus + ' .ic>*{display:none}' +
      plus + '.active .ic{background-image:url(' + VERRE_URL + 'n/layout-grid-64.webp);filter:grayscale(1) contrast(.5) brightness(2.1)}');
    return css;
  }
  // Image d'une rubrique en grand (384 px), pour la première diapositive du mode présentation ; '' sans serveur.
  function image(id) { return SERVER && VERRE_NAV[id] ? VERRE_URL + 'i/' + VERRE_NAV[id] + '-384.webp' : ''; }
  function reglesPetites() {
    var z = 'html[data-bsi-forme="verre"] :is(.sn-item,.tab,.bsl-onglet)', img = '>svg:has(>:is(' + VERRE_PETITES.map(function (n) { return '[data-v="' + n + '"]'; }).join(',') + '))';
    return [z + img + '{width:20px;height:20px;background:var(--u) center/contain no-repeat}', z + img + '>[data-v]{display:none}',
      z + ':is(.active,.on)' + img + '{background-image:var(--un);filter:grayscale(1) contrast(.5) brightness(2.1)}'].concat(VERRE_PETITES.map(function (n) {
      return z + '>svg:has(>[data-v="' + n + '"]){--u:url(' + VERRE_URL + 'i/' + n + '-64.webp);--un:url(' + VERRE_URL + 'n/' + n + '-64.webp)}';
    }));
  }
  // Rubrique ouverte, pour l'icône de l'en-tête de page. Dans un menu qui défile, elle reste toujours visible.
  // L'application l'appelle à chaque changement de page (bsIcones.page) : un clic dans le menu n'émet pas « hashchange ».
  function pageOuverte() {
    document.documentElement.setAttribute('data-bs-page', (location.hash || '').replace(/^#\/?/, '').split(/[?/]/)[0] || 'today');
    setTimeout(function () {
      var b = document.querySelector('.sidebar .sb-scroll .nav-item.active');
      if (b) b.scrollIntoView({ block: 'nearest' });
    }, 80);
  }
  // Réglages enregistrés → { icones, style }. Avant le choix entre les deux jeux d'icônes, tout tenait dans « icones » et
  // « iconesStyle » ; le nouveau jeu (« v: 3 ») a ensuite pris leur place, avec les anciennes icônes dans « iconesAvant ».
  function lire(c) {
    var a = c.iconesAncien || (c.iconesStyle && c.iconesStyle.v === 3 ? { icones: c.iconesAvant } : { icones: c.icones, style: c.iconesStyle });
    return { icones: clean(a.icones), style: cleanStyle(a.style) };
  }
  function lireCle(k) { try { return JSON.parse(localStorage.getItem(k)) || undefined; } catch (e) { return undefined; } }
  function readCache() { return lire({ iconesAncien: lireCle(CACHE_KEY), icones: lireCle('bs-icones'), iconesStyle: lireCle('bs-icones-style') }); }
  function writeCache() { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ icones: map, style: style })); } catch (e) {} }
  function clean(m) {
    var out = {};
    if (!m || typeof m !== 'object') return out;
    NAV.forEach(function (n) { if (n.id && typeof m[n.id] === 'string' && (LIB.d[m[n.id]] || estDeux(m[n.id]))) out[n.id] = m[n.id]; });
    return out;
  }
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  // Nom affiché d'une icône : « ix-call-calling » → « call calling (Iconsax) ».
  function nomLisible(n) { var m = /^(ix|ph)-(.*)$/.exec(n || ''); return m ? m[2].replace(/-/g, ' ') + (m[1] === 'ix' ? ' (Iconsax)' : ' (Phosphor)') : String(n || '').replace(/-/g, ' '); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ---------------------------------------------------------------- dessin
  function svg(name) {
    if (name && name.indexOf('pleine-') === 0) return enVerre(VERRE_NAV[name.slice(7)], PLEINES[name.slice(7)] || '');
    if (estDeux(name)) return svgDeux(name);
    var trace = LIB.d[name] || TRACES[name];
    if (!trace) return '';
    return enVerre(name, svgCache[name] || (svgCache[name] = trace.split('|').map(function (d) { return '<path d="' + d + '"/>'; }).join('')));
  }
  // Style « Verre 3D » : le tracé reste là pour les petites tailles, avec le nom de l'image que les emplacements assez
  // grands (VERRE_ZONES) affichent à sa place.
  function enVerre(name, traces) {
    var n = style.forme === 'verre' && traces && (VERRE_ALIAS[name] || VERRE[name]);
    return n ? '<g data-v="' + n + '">' + traces + '</g>' : traces;
  }
  // Une icône quelconque : celle de l'interface d'abord (mêmes noms que le menu d'origine), sinon la bibliothèque.
  function inner(name) {
    var hs = window.__bsHs ? window.__bsHs() : null;
    return (hs && hs[name]) || svg(name) || (hs && hs.circle) || '';
  }
  function icon(name, size) {
    var traces = inner(name);
    if (traces.indexOf('data-v') < 0) traces = enVerre(name, traces);
    return '<svg class="ic" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + traces + '</svg>';
  }
  // Icône d'un titre de carte, pour les modules qui écrivent leur HTML : même balisage que l'interface.
  function tuile(name) { return '<span class="card-icon">' + icon(name, 16) + '</span>'; }
  // Formes « verre » (par défaut) et « pleine » : l'icône de la rubrique ; forme « trait » : l'icône choisie ou celle d'origine.
  function nav(id, def) { return estDeux(map[id]) ? map[id] : style.forme !== 'trait' && PLEINES[id] ? 'pleine-' + id : map[id] || def; }
  // Même style pour le reste de l'interface (boutons, en-têtes, onglets) : la version deux tons d'une icône si elle existe,
  // sinon '' et l'appelant garde son icône au trait. Le style « Traits » remet les traits partout.
  // En « Verre 3D », une icône sans version deux tons garde le tracé de l'interface, avec le nom de son image.
  function plein(name) {
    var n = style.forme !== 'trait' && PLEINES_UI.noms[name], hs = !n && style.forme === 'verre' && window.__bsHs ? window.__bsHs() : null;
    return enVerre(name, (n && PLEINES_UI.svg[n]) || (hs && (VERRE_ALIAS[name] || VERRE[name]) && hs[name]) || '');
  }
  function refresh() {
    rev++;
    if (window.__bsY) window.__bsY.set({ bsIc: rev });
    listeners.forEach(function (l) { l(); });
  }
  var listeners = [];

  // ---------------------------------------------------------------- enregistrement
  function amb() { return window.bsAmbiance && window.bsAmbiance.etat ? window.bsAmbiance : null; }
  function canEdit() { var a = amb(); return !a || a.etat().modifiable !== false; }
  function enregistrer() {
    writeCache(); applyStyle(); refresh();
    var a = amb();
    return Promise.resolve(a ? a.reglages({ iconesAncien: { icones: map, style: style } }) : undefined);
  }
  function save(next) { map = clean(next); return enregistrer(); }
  function saveStyle(patch) { style = cleanStyle(Object.assign({}, style, patch)); return enregistrer(); }
  function syncFromAmbiance() {
    var a = amb(); if (!a) return;
    if (!a.etat().pret) return;
    var n = lire(a.etat().config || {});
    if (JSON.stringify(n) !== JSON.stringify({ icones: map, style: style })) { map = n.icones; style = n.style; writeCache(); applyStyle(); refresh(); }
  }
  function hook() {
    var a = amb();
    if (a && a.ecouter) { a.ecouter(syncFromAmbiance); syncFromAmbiance(); }
    else setTimeout(hook, 200);
  }

  // ---------------------------------------------------------------- recherche
  // Deux catalogues : « deux » (icônes deux tons, une fois chargées) et « trait » (Lucide, toujours là).
  var index = { trait: null, deux: null };
  function source(src) { return src === 'deux' ? (DEUX || { d: {}, t: {}, g: [] }) : LIB; }
  function buildIndex(src) {
    var L = source(src), ix = {}, groupOf = {};
    L.g.forEach(function (g) { g[1].split(' ').forEach(function (n) { groupOf[n] = g[0]; }); });
    Object.keys(L.d).forEach(function (n) {
      ix[n] = { g: groupOf[n] || 'divers', tags: norm(L.t[n] || '').split(' '), grp: norm(GROUPS[groupOf[n]] || '').split(' ') };
    });
    if (src !== 'deux' || DEUX) index[src === 'deux' ? 'deux' : 'trait'] = ix;
    return ix;
  }
  function getIndex(src) { return index[src === 'deux' ? 'deux' : 'trait'] || buildIndex(src); }
  // Mots-clés à chercher pour un mot tapé : le mot lui-même, puis sa traduction (les premiers mots comptent plus).
  function terms(word) {
    var out = [word], w = word.replace(/s$/, '');
    Object.keys(FR).forEach(function (k) {
      var key = k.replace(/\d+$/, '');
      if (key === word || key === w || (w.length >= 4 && key.indexOf(w) === 0)) out = out.concat(FR[k].split(' '));
    });
    return out.filter(function (t, i) { return t && out.indexOf(t) === i; });
  }
  // Pertinence d'une icône pour un mot : nom de l'icône > mots-clés > thème. 0 = ne correspond pas.
  function weight(ix, n, ts) {
    var best = 0, nameWords = n.replace(/^(ix|ph)-/, '').split('-');
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i], k = 1 - Math.min(i, 12) * 0.04, wgt = 0;
      var match = function (x) { return t.length < 3 ? x === t : x.indexOf(t) === 0; };
      if (nameWords.some(function (x) { return x === t; })) wgt = 8;
      else if (nameWords.some(match)) wgt = 5;
      else if (ix.tags.some(match)) wgt = 2.5;
      else if (ix.grp.some(match)) wgt = 1;
      if (wgt * k > best) best = wgt * k;
    }
    return best;
  }
  function search(q, src) {
    var ix = getIndex(src);
    var words = norm(q).split(' ').filter(function (x) { return x.length >= 2; });
    if (!words.length) return [];
    var lists = words.map(terms), res = [];
    Object.keys(ix).forEach(function (n) {
      var score = 0;
      for (var i = 0; i < lists.length; i++) { var w = weight(ix[n], n, lists[i]); if (!w) return; score += w; }
      res.push([n, score]);
    });
    res.sort(function (a, b) { return b[1] - a[1] || a[0].length - b[0].length || (a[0] < b[0] ? -1 : 1); });
    return res.map(function (r) { return r[0]; });
  }
  function groupList(id, src) {
    var L = source(src);
    if (id === 'toutes') return Object.keys(L.d).sort();
    var g = L.g.filter(function (x) { return x[0] === id; })[0];
    return g ? g[1].split(' ') : [];
  }
  var ideasCache = {};
  function ideas(navId, src) {
    var ck = (src === 'deux' ? 'deux:' : 'trait:') + navId;
    if (ideasCache[ck]) return ideasCache[ck];
    if (src === 'deux' && !DEUX) return [];
    var out = src === 'deux' ? [] : (LIB.i[navId] || '').split(' ').filter(function (n) { return LIB.d[n]; });
    // Puis, mot par mot, les meilleures icônes de la recherche, en alternant pour garder de la variété.
    var lists = (IDEES_MOTS[navId] || '').split(' ').filter(Boolean).map(function (w) { return search(w, src).slice(0, 12); });
    var bof = /(^|-)(x|off|minus|lock|dashed|slash|bug|omega|alert|question|playing)(-|$)/;
    lists = lists.map(function (l) { return l.filter(function (n) { return !bof.test(n); }); });
    for (var r = 0; r < 12 && out.length < 40; r++) lists.forEach(function (l) { var n = l[r]; if (n && out.indexOf(n) < 0 && out.length < 40) out.push(n); });
    return (ideasCache[ck] = out);
  }
  function samePack(pk) {
    var a = Object.keys(map), b = Object.keys(pk.map);
    return a.length === b.length && b.every(function (k) { return map[k] === pk.map[k]; });
  }

  // ---------------------------------------------------------------- styles
  // Style des icônes du menu (toujours chargé) : épaisseur du trait et couleur.
  function globalCss() {
    var st = document.createElement('style'); st.id = 'bs-icones-menu';
    var multi = Object.keys(TEINTES).map(function (id) {
      return 'html[data-bsi-couleur="multi"] [data-nav="' + id + '"] .ic{color:' + TEINTES[id] + '}';
    });
    st.textContent = [
      // Mode sombre : rubriques du menu bien blanches (texte et icônes), active comprise.
      '[data-scheme="dark"] .sidebar .nav-item,[data-scheme="dark"] .sidebar .nav-item:hover,[data-scheme="dark"] .sidebar .nav-item.active{color:#fff}',
      '[data-scheme="dark"][data-bsi-couleur="neutre"] .sidebar .nav-item .ic{color:#fff}',
      '[data-scheme="dark"] .bottom-nav .bn-item,[data-scheme="dark"] .bottom-nav .bn-item.active{color:#fff}',
      'html[data-bsi-couleur="perso"] .sidebar .nav-item .ic,html[data-bsi-couleur="perso"] .bottom-nav .bn-item .ic{color:var(--bsi-perso)}',
      'html[data-bsi-trait="fin"] .sidebar .nav-item .ic,html[data-bsi-trait="fin"] .bottom-nav .ic{stroke-width:1.5}',
      'html[data-bsi-trait="gras"] .sidebar .nav-item .ic,html[data-bsi-trait="gras"] .bottom-nav .ic{stroke-width:2.6}',
      'html[data-bsi-couleur="accent"] .sidebar .nav-item .ic{color:var(--accent-text,var(--accent))}',
      '[data-scheme="light"][data-bsi-couleur="accent"] .sidebar .nav-item .ic{color:var(--accent)}',
      'html[data-bsi-couleur="multi"] .sidebar .nav-item .ic{filter:drop-shadow(0 0 6px currentColor) saturate(1.1)}',
      '[data-scheme="light"][data-bsi-couleur="multi"] .sidebar .nav-item .ic{filter:none}',
      // Style « Verre 3D » : l'image prend la place du tracé, et de la tuile autour quand il y en a une.
      'html[data-bsi-forme="verre"] :is(' + VERRE_TUILES + '):has(>svg>[data-v]){background:none!important;border-color:transparent!important;box-shadow:none!important}',
      'html[data-bsi-forme="verre"] ' + VERRE_ZONES + '>svg:has(>[data-v]){width:var(--vt,100%);height:var(--vt,100%);margin:var(--vm,0);flex:none;background:var(--u) center/contain no-repeat}',
      'html[data-bsi-forme="verre"] ' + VERRE_ZONES + '>svg>[data-v]{display:none}',
    ].concat(multi, reglesPetites(), Object.keys(VERRE).map(function (n) {
      return 'html[data-bsi-forme="verre"] ' + VERRE_ZONES + '>svg:has(>[data-v="' + n + '"]){--u:url(' + VERRE_URL + 'i/' + n + '-192.webp)}';
    })).join('\n');
    document.head.insertBefore(st, document.getElementById('bs-main'));
  }
  var cssDone = false;
  function ensureCss() {
    if (cssDone) return; cssDone = true;
    var st = document.createElement('style'); st.id = 'bs-icones-css';
    st.textContent = [
      '.bsi-layout{display:grid;grid-template-columns:minmax(220px,280px) 1fr;gap:18px;margin-top:14px;align-items:start}',
      '@media (max-width:900px){.bsi-layout{grid-template-columns:1fr}}',
      '.bsi-nav{display:flex;flex-direction:column;gap:3px;position:sticky;top:12px}',
      '.bsi-gl{font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--text-3);margin:10px 10px 4px}',
      '.bsi-gl:first-child{margin-top:0}',
      '.bsi-row{display:flex;align-items:center;gap:10px;width:100%;padding:5px 8px;border-radius:12px;border:1px solid transparent;background:transparent;color:var(--text-2);font:inherit;font-size:14px;font-weight:600;text-align:left;cursor:pointer;transition:background .15s,border-color .15s,color .15s}',
      '.bsi-row:hover{background:rgb(var(--text-rgb)/.05);color:var(--text)}',
      '.bsi-row.sel{background:linear-gradient(180deg,rgb(var(--accent-rgb)/.2),rgb(var(--accent-rgb)/.1));border-color:rgb(var(--accent-rgb)/.45);color:var(--text);box-shadow:inset 0 1px 0 rgb(255 255 255/.08),0 6px 18px -8px rgb(var(--accent-rgb)/.6)}',
      '.bsi-cur{width:30px;height:30px;flex:none;display:grid;place-items:center;border-radius:10px;background:linear-gradient(180deg,rgb(var(--text-rgb)/.08),rgb(var(--text-rgb)/.03));border:1px solid var(--border);color:var(--text)}',
      '.bsi-row[style] .bsi-cur{color:var(--bsi-t)}',
      '.bsi-row.sel .bsi-cur{background:linear-gradient(180deg,rgb(var(--accent-rgb)),color-mix(in srgb,rgb(var(--accent-rgb)) 70%,#000));border-color:transparent;color:#fff;box-shadow:0 4px 12px -4px rgb(var(--accent-rgb)/.8)}',
      '.bsi-lab{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.bsi-mod{font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:999px;background:rgb(var(--accent-rgb)/.16);color:rgb(var(--accent-rgb))}',
      '.bsi-pick{min-width:0;border:1px solid var(--border);border-radius:16px;padding:16px;background:linear-gradient(180deg,rgb(var(--text-rgb)/.035),transparent 60%)}',
      '.bsi-head{display:flex;align-items:center;gap:14px;margin-bottom:14px;flex-wrap:wrap}',
      '.bsi-big{width:58px;height:58px;flex:none;display:grid;place-items:center;border-radius:16px;color:#fff;background:radial-gradient(120% 100% at 30% 15%,color-mix(in srgb,rgb(var(--accent-rgb)) 55%,#fff),rgb(var(--accent-rgb)) 45%,color-mix(in srgb,rgb(var(--accent-rgb)) 55%,#000));box-shadow:inset 0 1px 0 rgb(255 255 255/.35),0 10px 24px -10px rgb(var(--accent-rgb)/.9)}',
      '.bsi-ht{flex:1;min-width:200px}',
      '.bsi-ht b{display:block;font-size:15.5px;color:var(--text);line-height:1.3}',
      '.bsi-ht span{font-size:13px;color:var(--text-3)}',
      '.bsi-tools{display:flex;gap:8px;align-items:center;margin-bottom:12px;flex-wrap:wrap}',
      '.bsi-tools .search{flex:1;min-width:220px}',
      '.bsi-src{flex:none}',
      '.bsi-count{font-size:12.5px;color:var(--text-3);white-space:nowrap}',
      '.bsi-chips{display:flex;gap:6px;flex-wrap:nowrap;overflow-x:auto;margin:0 -4px 12px;padding:2px 4px 6px;scrollbar-width:thin;-webkit-mask-image:linear-gradient(90deg,#000 92%,transparent);mask-image:linear-gradient(90deg,#000 92%,transparent)}',
      '.bsi-chip{flex:none;white-space:nowrap;padding:5px 11px;border-radius:999px;border:1px solid var(--border);background:var(--surface);color:var(--text-2);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;transition:all .15s}',
      '.bsi-chip:hover{color:var(--text);border-color:rgb(var(--accent-rgb)/.4)}',
      '.bsi-chip.on{background:rgb(var(--accent-rgb));border-color:rgb(var(--accent-rgb));color:#fff;box-shadow:0 4px 12px -5px rgb(var(--accent-rgb)/.9)}',
      '.bsi-chip small{opacity:.7;font-weight:600;margin-left:3px}',
      '.bsi-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(52px,1fr));gap:6px;max-height:440px;overflow:auto;padding:2px;scrollbar-width:thin}',
      '.bsi-ic{aspect-ratio:1;display:grid;place-items:center;border-radius:12px;border:1px solid transparent;background:rgb(var(--text-rgb)/.04);color:var(--text-2);cursor:pointer;transition:background .12s,color .12s,border-color .12s,transform .12s}',
      '.bsi-ic:hover{background:rgb(var(--accent-rgb)/.14);color:var(--text);border-color:rgb(var(--accent-rgb)/.35);transform:translateY(-1px)}',
      '.bsi-ic.on{background:linear-gradient(180deg,rgb(var(--accent-rgb)),color-mix(in srgb,rgb(var(--accent-rgb)) 70%,#000));color:#fff;border-color:transparent;box-shadow:0 6px 16px -6px rgb(var(--accent-rgb)/.9)}',
      '.bsi-ic:disabled{cursor:default;transform:none}',
      '.bsi-empty{padding:26px 8px;text-align:center;color:var(--text-3);font-size:13.5px}',
      '.bsi-foot{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-top:14px}',
      '.bsi-lock{display:flex;gap:8px;align-items:center;padding:10px 12px;border-radius:12px;background:rgb(var(--text-rgb)/.05);color:var(--text-2);font-size:13px;margin-top:12px}',
      '.bsi-hint{font-size:12.5px;color:var(--text-3)}',
      '.bsi-packs{display:grid;grid-template-columns:repeat(auto-fill,minmax(158px,1fr));gap:10px;margin-top:14px}',
      '.bsi-pack{position:relative;display:flex;flex-direction:column;gap:4px;align-items:stretch;text-align:left;padding:12px 13px 11px;border-radius:14px;border:1px solid var(--border);background:linear-gradient(180deg,rgb(var(--text-rgb)/.045),rgb(var(--text-rgb)/.015));color:var(--text);font:inherit;cursor:pointer;transition:border-color .15s,box-shadow .15s,transform .15s,background .15s}',
      '.bsi-pack:hover{border-color:rgb(var(--accent-rgb)/.45);transform:translateY(-1px);box-shadow:0 10px 24px -14px rgb(var(--accent-rgb)/.8)}',
      '.bsi-pack.on{border-color:rgb(var(--accent-rgb)/.7);background:linear-gradient(180deg,rgb(var(--accent-rgb)/.16),rgb(var(--accent-rgb)/.05));box-shadow:inset 0 1px 0 rgb(255 255 255/.08),0 10px 26px -14px rgb(var(--accent-rgb)/.9)}',
      '.bsi-pack:disabled{cursor:default;transform:none}',
      '.bsi-pk-h{display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.bsi-pk-h b{font-size:14px}',
      '.bsi-pk-ok{display:inline-flex;align-items:center;gap:3px;font-size:10.5px;font-weight:700;padding:2px 7px 2px 5px;border-radius:999px;background:rgb(var(--accent-rgb));color:#fff}',
      '.bsi-pk-d{font-size:12px;color:var(--text-3);line-height:1.35}',
      '.bsi-pk-s{display:grid;grid-template-columns:repeat(7,1fr);gap:4px 3px;margin-top:7px;color:var(--text-2)}',
      '.bsi-pk-s i{display:grid;place-items:center;height:22px;border-radius:6px;background:rgb(var(--text-rgb)/.05)}',
      '.bsi-pack.on .bsi-pk-s{color:var(--text)}',
      'html[data-bsi-trait="fin"] .bsi-pk-s .ic{stroke-width:1.5}',
      'html[data-bsi-trait="gras"] .bsi-pk-s .ic{stroke-width:2.6}',
      '.bsi-style{display:flex;gap:18px;flex-wrap:wrap;margin-top:14px;padding:12px 14px;border-radius:14px;border:1px solid var(--border);background:rgb(var(--text-rgb)/.025)}',
      '.bsi-st{display:flex;align-items:center;gap:10px}',
      '.bsi-st-l{font-size:13px;font-weight:650;color:var(--text-2)}',
      '.bsi-colors{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 14px;padding:10px 12px;border-radius:12px;border:1px solid var(--border);background:rgb(var(--text-rgb)/.025)}',
      '.bsi-colors .bsi-st-l{margin-right:2px}',
      '.bsi-sw{display:flex;gap:6px;flex-wrap:wrap;align-items:center}',
      '.bsi-dot{width:24px;height:24px;border-radius:50%;border:2px solid rgb(var(--text-rgb)/.18);background:var(--c);cursor:pointer;padding:0;transition:transform .12s,box-shadow .12s}',
      '.bsi-dot:hover{transform:scale(1.12)}',
      '.bsi-dot.on{box-shadow:0 0 0 2px var(--surface),0 0 0 4px rgb(var(--accent-rgb))}',
      '.bsi-dot:disabled{cursor:default;transform:none}',
      '.bsi-pick-c{position:relative;width:30px;height:30px;border-radius:9px;overflow:hidden;border:1px solid var(--border);background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red);cursor:pointer;flex:none}',
      '.bsi-pick-c input{position:absolute;inset:-6px;width:calc(100% + 12px);height:calc(100% + 12px);opacity:0;cursor:pointer;border:0;padding:0}',
      '.bsi-auto{font-size:12.5px}',
      '.bsi-anim-h{flex-basis:100%;margin:0}',
      'html[data-bsi-trait="fin"] .bsi-cur .ic{stroke-width:1.5}',
      'html[data-bsi-trait="gras"] .bsi-cur .ic{stroke-width:2.6}',
    ].join('\n');
    document.head.appendChild(st);
  }

  // ---------------------------------------------------------------- Réglages › Icônes du menu
  function monterReglages(el) {
    if (!el || el.getAttribute('data-bsi')) return;
    el.setAttribute('data-bsi', '1');
    ensureCss();
    // src : « deux » (icônes deux tons, par défaut) ou « trait » (icônes au trait).
    var ui = { sel: 'formations', q: '', cat: 'idees', src: SERVER ? 'deux' : 'trait' };
    function current(id) { var n = NAV.filter(function (x) { return x.id === id; })[0]; return nav(id, n && n.def); }
    function list() {
      if (ui.src === 'deux' && !DEUX) return [];
      if (ui.q.trim()) return search(ui.q, ui.src);
      if (ui.cat === 'idees') return ideas(ui.sel, ui.src);
      return groupList(ui.cat, ui.src);
    }
    function gridHtml(ro) {
      if (ui.src === 'deux' && !DEUX) {
        chargerDeux();
        if (deuxEtat === 'charge') return BlackStartLoader.zone('Chargement des 2 405 icônes deux tons…');
        return '<div class="bsi-empty">' + (deuxEtat === 'absent' ? 'Les icônes deux tons sont disponibles dans la version en ligne du CRM.' : deuxEtat === 'erreur' ? 'La bibliothèque deux tons n’a pas pu être chargée (connexion ?). Les icônes au trait restent disponibles.' : '') + '</div>';
      }
      var names = list(), cur = map[ui.sel] || '';
      if (!names.length) return '<div class="bsi-empty">Aucune icône pour « ' + esc(ui.q) + ' ». Essayez un autre mot : formation, argent, équipe, fusée…</div>';
      return names.map(function (n) {
        return '<button type="button" class="bsi-ic' + (n === cur ? ' on' : '') + '" data-ic="' + n + '" title="' + esc(nomLisible(n)) + '"' + (ro ? ' disabled' : '') + '>' + icon(n, 22) + '</button>';
      }).join('');
    }
    function countTxt() {
      var n = list().length;
      return n + ' icône' + (n > 1 ? 's' : '');
    }
    function render() {
      if (!el.isConnected) return;
      var ro = !canEdit(), selNav = NAV.filter(function (x) { return x.id === ui.sel; })[0];
      var total = Object.keys(source(ui.src).d).length || (ui.src === 'deux' ? 2405 : 0), mods = Object.keys(map).length;
      var nTrait = Object.keys(LIB.d).length;
      var where = SERVER ? 'Le choix est partagé avec toute l’équipe.' : 'Le choix est enregistré dans ce navigateur.';
      var left = '<nav class="bsi-nav" aria-label="Rubriques du menu">' + NAV.map(function (n) {
        if (n.group) return '<div class="bsi-gl">' + esc(n.group) + '</div>';
        return '<button type="button" class="bsi-row' + (n.id === ui.sel ? ' sel' : '') + '" data-navsel="' + n.id + '"' + (teinte(n.id) && n.id !== ui.sel ? ' style="--bsi-t:' + teinte(n.id) + '"' : '') + '><span class="bsi-cur">' + icon(current(n.id), 17) + '</span><span class="bsi-lab">' + esc(n.label) + '</span>' + (map[n.id] || style.teintes[n.id] ? '<span class="bsi-mod">modifiée</span>' : '') + '</button>';
      }).join('') + '</nav>';
      var chips = [['idees', 'Idées pour « ' + selNav.label + ' »']].concat([['toutes', 'Toutes', total]]).concat(source(ui.src).g.map(function (g) { return [g[0], GROUPS[g[0]] || g[0], g[1].split(' ').length]; }));
      var srcs = '<div role="tablist" class="segmented bsi-src" aria-label="Bibliothèque">' + [['deux', 'Deux tons', 2405], ['trait', 'Traits', nTrait]].map(function (o) {
        var on = ui.src === o[0];
        return '<button type="button" role="tab" aria-selected="' + on + '" class="seg' + (on ? ' active' : '') + '" data-src="' + o[0] + '"><span>' + o[1] + '</span><span class="seg-count">' + o[2].toLocaleString('fr-FR') + '</span></button>';
      }).join('') + '</div>';
      var right = '<div class="bsi-pick">' +
        '<div class="bsi-head"><span class="bsi-big"' + (teinte(ui.sel) ? ' style="color:' + teinte(ui.sel) + ';background:radial-gradient(120% 100% at 30% 15%,#2a3448,#0b111c)"' : '') + '>' + icon(current(ui.sel), 30) + '</span><div class="bsi-ht"><b>Icône de « ' + esc(selNav.label) + ' »</b><span>' + (map[ui.sel] ? 'Icône choisie : ' + esc(nomLisible(map[ui.sel])) : 'Icône d’origine') + '</span></div>' +
        (map[ui.sel] && !ro ? '<button type="button" class="btn btn-secondary btn-md" data-act="reset">Remettre l’icône d’origine</button>' : '') + '</div>' +
        colorRow(ro) +
        '<div class="bsi-tools">' + srcs + '<div class="search"><svg class="ic" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner('search') + '</svg>' +
        '<input class="search-input" data-q placeholder="Rechercher : formation, argent, équipe, fusée…" value="' + esc(ui.q) + '" aria-label="Rechercher une icône"></div><span class="bsi-count" data-count>' + countTxt() + '</span></div>' +
        '<div class="bsi-chips"' + (ui.q.trim() ? ' style="opacity:.45"' : '') + '>' + chips.map(function (c) {
          return '<button type="button" class="bsi-chip' + (!ui.q.trim() && ui.cat === c[0] ? ' on' : '') + '" data-cat="' + c[0] + '">' + esc(c[1]) + (c[2] ? '<small>' + c[2] + '</small>' : '') + '</button>';
        }).join('') + '</div>' +
        '<div class="bsi-grid" data-grid>' + gridHtml(ro) + '</div>' +
        '<div class="bsi-foot"><span class="bsi-hint">' + (ro ? '' : 'Cliquez sur une icône : le menu change tout de suite.') + '</span>' +
        (mods && !ro ? '<button type="button" class="btn btn-ghost btn-md" data-act="resetall">Tout remettre d’origine (' + mods + ')</button>' : '') + '</div></div>';
      var lock = ro ? '<div class="bsi-lock">' + icon('lock', 15) + 'Seul un administrateur peut changer les icônes du menu de l’équipe.</div>' : '';
      var focusQ = document.activeElement && document.activeElement.hasAttribute && document.activeElement.hasAttribute('data-q') && el.contains(document.activeElement);
      el.innerHTML = '<section class="card"><header class="card-head"><div class="card-title-wrap"><span class="card-icon">' + icon('shapes', 16) + '</span><div><h3 class="card-title">Icônes du menu</h3>' +
        '<p class="card-sub">Donnez à chaque rubrique l’icône qui lui parle, parmi ' + (2405 + nTrait).toLocaleString('fr-FR') + ' icônes classées par thème. ' + where + '</p></div></div></header>' +
        lock + packsHtml(ro) + styleRow(ro) + '<div class="bsi-layout">' + left + right + '</div></section>';
      if (focusQ) { var qi = el.querySelector('[data-q]'); qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); }
    }
    function seg(key, opts, ro) {
      return '<div role="tablist" class="segmented">' + opts.map(function (o) {
        var on = style[key] === o[0];
        return '<button type="button" role="tab" aria-selected="' + on + '" class="seg' + (on ? ' active' : '') + '" data-st="' + key + ':' + o[0] + '"' + (ro ? ' disabled' : '') + '><span>' + o[1] + '</span></button>';
      }).join('') + '</div>';
    }
    function packsHtml(ro) {
      return '<div class="bsi-packs" role="list" aria-label="Packs d’icônes">' + PACKS.map(function (pk) {
        var on = samePack(pk);
        var strip = ORDRE.map(function (id) {
          var n = pk.map[id] || NAV.filter(function (x) { return x.id === id; })[0].def;
          return '<i' + (teinte(id) ? ' style="color:' + teinte(id) + '"' : '') + '>' + icon(n, 15) + '</i>';
        }).join('');
        return '<button type="button" role="listitem" class="bsi-pack' + (on ? ' on' : '') + '" data-pack="' + pk.id + '"' + (ro ? ' disabled' : '') + ' aria-pressed="' + on + '">' +
          '<span class="bsi-pk-h"><b>' + esc(pk.nom) + '</b>' + (on ? '<span class="bsi-pk-ok">' + icon('check', 12) + 'Actif</span>' : '') + '</span>' +
          '<span class="bsi-pk-d">' + esc(pk.desc) + '</span><span class="bsi-pk-s">' + strip + '</span></button>';
      }).join('') + '</div>';
    }
    function swatches(cur, kind, ro) {
      return '<div class="bsi-sw">' + NUANCIER.map(function (c) {
        return '<button type="button" class="bsi-dot' + (cur === c ? ' on' : '') + '" style="--c:' + c + '" data-col="' + kind + ':' + c + '" title="' + c + '" aria-label="Couleur ' + c + '"' + (ro ? ' disabled' : '') + '></button>';
      }).join('') +
        '<label class="bsi-pick-c" title="Autre couleur…"><input type="color" value="' + (cur || '#60a5fa') + '" data-colin="' + kind + '" aria-label="Choisir une autre couleur"' + (ro ? ' disabled' : '') + '></label></div>';
    }
    function styleRow(ro) {
      var nT = Object.keys(style.teintes).length;
      return '<div class="bsi-style"><div class="bsi-st"><span class="bsi-st-l">Style</span>' + seg('forme', (SERVER ? [['verre', 'Verre 3D']] : []).concat([['pleine', 'Pleines (deux tons)'], ['trait', 'Traits']]), ro) + '</div><div class="bsi-st"><span class="bsi-st-l">Trait</span>' + seg('trait', [['fin', 'Fin'], ['normal', 'Normal'], ['gras', 'Gras']], ro) + '</div>' +
        '<div class="bsi-st"><span class="bsi-st-l">Couleur</span>' + seg('couleur', [['neutre', style.forme === 'verre' ? 'D’origine' : 'Neutre'], ['accent', 'Accent'], ['multi', 'Multicolore'], ['perso', 'Personnalisée']], ro) + '</div>' +
        (style.couleur === 'perso' ? '<div class="bsi-st"><span class="bsi-st-l">Teinte du menu</span>' + swatches(style.perso, 'perso', ro) + '</div>' : '') +
        (nT && !ro ? '<button type="button" class="btn btn-ghost btn-sm" data-act="resetcol">Effacer les couleurs par rubrique (' + nT + ')</button>' : '') +
        '<div class="bsi-st"><span class="bsi-st-l">Animation</span><div role="tablist" class="segmented" aria-label="Animation des icônes">' + ANIMS.map(function (a) {
          var on = anim === a[0];
          return '<button type="button" role="tab" aria-selected="' + on + '" class="seg' + (on ? ' active' : '') + '" data-anim="' + a[0] + '"><span>' + a[1] + '</span></button>';
        }).join('') + '</div></div>' +
        '<p class="bsi-hint bsi-anim-h" data-anim-h>' + animHint() + '</p></div>';
    }
    function animHint() {
      if (anim !== 'non' && moinsDAnimations()) return 'Votre appareil ou le réglage « Réduire les animations » (Apparence) coupe les animations : désactivez-le pour les voir.';
      if (anim === 'fun') return 'Une vague parcourt le menu de temps en temps, et chaque icône fait son geste quand vous la survolez. Réglage personnel, gardé dans ce navigateur.';
      if (anim === 'survol') return 'Chaque icône fait son geste quand vous la survolez ou ouvrez la rubrique. Réglage personnel, gardé dans ce navigateur.';
      return 'Faites bouger les icônes : le téléphone sonne, l’enveloppe s’envole, la pièce tourne… Réglage personnel, gardé dans ce navigateur.';
    }
    function colorRow(ro) {
      var own = style.teintes[ui.sel] || '';
      return '<div class="bsi-colors"><span class="bsi-st-l">Couleur de l’icône</span>' + swatches(own, 'sel', ro) +
        (own && !ro ? '<button type="button" class="btn btn-ghost btn-sm bsi-auto" data-act="autocol">Couleur automatique</button>' : '<span class="bsi-hint">' + (own ? '' : 'Automatique : suit le style du menu.') + '</span>') + '</div>';
    }
    // Choix d'une couleur : aperçu immédiat, enregistrement à la validation.
    function colorPatch(kind, c) {
      if (kind === 'perso') return { perso: c, couleur: 'perso' };
      var t = Object.assign({}, style.teintes); t[ui.sel] = c;
      return { teintes: t };
    }
    function renderGrid() {
      var g = el.querySelector('[data-grid]'), c = el.querySelector('[data-count]'), chips = el.querySelector('.bsi-chips');
      if (!g) return render();
      g.innerHTML = gridHtml(!canEdit()); g.scrollTop = 0;
      if (c) c.textContent = countTxt();
      if (chips) {
        chips.style.opacity = ui.q.trim() ? '.45' : '';
        Array.prototype.forEach.call(chips.children, function (b) { b.classList.toggle('on', !ui.q.trim() && b.getAttribute('data-cat') === ui.cat); });
      }
    }
    el.addEventListener('click', function (e) {
      var t = e.target.closest('[data-navsel],[data-cat],[data-ic],[data-act],[data-st],[data-pack],[data-col],[data-anim],[data-src]'); if (!t || t.disabled) return;
      if (t.hasAttribute('data-src')) { ui.src = t.getAttribute('data-src'); ui.cat = 'idees'; render(); return; }
      if (t.hasAttribute('data-anim')) { saveAnim(t.getAttribute('data-anim')); return; }
      if (t.hasAttribute('data-col')) { if (!canEdit()) return; var kc = t.getAttribute('data-col').split(':'); saveStyle(colorPatch(kc[0], kc[1])); return; }
      if (t.hasAttribute('data-pack')) { if (!canEdit()) return; var pk = PACKS.filter(function (x) { return x.id === t.getAttribute('data-pack'); })[0]; if (pk) save(Object.assign({}, pk.map)); return; }
      if (t.hasAttribute('data-st')) { if (!canEdit()) return; var kv = t.getAttribute('data-st').split(':'), p = {}; p[kv[0]] = kv[1]; saveStyle(p); return; }
      if (t.hasAttribute('data-navsel')) { ui.sel = t.getAttribute('data-navsel'); if (ui.cat === 'idees' || !ui.q) ui.cat = 'idees'; render(); return; }
      if (t.hasAttribute('data-cat')) { ui.cat = t.getAttribute('data-cat'); ui.q = ''; var qi = el.querySelector('[data-q]'); if (qi) qi.value = ''; renderGrid(); return; }
      if (!canEdit()) return;
      if (t.hasAttribute('data-ic')) {
        // Une icône deux tons garde le style « Pleines » ; une icône au trait passe le menu au style « Traits ».
        var choisie = t.getAttribute('data-ic'), next = Object.assign({}, map); next[ui.sel] = choisie;
        if (!estDeux(choisie) && style.forme !== 'trait') saveStyle({ forme: 'trait' });
        save(next); garderDeux(); return;
      }
      var act = t.getAttribute('data-act');
      if (act === 'autocol') { var t2 = Object.assign({}, style.teintes); delete t2[ui.sel]; saveStyle({ teintes: t2 }); return; }
      if (act === 'resetcol') { if (confirm('Effacer les couleurs choisies rubrique par rubrique ?')) saveStyle({ teintes: {} }); return; }
      if (act === 'reset') { var n2 = Object.assign({}, map); delete n2[ui.sel]; save(n2); }
      else if (act === 'resetall' && confirm('Remettre toutes les icônes du menu d’origine ?')) save({});
    });
    var tmr = null;
    el.addEventListener('input', function (e) {
      if (e.target.hasAttribute && e.target.hasAttribute('data-colin')) {
        // Aperçu en direct pendant qu'on glisse dans le nuancier (sans enregistrer à chaque pas).
        var p = colorPatch(e.target.getAttribute('data-colin'), e.target.value.toLowerCase());
        style = cleanStyle(Object.assign({}, style, p)); applyStyle();
        return;
      }
      if (!e.target.hasAttribute || !e.target.hasAttribute('data-q')) return;
      ui.q = e.target.value; clearTimeout(tmr); tmr = setTimeout(renderGrid, 120);
    });
    el.addEventListener('change', function (e) {
      if (!e.target.hasAttribute || !e.target.hasAttribute('data-colin') || !canEdit()) return;
      saveStyle(colorPatch(e.target.getAttribute('data-colin'), e.target.value.toLowerCase()));
    });
    var l = function () { if (!el.isConnected) { listeners.splice(listeners.indexOf(l), 1); return; } render(); };
    listeners.push(l);
    render();
  }

  window.bsIcones = { svg: svg, nav: nav, plein: plein, icon: icon, tuile: tuile, image: image, page: pageOuverte, monterReglages: monterReglages, animation: function (v) { if (v === undefined) return anim; saveAnim(v); }, choix: function () { return Object.assign({}, map); }, choisir: function (id, nom) { var n = Object.assign({}, map); if (nom) n[id] = nom; else delete n[id]; return save(n); }, chercher: search };
  applyStyle(); applyAnim(); pageOuverte();
  window.addEventListener('hashchange', pageOuverte);
  if (document.head) { globalCss(); animCss(); } else document.addEventListener('DOMContentLoaded', function () { globalCss(); animCss(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
})();

