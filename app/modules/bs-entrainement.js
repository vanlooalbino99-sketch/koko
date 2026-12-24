/* Blackstart CRM : rubrique « Simulations IA » (ancienne « Entraînement »).
 *
 * Simulateur d'appel dans le CRM, en trois colonnes : scénarios à gauche (modèles prêts à l'emploi avec des
 * prospects fictifs, ou vos prospects du CRM), appel au centre, profil du prospect, analyse de performance et
 * recommandations à droite. Claude joue le prospect à la voix (micro + voix du navigateur) ou au clavier, puis note
 * l'appel sur 10 avec six compétences sur 100. Sans clé Claude, un prospect « sans IA » enchaîne les objections du
 * script et l'appel reçoit une note estimée. La fiche envoyée à Claude ne contient ni nom de contact, ni e-mail,
 * ni téléphone.
 * Voix réalistes : avec une clé ElevenLabs (collée ici par un administrateur, la même que pour la voix off de la
 * formation), chaque réplique du prospect est lue par une voix ElevenLabs de son genre, toujours la même pour un même
 * prospect ; au moindre souci, la voix du navigateur prend le relais.
 * Pitchbase (pitchbase.app) reste disponible dans une fenêtre à côté : il refuse d'être affiché dans un autre site.
 * Chaque entraînement est noté sur la fiche du prospect.
 */
(function () {
  'use strict';
  if (window.bsEntrainement) return;

  var SITE = 'https://pitchbase.app/app';
  var CLE = 'bs-entrainement';
  function lire(d) { try { var v = JSON.parse(localStorage.getItem(CLE)); return v && typeof v === 'object' ? v : d; } catch (e) { return d; } }
  function ecrire() { try { localStorage.setItem(CLE, JSON.stringify(P)); } catch (e) { /* stockage indisponible */ } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  var P = lire({});
  if (!P.offre) P.offre = 'un CRM sur mesure et de la génération de leads, pour trouver de nouveaux clients et ne plus en perdre';
  if (!P.niveau) P.niveau = 'normal';
  if (!P.mode) P.mode = 'voix';
  if (!Array.isArray(P.historique)) P.historique = [];
  if (!P.appels || typeof P.appels !== 'object') P.appels = {};
  if (!P.notes || typeof P.notes !== 'object') P.notes = {};

  var Reco = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  var synth = window.speechSynthesis || null;

  // ia : null (on ne sait pas encore), true, false. appel : simulation en cours. rapport : note de la dernière simulation.
  // sel : scénario choisi (modèle, prospect du CRM ou scénario personnalisé). filtre : famille affichée à gauche.
  var S = { prospectId: '', objectif: '', fiche: '', modifiee: false, integrable: null, ouvert: false, msg: null,
    ia: null, admin: false, source: null, cleMsg: null, cleEnvoi: false, voirCle: false, appel: null, rapport: null,
    sel: { type: 'modele', id: 'ia-b2b' }, filtre: 'tout', onglet: 'transcription',
    // vx : voix réalistes ElevenLabs (état du serveur) ; vxOuvert : réglage déplié (administrateurs).
    vx: null, vxOuvert: false, vxListe: null, vxAuto: null, vxEnvoi: false, vxMsg: null, vxCle: false, vxChoix: { f: '', h: '' } };
  var racine, fenetre;

  var NIVEAUX = {
    facile: ['Facile', 'Curieux et poli, il pose des questions mais finit par écouter.'],
    normal: ['Normal', 'Pressé et un peu méfiant : il veut savoir vite pourquoi je l’appelle.'],
    difficile: ['Difficile', 'Fermé, il cherche à raccrocher et enchaîne les objections.']
  };
  var OBJECTIFS = {
    rdv: 'Obtenir un rendez-vous pour un audit gratuit de 20 minutes (proposer deux créneaux).',
    relance: 'Relancer la proposition envoyée et obtenir une décision ou une date de signature.',
    signature: 'Conclure : faire valider la proposition et fixer le démarrage.',
    rappel: 'Rattraper un prospect qui n’avait pas répondu et obtenir un rendez-vous.',
    decouverte: 'Comprendre son besoin, son budget et son calendrier, puis fixer un rendez-vous pour présenter une proposition.'
  };
  var OBJ_COURT = { rdv: 'Obtenir un rendez-vous', relance: 'Relancer une proposition', signature: 'Conclure la vente', rappel: 'Rattraper un injoignable', decouverte: 'Découvrir le besoin' };
  var OBJECTIONS = ['« Je n’ai pas le temps »', '« On n’a pas de budget pour ça »', '« Envoyez-moi une documentation »', '« On a déjà quelqu’un / un logiciel pour ça »', '« Rappelez-moi plus tard »'];
  var STATUTS = { a_appeler: 'à appeler', injoignable: 'injoignable', rdv_pris: 'rendez-vous pris', audit_realise: 'audit réalisé', proposition_envoyee: 'proposition envoyée', client_signe: 'client', perdu: 'perdu', resilie: 'résilié' };
  var RESULTATS = { injoignable: 'injoignable', rappel: 'à rappeler plus tard', rdv_pris: 'rendez-vous obtenu', audit_realise: 'audit réalisé', proposition_envoyee: 'proposition envoyée', client_signe: 'client signé', perdu: 'refus' };

  function store() { var R = window.__bsStore; return R && R.get ? R.get() : {}; }
  function prospects() { return (store().prospects || []).filter(function (p) { return p.entreprise || p.contact; }); }
  function prospect(id) { return prospects().filter(function (p) { return p.id === id; })[0] || null; }
  function moi() { return (store().companyInfo || {}).nom || 'Blackstart AI'; }
  function objectifPour(p) {
    if (!p) return 'rdv';
    if (p.statut === 'proposition_envoyee' || p.statut === 'audit_realise') return 'relance';
    if (p.statut === 'rdv_pris') return 'signature';
    if (p.statut === 'injoignable') return 'rappel';
    return 'rdv';
  }
  function dateFr(d) { try { return new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }); } catch (e) { return d || ''; } }

  // Fiche du scénario : tout ce qu'il faut à l'IA (Claude ou Pitchbase) pour jouer ce prospect-là.
  function fiche(p, objectif) {
    var l = ['Appel de prospection B2B en français. Je suis commercial chez ' + moi() + '. Je vends ' + P.offre + '.', ''];
    if (p) {
      // Jamais le nom du contact, son e-mail ni son téléphone : seulement l'entreprise et le contexte.
      l.push('Prospect à jouer : le dirigeant de ' + p.entreprise + (p.secteur ? ' (' + p.secteur + ')' : '') + (p.ville ? ', à ' + p.ville : '') + '.');
      if (p.site) l.push('Son site : ' + p.site);
      var appels = (p.callLog || []).slice().sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
      var h = 'Où on en est : prospect « ' + (STATUTS[p.statut] || p.statut || 'nouveau') + ' »';
      if (appels.length) h += ', ' + appels.length + ' appel' + (appels.length > 1 ? 's' : '') + ' déjà passé' + (appels.length > 1 ? 's' : '') + ' (dernier : ' + (RESULTATS[appels[0].outcome] || appels[0].outcome || 'sans résultat') + (appels[0].date ? ', le ' + dateFr(appels[0].date) : '') + ')';
      l.push(h + '.');
      var notes = String(p.notes || '').replace(/\s+/g, ' ').trim();
      var dernieres = appels.map(function (a) { return String(a.note || '').replace(/\s+/g, ' ').trim(); }).filter(Boolean).slice(0, 2);
      if (notes || dernieres.length) l.push('Ce que je sais déjà : ' + sansCoordonnees([notes].concat(dernieres).filter(Boolean).join(' · ')).slice(0, 700));
    } else {
      l.push('Prospect à jouer : le gérant d’une petite entreprise française qui n’a jamais entendu parler de nous.');
    }
    l.push('');
    l.push('Caractère : ' + NIVEAUX[P.niveau][1]);
    l.push('Objections à me faire, une à la fois et naturellement : ' + OBJECTIONS.join(', ') + '.');
    l.push('Mon objectif : ' + OBJECTIFS[objectif || 'rdv']);
    l.push('');
    l.push('À la fin, note mon appel sur 10 et dis-moi les 3 choses à améliorer en priorité.');
    return l.join('\n');
  }
  function sansCoordonnees(t) {
    var p = prospect(S.prospectId);
    var x = String(t || '').replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[e-mail]').replace(/\+?\d[\d .-]{7,}\d/g, '[téléphone]');
    if (p && p.contact) String(p.contact).split(/\s+/).filter(function (m) { return m.length > 2; }).forEach(function (m) { x = x.split(m).join('[contact]'); });
    return x;
  }

  // ---------------------------------------------------------------- scénarios prêts à l'emploi (personnages fictifs)
  var FAMILLES = { prospection: 'Prospection', decouverte: 'Découverte', objections: 'Objections', closing: 'Closing', relance: 'Relance' };
  var SCENARIOS = [
    { id: 'ia-b2b', titre: 'Vente de solution IA B2B', famille: 'prospection', niveau: 'difficile', duree: '12-15 min', objectif: 'rdv', tags: ['Expert', 'B2B', 'SaaS'], conseille: true,
      persona: { nom: 'Thomas Bernard', poste: 'Directeur informatique', entreprise: 'TechSolutions', ville: 'Paris', secteur: 'Services informatiques', taille: '120 salariés', traits: ['Analytique', 'Professionnel', 'Prudent', 'Sensible au prix'] },
      contexte: 'TechSolutions veut automatiser son support client. Thomas a déjà vu deux démonstrations d’autres éditeurs et doute du retour sur investissement.',
      offre: 'un assistant IA qui répond aux demandes du support client et les trie automatiquement',
      objections: ['« On a déjà testé deux outils, sans résultat »', '« Quel retour sur investissement concret ? »', '« Nos données ne doivent pas sortir de l’entreprise »', '« Le budget est bouclé pour cette année »'] },
    { id: 'agence', titre: 'Cold call : agence digitale', famille: 'prospection', niveau: 'normal', duree: '8-12 min', objectif: 'rdv', tags: ['B2B', 'Appel à froid'],
      persona: { nom: 'Julie Moreau', poste: 'Gérante', entreprise: 'Studio Pixel', ville: 'Lyon', secteur: 'Agence web', taille: '9 salariés', traits: ['Pressée', 'Directe', 'Curieuse'] },
      contexte: 'Appel à froid un lundi matin. Studio Pixel perd des contrats faute de relancer ses devis.',
      offre: 'un CRM sur mesure qui relance automatiquement les devis',
      objections: ['« Je n’ai pas le temps, là »', '« On a déjà un tableur qui marche »', '« Envoyez-moi une documentation »'] },
    { id: 'prix', titre: 'Objection prix : version difficile', famille: 'objections', niveau: 'difficile', duree: '8-10 min', objectif: 'signature', tags: ['Négociation', 'BTP'],
      persona: { nom: 'Marc Lefèvre', poste: 'Gérant', entreprise: 'Lefèvre Bâtiment', ville: 'Bordeaux', secteur: 'BTP', taille: '25 salariés', traits: ['Négociateur', 'Méfiant', 'Pressé'] },
      contexte: 'Vous avez envoyé une proposition à 4 900 €. Marc vous rappelle pour négocier.', decroche: 'Oui, bonjour, Marc Lefèvre. Je vous rappelle au sujet de votre proposition.',
      offre: 'un CRM et une campagne de génération de leads pour 4 900 €',
      objections: ['« C’est trop cher »', '« Un concurrent fait moitié prix »', '« Faites-moi 30 % de remise »', '« Je dois en parler à mon associé »'] },
    { id: 'hotel', titre: 'Appel de découverte : hôtel', famille: 'decouverte', niveau: 'normal', duree: '10-12 min', objectif: 'decouverte', tags: ['Hôtellerie', 'Entrant'],
      persona: { nom: 'Claire Dubois', poste: 'Directrice', entreprise: 'Hôtel Les Mimosas', ville: 'Nice', secteur: 'Hôtellerie', taille: '35 chambres', traits: ['Ouverte', 'Bavarde', 'Indécise'] },
      contexte: 'Claire a rempli le formulaire de votre site : elle veut plus de réservations en direct, hors saison surtout.',
      offre: 'un CRM de réservation et des campagnes pour remplir les chambres hors saison',
      objections: ['« On passe déjà par Booking »', '« Je n’ai personne pour s’en occuper »', '« Combien ça coûte ? »'] },
    { id: 'relance', titre: 'Relance client', famille: 'relance', niveau: 'facile', duree: '5-8 min', objectif: 'relance', tags: ['Devis', 'Relance'],
      persona: { nom: 'Sophie Laurent', poste: 'Fondatrice', entreprise: 'Institut Belle Peau', ville: 'Nantes', secteur: 'Esthétique', taille: '4 salariées', traits: ['Aimable', 'Occupée', 'Hésitante'] },
      contexte: 'Devis envoyé il y a dix jours, sans réponse depuis.',
      offre: 'un site avec prise de rendez-vous en ligne et rappels par SMS',
      objections: ['« Je n’ai pas eu le temps de regarder »', '« Je dois réfléchir »'] },
    { id: 'saas-pme', titre: 'Vente SaaS : PME', famille: 'decouverte', niveau: 'normal', duree: '10-15 min', objectif: 'rdv', tags: ['SaaS', 'Industrie'],
      persona: { nom: 'David Martin', poste: 'Directeur administratif et financier', entreprise: 'Martin Industrie', ville: 'Lille', secteur: 'Industrie', taille: '60 salariés', traits: ['Rigoureux', 'Chiffré', 'Ne décide pas seul'] },
      contexte: 'David compare trois logiciels de gestion commerciale. Le PDG signera.',
      offre: 'un CRM avec tableaux de bord des ventes',
      objections: ['« Je ne décide pas seul »', '« Montrez-moi des chiffres »', '« La migration va prendre des mois »'] },
    { id: 'closing', titre: 'Closing : haut niveau', famille: 'closing', niveau: 'difficile', duree: '15-20 min', objectif: 'signature', tags: ['Expert', 'High-ticket'],
      persona: { nom: 'Nathalie Roux', poste: 'PDG', entreprise: 'Roux Conseil', ville: 'Paris', secteur: 'Conseil', taille: '40 salariés', traits: ['Exigeante', 'Rapide', 'Stratégique'] },
      contexte: 'Troisième rendez-vous. Proposition à 15 000 € pour un CRM et six mois de génération de leads.', decroche: 'Nathalie Roux. Je vous écoute, j’ai un quart d’heure.',
      offre: 'un CRM et six mois de génération de leads pour 15 000 €',
      objections: ['« Le moment n’est pas idéal »', '« Garantissez-moi des résultats »', '« Je veux m’engager trois mois seulement »'] }
  ];
  function modele(id) { return SCENARIOS.filter(function (m) { return m.id === id; })[0] || null; }
  function modeleCourant() { return S.sel.type === 'modele' ? modele(S.sel.id) : null; }
  function niveauCourant() { var m = modeleCourant(); return m ? m.niveau : P.niveau; }
  function cleCourante() { return S.sel.type === 'modele' ? 'm:' + S.sel.id : S.prospectId ? 'p:' + S.prospectId : 'perso'; }
  function titreCourant() {
    var m = modeleCourant(), p = m ? null : prospect(S.prospectId);
    return m ? m.titre : p ? 'Appel : ' + (p.entreprise || p.contact) : 'Scénario personnalisé';
  }
  function dernier(cle) { return P.appels[cle] || null; }
  // Dernier appel de chaque scénario (10 scénarios au plus) : transcription, note et compétences.
  function garderAppel(cle, rec) {
    P.appels[cle] = rec;
    Object.keys(P.appels).sort(function (x, y) { return String(P.appels[y].at).localeCompare(String(P.appels[x].at)); }).slice(10).forEach(function (k) { delete P.appels[k]; });
    ecrire();
  }
  function ficheModele(m) {
    var x = m.persona;
    return ['Appel de prospection B2B en français. Je suis commercial chez ' + moi() + '. Je vends ' + m.offre + '.', '',
      'Prospect à jouer : ' + x.nom + ', ' + x.poste.toLowerCase() + ' de ' + x.entreprise + ' (' + x.secteur + ', ' + x.taille + '), à ' + x.ville + '.',
      'Situation : ' + m.contexte, '',
      'Caractère : ' + x.traits.join(', ').toLowerCase() + '. ' + NIVEAUX[m.niveau][1],
      'Objections à me faire, une à la fois et naturellement : ' + m.objections.join(', ') + '.',
      'Mon objectif : ' + OBJECTIFS[m.objectif], '',
      'À la fin, note mon appel sur 10 et dis-moi les 3 choses à améliorer en priorité.'].join('\n');
  }
  function regenerer() {
    var m = modeleCourant();
    if (m) { S.objectif = m.objectif; S.fiche = ficheModele(m); S.modifiee = false; return; }
    var p = prospect(S.prospectId);
    if (!S.objectif) S.objectif = objectifPour(p);
    S.fiche = fiche(p, S.objectif); S.modifiee = false;
  }

  function copier(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return copierVieux(t); });
    return Promise.resolve(copierVieux(t));
  }
  function copierVieux(t) {
    var z = document.createElement('textarea'); z.value = t; z.style.position = 'fixed'; z.style.opacity = '0';
    document.body.appendChild(z); z.select(); var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    z.remove(); return ok;
  }

  function noterSurFiche(p, texte) {
    try {
      var R = window.__bsStore; if (!R || !R.set || !p) return;
      var n = new Date();
      var ev = { id: Math.random().toString(36).slice(2) + n.getTime().toString(36), at: n.toISOString(), date: n.toISOString().slice(0, 10), time: n.toTimeString().slice(0, 5), type: 'note', text: texte };
      R.set(function (s) { return { prospects: s.prospects.map(function (x) { return x.id === p.id ? Object.assign({}, x, { events: [ev].concat(x.events || []).slice(0, 200) }) : x; }) }; });
    } catch (e) { /* la fiche est un plus */ }
  }
  function memoriser(h) { P.historique = [h].concat(P.historique).slice(0, 30); ecrire(); }

  function api(methode, url, corps) {
    return fetch(url, { method: methode, credentials: 'same-origin', headers: { 'X-Requested-With': 'blackstart', 'Content-Type': 'application/json' }, body: corps ? JSON.stringify(corps) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { if (!r.ok) throw Object.assign(new Error(b.error || 'Erreur ' + r.status), { code: b.code, status: r.status }); return b; }); });
  }
  // Chaque simulation notée part au serveur (note sur 100) : l'accueil des administrateurs suit les simulations de
  // l'équipe. L'historique déjà sur cet appareil est envoyé une fois par compte ; le serveur ignore les doublons.
  function familleDe(cle) {
    var m = /^m:(.+)$/.exec(cle || ''), sc = m && SCENARIOS.filter(function (x) { return x.id === m[1]; })[0];
    return sc ? sc.famille : /^p:/.test(cle || '') ? 'prospection' : 'autre';
  }
  function partager(h, duree, ia) {
    if (!window.BS_SERVER || typeof h.note !== 'number') return;
    api('POST', '/api/equipe/simulations', { at: h.at, note: Math.round(h.note * 10), famille: familleDe(h.cle), titre: h.titre, duree: duree || 0, ia: !!ia }).catch(function () { /* réessayé au prochain envoi de l'historique */ });
  }
  function partagerHistorique() {
    var u = window.BS_SERVER && window.BS_SERVER.user;
    if (!u || !u.id) return;
    if (!P.partages || typeof P.partages !== 'object') P.partages = {};
    if (P.partages[u.id]) return;
    P.historique.slice().reverse().forEach(function (h) { partager(h, 0, h.mode === 'claude'); });
    P.partages[u.id] = true; ecrire();
  }
  function etatIA() {
    if (!window.BS_SERVER) { S.ia = false; return; }
    partagerHistorique();
    api('GET', '/api/ia/etat').then(function (b) { S.ia = !!b.ia; S.admin = !!b.admin; S.source = b.source; rendre(); }, function () { S.ia = false; rendre(); });
    etatVoix();
  }
  function etatVoix() {
    if (!window.BS_SERVER) return;
    api('GET', '/api/ia/voix/etat').then(function (b) {
      S.vx = b; S.vxChoix = { f: b.voix && b.voix.f ? b.voix.f.id : '', h: b.voix && b.voix.h ? b.voix.h.id : '' };
      if (b.admin && b.cle && S.vxOuvert && !S.vxListe) listeVoix();
      if (!S.appel) rendre();
    }, function () { S.vx = null; });
  }

  // ---------------------------------------------------------------- voix
  // Voix d'homme ou de femme selon le prénom du prospect (Julie, Claire, Nathalie… ont une voix féminine).
  var voix = { f: null, h: null, defaut: null };
  var FEMMES = /^(julie|claire|sophie|nathalie|marie|anne|camille|léa|lea|emma|chloé|chloe|sarah|laura|céline|celine|isabelle|sandrine|valérie|valerie|aminata|fatou|awa|grace|nadia|inès|ines|audrey|amélie|amelie|élodie|elodie|caroline|charlotte|florence|martine|christine|catherine|sylvie|aurélie|aurelie|stéphanie|stephanie|mélanie|melanie|manon|lucie|clara|zoé|zoe|eva|rose|fanny|karine|laetitia|delphine|virginie|vanessa|pauline|juliette|mathilde|alice|hélène|helene|agnès|agnes|béatrice|beatrice|brigitte|nicole|monique|patricia|corinne|jessica|jennifer|mariam|yasmine|salma|nora|sabrina)$/i;
  var NOMS_F = /amélie|amelie|audrey|denise|julie|marie|aurélie|aurelie|céline|celine|virginie|hortense|brigitte|vivienne|eloise|éloïse|charline|coralie|joséphine|josephine|google|female|femme/i;
  var NOMS_H = /thomas|henri|paul|daniel|nicolas|rémi|remi|antoine|claude|jacques|gérard|gerard|yves|alain|jean|male|homme/i;
  function femme(nom) {
    var prenom = String(nom || '').trim().split(/[\s-]+/)[0] || '';
    return FEMMES.test(prenom) || /(ette|elle|ine|ie|ienne)$/i.test(prenom);
  }
  function choisirVoix() {
    if (!synth) return;
    var v = synth.getVoices().filter(function (x) { return /^fr(-|_|$)/i.test(x.lang); });
    var bonnes = /natural|online|neural|premium|enhanced/i;
    function meilleure(liste) { return liste.filter(function (x) { return bonnes.test(x.name) && /fr.FR/i.test(x.lang); })[0] || liste.filter(function (x) { return /fr.FR/i.test(x.lang); })[0] || liste[0] || null; }
    var f = v.filter(function (x) { return NOMS_F.test(x.name) && !/\bmale\b/i.test(x.name); });
    var h = v.filter(function (x) { return NOMS_H.test(x.name) || (!NOMS_F.test(x.name) && /\bmale\b/i.test(x.name)); });
    var defaut = meilleure(v);
    voix = { f: meilleure(f), h: meilleure(h) || defaut, defaut: defaut };
  }
  if (synth) { choisirVoix(); try { synth.addEventListener('voiceschanged', choisirVoix); } catch (e) { /* vieux navigateur */ } }

  function parler(t, ensuite) {
    var A = S.appel;
    var fini = false, garde;
    function fin() { if (fini) return; fini = true; clearTimeout(garde); if (S.appel === A && ensuite) ensuite(); }
    if (P.son === false) { garde = setTimeout(fin, 250); return; }
    if (vxActive(A)) { parlerEleven(A, t, fin, function () { if (!fini) navigateur(); }); return; }
    navigateur();
    function navigateur() {
      if (!synth) { garde = setTimeout(fin, 250); return; }
      try {
        synth.cancel();
        var u = new SpeechSynthesisUtterance(t);
        u.lang = 'fr-FR'; u.rate = 1.04;
        var f = A && femme(nomProspect(A)), choix = f ? voix.f || voix.defaut : voix.h;
        if (choix) u.voice = choix;
        if (f && !voix.f) u.pitch = 1.25; // aucune voix de femme installée : voix plus aiguë
        u.onend = fin; u.onerror = fin;
        synth.speak(u);
        garde = setTimeout(fin, 2500 + t.length * 85); // filet si le navigateur ne signale pas la fin
      } catch (e) { garde = setTimeout(fin, 250); }
    }
  }

  // ---------------------------------------------------------------- voix réalistes (ElevenLabs, lues par le serveur)
  // Un seul lecteur audio pour tout l'appel : débloqué dans le clic « Démarrer l'appel » (Safari ne joue ensuite que
  // sur un lecteur déjà autorisé), puis rechargé à chaque réplique.
  var SILENCE = 'data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA'; // 50 ms de silence
  var lecteur = null, lecteurUrl = null;
  function vxActive(A) { return !!(S.vx && S.vx.actif && A && !A.vxCoupee && window.BS_SERVER && window.Audio && window.fetch); }
  function lecteurAudio() { if (!lecteur) { lecteur = new Audio(); lecteur.preload = 'auto'; } return lecteur; }
  function debloquerLecteur() {
    if (!S.vx || !S.vx.actif || !window.Audio || P.son === false) return;
    try { var l = lecteurAudio(); l.src = SILENCE; var p = l.play(); if (p && p.catch) p.catch(function () { /* bloqué : la réplique le redira */ }); } catch (e) { /* lecteur indisponible */ }
  }
  function arreterLecteur() {
    if (lecteur) { lecteur.onended = null; lecteur.onerror = null; try { lecteur.pause(); } catch (e) { /* déjà arrêté */ } }
    if (lecteurUrl) { try { URL.revokeObjectURL(lecteurUrl); } catch (e) { /* rien */ } lecteurUrl = null; }
  }
  function parlerEleven(A, t, fin, relais) {
    var nom = nomProspect(A), fait = false, garde;
    function sortie(ok) { if (fait) return; fait = true; clearTimeout(garde); if (ok) fin(); else relais(); }
    function couper(message) {
      A.vxCoupee = true; // le reste de l'appel se fait avec la voix du navigateur
      if (message) { A.alerte = T(message) + ' ' + T('La voix du navigateur prend le relais.'); majAppel(); } // traduits à part (interface en anglais)
      sortie(false);
    }
    // Filet : ni son ni réponse au bout de 15 s (réseau coupé) → voix du navigateur.
    garde = setTimeout(function () { if (fait || S.appel !== A) return; arreterLecteur(); couper('La voix réaliste ne répond pas.'); }, 15000);
    fetch('/api/ia/voix/dire', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'blackstart' },
      body: JSON.stringify({ texte: t, genre: femme(nom) ? 'f' : 'h', graine: nom }) })
      .then(function (r) {
        if (!r.ok) return r.json().catch(function () { return {}; }).then(function (b) { throw Object.assign(new Error(b.error || 'Erreur ' + r.status), { code: b.code }); });
        var v = r.headers.get('X-Voix'); if (v) { try { A.vxNom = decodeURIComponent(v); } catch (e) { A.vxNom = v; } }
        return r.blob();
      })
      .then(function (b) {
        if (fait || S.appel !== A) return;
        arreterLecteur();
        var l = lecteurAudio();
        lecteurUrl = URL.createObjectURL(b);
        l.onended = function () { sortie(true); };
        l.onerror = function () { couper('Ce navigateur ne lit pas la voix réaliste.'); };
        l.src = lecteurUrl;
        var p = l.play();
        if (p && p.catch) p.catch(function () { couper(''); });
        // La lecture a commencé : le filet suit la durée réelle du son.
        clearTimeout(garde); garde = setTimeout(function () { sortie(true); }, 8000 + t.length * 120);
        majVoixNom();
      })
      .catch(function (e) {
        if (fait || S.appel !== A) return;
        couper(e.code === 'SANS_VOIX' ? '' : e.message);
        if (e.code === 'SANS_VOIX' && S.vx) S.vx.actif = false;
      });
  }
  function majVoixNom() { var el = racine && racine.querySelector('[data-z=voix-nom]'); if (el) el.textContent = nomVoix(); }

  var reco = null;
  function ecouter() {
    var A = S.appel;
    if (!A || A.mode !== 'voix' || !Reco || A.etat !== 'vendeur') return;
    arreterEcoute();
    var r = new Reco(); reco = r;
    r.lang = 'fr-FR'; r.continuous = true; r.interimResults = true;
    var silence;
    r.onresult = function (ev) {
      if (S.appel !== A || reco !== r) return;
      var fin = '', enCours = '';
      for (var i = 0; i < ev.results.length; i++) { var x = ev.results[i]; if (x.isFinal) fin += x[0].transcript; else enCours += x[0].transcript; }
      A.dicte = fin.trim(); A.interim = enCours.trim();
      majSaisie();
      clearTimeout(silence);
      if (A.dicte && !A.interim) silence = setTimeout(function () { if (S.appel === A && A.etat === 'vendeur' && A.dicte) envoyer(A.dicte); }, 1700);
    };
    r.onerror = function (ev) {
      if (reco !== r) return;
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed' || ev.error === 'audio-capture') {
        A.mode = 'clavier'; A.alerte = 'Micro indisponible ou refusé : répondez au clavier (ou autorisez le micro pour ce site puis recommencez).'; reco = null; majAppel();
      }
    };
    r.onend = function () { if (reco === r && S.appel === A && A.etat === 'vendeur' && A.mode === 'voix') { try { r.start(); } catch (e) { /* déjà relancé */ } } };
    try { r.start(); A.ecoute = true; } catch (e) { A.ecoute = false; }
    majAppel();
  }
  function arreterEcoute() {
    var r = reco; reco = null;
    if (r) { try { r.onend = null; r.abort(); } catch (e) { /* déjà arrêté */ } }
    if (S.appel) S.appel.ecoute = false;
  }

  // ---------------------------------------------------------------- prospect sans IA (objections du script)
  var REPLIQUES = ['Écoutez, je n’ai vraiment pas le temps, là.', 'Honnêtement, on n’a pas de budget pour ce genre de choses en ce moment.', 'Envoyez-moi plutôt une documentation par mail, je regarderai.',
    'On a déjà un logiciel pour ça, et ça nous suffit.', 'Rappelez-moi plus tard, je suis en plein rush.'];
  var CRENEAU = /rendez-vous|rdv|créneau|creneau|lundi|mardi|mercredi|jeudi|vendredi|demain|\b\d{1,2} ?h|heure|semaine prochaine|visio|passer vous voir/i;
  function repliqueScript(A) {
    var n = A.messages.filter(function (m) { return m.de === 'vendeur'; }).length;
    var nb = { facile: 1, normal: 2, difficile: 4 }[A.niveau] || 2;
    var dernier = A.messages[A.messages.length - 1].texte;
    if (n === 1) return { texte: 'Oui… c’est à quel sujet ?' };
    if (n - 1 <= nb) return { texte: REPLIQUES[(A.graine + n) % REPLIQUES.length] };
    if (n - 1 === nb + 1 && !CRENEAU.test(dernier)) return { texte: 'Bon. Et concrètement, vous me proposez quoi ?' };
    if (CRENEAU.test(dernier)) return { texte: 'D’accord, ça me va. Envoyez-moi une invitation par mail. Au revoir.', fin: true };
    return { texte: 'Bon, je vais réfléchir. Au revoir.', fin: true };
  }
  function noteScript(A) {
    var v = A.messages.filter(function (m) { return m.de === 'vendeur'; }).map(function (m) { return m.texte; });
    var tout = v.join(' '), mots = v.map(function (t) { return t.split(/\s+/).filter(Boolean).length; });
    var p = A.prospect, note = 0, forts = [], amel = [];
    var rdv = CRENEAU.test(tout);
    if (rdv) { note += 3; forts.push('Vous avez proposé un rendez-vous ou un créneau.'); } else amel.push('Demandez un rendez-vous précis : proposez deux créneaux (« mardi 10 h ou jeudi 14 h ? »).');
    var q = v.filter(function (t) { return t.indexOf('?') >= 0 || /^(est-ce|comment|pourquoi|quel|quelle|combien|qu’est|qu'est)/i.test(t); }).length;
    if (q >= 2) { note += 2; forts.push('Vous posez des questions pour comprendre le besoin.'); } else { note += q; amel.push('Posez au moins deux questions de découverte (comment ils trouvent leurs clients, ce qui leur fait perdre du temps…).'); }
    var presente = /je m.appelle|je suis|de la part de|ici /i.test(v[0] || '') || (v[0] || '').toLowerCase().indexOf(moi().toLowerCase()) >= 0;
    if (presente) { note += 1; forts.push('Vous vous présentez dès le début.'); } else amel.push('Présentez-vous en une phrase au début : prénom, société, raison de l’appel.');
    var x = A.modele ? A.modele.persona : p, bas = tout.toLowerCase();
    var noms = x ? [String(x.entreprise || '').split(' ')[0]].concat(String(x.contact || x.nom || '').split(/\s+/)).filter(function (m) { return m.length > 2; }) : [];
    var perso = noms.some(function (m) { return bas.indexOf(m.toLowerCase()) >= 0; });
    if (perso) { note += 1; forts.push('Vous personnalisez avec le nom du prospect.'); }
    var moy = mots.reduce(function (a, b) { return a + b; }, 0) / Math.max(1, mots.length);
    if (moy >= 8 && moy <= 60) note += 1; else if (moy < 8) amel.push('Vos réponses sont très courtes : face à une objection, reconnaissez-la puis rebondissez avec un bénéfice concret.'); else amel.push('Vos répliques sont longues : visez 2 ou 3 phrases, puis laissez parler le prospect.');
    var trait = v.slice(1).filter(function (t) { return t.split(/\s+/).length >= 8; }).length;
    note += Math.min(2, trait * 0.5);
    note = Math.max(0, Math.min(10, Math.round(note)));
    if (v.length < 3) { note = Math.min(note, 3); amel.unshift('L’appel a été très court : tenez jusqu’à la demande de rendez-vous.'); }
    if (!(rdv && A.fin)) note = Math.min(note, 8); // estimation : pas de note maximale sans rendez-vous accepté
    if (!forts.length) forts.push('Vous êtes allé au bout de l’appel.');
    var reform = /je comprends|si je comprends bien|vous voulez dire|autrement dit|effectivement|je vous entends/i.test(tout);
    var benef = (tout.match(/gagner|économiser|economiser|temps|clients?\b|chiffre|résultat|resultat|rentab|automati|retour sur|€|euros/gi) || []).length;
    var competences = { ouverture: Math.min(100, (presente ? 80 : 35) + (perso ? 10 : 0)), ecoute: Math.min(100, (q ? 60 : 40) + (reform ? 20 : 0)), questions: Math.min(100, 30 + q * 20),
      valeur: Math.min(90, 40 + benef * 12), objections: Math.min(90, 40 + trait * 15), conclusion: rdv ? 85 : 30 };
    if (v.length < 3) Object.keys(competences).forEach(function (k) { competences[k] = Math.min(competences[k], 40); });
    return { note: note, verdict: rdv ? 'Appel mené jusqu’à la proposition de rendez-vous.' : 'Il manque une demande d’engagement claire.', objectif_atteint: rdv && A.fin,
      points_forts: forts.slice(0, 3), a_ameliorer: amel.slice(0, 3), objections: [], phrase_a_essayer: 'Je comprends. Justement, 20 minutes suffisent pour voir si ça vaut le coup : mardi 10 h ou jeudi 14 h, qu’est-ce qui vous arrange ?', competences: competences, estimee: true };
  }

  // ---------------------------------------------------------------- appel
  function decroche(p, m, niveau) {
    if (m && m.decroche) return m.decroche;
    if (!p && !m) return 'Allô, oui ?';
    if (niveau === 'difficile') return 'Oui ? C’est pour quoi ?';
    var ent = m ? m.persona.entreprise : p.entreprise;
    return ent ? String(ent).slice(0, 60) + ', bonjour ?' : 'Allô, oui ?';
  }
  function ecoule(A) { return Math.round((Date.now() - A.debut) / 1000); }
  function demarrer() {
    var zone = racine && racine.querySelector('textarea[name=fiche]');
    if (zone && S.modifiee) S.fiche = zone.value;
    var m = modeleCourant(), p = m ? null : prospect(S.prospectId), niveau = niveauCourant();
    var A = { debut: Date.now(), messages: [], etat: 'prospect', mode: P.mode === 'voix' && Reco ? 'voix' : 'clavier', ia: !!S.ia, prospect: p, modele: m, cle: cleCourante(), titre: titreCourant(),
      fiche: S.fiche, niveau: niveau, objectif: m ? m.objectif : S.objectif || 'rdv', graine: Math.floor(Math.random() * 5), dicte: '', interim: '', alerte: P.mode === 'voix' && !Reco ? 'Votre navigateur ne reconnaît pas la voix : répondez au clavier (Chrome, Edge et Safari le permettent).' : '' };
    S.appel = A; S.rapport = null; S.msg = null;
    rendre();
    var premiere = decroche(p, m, niveau);
    A.messages.push({ de: 'prospect', texte: premiere, t: 0 });
    majAppel();
    debloquerLecteur();
    parler(premiere, aMoi); // lancé dans le clic : le navigateur autorise alors la voix
    clearInterval(A.chrono); A.chrono = setInterval(majChrono, 1000);
  }
  function aMoi() {
    var A = S.appel; if (!A || A.etat === 'fini') return;
    A.etat = 'vendeur'; A.dicte = ''; A.interim = '';
    majAppel(); ecouter();
    var champ = racine && racine.querySelector('input[name=reponse]');
    if (champ && A.mode === 'clavier' && window.matchMedia('(min-width: 700px)').matches) champ.focus();
  }
  function envoyer(t) {
    var A = S.appel; t = String(t || '').trim();
    if (!A || A.etat !== 'vendeur' || !t) return;
    arreterEcoute();
    A.messages.push({ de: 'vendeur', texte: t, t: ecoule(A) }); A.dicte = ''; A.interim = ''; A.alerte = '';
    var champ = racine && racine.querySelector('input[name=reponse]'); if (champ) champ.value = '';
    repondre(A);
  }
  function repondre(A) {
    A.etat = 'attente'; majAppel();
    var suite = A.ia
      ? api('POST', '/api/ia/simulation/repondre', { fiche: A.fiche, messages: A.messages })
      : new Promise(function (ok) { setTimeout(function () { ok(repliqueScript(A)); }, 650); });
    suite.then(function (b) {
      if (S.appel !== A) return;
      A.messages.push({ de: 'prospect', texte: b.texte, t: ecoule(A) }); A.etat = 'prospect'; A.fin = !!b.fin;
      majAppel();
      parler(b.texte, function () { if (A.fin) terminer(); else aMoi(); });
    }, function (e) {
      if (S.appel !== A) return;
      if (e.code === 'SANS_CLE') { A.ia = false; S.ia = false; A.alerte = 'L’IA n’est pas branchée : le prospect continue sans elle.'; return repondre(A); }
      A.etat = 'erreur'; A.alerte = e.message || 'L’IA n’a pas pu répondre.'; majAppel();
    });
  }
  function terminer() {
    var A = S.appel; if (!A || A.etat === 'fini' || A.etat === 'notation') return;
    arreterEcoute(); arreterLecteur(); if (synth) try { synth.cancel(); } catch (e) { /* rien */ }
    clearInterval(A.chrono);
    A.duree = Math.round((Date.now() - A.debut) / 1000);
    if (!A.messages.some(function (m) { return m.de === 'vendeur'; })) { S.appel = null; rendre(); return; }
    A.etat = 'notation'; majAppel();
    var note = A.ia ? api('POST', '/api/ia/simulation/noter', { fiche: A.fiche, messages: A.messages, duree: A.duree }) : Promise.resolve(noteScript(A));
    note.then(function (n) { conclure(A, n); }, function (e) {
      if (S.appel !== A) return;
      var n = noteScript(A); n.alerte = 'L’IA n’a pas pu noter l’appel (' + (e.message || 'erreur') + ') : voici une note estimée.';
      conclure(A, n);
    });
  }
  function conclure(A, n) {
    if (S.appel !== A) return;
    A.etat = 'fini';
    var p = A.prospect, ia = A.ia && !n.estimee;
    var rec = { at: new Date().toISOString(), titre: A.titre, duree: A.duree, niveau: A.niveau, objectif: A.objectif, ia: ia, n: n, messages: A.messages.slice(-80), prospectId: p ? p.id : '' };
    garderAppel(A.cle, rec);
    S.rapport = A.cle; S.onglet = 'analyse'; S.appel = null;
    memoriser({ at: rec.at, cle: A.cle, titre: A.titre, prospectId: rec.prospectId, nom: p ? p.entreprise : A.modele ? A.modele.persona.entreprise : 'Prospect type', niveau: A.niveau, note: n.note, mode: ia ? 'claude' : 'script' });
    partager(P.historique[0], A.duree, ia);
    noterSurFiche(p, 'Simulation IA ' + (ia ? 'avec l’IA' : 'sans IA') + ' sur ce prospect : ' + n.note + '/10' + (n.objectif_atteint ? ', objectif atteint' : '') + ' (' + NIVEAUX[A.niveau][0].toLowerCase() + ')');
    rendre();
    try { racine.querySelector('.bsent-onglets').scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* rien */ }
  }
  function abandonner() {
    var A = S.appel; if (!A) return;
    arreterEcoute(); arreterLecteur(); if (synth) try { synth.cancel(); } catch (e) { /* rien */ }
    clearInterval(A.chrono); S.appel = null; rendre();
  }

  // Mises à jour ciblées pendant l'appel (sans tout redessiner : le champ de saisie garde son texte).
  function duree(s) { s = Math.max(0, s | 0); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function majChrono() { var A = S.appel, el = racine && racine.querySelector('[data-z=chrono]'); if (A && el) el.textContent = duree((Date.now() - A.debut) / 1000); }
  function majSaisie() {
    var A = S.appel, el = racine && racine.querySelector('[data-z=dicte]'); if (!A || !el) return;
    var t = (A.dicte + ' ' + A.interim).trim();
    el.innerHTML = t ? esc(A.dicte) + (A.interim ? ' <i>' + esc(A.interim) + '</i>' : '') : '<span>Parlez : votre réponse s’affiche ici, elle part toute seule quand vous vous arrêtez.</span>';
    var b = racine.querySelector('[data-act=envoyer-dicte]'); if (b) b.disabled = !A.dicte && !A.interim;
  }
  var ETATS = { prospect: 'Le prospect parle…', vendeur: 'À vous', attente: 'Le prospect réfléchit…', notation: 'L’IA note votre appel…', erreur: 'Problème', fini: 'Terminé' };
  function nomProspect(A) { return A.modele ? A.modele.persona.nom : A.prospect ? (A.prospect.contact || A.prospect.entreprise) : 'Prospect'; }
  // Clé de couleur de l'avatar : l'entreprise pour un prospect du CRM (comme dans ses listes), le nom pour un personnage.
  function cleAvatar(A) { return A.modele ? A.modele.persona.nom : A.prospect ? (A.prospect.entreprise || A.prospect.contact) : 'Prospect'; }
  function sousProspect(A) { return A.modele ? A.modele.persona.poste + ' · ' + A.modele.persona.entreprise : A.prospect && A.prospect.contact ? A.prospect.entreprise || '' : ''; }
  function monNom() { var u = window.BS_SERVER && window.BS_SERVER.user; return (u && u.name) || 'Vous'; }
  function bulle(m, nom, sous, h) {
    var lui = m.de === 'prospect';
    return '<div class="bsent-msgl ' + (lui ? 'lui' : 'moi') + '">' + (lui ? '<span class="bsent-av bs-av" style="--h:' + h + '">' + esc(initiales(nom)) + '</span>' : '') +
      '<div class="bsent-msgc">' + (lui ? '<small><b>' + esc(nom) + '</b>' + (sous ? ' · ' + esc(sous) : '') + '</small>' : '') +
      '<div class="bsent-bulle ' + (lui ? 'lui' : 'moi') + '">' + esc(m.texte) + (m.t != null ? '<time>' + duree(m.t) + '</time>' : '') + '</div></div>' +
      (lui ? '' : '<span class="bsent-av moi">' + esc(initiales(monNom())) + '</span>') + '</div>';
  }
  function majAppel() {
    var A = S.appel; if (!A || !racine) return;
    var fil = racine.querySelector('[data-z=fil]'); if (!fil) return;
    var nom = nomProspect(A), sous = sousProspect(A), h = teinte(cleAvatar(A));
    fil.innerHTML = A.messages.map(function (m) { return bulle(m, nom, sous, h); }).join('') +
      (A.etat === 'attente' ? '<div class="bsent-msgl lui"><span class="bsent-av bs-av" style="--h:' + h + '">' + esc(initiales(nom)) + '</span><div class="bsent-bulle lui bsent-points"><span></span><span></span><span></span></div></div>' : '') +
      (A.etat === 'notation' ? BlackStartLoader.zone('L’IA note votre appel…') : '');
    fil.scrollTop = fil.scrollHeight;
    var etat = racine.querySelector('[data-z=etat]');
    if (etat) { etat.textContent = A.etat === 'vendeur' && A.mode === 'voix' && A.ecoute ? 'À vous : parlez' : ETATS[A.etat] || ''; etat.className = 'bsent-etat ' + A.etat; }
    var al = racine.querySelector('[data-z=alerte]');
    if (al) { al.hidden = !A.alerte; al.innerHTML = A.alerte ? esc(A.alerte) + (A.etat === 'erreur' ? ' <button type="button" class="btn btn-ghost btn-sm" data-act="reessayer">Réessayer</button>' : '') : ''; }
    var voixZ = racine.querySelector('[data-z=voix]'), clavier = racine.querySelector('[data-z=clavier]');
    if (voixZ) voixZ.hidden = A.mode !== 'voix';
    if (clavier) clavier.hidden = A.mode === 'voix';
    var mic = racine.querySelector('[data-act=micro]');
    if (mic) { mic.classList.toggle('on', !!A.ecoute); mic.disabled = A.etat !== 'vendeur' || A.mode !== 'voix'; mic.setAttribute('aria-label', A.ecoute ? 'Micro ouvert' : 'Ouvrir le micro'); }
    var champ = racine.querySelector('input[name=reponse]'), bout = racine.querySelector('[data-act=envoyer]');
    if (champ) champ.disabled = A.etat !== 'vendeur';
    if (bout) bout.disabled = A.etat !== 'vendeur';
    var bascule = racine.querySelector('[data-act=bascule]');
    if (bascule) { bascule.hidden = !Reco; bascule.textContent = A.mode === 'voix' ? 'Répondre au clavier' : 'Répondre à la voix'; }
    Array.prototype.forEach.call(racine.querySelectorAll('[data-act=raccrocher]'), function (b) { b.disabled = A.etat === 'notation'; });
    Array.prototype.forEach.call(racine.querySelectorAll('.bsent-onde'), function (o) { o.classList.toggle('lui', A.etat === 'prospect'); o.classList.toggle('moi', !!A.ecoute && A.etat === 'vendeur'); });
    var me = racine.querySelector('[data-z=micro-etat]'); if (me) me.textContent = A.mode !== 'voix' ? 'Clavier' : A.ecoute ? 'Activé' : 'En attente';
    majSaisie();
  }

  // ---------------------------------------------------------------- clé Claude (administrateur)
  function enregistrerCle(v) {
    S.cleEnvoi = true; S.cleMsg = null; rendre();
    api('PUT', '/api/ia/cle', { cle: v }).then(function (b) {
      S.cleEnvoi = false; S.ia = true; S.source = b.source; S.voirCle = false; S.cleMsg = { k: 'ok', t: 'L’IA est branchée : lancez votre premier appel.' }; rendre();
    }, function (e) { S.cleEnvoi = false; S.cleMsg = { k: 'warn', t: e.message }; rendre(); });
  }
  function retirerCle() {
    if (!window.confirm('Retirer la clé IA ? Le simulateur repassera en mode sans IA pour toute l’équipe.')) return;
    api('DELETE', '/api/ia/cle').then(function (b) { S.ia = !!b.ia; S.source = b.ia ? 'env' : null; S.cleMsg = { k: 'ok', t: 'Clé IA retirée.' }; rendre(); }, function (e) { S.cleMsg = { k: 'warn', t: e.message }; rendre(); });
  }

  // ---------------------------------------------------------------- voix réalistes : réglage (administrateurs)
  function listeVoix() {
    api('GET', '/api/ia/voix/voix').then(function (b) { S.vxListe = b.voix || []; S.vxAuto = b.auto || null; if (!S.appel) rendre(); },
      function (e) { S.vxListe = []; S.vxMsg = { k: 'warn', t: e.message }; if (!S.appel) rendre(); });
  }
  function brancherEleven(v) {
    S.vxEnvoi = true; S.vxMsg = null; rendre();
    api('PUT', '/api/ia/voix/cle', { cle: v }).then(function () {
      S.vxEnvoi = false; S.vxCle = false; S.vxListe = null;
      S.vxMsg = { k: 'ok', t: 'ElevenLabs est branché : vos prospects parlent maintenant avec une voix réaliste.' };
      etatVoix(); listeVoix();
    }, function (e) { S.vxEnvoi = false; S.vxMsg = { k: 'warn', t: e.message }; rendre(); });
  }
  function retirerEleven() {
    if (!window.confirm('Retirer la clé ElevenLabs collée dans le CRM ? Elle sert aussi à la voix off de la formation.')) return;
    api('DELETE', '/api/ia/voix/cle').then(function (b) {
      S.vxListe = null; S.vxCle = false;
      S.vxMsg = { k: 'ok', t: b.cle ? 'Clé retirée : le CRM reprend la clé du serveur.' : 'Clé ElevenLabs retirée : le prospect parle avec la voix du navigateur.' };
      etatVoix();
    }, function (e) { S.vxMsg = { k: 'warn', t: e.message }; rendre(); });
  }
  function reglerVoix(corps) {
    api('PUT', '/api/ia/voix/reglage', corps).then(function (b) {
      if (S.vx) { S.vx.voulu = b.actif; S.vx.actif = !!(S.vx.cle && b.actif); S.vx.voix = b.voix; }
      S.vxChoix = { f: b.voix.f ? b.voix.f.id : '', h: b.voix.h ? b.voix.h.id : '' }; S.vxMsg = null;
      if (!S.appel) rendre();
    }, function (e) { S.vxMsg = { k: 'warn', t: e.message }; if (!S.appel) rendre(); });
  }
  // Court essai de la voix choisie (ou de la première voix automatique), sur un lecteur à part.
  var essai = null;
  function ecouterVoix(genre, bouton) {
    var auto = S.vxAuto && S.vxAuto[genre] && S.vxAuto[genre][0], id = S.vxChoix[genre] || (auto && auto.id);
    if (!id) { S.vxMsg = { k: 'warn', t: 'Aucune voix à écouter : ajoutez des voix à votre compte ElevenLabs.' }; rendre(); return; }
    if (essai) { try { essai.pause(); } catch (e) { /* déjà arrêté */ } }
    var avant = bouton.innerHTML; bouton.disabled = true; bouton.innerHTML = BlackStartLoader.mini('Lecture…');
    function remettre() { bouton.disabled = false; bouton.innerHTML = avant; }
    fetch('/api/ia/voix/echantillon', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'blackstart' }, body: JSON.stringify({ voix: id }) })
      .then(function (r) { if (!r.ok) return r.json().catch(function () { return {}; }).then(function (b) { throw new Error(b.error || 'Erreur ' + r.status); }); return r.blob(); })
      .then(function (b) {
        var url = URL.createObjectURL(b);
        essai = new Audio(url);
        essai.onended = function () { URL.revokeObjectURL(url); remettre(); };
        essai.onerror = function () { URL.revokeObjectURL(url); remettre(); };
        return essai.play();
      })
      .catch(function (e) { remettre(); S.vxMsg = { k: 'warn', t: e.message || 'Lecture impossible.' }; rendre(); });
  }

  // ---------------------------------------------------------------- Pitchbase (fenêtre à côté)
  function lancerPitchbase() {
    var m = modeleCourant(), p = m ? null : prospect(S.prospectId);
    memoriser({ at: new Date().toISOString(), cle: cleCourante(), titre: titreCourant(), prospectId: p ? p.id : '', nom: p ? p.entreprise : m ? m.persona.entreprise : 'Prospect type', niveau: niveauCourant(), mode: 'pitchbase' });
    noterSurFiche(p, 'Entraînement Pitchbase sur ce prospect (' + NIVEAUX[niveauCourant()][0].toLowerCase() + ')');
    return copier(S.fiche).then(function (ok) {
      if (S.integrable) { S.ouvert = true; S.msg = { k: 'ok', t: ok ? 'Fiche copiée. Dans Pitchbase, créez un scénario et collez-la (Ctrl + V) dans la description du prospect.' : 'Copiez la fiche, puis collez-la dans Pitchbase.' }; }
      else {
        if (!fenetre || fenetre.closed) fenetre = window.open(SITE, 'pitchbase', 'width=1180,height=860');
        else { try { fenetre.focus(); } catch (e) { /* fenêtre d'un autre site */ } }
        S.msg = { k: fenetre ? 'ok' : 'warn', t: (ok ? 'Fiche copiée. ' : 'Copiez la fiche. ') + (fenetre ? 'Pitchbase s’est ouvert dans une fenêtre à côté du CRM : créez un scénario et collez la fiche (Ctrl + V) dans la description du prospect.' : 'Votre navigateur a bloqué la fenêtre Pitchbase : autorisez les fenêtres pour ce site, ou utilisez le bouton « Ouvrir Pitchbase ».') };
      }
      rendre();
    });
  }

  // ---------------------------------------------------------------- affichage
  function ic(nom, taille, classe) { return window.bsCoquille.svg(nom, taille || 16, classe); }
  var ICF = { prospection: 'phone', decouverte: 'search', objections: 'target', closing: 'handshake', relance: 'repeat' };
  var TON = { facile: 'emerald', normal: 'blue', difficile: 'rose' };
  var COMP = [['ouverture', 'Ouverture'], ['ecoute', 'Écoute active'], ['questions', 'Questions'], ['valeur', 'Proposition de valeur'], ['objections', 'Objections'], ['conclusion', 'Conclusion']];
  // Compétence la plus faible → scénario pour la travailler.
  var EXO = { ouverture: ['agence', 'Accroche des 30 premières secondes'], ecoute: ['hotel', 'Écoute active et reformulation'], questions: ['saas-pme', 'Questions de découverte approfondies'],
    valeur: ['ia-b2b', 'Proposition de valeur chiffrée'], objections: ['prix', 'Gestion des objections sur le prix'], conclusion: ['closing', 'Techniques de closing'] };

  // Teinte de l'avatar (style .bs-av de main.css) : même calcul que le reste du CRM, pour qu'un prospect garde sa couleur.
  function teinte(s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function initiales(t) { return String(t || '?').split(/\s+/).filter(function (x) { return /^[\p{L}\d]/u.test(x); }).slice(0, 2).map(function (x) { return x[0]; }).join('').toUpperCase() || '?'; }
  function li(x) { return '<li>' + esc(x) + '</li>'; }
  function entete(icone, titre, sous, droite) {
    return '<header class="card-head"><div class="card-title-wrap"><span class="card-icon">' + ic(icone, 28) + '</span><div><h2 class="card-title">' + titre + '</h2>' + (sous ? '<p class="card-sub">' + sous + '</p>' : '') + '</div></div>' +
      (droite ? '<div class="card-actions">' + droite + '</div>' : '') + '</header>';
  }
  function classeNote(n) { return n >= 7 ? 'n-b' : n >= 5 ? 'n-m' : 'n-f'; }
  function quand(d) { try { return new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function nomVoix() {
    var A = S.appel;
    if (P.son === false) return 'Son coupé';
    if (vxActive(A)) return (A.vxNom ? A.vxNom + ' · ' : '') + 'ElevenLabs';
    if (!synth) return 'Sans voix';
    var v = A && femme(nomProspect(A)) ? voix.f || voix.defaut : voix.h;
    return v ? String(v.name).replace(/\s*\(.*\)\s*$/, '').replace(/^(Microsoft|Google)\s+/, '') : 'Voix du navigateur';
  }
  function telDe(p) { return p && p.telephone ? '<a class="btn btn-secondary" href="tel:' + esc(String(p.telephone).replace(/[^\d+]/g, '')) + '">Appeler ' + esc(p.entreprise || p.contact) + ' pour de vrai</a>' : ''; }

  // ---------------------------------------------------------------- colonne de gauche : scénarios
  function meilleure(cle) { var b = null; P.historique.forEach(function (h) { if (h.cle === cle && typeof h.note === 'number' && (b === null || h.note > b)) b = h.note; }); return b; }
  function prospectsTries() {
    var sc = window.bsAujourdhui && typeof window.bsAujourdhui.score === 'function' ? window.bsAujourdhui.score : null, s = {};
    var ps = prospects().filter(function (p) { return ['client_signe', 'perdu', 'resilie'].indexOf(p.statut) < 0 && !p.nePlusContacter; });
    if (sc) { ps.forEach(function (p) { try { s[p.id] = +sc(p) || 0; } catch (e) { s[p.id] = 0; } }); ps.sort(function (a, b) { return s[b.id] - s[a.id]; }); }
    return ps;
  }
  function carteModele(m) {
    var on = S.sel.type === 'modele' && S.sel.id === m.id, b = meilleure('m:' + m.id);
    return '<button type="button" class="bsent-sc' + (on ? ' on' : '') + '" data-scenario="' + m.id + '" data-texte="' + esc((m.titre + ' ' + m.tags.join(' ') + ' ' + m.persona.entreprise + ' ' + m.persona.nom + ' ' + FAMILLES[m.famille]).toLowerCase()) + '"' + (on ? ' aria-current="true"' : '') + '>' +
      '<span class="bsent-tuile">' + ic(ICF[m.famille], 22) + '</span>' +
      '<span class="bsent-sc-txt"><b>' + esc(m.titre) + '</b>' +
      '<small><span class="badge tone-' + TON[m.niveau] + '">' + NIVEAUX[m.niveau][0] + '</span><span>' + esc(m.duree) + '</span></small>' +
      (b !== null ? '<small><span>Meilleure note</span><span>' + b + '/10</span></small>' : m.conseille ? '<small class="bsent-reco">Recommandé</small>' : '') + '</span>' + ic('chevron-right', 14) + '</button>';
  }
  function carteProspect(p) {
    var on = S.sel.type === 'perso' && S.prospectId === p.id, nom = p.entreprise || p.contact;
    return '<button type="button" class="bsent-sc' + (on ? ' on' : '') + '" data-prospect="' + esc(p.id) + '" data-texte="' + esc([nom, p.secteur, p.ville].filter(Boolean).join(' ').toLowerCase()) + '"' + (on ? ' aria-current="true"' : '') + '>' +
      '<span class="bsent-tuile bs-av" style="--h:' + teinte(nom) + '">' + esc(initiales(nom)) + '</span><span class="bsent-sc-txt"><b>' + esc(nom) + '</b>' +
      '<small>' + esc([p.secteur ? String(p.secteur).slice(0, 24) : '', p.ville].filter(Boolean).join(' · ') || STATUTS[p.statut] || 'nouveau') + '</small>' +
      '<small class="bsent-reco">' + esc(OBJ_COURT[objectifPour(p)]) + '</small></span>' + ic('chevron-right', 14) + '</button>';
  }
  function vueHistorique() {
    if (!P.historique.length) return '';
    return '<div class="bsent-histo"><h3>Derniers entraînements</h3>' + P.historique.slice(0, 6).map(function (h) {
      var mode = h.mode === 'claude' ? 'Avec l’IA' : h.mode === 'script' ? 'Sans IA' : 'Pitchbase';
      var cle = h.cle || (h.prospectId ? 'p:' + h.prospectId : '');
      var existe = cle.indexOf('m:') === 0 ? !!modele(cle.slice(2)) : cle.indexOf('p:') === 0 ? !!prospect(cle.slice(2)) : false;
      return '<div class="bsent-h"><span><b>' + esc(h.titre || h.nom) + '</b><small>' + esc(mode + ' · ' + quand(h.at)) + '</small></span>' +
        (typeof h.note === 'number' ? '<em class="' + classeNote(h.note) + '">' + h.note + '/10</em>' : '') +
        (existe ? '<button type="button" class="btn btn-ghost btn-sm" data-rejouer="' + esc(cle) + '">Rejouer</button>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function vueListe() {
    var f = S.filtre;
    var puces = [['tout', 'Tout']].concat(Object.keys(FAMILLES).map(function (k) { return [k, FAMILLES[k]]; })).concat([['crm', 'Vos prospects']]);
    var corps;
    if (f === 'crm') {
      var ps = prospectsTries().slice(0, 40);
      corps = ps.length ? ps.map(carteProspect).join('') : '<p class="bsent-vide">Aucun prospect à appeler dans le CRM pour l’instant. Ajoutez-en dans Prospects ou Nouveaux leads.</p>';
    } else {
      corps = SCENARIOS.filter(function (m) { return f === 'tout' || m.famille === f; }).map(carteModele).join('');
    }
    return '<section class="card">' + entete('list', 'Scénarios', 'Des appels réalistes, adaptés à vos objectifs.') +
      '<div class="search bsent-cherche">' + ic('search', 16) + '<input class="search-input" name="recherche" type="search" placeholder="Rechercher un scénario…" aria-label="Rechercher un scénario" autocomplete="off"></div>' +
      '<div class="bsent-puces" role="group" aria-label="Familles de scénarios">' + puces.map(function (x) { return '<button type="button" class="chip' + (f === x[0] ? ' active' : '') + '" data-filtre="' + x[0] + '" aria-pressed="' + (f === x[0]) + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>' +
      '<div class="bsent-liste' + (f === 'crm' ? ' longue' : '') + '">' + corps + '</div>' +
      '<button type="button" class="bsent-sc bsent-perso' + (S.sel.type === 'perso' && !S.prospectId ? ' on' : '') + '" data-perso="1"><span class="bsent-tuile">' + ic('plus', 22) + '</span><span class="bsent-sc-txt"><b>Créer un scénario personnalisé</b><small>Votre offre, votre prospect, votre objectif.</small></span>' + ic('chevron-right', 14) + '</button>' +
      vueHistorique() + '</section>';
  }
  function filtrer(q) {
    q = String(q || '').trim().toLowerCase();
    Array.prototype.forEach.call(racine.querySelectorAll('.bsent-liste [data-texte]'), function (b) { b.hidden = !!q && b.getAttribute('data-texte').indexOf(q) < 0; });
  }

  // ---------------------------------------------------------------- colonne du centre : brief, appel, onglets
  function boutonsDepart() {
    return '<div class="bsent-depart"><button type="button" class="btn btn-primary" data-act="demarrer"' + (S.ia === null && window.BS_SERVER ? ' disabled' : '') + '>' + ic('phone') + 'Démarrer l’appel</button>' +
      '<div class="segmented" role="group" aria-label="Façon de répondre"><button type="button" data-mode="voix" class="seg' + (P.mode === 'voix' ? ' active' : '') + '" aria-pressed="' + (P.mode === 'voix') + '">' + ic('mic', 15) + 'À la voix</button><button type="button" data-mode="clavier" class="seg' + (P.mode === 'clavier' ? ' active' : '') + '" aria-pressed="' + (P.mode === 'clavier') + '">' + ic('pencil', 15) + 'Au clavier</button></div>' +
      '<small>' + (P.mode === 'voix' ? (Reco ? 'Autorisez le micro quand le navigateur le demande. Mettez le son.' : 'Ce navigateur ne reconnaît pas la voix : utilisez Chrome, Edge ou Safari, ou répondez au clavier.') : 'Le prospect parle quand même à voix haute : mettez le son.') + '</small></div>';
  }
  function zoneFiche() {
    return '<details class="bsent-details"' + (S.modifiee ? ' open' : '') + '><summary>' + ic('chevron-right', 14) + '<span>Voir ou modifier la fiche envoyée à l’IA</span></summary>' +
      '<textarea class="input bsent-fiche" name="fiche" spellcheck="false" aria-label="Fiche du prospect">' + esc(S.fiche) + '</textarea>' +
      (S.modifiee ? '<button type="button" class="btn btn-ghost btn-sm" data-act="refaire">Refaire la fiche</button>' : '') + '</details>';
  }
  function vueBrief(m) {
    return '<div class="bsent-brief"><div class="bsent-objectif">' + ic('target', 20) + '<div><h3>Votre objectif</h3><p>' + esc(OBJECTIFS[m.objectif]) + '</p></div></div>' +
      '<div class="bsent-blocs"><div><h3>Contexte</h3><p>' + esc(m.contexte) + '</p></div><div><h3>Ce que vous vendez</h3><p>' + esc(m.offre.charAt(0).toUpperCase() + m.offre.slice(1)) + '</p></div></div>' +
      '<div><h3>Objections à prévoir</h3><ul class="bsent-objs">' + m.objections.map(li).join('') + '</ul></div>' +
      zoneFiche() + sansIA() + boutonsDepart() + '</div>';
  }
  function vuePreparer() {
    var liste = prospects(), p = prospect(S.prospectId);
    return '<div class="bsent-brief"><p class="bsent-txt">Choisissez un prospect du CRM ou un prospect type, l’objectif et ce que vous vendez : l’IA joue le prospect.</p>' +
      '<div class="bsent-grid">' +
      '<label>Prospect à appeler<select class="input" name="prospect"><option value="">Un prospect type (sans fiche)</option>' +
      liste.slice(0, 500).map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === S.prospectId ? ' selected' : '') + '>' + esc((x.entreprise || x.contact) + (x.ville ? ' · ' + x.ville : '')) + '</option>'; }).join('') + '</select></label>' +
      '<label>Difficulté<select class="input" name="niveau">' + Object.keys(NIVEAUX).map(function (k) { return '<option value="' + k + '"' + (P.niveau === k ? ' selected' : '') + '>' + NIVEAUX[k][0] + '</option>'; }).join('') + '</select></label>' +
      '<label>Objectif de l’appel<select class="input" name="objectif">' + Object.keys(OBJECTIFS).map(function (k) { return '<option value="' + k + '"' + (S.objectif === k ? ' selected' : '') + '>' + OBJ_COURT[k] + '</option>'; }).join('') + '</select></label>' +
      '</div>' +
      '<div class="bsent-grid une"><label>Ce que vous vendez<input class="input" name="offre" value="' + esc(P.offre) + '"></label></div>' +
      zoneFiche() + sansIA() + boutonsDepart() +
      (p && p.telephone ? '<p class="bsent-txt">Prêt ? Appelez ' + esc(p.entreprise) + ' au <a href="tel:' + esc(String(p.telephone).replace(/[^\d+]/g, '')) + '">' + esc(p.telephone) + '</a>.</p>' : '') + '</div>';
  }
  function barres(n) { var h = ''; for (var i = 0; i < n; i++) h += '<i></i>'; return h; }
  function vueAppel() {
    var A = S.appel;
    return '<div class="bsent-appel">' +
      '<div class="bsent-barre">' + ic('audio-lines', 28) + '<div><b>Appel en cours<span class="bsent-chrono" data-z="chrono">0:00</span></b><small><span>' + (A.ia ? 'Vous parlez avec un prospect joué par l’IA' : 'Prospect sans IA : il suit les objections du script') + '</span><span class="bsent-etat" data-z="etat"></span></small></div>' +
      '<button type="button" class="btn btn-danger" data-act="raccrocher">' + ic('phone-off') + 'Mettre fin</button></div>' +
      '<div class="bsent-fil" data-z="fil" aria-live="polite"></div>' +
      '<div class="bsent-alerte" data-z="alerte" hidden></div>' +
      '<div class="bsent-console"><div class="bsent-ctrl"><span class="bsent-onde" aria-hidden="true">' + barres(16) + '</span>' +
      '<button type="button" class="bsent-mic" data-act="micro" aria-label="Ouvrir le micro">' + ic('mic', 24) + '</button>' +
      '<span class="bsent-onde" aria-hidden="true">' + barres(16) + '</span><button type="button" class="bsent-fin" data-act="raccrocher" aria-label="Raccrocher">' + ic('phone-off', 20) + '</button></div>' +
      '<div class="bsent-voix" data-z="voix"><div class="bsent-dicte" data-z="dicte"></div><button type="button" class="btn btn-secondary btn-sm" data-act="envoyer-dicte" disabled>Envoyer</button></div>' +
      '<form class="bsent-clavier" data-z="clavier"><input class="input" name="reponse" autocomplete="off" placeholder="Votre réponse au prospect…" aria-label="Votre réponse"><button type="submit" class="btn btn-primary" data-act="envoyer">Envoyer</button></form>' +
      '<div class="bsent-infos"><span><small>Microphone</small><b data-z="micro-etat"></b></span><span><small>Langue</small><b>Français</b></span><span><small>Voix du prospect</small><b data-z="voix-nom">' + esc(nomVoix()) + '</b></span></div>' +
      '<div class="bsent-bas"><button type="button" class="btn btn-ghost btn-sm" data-act="bascule">Répondre au clavier</button><button type="button" class="btn btn-ghost btn-sm" data-act="abandonner">Annuler l’appel</button></div></div>' +
      '</div>';
  }
  function paneTranscription(rec) {
    if (!rec) return '<p class="bsent-vide">Pas encore d’appel sur ce scénario. La transcription du dernier appel s’affichera ici.</p>';
    return rec.messages.map(function (m) {
      return '<div class="bsent-tl"><time>' + (m.t != null ? duree(m.t) : '') + '</time><b>' + (m.de === 'prospect' ? 'Prospect' : 'Vous') + '</b><p>' + esc(m.texte) + '</p></div>';
    }).join('') + '<div class="bsent-pied"><small>' + esc(quand(rec.at) + ' · ' + duree(rec.duree)) + '</small><button type="button" class="btn btn-ghost btn-sm" data-act="copier-rapport">Copier le compte rendu</button></div>';
  }
  function paneAnalyse(rec) {
    if (!rec) return '<p class="bsent-vide">Faites un appel : l’analyse détaillée (points forts, objections, phrase à essayer) s’affichera ici.</p>';
    var n = rec.n;
    return (n.alerte ? '<div class="bsent-msg warn">' + esc(n.alerte) + '</div>' : '') +
      '<div class="bsent-note"><span class="bsent-score ' + classeNote(n.note) + '">' + n.note + '<small>/10</small></span><div><p>' + esc(n.verdict) + '</p>' +
      '<span class="badge ' + (n.objectif_atteint ? 'tone-emerald">Objectif atteint' : 'tone-slate">Objectif pas encore atteint') + '</span></div></div>' +
      '<div class="bsent-cols"><div><h3>Points forts</h3><ul>' + (n.points_forts || []).map(function (x) { return '<li>' + ic('check', 15, 'bien') + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul></div><div><h3>À améliorer en priorité</h3><ul>' + (n.a_ameliorer || []).map(function (x) { return '<li>' + ic('arrow-right', 15) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul></div></div>' +
      ((n.objections || []).length ? '<div class="bsent-obj"><h3>Objections</h3>' + n.objections.map(function (o) {
        return '<div>' + ic(o.bien_traitee ? 'circle-check' : 'triangle-alert', 17, o.bien_traitee ? 'bien' : 'alerte') + '<span><b>' + esc(o.objection) + '</b><small>' + esc(o.conseil) + '</small></span></div>';
      }).join('') + '</div>' : '') +
      (n.phrase_a_essayer ? '<div class="bsent-phrase"><b>À essayer au prochain appel :</b> « ' + esc(n.phrase_a_essayer) + ' »</div>' : '') +
      '<div class="bsent-act"><button type="button" class="btn btn-primary" data-act="demarrer">' + ic('phone') + 'Recommencer</button>' + telDe(prospect(rec.prospectId)) +
      '<button type="button" class="btn btn-ghost" data-act="copier-rapport">Copier le compte rendu</button></div>';
  }
  function vueOnglets(rec) {
    var cle = cleCourante();
    var t = S.appel ? [['notes', 'Notes']] : [['transcription', 'Transcription'], ['analyse', 'Analyse IA'], ['notes', 'Notes']];
    var on = S.appel ? 'notes' : S.onglet;
    function pane(k, html) { return '<div data-pane="' + k + '"' + (on !== k ? ' hidden' : '') + '>' + html + '</div>'; }
    return '<section class="card bsent-onglets"><div class="tabs" role="tablist">' + t.map(function (x) {
      return '<button type="button" role="tab" data-onglet="' + x[0] + '" aria-selected="' + (on === x[0]) + '" class="tab' + (on === x[0] ? ' active' : '') + '">' + x[1] + '</button>';
    }).join('') + '</div>' +
      (S.appel ? '' : pane('transcription', paneTranscription(rec)) + pane('analyse', paneAnalyse(rec))) +
      pane('notes', '<textarea class="input bsent-notes" name="notes" placeholder="Vos notes sur ce scénario : phrases qui marchent, objections à retravailler…" aria-label="Notes sur ce scénario">' + esc(P.notes[cle] || '') + '</textarea><small class="bsent-aide">Gardées sur cet appareil, pour ce scénario.</small>') +
      '</section>';
  }
  function vueCentre(rec) {
    var m = modeleCourant(), A = S.appel;
    var etat = A ? ['direct tone-emerald', 'En cours'] : rec ? ['tone-blue', 'Déjà joué'] : ['tone-slate', 'Prêt'];
    var n = m ? m.niveau : P.niveau, tags = m ? m.tags : [OBJ_COURT[S.objectif || 'rdv']];
    return '<section class="card">' + entete(m ? ICF[m.famille] : 'user', esc(titreCourant()),
      '<span class="bsent-tags"><span class="badge tone-' + TON[n] + '">' + NIVEAUX[n][0] + '</span>' + tags.map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') +
      (m ? '<span class="bsent-duree">' + ic('clock', 14) + '<span>' + esc(m.duree) + '</span></span>' : '') + '</span>',
      '<span class="badge bsent-pill ' + etat[0] + '">' + etat[1] + '</span>') +
      (A ? vueAppel() : m ? vueBrief(m) : vuePreparer()) + '</section>' + (A || rec ? '' : vueReglages()) + vueOnglets(rec) + (!A && rec ? vueReglages() : '');
  }

  // ---------------------------------------------------------------- colonne de droite : profil, performance, recommandations
  function jauge(label, v) { return '<div class="bsent-jauge"><span>' + esc(label) + '</span><b>' + v + ' %</b><div class="meter meter-accent"><span style="width:' + v + '%"></span></div></div>'; }
  function traits(l) { return '<div class="bsent-traits">' + l.filter(Boolean).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</div>'; }
  function vueProfil() {
    var m = modeleCourant(), p = m ? null : prospect(S.prospectId);
    var h = '<section class="card">' + entete('contact', 'Profil du prospect');
    if (m) {
      var x = m.persona;
      return h + '<div class="bsent-pp"><span class="bsent-photo bs-av" style="--h:' + teinte(x.nom) + '">' + esc(initiales(x.nom)) + '</span><div><b>' + esc(x.nom) + '<i class="tag" title="Personnage fictif créé pour l’entraînement">Fictif</i></b><small>' + esc(x.poste) + '</small>' +
        '<small>' + ic('building', 14) + '<span>' + esc(x.entreprise) + ' · <span>' + esc(x.taille) + '</span></span></small><small>' + ic('map-pin', 14) + '<span>' + esc(x.ville) + '</span></small></div></div>' +
        jauge('Ouverture à l’appel', { facile: 75, normal: 50, difficile: 25 }[m.niveau]) + traits(x.traits) + '</section>';
    }
    if (p) {
      var sc = null, appels = (p.callLog || []).length;
      try { if (window.bsAujourdhui && window.bsAujourdhui.score) sc = window.bsAujourdhui.score(p); } catch (e) { sc = null; }
      return h + '<div class="bsent-pp"><span class="bsent-photo bs-av" style="--h:' + teinte(p.entreprise || p.contact) + '">' + esc(initiales(p.entreprise || p.contact)) + '</span><div><b>' + esc(p.entreprise || p.contact) + '</b>' +
        (p.contact && p.entreprise ? '<small>' + esc(p.contact) + '</small>' : '') + (p.secteur ? '<small>' + ic('building', 14) + '<span>' + esc(p.secteur) + '</span></small>' : '') + (p.ville ? '<small>' + ic('map-pin', 14) + '<span>' + esc(p.ville) + '</span></small>' : '') + '</div></div>' +
        (typeof sc === 'number' ? jauge('Score IA du lead', sc) : '') +
        traits([STATUTS[p.statut] || 'nouveau', appels + ' appel' + (appels > 1 ? 's' : ''), p.priorite === 'haute' ? 'Priorité haute' : '']) +
        '<div class="bsent-act"><button type="button" class="btn btn-secondary btn-sm" data-act="fiche-prospect">Ouvrir la fiche</button></div>' +
        '<p class="bsent-aide">Le nom du contact, son e-mail et son téléphone ne sont jamais envoyés à l’IA.</p></section>';
    }
    return h + '<p class="bsent-vide">Prospect type : le gérant d’une petite entreprise qui ne vous connaît pas. Choisissez un prospect du CRM pour un appel sur mesure.</p></section>';
  }
  function niveauTexte(v) { return v >= 80 ? 'Très bon niveau' : v >= 60 ? 'Bon niveau' : v >= 40 ? 'À travailler' : 'Débutant'; }
  function vuePerf(rec) {
    var h = '<section class="card">' + entete('chart-line', 'Analyse de performance');
    if (!rec) return h + '<p class="bsent-vide">Faites un premier appel sur ce scénario : votre note sur 100 et vos six compétences s’affichent ici.</p></section>';
    var n = rec.n, sc = Math.max(0, Math.min(100, Math.round(n.note * 10))), c = n.competences || {};
    return h + '<div class="bsent-perf"><div class="bsent-anneau"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="f" cx="60" cy="60" r="52"/>' +
      '<circle class="v" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="' + sc + ' 100"/></svg><span><b>' + sc + '<small>/100</small></b><em>' + niveauTexte(sc) + '</em></span></div>' +
      '<div class="bsent-barres">' + COMP.map(function (k) {
        var v = typeof c[k[0]] === 'number' ? Math.max(0, Math.min(100, c[k[0]])) : null;
        return '<div class="bsent-bl"><span>' + k[1] + '</span><div class="meter meter-' + (v !== null && v < 55 ? 'warn' : 'accent') + '"><span style="width:' + (v || 0) + '%"></span></div><b>' + (v === null ? '–' : v) + '</b></div>';
      }).join('') + '</div></div>' +
      '<small class="bsent-aide">' + (rec.ia ? 'Notée par l’IA' : 'Note estimée sans IA') + ' · ' + esc(quand(rec.at)) + '</small></section>';
  }
  function exercices(c) {
    if (!c) return [];
    var cour = modeleCourant(), vus = {};
    return COMP.map(function (k) { return [k[0], typeof c[k[0]] === 'number' ? c[k[0]] : 100]; }).sort(function (a, b) { return a[1] - b[1]; })
      .map(function (k) { return { id: EXO[k[0]][0], txt: EXO[k[0]][1] }; })
      .filter(function (e) { if (vus[e.id] || (cour && cour.id === e.id)) return false; vus[e.id] = true; return true; }).slice(0, 3);
  }
  function vueReco(rec) {
    var h = '<section class="card">' + entete('sparkles', 'Recommandations', rec && rec.ia ? '<span class="bsent-claude">Générées par l’IA</span>' : '');
    if (!rec) return h + '<p class="bsent-vide">Après votre premier appel : la phrase à essayer, les exercices ciblés et votre plan d’amélioration.</p></section>';
    var n = rec.n, ex = exercices(n.competences);
    return h + (n.phrase_a_essayer ? '<div class="bsent-etape"><b>Votre prochaine étape</b><p>« ' + esc(n.phrase_a_essayer) + ' »</p></div>' : '') +
      (ex.length ? '<h3 class="bsent-h4">Exercices recommandés</h3><div class="bsent-exos">' + ex.map(function (e) {
        return '<button type="button" data-scenario="' + e.id + '">' + ic(ICF[modele(e.id).famille], 18) + '<span>' + esc(e.txt) + '<small>' + esc(modele(e.id).titre) + '</small></span>' + ic('chevron-right', 14) + '</button>';
      }).join('') + '</div>' : '') +
      ((n.a_ameliorer || []).length ? '<h3 class="bsent-h4">Plan d’amélioration</h3><ol class="bsent-plan">' + n.a_ameliorer.slice(0, 3).map(li).join('') + '</ol>' : '') + '</section>';
  }
  function vueOutils() {
    return '<section class="card">' + entete('external-link', 'Autres simulateurs') +
      '<div class="bsent-outil"><b>AI Closer Pro</b><p>Notre simulateur vocal avancé : voix réalistes, rapport détaillé et « Rejouer ce moment ».</p>' +
      '<a class="btn btn-secondary btn-sm" href="https://blackstart-sales.onrender.com" target="_blank" rel="noopener">Ouvrir AI Closer Pro</a></div>' +
      '<div class="bsent-outil"><b>Pitchbase</b><p>Un autre simulateur, dans une fenêtre à côté (compte Pitchbase nécessaire). Le CRM copie la fiche du scénario : collez-la dans Pitchbase.</p>' +
      (S.msg ? '<div class="bsent-msg ' + S.msg.k + '">' + esc(S.msg.t) + '</div>' : '') +
      '<div class="bsent-act"><button type="button" class="btn btn-secondary btn-sm" data-act="pitchbase">Copier la fiche et ouvrir Pitchbase</button><button type="button" class="btn btn-ghost btn-sm" data-act="copier">Copier la fiche</button></div></div></section>';
  }

  // Pour l'équipe : ce que change l'absence d'IA. L'administrateur, lui, a la ligne pour la brancher (vueReglages).
  function sansIA() {
    return S.ia === false && !S.admin ? '<div class="bsent-msg">Mode sans IA : le prospect enchaîne les objections du script. Pour un vrai prospect qui vous répond, demandez à un administrateur de brancher l’IA ici.</div>' : '';
  }
  // Une ligne de réglage : icône, titre et état, puis l'interrupteur et le bouton ; dépliée, le détail dessous.
  function ligneReglage(o) {
    return '<section class="bsent-vx' + (o.classe || '') + '" aria-label="' + o.titre + '"><div class="bsent-vx-t">' + ic(o.icone, 22) + '<div class="bsent-vx-txt"><b>' + o.titre + '</b><small>' + esc(o.etat) + '</small></div>' + o.boutons + '</div>' +
      (o.corps ? '<div class="bsent-vx-corps">' + o.corps + '</div>' : '') + (o.msg ? '<div class="bsent-msg ' + o.msg.k + '">' + esc(o.msg.t) + '</div>' : '') + '</section>';
  }
  function vueReglages() {
    var c = vueCle(), v = vueVoix();
    return c || v ? '<section class="card">' + entete('settings', 'Réglages du simulateur', 'Partagés par toute l’équipe, visibles par les administrateurs.') + c + v + '</section>' : '';
  }
  function vueCle() {
    if (S.ia === null || !S.admin) return '';
    var corps = '', change = S.ia && S.source === 'crm';
    if (S.ia && !change) return S.cleMsg ? '<div class="bsent-msg ' + S.cleMsg.k + '">' + esc(S.cleMsg.t) + '</div>' : '';
    if (S.voirCle && S.ia) {
      corps = '<form data-form="cle" class="bsent-vx-row"><input class="input" type="password" name="cle" placeholder="Nouvelle clé sk-ant-…" autocomplete="off" aria-label="Clé IA"><button type="submit" class="btn btn-primary"' + (S.cleEnvoi ? ' disabled' : '') + '>' + (S.cleEnvoi ? BlackStartLoader.mini('Vérification…') : 'Remplacer') + '</button><button type="button" class="btn btn-ghost" data-act="retirer-cle">Retirer la clé</button></form>';
    } else if (S.voirCle) {
      corps = '<ol class="bsent-vx-etapes"><li>Créez un compte sur <a href="https://console.anthropic.com" target="_blank" rel="noopener">console.anthropic.com</a> et ajoutez du crédit (rubrique Billing ; 5 $ suffisent pour commencer).</li>' +
        '<li>Rubrique API Keys : « Create Key », puis copiez la clé (elle commence par sk-ant-).</li><li>Collez-la ici. Elle est gardée chiffrée sur le serveur du CRM.</li></ol>' +
        '<form data-form="cle" class="bsent-vx-row"><input class="input" type="password" name="cle" placeholder="sk-ant-…" autocomplete="off" aria-label="Clé IA"><button type="submit" class="btn btn-primary"' + (S.cleEnvoi ? ' disabled' : '') + '>' + (S.cleEnvoi ? BlackStartLoader.mini('Vérification…') : 'Brancher l’IA') + '</button></form>' +
        '<p class="bsent-vx-info">Comptez environ 15 à 20 centimes par simulation de 5 minutes. En attendant, le simulateur marche sans IA.</p>';
    }
    return ligneReglage({ classe: S.ia ? ' on' : '', icone: 'sparkles', titre: 'Prospect joué par l’IA', etat: S.ia ? 'Branchée pour toute l’équipe.' : 'Sans IA, le prospect suit les objections du script. Branchez l’IA pour un prospect qui vous répond vraiment.', corps: corps, msg: S.cleMsg,
      boutons: '<button type="button" class="btn btn-secondary btn-sm" data-act="voir-cle" aria-expanded="' + !!S.voirCle + '">' + (S.voirCle ? 'Fermer' : S.ia ? 'Régler' : 'Brancher l’IA') + '</button>' });
  }

  // Voix réalistes du prospect : une ligne (état, interrupteur, « Régler ») ; dépliée, la clé, les voix et les crédits.
  var EN = !!(window.bsLangue && window.bsLangue.langue === 'en');
  function T(s) { return window.bsLangue ? window.bsLangue.t(s) : s; } // attributs que la traduction automatique ne lit pas (label)
  function nombre(n) { return Number(n || 0).toLocaleString(EN ? 'en-GB' : 'fr-FR'); }
  // Formes variables du panneau, pour l'interface en anglais (i18n/en/simulations.txt pour les textes fixes).
  if (EN && window.bsLangue.motif) {
    var motif = window.bsLangue.motif;
    motif(/^([\d\s  .,]+) \/ ([\d\s  .,]+) crédits utilisés ce mois-ci(\.?)$/, function (_, a, b, p) { return a + ' / ' + b + ' credits used this month' + p; });
    motif(/^plan ([A-Z][\w-]*)(\.?)$/, function (_, x, p) { return x + ' plan' + p; });
    motif(/^renouvelés le (.+?)(\.?)$/, function (_, x, p) { return 'renewed on ' + x + p; });
    motif(/^accent ([\w-]+(?: [\w-]+)?)$/, function (_, x) { return x + ' accent'; });
    motif(/^Clé collée dans le CRM(?: le (.+?))?\.$/, function (_, x) { return 'Key pasted in the CRM' + (x ? ' on ' + x : '') + '.'; });
    motif(/^ElevenLabs ne répond pas \((.*)\)\.$/, function (_, x) { return "ElevenLabs isn't answering (" + x + ').'; });
  }
  // « Camille · France » ; dans « Autres voix du compte », le genre aussi (« Hugo · homme · France »).
  function detailVoix(v, avecGenre) {
    var g = v.genre === 'female' ? 'femme' : v.genre === 'male' ? 'homme' : '';
    var origine = v.francais === 'france' ? 'France' : v.francais === 'canada' ? 'Québec' : v.accent ? 'accent ' + v.accent : '';
    return [avecGenre ? g : '', origine, v.clonee ? 'voix clonée' : ''].filter(Boolean).map(function (x) { return ' · ' + x; }).join('');
  }
  function choixVoix(genre, titre) {
    var x = S.vx, liste = S.vxListe, auto = (S.vxAuto && S.vxAuto[genre]) || [], g = genre === 'f' ? 'female' : 'male', id = 'bsent-vx-' + genre;
    function opt(v, avecGenre) { return '<option value="' + esc(v.id) + '"' + (S.vxChoix[genre] === v.id ? ' selected' : '') + '>' + esc(v.nom + detailVoix(v, avecGenre)) + '</option>'; }
    var opts;
    if (!liste) opts = '<option value="">' + esc(x.voix && x.voix[genre] ? x.voix[genre].nom : 'Chargement des voix…') + '</option>';
    else {
      var fr = liste.filter(function (v) { return v.genre === g && v.francais; }), autres = liste.filter(function (v) { return !(v.genre === g && v.francais); });
      opts = '<option value="">' + esc('Automatique' + (auto.length ? ' : ' + auto.slice(0, 3).map(function (v) { return v.nom; }).join(', ') + (auto.length > 3 ? '…' : '') : '')) + '</option>' +
        (fr.length ? '<optgroup label="' + esc(T('Voix françaises')) + '">' + fr.map(function (v) { return opt(v); }).join('') + '</optgroup>' : '') +
        (autres.length ? '<optgroup label="' + esc(T('Autres voix du compte')) + '">' + autres.map(function (v) { return opt(v, true); }).join('') + '</optgroup>' : '');
    }
    return '<div class="bsent-vx-champ"><label for="' + id + '">' + titre + '</label><div class="bsent-vx-row"><select class="input" id="' + id + '" name="vx-' + genre + '">' + opts + '</select>' +
      '<button type="button" class="btn btn-ghost btn-sm bsent-vx-ecoute" data-act="vx-ecouter" data-genre="' + genre + '">' + ic('play', 14) + 'Écouter</button></div></div>';
  }
  function vueVoix() {
    var x = S.vx;
    if (!x || !x.admin || !window.BS_SERVER) return '';
    var cr = x.credits ? nombre(x.credits.utilises) + ' / ' + nombre(x.credits.limite) + ' crédits utilisés ce mois-ci' : '';
    var etat = !x.cle ? 'Le prospect parle avec la voix du navigateur. Branchez ElevenLabs pour une voix humaine, propre à chaque prospect.'
      : !x.voulu ? 'Désactivées : le prospect parle avec la voix du navigateur.'
      : 'Activées pour toute l’équipe' + (cr ? ' · ' + cr : '') + '.';
    var boutons = (x.cle ? '<button type="button" role="switch" aria-checked="' + !!x.voulu + '" aria-label="Voix réalistes pour toute l’équipe" class="toggle' + (x.voulu ? ' on' : '') + '" data-act="vx-interrupteur"><span></span></button>' : '') +
      '<button type="button" class="btn btn-secondary btn-sm" data-act="vx-ouvrir" aria-expanded="' + !!S.vxOuvert + '">' + (S.vxOuvert ? 'Fermer' : x.cle ? 'Régler' : 'Brancher') + '</button>';
    var corps = '';
    if (S.vxOuvert && (!x.cle || S.vxCle)) {
      corps = '<ol class="bsent-vx-etapes"><li>Ouvrez la page des clés d’API sur <a href="https://elevenlabs.io/app/developers/api-keys" target="_blank" rel="noopener">elevenlabs.io</a> et créez une clé.</li>' +
        '<li>Copiez-la tout de suite : elle commence par sk_ et ne s’affiche qu’une fois.</li>' +
        '<li>Collez-la ici. Elle est gardée chiffrée sur le serveur du CRM et sert aussi à la voix off de la formation.</li></ol>' +
        '<form data-form="vx-cle" class="bsent-vx-row"><input class="input" type="password" name="vxcle" placeholder="sk_…" autocomplete="off" aria-label="Clé ElevenLabs">' +
        '<button type="submit" class="btn btn-primary btn-sm"' + (S.vxEnvoi ? ' disabled' : '') + '>' + (S.vxEnvoi ? BlackStartLoader.mini('Vérification…') : x.cle ? 'Remplacer la clé' : 'Brancher ElevenLabs') + '</button>' +
        (S.vxCle ? '<button type="button" class="btn btn-ghost btn-sm" data-act="vx-annuler">Annuler</button>' : '') + '</form>';
    } else if (S.vxOuvert) {
      var plan = x.credits && x.credits.plan ? String(x.credits.plan) : '';
      var info = x.credits ? esc('Crédits ElevenLabs du mois : ' + nombre(x.credits.utilises) + ' / ' + nombre(x.credits.limite) + (plan ? ' · plan ' + plan.charAt(0).toUpperCase() + plan.slice(1) : '') +
        (x.credits.renouvellement ? ' · renouvelés le ' + dateFr(x.credits.renouvellement * 1000) : '') + '.') + ' <span>Chaque réplique lue en utilise, comme la voix off de la formation.</span>' : esc(x.creditsErreur || '');
      corps = '<div class="bsent-vx-grille">' + choixVoix('f', 'Prospects femmes') + choixVoix('h', 'Prospects hommes') + '</div>' +
        '<p class="bsent-vx-info">En automatique, chaque prospect garde sa voix, prise parmi les voix françaises de votre compte ElevenLabs. Si elle ne répond pas, la voix du navigateur prend le relais.</p>' +
        (info ? '<p class="bsent-vx-info">' + info + '</p>' : '') +
        '<div class="bsent-vx-pied"><span>' + esc(x.source === 'crm' ? 'Clé collée dans le CRM' + (x.depuis ? ' le ' + dateFr(x.depuis) : '') + '.' : 'Clé du serveur (variable ELEVENLABS_API_KEY).') + '</span>' +
        '<span class="bsent-vx-actions"><button type="button" class="btn btn-ghost btn-sm" data-act="vx-remplacer">Remplacer la clé</button>' +
        (x.source === 'crm' ? '<button type="button" class="btn btn-ghost btn-sm" data-act="vx-retirer">Retirer la clé</button>' : '') + '</span></div>';
    }
    return ligneReglage({ classe: x.actif ? ' on' : '', icone: 'volume', titre: 'Voix réalistes du prospect', etat: etat, boutons: boutons, corps: corps, msg: S.vxMsg });
  }

  function page() {
    var rec = dernier(cleCourante());
    var cadre = S.integrable && S.ouvert
      ? '<section class="card">' + entete('external-link', 'Pitchbase', '', '<button type="button" class="btn btn-secondary btn-sm" data-act="fenetre">Ouvrir dans une fenêtre</button>') +
        '<iframe class="bsent-cadre" src="' + SITE + '" title="Pitchbase" allow="microphone; camera; autoplay; clipboard-read; clipboard-write; fullscreen"></iframe></section>'
      : '';
    return tete() + '<div class="bsent-3"><div class="bsent-g">' + vueListe() + '</div><div class="bsent-c">' + vueCentre(rec) + '</div>' +
      '<div class="bsent-d">' + vueProfil() + vuePerf(rec) + vueReco(rec) + vueOutils() + '</div></div>' + cadre;
  }
  // Une clé en cours de frappe n'est gardée nulle part ailleurs : la page peut se redessiner à tout moment
  // (réponse du serveur), la clé, le champ actif et le curseur sont alors remis en place.
  function clesTapees() {
    return Array.prototype.map.call(racine.querySelectorAll('input[type=password]'), function (c) {
      return { nom: c.name, valeur: c.value, actif: c === document.activeElement, debut: c.selectionStart, fin: c.selectionEnd };
    });
  }
  function remettreCles(cles) {
    cles.forEach(function (k) {
      var c = racine.querySelector('input[name=' + k.nom + ']'); if (!c) return;
      c.value = k.valeur;
      if (k.actif) { c.focus({ preventScroll: true }); c.setSelectionRange(k.debut, k.fin); }
    });
  }
  // Clé envoyée : le champ se vide, prêt pour une autre clé si celle-ci est refusée.
  function cleEnvoyee(f, nom) {
    var c = f.querySelector('input[name=' + nom + ']'), v = c ? c.value.trim() : '';
    if (c) c.value = '';
    return v;
  }
  function rendre() {
    if (!racine || !racine.isConnected) return;
    if (S.appel) {
      if (!racine.querySelector('[data-z=fil]')) { racine.innerHTML = page(); racine.classList.add('bsent-occupe'); }
      majAppel(); majChrono();
      return;
    }
    racine.classList.remove('bsent-occupe');
    var zone = racine.querySelector('textarea[name=fiche]');
    if (zone && S.modifiee) S.fiche = zone.value;
    var q = racine.querySelector('input[name=recherche]'), texte = q ? q.value : '';
    var cles = clesTapees();
    racine.innerHTML = page();
    remettreCles(cles);
    if (texte) { racine.querySelector('input[name=recherche]').value = texte; filtrer(texte); }
  }
  function tete() {
    return '<div class="page-head"><div class="page-head-text">' + window.bsCoquille.pageIcone() + '<h1 class="page-title">Simulations IA</h1><p class="page-sub">Entraînez-vous face à un prospect joué par l’IA, à la voix, puis appelez pour de vrai.</p></div></div>';
  }

  function compteRendu() {
    var R = dernier(cleCourante()); if (!R) return '';
    var n = R.n, l = ['Simulation ' + (R.ia ? 'avec l’IA' : 'sans IA') + ' : ' + R.titre + ' (' + NIVEAUX[R.niveau][0].toLowerCase() + ', ' + duree(R.duree) + ')', 'Note : ' + n.note + '/10. ' + n.verdict, ''];
    if (n.competences) l.push('Compétences : ' + COMP.map(function (k) { return k[1] + ' ' + n.competences[k[0]] + '/100'; }).join(', '), '');
    l.push('Points forts :'); (n.points_forts || []).forEach(function (x) { l.push('- ' + x); });
    l.push('', 'À améliorer :'); (n.a_ameliorer || []).forEach(function (x) { l.push('- ' + x); });
    if (n.phrase_a_essayer) l.push('', 'À essayer : « ' + n.phrase_a_essayer + ' »');
    l.push('', 'Transcription :'); R.messages.forEach(function (m) { l.push((m.de === 'prospect' ? 'Prospect' : 'Vous') + ' : ' + m.texte); });
    return l.join('\n');
  }

  function choisir(cle) {
    if (S.appel) return;
    if (cle.indexOf('m:') === 0 && modele(cle.slice(2))) S.sel = { type: 'modele', id: cle.slice(2) };
    else { S.sel = { type: 'perso' }; S.prospectId = cle.indexOf('p:') === 0 ? cle.slice(2) : ''; S.objectif = ''; }
    S.msg = null; S.rapport = null; S.onglet = dernier(cleCourante()) ? 'analyse' : 'transcription';
    regenerer(); rendre();
    var c = racine.querySelector('.bsent-c');
    if (c && window.matchMedia('(max-width: 1100px)').matches) try { c.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* rien */ }
  }
  function onglet(k) {
    S.onglet = k;
    Array.prototype.forEach.call(racine.querySelectorAll('[data-onglet]'), function (b) { var on = b.getAttribute('data-onglet') === k; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); });
    Array.prototype.forEach.call(racine.querySelectorAll('[data-pane]'), function (x) { x.hidden = x.getAttribute('data-pane') !== k; });
  }

  function brancher(el) {
    el.addEventListener('change', function (ev) {
      var n = ev.target.name;
      if (n === 'prospect') { S.prospectId = ev.target.value; S.objectif = ''; S.msg = null; regenerer(); rendre(); }
      if (n === 'niveau') { P.niveau = ev.target.value; ecrire(); if (!S.modifiee) regenerer(); rendre(); }
      if (n === 'objectif') { S.objectif = ev.target.value; if (!S.modifiee) regenerer(); rendre(); }
      if (n === 'offre') { P.offre = ev.target.value.trim() || P.offre; ecrire(); if (!S.modifiee) regenerer(); rendre(); }
      if (n === 'vx-f' || n === 'vx-h') { var g = n.slice(3), c = {}; S.vxChoix[g] = ev.target.value; c[g] = ev.target.value; reglerVoix(c); }
    });
    el.addEventListener('input', function (ev) {
      var n = ev.target.name;
      if (n === 'fiche') { S.fiche = ev.target.value; S.modifiee = true; }
      if (n === 'recherche') filtrer(ev.target.value);
      if (n === 'notes') { var c = S.appel ? S.appel.cle : cleCourante(); if (ev.target.value.trim()) P.notes[c] = ev.target.value.slice(0, 5000); else delete P.notes[c]; ecrire(); }
    });
    el.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = ev.target;
      if (f.getAttribute('data-form') === 'cle') { var v = cleEnvoyee(f, 'cle'); if (v) enregistrerCle(v); return; }
      if (f.getAttribute('data-form') === 'vx-cle') { var w = cleEnvoyee(f, 'vxcle'); if (w) brancherEleven(w); return; }
      if (f.getAttribute('data-z') === 'clavier') { var c = f.querySelector('input[name=reponse]'); envoyer(c && c.value); }
    });
    el.addEventListener('click', function (ev) {
      var m = ev.target.closest('[data-mode]');
      if (m) { P.mode = m.getAttribute('data-mode'); ecrire(); rendre(); return; }
      var o = ev.target.closest('[data-onglet]'); if (o) { onglet(o.getAttribute('data-onglet')); return; }
      var f = ev.target.closest('[data-filtre]'); if (f) { if (!S.appel) { S.filtre = f.getAttribute('data-filtre'); rendre(); } return; }
      var sc = ev.target.closest('[data-scenario],[data-prospect],[data-perso],[data-rejouer]');
      if (sc) {
        choisir(sc.hasAttribute('data-scenario') ? 'm:' + sc.getAttribute('data-scenario') : sc.hasAttribute('data-prospect') ? 'p:' + sc.getAttribute('data-prospect') : sc.hasAttribute('data-rejouer') ? sc.getAttribute('data-rejouer') : 'perso');
        return;
      }
      var t = ev.target.closest('[data-act]'); if (!t) return;
      var a = t.getAttribute('data-act'), A = S.appel;
      if (a === 'demarrer') demarrer();
      if (a === 'raccrocher') terminer();
      if (a === 'abandonner') abandonner();
      if (a === 'reessayer' && A) { A.alerte = ''; repondre(A); }
      if (a === 'envoyer-dicte' && A) envoyer((A.dicte + ' ' + A.interim).trim());
      if (a === 'micro' && A) { if (A.ecoute) { arreterEcoute(); majAppel(); } else ecouter(); }
      if (a === 'bascule' && A) { A.mode = A.mode === 'voix' ? 'clavier' : 'voix'; A.alerte = ''; if (A.mode === 'voix') ecouter(); else { arreterEcoute(); } majAppel(); }
      if (a === 'pitchbase') lancerPitchbase();
      if (a === 'copier') copier(S.fiche).then(function (ok) { S.msg = ok ? { k: 'ok', t: 'Fiche copiée : collez-la dans Pitchbase (Ctrl + V).' } : { k: 'warn', t: 'Copie impossible : ouvrez la fiche du scénario, sélectionnez le texte et copiez-le.' }; rendre(); });
      if (a === 'copier-rapport') copier(compteRendu()).then(function (ok) { t.textContent = ok ? 'Compte rendu copié' : 'Copie impossible'; });
      if (a === 'refaire') { regenerer(); rendre(); }
      if (a === 'voir-cle') { S.voirCle = !S.voirCle; S.cleMsg = null; rendre(); }
      if (a === 'retirer-cle') retirerCle();
      if (a === 'vx-ouvrir') { S.vxOuvert = !S.vxOuvert; S.vxMsg = null; S.vxCle = false; if (S.vxOuvert && S.vx && S.vx.cle && !S.vxListe) listeVoix(); rendre(); }
      if (a === 'vx-interrupteur' && S.vx) reglerVoix({ actif: !S.vx.voulu });
      if (a === 'vx-ecouter') ecouterVoix(t.getAttribute('data-genre'), t);
      if (a === 'vx-remplacer') { S.vxCle = true; S.vxMsg = null; rendre(); }
      if (a === 'vx-annuler') { S.vxCle = false; rendre(); }
      if (a === 'vx-retirer') retirerEleven();
      if (a === 'fiche-prospect' && S.prospectId) { var Y = window.__bsY; if (Y && Y.set) Y.set(function (s) { return { overlays: (s.overlays || []).concat([{ key: 'bsent' + Date.now(), type: 'prospect', id: S.prospectId }]) }; }); }
      if (a === 'ouvrir' || a === 'fenetre') { fenetre = window.open(SITE, 'pitchbase', 'width=1180,height=860'); if (a === 'fenetre') { S.ouvert = false; rendre(); } }
    });
    el.addEventListener('keydown', function (ev) {
      var A = S.appel; if (!A || A.mode !== 'voix' || ev.key !== 'Enter' || ev.target.closest('input,textarea,select')) return;
      if (A.etat === 'vendeur' && (A.dicte || A.interim)) { ev.preventDefault(); envoyer((A.dicte + ' ' + A.interim).trim()); }
    });
  }

  function verifierCadre() {
    if (S.integrable !== null || !window.BS_SERVER) { if (!window.BS_SERVER) S.integrable = false; return; }
    fetch('/api/integrations/cadre/pitchbase', { credentials: 'same-origin', headers: { 'X-Requested-With': 'blackstart' } })
      .then(function (r) { return r.ok ? r.json() : { integrable: false }; })
      .then(function (b) { S.integrable = !!b.integrable; if (!S.appel) rendre(); }, function () { S.integrable = false; });
  }

  // Quitter la page pendant un appel : on coupe le micro et la voix.
  window.addEventListener('hashchange', function () { if (S.appel && !/entrainement/.test(location.hash)) abandonner(); });

  function monter(el) {
    if (!el) return;
    if (el === racine && el.__bsEnt) return;
    racine = el; el.__bsEnt = true; el.classList.add('bsent-root');
    brancher(el);
    if (!S.fiche || !S.modifiee) regenerer();
    rendre();
    if (S.ia === null) etatIA();
    verifierCadre();
  }

  // Moyenne de chaque compétence sur le dernier appel noté de chaque scénario (radar du tableau de bord).
  function competences() {
    var l = Object.keys(P.appels).map(function (k) { return P.appels[k] && P.appels[k].n && P.appels[k].n.competences; }).filter(Boolean);
    function moyenne(v) { return v.length ? Math.round(v.reduce(function (a, b) { return a + b; }, 0) / v.length) : null; }
    var axes = COMP.map(function (c) { return { label: c[1], value: moyenne(l.map(function (x) { return x[c[0]]; }).filter(function (x) { return typeof x === 'number'; })) }; });
    return { n: l.length, axes: axes, moyenne: moyenne(axes.map(function (a) { return a.value; }).filter(function (x) { return x != null; })) };
  }
  window.bsEntrainement = { monter: monter, fiche: fiche, competences: competences, _etat: S, _noteScript: noteScript, _repliqueScript: repliqueScript };
  // Historique de cet appareil : envoyé une fois au serveur, sans attendre une visite de la page.
  if (window.BS_SERVER) setTimeout(partagerHistorique, 5000);
})();
