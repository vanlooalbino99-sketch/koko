/* Blackstart CRM : « Vue CEO » de la page « Aujourd'hui » (administrateurs).
 *
 * L'entreprise en un écran : l'équipe, sa progression, l'argent à faire rentrer, les objectifs et ce qui demande une
 * décision. La page « Aujourd'hui » affiche window.bsCeo.Vue quand on choisit cette vue.
 * - Équipe, simulations et formation : GET /api/equipe/apercu, relu à chaque ouverture de la vue.
 * - Appels, devis, factures et objectifs : les fiches et les réglages du CRM.
 * Un chiffre sans donnée s'écrit « — », jamais zéro.
 * Styles : styles/aujourdhui.css (« Vue CEO »).
 */
(function () {
  'use strict';
  if (window.bsCeo || !window.BS_SERVER || typeof window.BS_SERVER !== 'object') return;
  var N = null, C = null, K = null, el = null, T = null, texte = null, Carte = null, Lien = null, Chiffre = null;
  var J = 864e5, CLOSER = 'https://blackstart-sales.onrender.com', FERMES = ['client_signe', 'perdu', 'resilie'];
  var FAMILLES = [['prospection', 'Prospection', 'var(--g-1)'], ['decouverte', 'Découverte', 'var(--g-5)'], ['objections', 'Objections', 'var(--g-2)'],
    ['closing', 'Closing', 'var(--g-3)'], ['relance', 'Relance', 'var(--g-4)'], ['autre', 'Autres', 'var(--g-reste)']];
  var recu = { equipe: null, ia: null }; // gardé d'une visite à l'autre : la vue s'ouvre remplie, puis se met à jour

  /* ---------------- Outils ---------------- */
  function ic(nom, taille, classe) { return C.icone(nom, taille, classe); }
  function deux(n) { return (n < 10 ? '0' : '') + n; }
  function cle(d) { return d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate()); }
  function dateDe(c) { var p = String(c).split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
  function ms(iso) { var t = Date.parse(iso); return isNaN(t) ? 0 : t; }
  function moyenne(l) { return l.length ? N.somme(l, function (x) { return x; }) / l.length : null; }
  function utilisateur() { return window.BS_SERVER.user || {}; }
  function api(url) {
    return fetch(url, { credentials: 'same-origin', headers: { 'X-Requested-With': 'blackstart' } }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (b) { if (!r.ok) throw new Error(b.error || 'Erreur ' + r.status); return b; });
    });
  }
  function simulations(e, du, au, uid) { return e.simulations.filter(function (s) { var t = ms(s.at); return t >= du && t < au && (!uid || s.userId === uid); }); }
  function note(l) { return moyenne(l.map(function (s) { return s.note; })); }
  function minutes(s) { s = Math.round(s); return Math.floor(s / 60) + ':' + deux(s % 60); }
  function pourcent(v) { return Math.round(v) + ' %'; }
  function Ecart(p) { // différence entre deux périodes, en points ou dans l'unité de la mesure
    if (p.n == null || p.avant == null) return null;
    var d = Math.round(p.n) - Math.round(p.avant);
    return d ? el('span', { class: 'delta ' + (d > 0 ? 'delta-good' : 'delta-bad') }, ic(d > 0 ? 'arrow-up-right' : 'arrow-down-right', 13), (d > 0 ? '+' : '−') + N.nombre(Math.abs(d)) + (p.unite ? ' ' + p.unite : '')) : null;
  }
  function Portrait(p) {
    var m = p.membre;
    return m.photo ? el('img', { class: 'ceo-photo', src: m.photo, alt: '', style: { width: p.size + 'px', height: p.size + 'px' } }) : el(N.Avatar, { name: m.name, size: p.size });
  }
  function metier(m) { return m.poste || (m.role === 'admin' ? 'Direction' : 'Équipe'); }

  /* ---------------- Chiffres de l'équipe ---------------- */
  function actifs(e, du, au) {
    var a = {}, connus = {};
    function voir(id, t) { if (t >= du && t < au) a[id] = 1; }
    e.membres.forEach(function (m) { connus[m.id] = 1; voir(m.id, ms(m.connexion)); });
    e.messages.forEach(function (x) { voir(x.userId, ms(x.jour + 'T12:00:00')); });
    e.simulations.forEach(function (x) { voir(x.userId, ms(x.at)); });
    e.formation.forEach(function (x) { voir(x.userId, ms(x.vuLe)); });
    return Object.keys(a).filter(function (id) { return connus[id]; }).length;
  }
  function Chiffres(p) {
    var e = p.equipe, now = Date.now(), jours = [];
    if (!e) return el('div', { class: 'auj-chiffres' }, [0, 1, 2, 3].map(function (i) { return el('div', { key: i, class: 'kpi chiffre ceo-attente' }, el('i', { class: 'sk' }), el('i', { class: 'sk' }), el('i', { class: 'sk' })); }));
    var sept = simulations(e, now - 7 * J, now + J), avant = simulations(e, now - 14 * J, now - 7 * J), trente = simulations(e, now - 30 * J, now + J), passe = simulations(e, now - 60 * J, now - 30 * J);
    function reussite(l) { return l.length ? l.filter(function (s) { return s.note >= 70; }).length / l.length * 100 : null; }
    for (var i = 6; i >= 0; i--) jours.push(simulations(e, now - (i + 1) * J, now - i * J).length);
    var taux = reussite(trente), n = actifs(e, now - 30 * J, now + J), ia = e.ia || {}, part = ia.moisPrecedent ? Math.round(ia.mois / ia.moisPrecedent * 100) : null;
    return el('div', { class: 'auj-chiffres' },
      el(Chiffre, { label: 'Équipe active', bulle: 'Membres connectés ou actifs ces 30 derniers jours (messages, simulations, formation)', value: N.nombre(n), evolution: el(Ecart, { n: n, avant: actifs(e, now - 60 * J, now - 30 * J) || null }), sub: texte('sur {0}, en 30 jours', N.pluriel(e.membres.length, K.mot('membre'), K.mot('membres'))) }),
      el(Chiffre, { label: 'Simulations réalisées', bulle: 'Simulations IA notées, toute l’équipe', value: N.nombre(sept.length), evolution: avant.length ? el(Ecart, { n: sept.length, avant: avant.length }) : null, sub: 'en 7 jours', courbe: jours.some(Boolean) ? jours : null }),
      el(Chiffre, { label: 'Taux de réussite', bulle: 'Part des simulations des 30 derniers jours notées 70 sur 100 ou plus', value: taux == null ? '—' : pourcent(taux), evolution: el(Ecart, { n: taux, avant: reussite(passe), unite: 'pts' }), sub: 'notées 70 ou plus' }),
      el(Chiffre, { label: 'Requêtes IA', bulle: 'Simulations, assistants et rédaction depuis le 1er du mois', value: N.nombre(ia.mois || 0), sub: part == null ? 'ce mois' : texte('ce mois, {0} % du mois dernier', part) }));
  }

  /* ---------------- Performance ---------------- */
  // Une mesure se lit sur une période entière (lire) puis jour par jour, avec la même règle.
  var MESURES = [
    { id: 'score', nom: 'Score des simulations', titre: 'Note moyenne des simulations IA, par jour', pts: true, lire: function (x) { return note(x.sims); } },
    { id: 'joints', nom: 'Contacts joints', titre: 'Part des appels où le contact a décroché, par jour', pts: true, lire: function (x) { return x.appels ? x.joints / x.appels * 100 : null; } },
    { id: 'rdv', nom: 'Conversion en rendez-vous', titre: 'Part des contacts joints qui acceptent un rendez-vous, par jour', pts: true, lire: function (x) { return x.joints ? x.rdv / x.joints * 100 : null; } },
    { id: 'duree', nom: 'Durée d’un appel', titre: 'Durée moyenne d’un appel, par jour', lire: function (x) { return x.durees.length ? moyenne(x.durees) : null; } },
    { id: 'clients', nom: 'Clients signés', titre: 'Clients signés, par jour', lire: function (x) { return x.clients; } }
  ];
  function panier() { return { sims: [], appels: 0, joints: 0, rdv: 0, clients: 0, durees: [] }; }
  function parJour(ps, e) {
    var o = {};
    function jour(d) { return o[d] = o[d] || panier(); }
    ps.forEach(function (p) {
      (p.callLog || []).forEach(function (c) {
        if (!c || !c.date) return;
        var x = jour(String(c.date).slice(0, 10)); x.appels++;
        if (c.outcome && c.outcome !== 'injoignable') x.joints++;
        if (c.outcome === 'rdv_pris') x.rdv++;
        if (c.outcome === 'client_signe') x.clients++;
        if (Number(c.duration) > 0) x.durees.push(Number(c.duration));
      });
    });
    if (e) e.simulations.forEach(function (s) { if (ms(s.at)) jour(cle(new Date(ms(s.at)))).sims.push(s); });
    return o;
  }
  function reunir(jours, du, n) {
    var t = panier();
    for (var i = 0; i < n; i++) {
      var x = jours[N.ajouter(du, i)]; if (!x) continue;
      t.appels += x.appels; t.joints += x.joints; t.rdv += x.rdv; t.clients += x.clients; t.sims = t.sims.concat(x.sims); t.durees = t.durees.concat(x.durees);
    }
    return t;
  }
  function Performance(p) {
    var a = N.useState(C.lire('bs-ceo-periode', 30) === 7 ? 7 : 30), b = N.useState('score'), n = a[0], j = N.aujourdhui(), du = N.ajouter(j, 1 - n), l = [];
    var ici = reunir(p.jours, du, n), avant = reunir(p.jours, N.ajouter(du, -n), n), m = MESURES.filter(function (x) { return x.id === b[0]; })[0];
    for (var i = 0; i < n; i++) {
      var d = N.ajouter(du, i), date = dateDe(d), v = m.lire(p.jours[d] || panier());
      l.push({ label: n === 7 ? date.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '') : date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }), tipLabel: date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }), value: v == null ? null : m.id === 'duree' ? v / 60 : v });
    }
    var vide = m.id === 'clients' ? !ici.clients : l.every(function (x) { return x.value == null; });
    function ecrire(x, v) { return v == null ? '—' : x.pts ? pourcent(v) : x.id === 'duree' ? minutes(v) : N.nombre(v); }
    return el(Carte, { titre: 'Performance de l’équipe', class: 'ceo-perf', sous: n === 7 ? 'Les 7 derniers jours, face aux 7 précédents' : 'Les 30 derniers jours, face aux 30 précédents',
      actions: el(N.Segments, { size: 'sm', value: String(n), onChange: function (x) { a[1](+x); C.garder('bs-ceo-periode', +x); }, options: [{ value: '7', label: '7 jours' }, { value: '30', label: '30 jours' }] }) },
    el('div', { class: 'ceo-mesures', role: 'tablist', 'aria-label': 'Choisir une mesure' }, MESURES.map(function (x) {
      var v = x.lire(ici), w = x.lire(avant);
      return el('button', { key: x.id, type: 'button', role: 'tab', 'aria-selected': String(x === m), class: x === m ? 'active' : '', onClick: function () { b[1](x.id); } },
        el('span', {}, x.nom), el('b', {}, ecrire(x, v)), x.id === 'duree' ? (v != null && w ? el(K.Evolution, { valeur: v, avant: w }) : null) : el(Ecart, { n: v, avant: x.id === 'clients' && !w ? null : w, unite: x.pts ? 'pts' : '' }));
    })),
    el('p', { class: 'ceo-lecture' }, m.titre),
    vide ? el(N.Vide, { compact: true, icon: 'activity', title: 'Rien à mesurer sur la période', text: m.id === 'score' ? 'La courbe démarre avec les premières simulations notées.' : 'La courbe démarre avec les premiers appels.' })
      : m.id === 'clients' ? el(N.Barres, { key: m.id + n, data: l.map(function (x) { return { label: x.label, tipLabel: x.tipLabel, clients: x.value }; }), series: [{ key: 'clients', label: 'Clients signés', color: 'var(--accent)' }], height: 208, tendance: false })
        : el(N.Courbe, { key: m.id + n, data: l, height: 208, label: m.nom, max: m.pts ? 100 : undefined, format: m.pts ? pourcent : function (v) { return minutes(v * 60); } }));
  }

  /* ---------------- Points clés et question ---------------- */
  function demander(q) { // la réponse s'écrit dans la page des assistants, chez l'assistant CEO
    var A = window.bsAssistants;
    if (!q || !A) return;
    try { localStorage.setItem('bs-assistants-choisi', 'ceo'); } catch (e) { /* facultatif */ }
    A.etat().choisi = 'ceo'; A.envoyer('ceo', q); N.aller('assistants');
  }
  function pointsCles(e, ps) {
    var l = [], now = Date.now(), j = N.aujourdhui(), sept = simulations(e, now - 7 * J, now + J).length, avant = simulations(e, now - 14 * J, now - 7 * J).length;
    var faibles = e.membres.map(function (m) { return { m: m, v: note(simulations(e, now - 30 * J, now + J, m.id)) }; }).filter(function (x) { return x.v != null && x.v < 60; }).sort(function (a, b) { return a.v - b.v; });
    var retard = ps.filter(function (p) { return p.prochaineRelance && p.prochaineRelance < j && FERMES.indexOf(p.statut) < 0; }).sort(function (a, b) { return a.prochaineRelance.localeCompare(b.prochaineRelance); });
    var debutants = e.membres.filter(function (m) { return !e.formation.some(function (f) { return f.userId === m.id && f.vuLe; }); });
    if (retard.length) l.push({ ton: 'orange', icone: 'clock', titre: 'Relances en retard', phrase: T(retard.length > 1 ? '{0} prospects attendent un rappel, le plus ancien depuis {1} jours.' : '{0} prospect attend un rappel, depuis {1} jours.', retard.length, Math.round((dateDe(j) - dateDe(retard[0].prochaineRelance)) / J)), action: 'Lancer la session', agir: function () { N.session(retard.map(function (p) { return p.id; })); } });
    if (faibles.length) l.push({ ton: 'rose', icone: 'heart-handshake', titre: 'À accompagner', phrase: T(faibles.length > 1 ? '{0} membres sont sous 60 de moyenne. Le plus bas : {1}, {2} sur 100.' : '{0} membre est sous 60 de moyenne : {1}, {2} sur 100.', faibles.length, faibles[0].m.name, Math.round(faibles[0].v)), action: 'Lui écrire', agir: function () { window.bsMessages.ecrireA(faibles[0].m.id); }, moi: faibles[0].m.id === utilisateur().id });
    l.push(sept ? { ton: 'violet', icone: 'zap', titre: 'Entraînement', phrase: avant ? T(sept > 1 ? '{0} simulations cette semaine, contre {1} la semaine d’avant.' : '{0} simulation cette semaine, contre {1} la semaine d’avant.', sept, avant) : T(sept > 1 ? '{0} simulations cette semaine.' : '{0} simulation cette semaine.', sept), action: 'Ouvrir les simulations', agir: function () { N.aller('entrainement'); } }
      : { ton: 'violet', icone: 'zap', titre: 'Entraînement', phrase: 'Aucune simulation cette semaine. Dix minutes par jour suffisent pour progresser.', action: 'Lancer une simulation IA', agir: function () { N.aller('entrainement'); } });
    if (debutants.length && l.length < 4) l.push({ ton: 'sky', icone: 'graduation-cap', titre: 'Formation', phrase: T(debutants.length > 1 ? '{0} membres n’ont pas encore commencé la formation.' : '{0} membre n’a pas encore commencé la formation.', debutants.length), action: 'Voir la formation', agir: function () { N.aller('formations'); } });
    return l.slice(0, 4);
  }
  var IDEES = ['Quelles décisions prendre cette semaine ?', 'Où est-ce que je perds de l’argent ?'];
  function Points(p) {
    var s = N.useState(''), l = p.equipe ? pointsCles(p.equipe, p.prospects) : null;
    return el('section', { class: 'card tdb-points ceo-points', 'aria-label': 'Points clés de la semaine' },
      el('header', { class: 'card-head' }, el('div', { class: 'card-title-wrap' }, el('span', { class: 'tdb-etincelle' }, ic('sparkles', 19)),
        el('div', {}, el('h2', { class: 'card-title' }, 'Points clés de la semaine'), el('p', { class: 'card-sub' }, 'Ce qui demande une décision de votre part')))),
      l ? el('ul', { class: 'tdb-point-liste' }, l.map(function (x, i) {
        return el('li', { key: i, class: 'tone-' + x.ton }, el('span', { class: 'tp-ic' }, ic(x.icone, 16)), el('div', {}, el('b', {}, x.titre), el('p', {}, x.phrase), x.moi ? null : el(Lien, { onClick: x.agir }, x.action)));
      })) : p.erreur ? el('p', { class: 'ceo-erreur', role: 'alert' }, p.erreur) : el('div', { class: 'ceo-attente' }, el('i', { class: 'sk' }), el('i', { class: 'sk' }), el('i', { class: 'sk' })),
      window.bsAssistants ? el('form', { class: 'ceo-question', onSubmit: function (ev) { ev.preventDefault(); demander(s[0].trim()); } },
        el('div', { class: 'ceo-idees' }, IDEES.map(function (q) { return el('button', { key: q, type: 'button', onClick: function () { demander(K.mot(q)); } }, q); })),
        el('div', { class: 'ceo-champ' }, el('input', { name: 'question', maxlength: 600, autocomplete: 'off', placeholder: 'Demandez à l’assistant CEO…', 'aria-label': 'Question pour l’assistant CEO', value: s[0], onInput: function (ev) { s[1](ev.target.value); } }),
          el('button', { type: 'submit', class: 'btn btn-primary btn-icon-only', 'aria-label': 'Envoyer à l’assistant CEO', disabled: !s[0].trim() }, ic('send', 16)))) : null);
  }

  /* ---------------- Entraînement, argent, objectifs ---------------- */
  function Entrainement(p) {
    var d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0);
    var l = simulations(p.equipe, d.getTime(), Date.now() + J);
    return el(Carte, { titre: 'Entraînement de l’équipe', class: 'ceo-forme', sous: 'Simulations IA de ce mois, par thème' },
      l.length ? el('div', { class: 'ceo-anneau' }, el(K.Anneau, { label: 'Simulations du mois par thème', unite: 'simulations', unite1: 'simulation', parts: FAMILLES.map(function (f) { return { id: f[0], nom: f[1], couleur: f[2], n: l.filter(function (s) { return (s.famille || 'autre') === f[0]; }).length }; }) }))
        : el(N.Vide, { compact: true, icon: 'zap', title: 'Aucune simulation ce mois', text: 'Chaque simulation notée montre où l’équipe est forte et où elle bute.' }, el(N.Bouton, { size: 'sm', variant: 'primary', onClick: function () { N.aller('entrainement'); } }, 'Lancer une simulation IA')));
  }
  function Argent(p) {
    var d = p.donnees, b = N.bilan(d.prospects), dues = d.factures.filter(function (f) { return f.statut === 'a_payer'; }), tard = dues.filter(function (f) { return N.enRetard(f); }), devis = d.devisList.filter(function (q) { return q.statut === 'envoye'; });
    function total(l) { return N.argent(N.somme(l, function (f) { return N.total(f.lignes, f.remise).totalTTC; })); }
    var l = [
      { ton: tard.length ? 'orange' : 'emerald', icone: 'receipt', nom: 'Factures à encaisser', valeur: total(dues), sous: !dues.length ? 'Tout est payé' : tard.length ? texte('{0}, dont {1} en retard', N.pluriel(dues.length, K.mot('facture'), K.mot('factures')), tard.length) : N.pluriel(dues.length, 'facture'), page: 'payments' },
      { ton: 'sky', icone: 'fileText', nom: 'Devis en attente', valeur: total(devis), sous: devis.length ? N.pluriel(devis.length, 'réponse attendue', 'réponses attendues') : 'Aucun devis envoyé', page: 'devis' },
      { ton: 'violet', icone: 'kanban', nom: 'Affaires en cours', valeur: N.argent(N.valeurPipeline(d.prospects)), sous: 'projets + 12 mois d’abonnement', page: 'pipeline' },
      { ton: 'plum', icone: 'repeat', nom: 'Revenu chaque mois', valeur: N.argent(b.mrr), sous: N.pluriel(b.activeCount, 'client actif', 'clients actifs'), page: 'clients' }];
    return el(Carte, { titre: 'Argent à faire rentrer', class: 'ceo-argent', sous: 'Ce qui est dû, proposé et déjà signé' }, el('ul', {}, l.map(function (x) {
      var dedans = [el('span', { key: 'i', class: 'tp-ic' }, ic(x.icone, 16)), el('span', { key: 'n', class: 'td-nom' }, el('b', {}, x.nom), el('small', {}, x.sous)), el('strong', { key: 'v' }, x.valeur)];
      return el('li', { key: x.nom, class: 'tone-' + x.ton }, N.autorise(x.page) ? el('button', { type: 'button', onClick: function () { N.aller(x.page); } }, dedans) : el('div', {}, dedans));
    })));
  }
  function Objectifs(p) {
    var d = p.donnees, s = d.settings || {}, j = N.aujourdhui(), debut = N.ajouter(j, -((dateDe(j).getDay() + 6) % 7)), semaine = reunir(p.jours, debut, 7), mois = N.bilan(d.prospects).caMonth, e = p.equipe;
    var modules = ((window.bsFormation || {}).modules || []).length, vus = {}, formes = 0;
    if (e && modules) { e.formation.forEach(function (f) { if (f.vuLe) vus[f.userId] = (vus[f.userId] || 0) + 1; }); formes = e.membres.filter(function (m) { return (vus[m.id] || 0) >= modules; }).length; }
    var l = [
      { nom: 'Rendez-vous de la semaine', n: semaine.rdv, but: Number(s.targetRdvWeek) || 0 },
      { nom: 'Appels de la semaine', n: semaine.appels, but: Number(s.targetCallsWeek) || 0 },
      { nom: 'Chiffre d’affaires du mois', n: mois, but: Number(s.targetCaMonth) || 0, argent: true }].concat(e && modules ? [{ nom: 'Équipe formée', n: formes, but: e.membres.length }] : []);
    return el(Carte, { titre: 'Objectifs', class: 'ceo-buts', sous: 'Cette semaine et ce mois', actions: N.autorise('settings') ? el(Lien, { onClick: function () { N.aller('settings'); } }, 'Modifier') : null },
      el('ul', {}, l.map(function (x) {
        var part = x.but ? Math.min(100, Math.round(x.n / x.but * 100)) : 0, f = x.argent ? N.argent : N.nombre;
        return el('li', { key: x.nom, class: part >= 100 ? 'fini' : '' }, el('div', {}, el('span', {}, x.nom), el('b', {}, x.but ? f(x.n) + ' / ' + f(x.but) : f(x.n))),
          el(N.Jauge, { value: x.n, max: x.but || 1, tone: part >= 100 ? 'good' : 'accent' }), el('small', {}, !x.but ? 'Aucun objectif' : part >= 100 ? 'Atteint' : part + ' %'));
      })));
  }

  /* ---------------- Équipe et activité ---------------- */
  function Anneau(p) { // portrait entouré de sa note moyenne
    var tour = 2 * Math.PI * 25, long = p.note == null ? 0 : Math.max(.1, tour * p.note / 100 - (p.note < 100 ? 4 : 0));
    return el('span', { class: 'ceo-portrait' }, el('svg', { viewBox: '0 0 56 56', 'aria-hidden': 'true' }, el('circle', { cx: 28, cy: 28, r: 25 }), long ? el('circle', { cx: 28, cy: 28, r: 25, class: p.note >= 70 ? 'bon' : p.note < 60 ? 'bas' : '', 'stroke-dasharray': long.toFixed(1) + ' ' + tour.toFixed(1), transform: 'rotate(-88 28 28)' }) : null), el(Portrait, { membre: p.membre, size: 42 }));
  }
  function Equipe(p) {
    var e = p.equipe, now = Date.now(), v = N.useState('membres'), tout = N.useState(false), moi = utilisateur().id;
    var l = N.useMemo(function () {
      return e.membres.map(function (m) { var s = simulations(e, now - 30 * J, now + J, m.id); return { m: m, n: s.length, sims: s, note: note(s), avant: note(simulations(e, now - 60 * J, now - 30 * J, m.id)) }; })
        .sort(function (a, b) { return (b.note == null ? -1 : b.note) - (a.note == null ? -1 : a.note) || b.n - a.n; });
    }, [e]);
    var groupes = N.useMemo(function () {
      var o = {};
      l.forEach(function (x) { var k = metier(x.m).trim(); (o[k] = o[k] || { nom: k, membres: 0, sims: [], passe: [] }).membres++; o[k].sims = o[k].sims.concat(x.sims); o[k].passe = o[k].passe.concat(simulations(e, now - 60 * J, now - 30 * J, x.m.id)); });
      return Object.keys(o).map(function (k) { var g = o[k]; return { nom: k, membres: g.membres, note: note(g.sims), avant: note(g.passe) }; }).sort(function (a, b) { return (b.note == null ? -1 : b.note) - (a.note == null ? -1 : a.note) || b.membres - a.membres; });
    }, [l]);
    var metiers = groupes.length > 1 && v[0] === 'metiers', vus = tout[0] || l.length < 7 ? l : l.slice(0, 5);
    function valeur(x) { return x.note == null ? el('span', { class: 'ceo-sans' }, 'pas de simulation') : el('span', { class: 'ceo-note' }, el('b', {}, Math.round(x.note)), el(Ecart, { n: x.note, avant: x.avant })); }
    return el(Carte, { titre: 'Votre équipe', class: 'ceo-equipe', sous: 'Note moyenne des simulations sur 30 jours', actions: [
      groupes.length > 1 ? el(N.Segments, { key: 's', size: 'sm', value: v[0], onChange: v[1], options: [{ value: 'membres', label: 'Par membre' }, { value: 'metiers', label: 'Par métier' }] }) : null,
      window.bsMessages && window.bsMessages.organigramme ? el(N.BoutonIcone, { key: 'o', icon: 'users', label: 'Voir l’organigramme', variant: 'secondary', class: 'auj-petit', onClick: function () { window.bsMessages.organigramme(); } }) : null] },
    metiers ? el('ul', { class: 'ceo-metiers' }, groupes.map(function (g) {
      return el('li', { key: g.nom }, el('span', { class: 'td-nom' }, el('b', {}, g.nom), el('small', {}, N.pluriel(g.membres, 'membre'))), el('i', { class: 'rap-voie' }, el('i', { style: { width: (g.note || 0) + '%' } })), valeur(g));
    })) : el('ul', { class: 'ceo-membres' }, vus.map(function (x) {
      return el('li', { key: x.m.id }, el(Anneau, { membre: x.m, note: x.note }), el('span', { class: 'td-nom' }, el('b', { translate: 'no' }, x.m.name), el('small', {}, metier(x.m))), valeur(x),
        x.m.id === moi || !window.bsMessages ? el('span', { class: 'puce' }, 'Vous') : el(N.BoutonIcone, { icon: 'message-circle', label: texte('Écrire à {0}', x.m.name), variant: 'secondary', class: 'auj-petit', onClick: function () { window.bsMessages.ecrireA(x.m.id); } }));
    })),
    !metiers && l.length > vus.length ? el('button', { type: 'button', class: 'auj-plus', onClick: function () { tout[1](true); } }, el('span', {}, T('Voir les {0} autres', l.length - vus.length)), ic('chevronDown', 14)) : null,
    e.membres.length < 2 && N.autorise('settings') ? el('div', { class: 'auj-libre' }, ic('userPlus', 18), el('p', {}, 'Vous êtes seul aux commandes pour l’instant.'), el(Lien, { onClick: function () { N.aller('settings'); } }, 'Inviter un membre')) : null);
  }
  function ilya(t) {
    var s = (Date.now() - t) / 1000, j = Math.floor(s / 86400);
    return s < 60 ? 'À l’instant' : s < 3600 ? 'Il y a ' + Math.floor(s / 60) + ' min' : s < 86400 ? 'Il y a ' + Math.floor(s / 3600) + ' h' : j < 31 ? 'Il y a ' + j + ' j' : new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  }
  function Activite(p) {
    var l = N.useMemo(function () {
      var e = p.equipe, o = {}, titres = {}, r = [];
      e.membres.forEach(function (m) { o[m.id] = m; r.push({ t: ms(m.creeLe), m: m, quoi: 'a rejoint l’équipe', sous: m.poste }); });
      ((window.bsFormation || {}).modules || []).forEach(function (m) { if (m && m.f) titres[m.f] = m.t; });
      e.simulations.slice(0, 12).forEach(function (s) { r.push({ t: ms(s.at), m: o[s.userId], quoi: 'a terminé une simulation', sous: s.titre, note: s.note + ' / 100', bon: s.note >= 70 }); });
      e.formation.forEach(function (f) { if (f.vuLe) r.push({ t: ms(f.vuLe), m: o[f.userId], quoi: 'a suivi un module de formation', sous: titres[f.module], note: f.quiz == null ? '' : f.quiz + ' / 10', bon: f.quiz >= 7 }); });
      return r.filter(function (x) { return x.m && x.t && x.t <= Date.now() + 6e4; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 6);
    }, [p.equipe]);
    return el(Carte, { titre: 'Activité de l’équipe', class: 'ceo-activite' }, l.length ? el('ul', {}, l.map(function (x, i) {
      return el('li', { key: i }, el(Portrait, { membre: x.m, size: 34 }), el('div', {}, el('p', {}, el('b', { translate: 'no' }, x.m.name), ' ', el('span', {}, x.quoi)), el('small', {}, x.sous ? el('span', {}, x.sous) : null, el('time', {}, ilya(x.t)))), x.note ? el(N.Badge, { tone: x.bon ? 'emerald' : 'slate' }, el('span', { translate: 'no' }, x.note)) : null);
    })) : el('p', { class: 'tdb-note' }, 'Les simulations, les formations et les arrivées de l’équipe apparaîtront ici.'));
  }

  /* ---------------- Vue ---------------- */
  function Vue() {
    var d = N.useStore(N.donnees), s = N.useState({ equipe: recu.equipe, erreur: '' }), e = s[0].equipe;
    N.useEffect(function () {
      var la = true;
      api('/api/equipe/apercu').then(function (r) { recu.equipe = r; if (la) s[1]({ equipe: r, erreur: '' }); }, function (x) { if (la) s[1]({ equipe: recu.equipe, erreur: x.message }); });
      return function () { la = false; };
    }, []);
    var ps = N.useMemo(function () { return d.prospects.filter(function (p) { return p && !p.supprime; }); }, [d.prospects]), jours = N.useMemo(function () { return parJour(ps, e); }, [ps, e]);
    var attente = el('div', { class: 'card ceo-attente' }, el('i', { class: 'sk' }), el('i', { class: 'sk' }), el('i', { class: 'sk' }));
    return el('div', { class: 'ceo' },
      el(Chiffres, { equipe: e }),
      el('div', { class: 'rap-deux' }, el(Performance, { jours: jours }), el(Points, { equipe: e, prospects: ps, erreur: s[0].erreur })),
      el('div', { class: 'rap-trois' }, el(Argent, { donnees: d }), el(Objectifs, { donnees: d, jours: jours, equipe: e }), e ? el(Entrainement, { equipe: e }) : attente),
      e ? el('div', { class: 'rap-deux' }, el(Equipe, { equipe: e }), el(Activite, { equipe: e })) : null,
      el('a', { class: 'ceo-closer', href: CLOSER, target: '_blank', rel: 'noopener' }, el('span', { class: 'ceo-closer-ic' }, ic('headset', 20)), el('span', {}, el('b', {}, 'Entraînez l’équipe à la voix avec AI Closer Pro'), el('small', {}, 'Appels avec des prospects IA, analyse de chaque appel et coaching.')), el('span', { class: 'ceo-closer-va' }, el('span', {}, 'Découvrir'), ic('arrowRight', 15))));
  }

  window.bsCeo = {
    brancher: function (noyau) { N = noyau; C = window.bsCoquille; K = window.bsKit; el = C.el; T = K.phrase; texte = K.texte; Carte = K.Carte; Lien = K.Lien; Chiffre = K.Chiffre; },
    Vue: Vue
  };
})();
