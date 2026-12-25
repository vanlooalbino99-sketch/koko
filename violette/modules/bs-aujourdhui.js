/* Blackstart CRM : page « Aujourd'hui ».
 *
 * Le cœur affiche window.bsAujourdhui.Page sur la page « today » dès qu'il y a des prospects (sinon son accueil avec
 * « Charger la démo ») et lui prête ses outils par brancher(). Tout vient des fiches, des tâches et des réglages du CRM.
 * - « À faire maintenant » : le prochain appel de la file, avec ce qu'il faut savoir avant de composer le numéro.
 * - Les deux anneaux : appels et rendez-vous du jour face aux objectifs (la semaine entière quand on est en week-end).
 * - Les chiffres du jour sont comparés à hier à la même heure : à 9 h, face à une journée entière, tout serait en baisse.
 * - L'agenda montre ce qui est en retard et les sept prochains jours.
 * - « Vue CEO » (administrateurs) : l'équipe, dans modules/bs-ceo.js.
 * Styles : styles/aujourdhui.css.
 */
(function () {
  'use strict';
  if (window.bsAujourdhui) return;
  var N = null, C = null, K = null, el = null, T = null, texte = null, Carte = null, Lien = null, Chiffre = null;
  var PAR_PAGE = 10, FERMES = ['client_signe', 'perdu', 'resilie'];

  /* ---------------- Outils ---------------- */
  function ic(nom, taille, classe) { return C.icone(nom, taille, classe); }
  function deux(n) { return (n < 10 ? '0' : '') + n; }
  function cle(d) { return d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate()); }
  function heureDe(d) { return deux(d.getHours()) + ':' + deux(d.getMinutes()); }
  function dateDe(c) { var p = String(c).split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
  function ecart(a, b) { return Math.round((dateDe(b) - dateDe(a)) / 864e5); }
  function dite(c, o) { return dateDe(c).toLocaleDateString('fr-FR', o || { day: 'numeric', month: 'short' }); }
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function nomDe(p) { return p.entreprise || p.contact || 'Prospect'; }
  function propre(l) { return String(l).replace(/[^\p{L}\p{N}\s/’'().-]/gu, '').trim(); }
  function actif(p) { return FERMES.indexOf(p.statut) < 0 && !p.nePlusContacter; }
  function fiche(id) { return function () { N.ouvrir('prospect', { id: id }); }; }
  function appeler(id) { return function (ev) { ev.stopPropagation(); N.ouvrir('call', { id: id, mode: 'live' }); }; }

  // Moment d'une ligne d'historique (appel ou événement), en millisecondes.
  function quand(date, heure, ts) {
    if (ts) { var x = Date.parse(ts); if (!isNaN(x)) return x; }
    if (!date) return 0;
    var y = Date.parse(String(date).slice(0, 10) + 'T' + (/^\d{1,2}:\d{2}/.test(heure || '') ? (heure.length === 4 ? '0' + heure : heure.slice(0, 5)) : '12:00') + ':00');
    return isNaN(y) ? 0 : y;
  }
  function derniere(p) {
    var t = 0;
    (p.callLog || []).forEach(function (c) { t = Math.max(t, quand(c.date, c.time)); });
    (p.events || []).forEach(function (e) { t = Math.max(t, quand(e.date, e.time, e.ts || e.at)); });
    return t || quand(p.updatedAt) || quand(p.createdAt);
  }
  function ilya(t) {
    if (!t) return '—';
    var s = (Date.now() - t) / 1000;
    if (s < -60) return cle(new Date(t)) === cle(new Date()) ? 'Aujourd’hui' : dite(cle(new Date(t)));
    if (s < 60) return 'À l’instant';
    if (s < 3600) return 'Il y a ' + Math.floor(s / 60) + ' min';
    if (s < 86400) return 'Il y a ' + Math.floor(s / 3600) + ' h';
    var j = Math.floor(s / 86400);
    return j < 31 ? 'Il y a ' + j + ' j' : dite(cle(new Date(t)));
  }

  // Score IA : estimation automatique de la chance de signer (étape, chaleur, coordonnées, activité récente).
  var BASE = { a_appeler: 46, injoignable: 32, rdv_pris: 70, audit_realise: 78, proposition_envoyee: 86, client_signe: 96, resilie: 14, perdu: 8 };
  function score(p) {
    var s = BASE[p.statut] != null ? BASE[p.statut] : 40, d = derniere(p), age = d ? (Date.now() - d) / 864e5 : 999;
    s += p.priorite === 'haute' ? 8 : p.priorite === 'basse' ? -8 : 0;
    s += (p.email ? 3 : 0) + (p.telephone ? 3 : 0) + (p.contact ? 2 : 0);
    s += Math.min(6, 2 * (p.callLog || []).filter(function (c) { return c.outcome && c.outcome !== 'injoignable'; }).length);
    s += age <= 7 ? 4 : age > 60 ? -6 : 0;
    if (p.nePlusContacter) s = Math.min(s, 5);
    return Math.max(3, Math.min(99, Math.round(s)));
  }
  function Score(p) { return el('span', { class: 'auj-score ' + (p.n >= 75 ? 'haut' : p.n >= 50 ? 'moyen' : 'bas'), title: 'Estimation automatique : étape, chaleur, coordonnées et activité récente' }, el('i', {}, el('i', { style: { width: p.n + '%' } })), el('b', {}, p.n + ' %')); }

  /* ---------------- Calculs ---------------- */
  function vide() { return { nouveaux: 0, appels: 0, emails: 0, joints: 0, rdv: 0, duree: 0 }; }
  // Une seule lecture des fiches : les chiffres de chaque jour. « jusqua » (HH:MM) arrête la journée à cette heure-là.
  function parJour(ps, jusqua) {
    var o = {};
    function jour(d) { d = String(d).slice(0, 10); return o[d] = o[d] || vide(); }
    function tard(h) { return jusqua && h && h > jusqua; }
    ps.forEach(function (p) {
      if (p.createdAt) jour(p.createdAt).nouveaux++;
      (p.callLog || []).forEach(function (x) {
        if (!x.date || tard(x.time)) return;
        var c = jour(x.date); c.appels++; c.duree += Number(x.duration) || 0;
        if (x.outcome && x.outcome !== 'injoignable') c.joints++;
        if (x.outcome === 'rdv_pris') c.rdv++;
      });
      (p.events || []).forEach(function (e) { if (e.type === 'email' && e.date && !tard(e.time)) jour(e.date).emails++; });
    });
    return o;
  }
  function somme(jours, du, au) {
    var c = vide();
    for (var d = du; d <= au; d = N.ajouter(d, 1)) if (jours[d]) for (var k in c) c[k] += jours[d][k];
    return c;
  }
  function file(ps) {
    var j = N.aujourdhui();
    return ps.filter(function (p) { return p.prochaineRelance && p.prochaineRelance <= j && actif(p); })
      .sort(function (a, b) { return (a.prochaineRelance + (a.prochaineRelanceHeure || '99')).localeCompare(b.prochaineRelance + (b.prochaineRelanceHeure || '99')); });
  }
  // Objectifs du jour : un cinquième de ceux de la semaine. Le week-end, on regarde la semaine entière.
  function objectifs(jours, reglages) {
    var j = N.aujourdhui(), rang = (dateDe(j).getDay() + 6) % 7, repos = rang > 4, c = repos ? somme(jours, N.ajouter(j, -rang), j) : jours[j] || vide();
    function but(v) { v = Number(v) || 0; return !v ? 0 : repos ? v : Math.max(1, Math.round(v / 5)); }
    return { semaine: repos, appels: c.appels, rdv: c.rdv, butAppels: but(reglages.targetCallsWeek), butRdv: but(reglages.targetRdvWeek), duree: c.duree };
  }

  /* ---------------- À faire maintenant ---------------- */
  function raison(p) {
    var j = N.aujourdhui(), n = ecart(p.prochaineRelance, j), h = p.prochaineRelanceHeure;
    if (n > 0) return { retard: true, mots: n > 1 ? texte('En retard de {0} jours', n) : 'En retard d’un jour' };
    if (!h) return { mots: 'Prévu aujourd’hui' };
    return { retard: h < heureDe(new Date()), mots: texte('Prévu à {0}', h) };
  }
  function Suivant(p) {
    var l = p.file, r = N.useState(0), rang = Math.min(r[0], l.length - 1), x = l[rang], pourquoi = raison(x), noms = {};
    N.RESULTATS.forEach(function (o) { noms[o.id] = propre(o.label); });
    var der = (x.callLog || []).slice().sort(function (a, b) { return (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')); })[0];
    var ev = p.evs.filter(function (e) { return e.k === 'p' && e.id === x.id; })[0], note = String(der && der.note || x.notes || '').trim();
    var valeur = [Number(x.dealValue) ? N.argent(x.dealValue) : '', Number(x.mrrValue) ? N.argent(x.mrrValue) + '/mois' : ''].filter(Boolean).join(' + ');
    function bouger(d) { r[1]((rang + d + l.length) % l.length); }
    return el('div', { class: 'auj-tache' },
      el('div', { class: 'auj-tache-tete' }, el('h2', {}, 'À faire maintenant'), el('span', { class: N.classes('auj-puce', pourquoi.retard && 'tard') }, ic('clock', 13), el('span', {}, pourquoi.mots)),
        l.length > 1 ? el('div', { class: 'auj-tourner' },
          el('button', { type: 'button', 'aria-label': 'Prospect précédent', onClick: function () { bouger(-1); } }, ic('chevronLeft', 15)),
          el('span', { translate: 'no' }, (rang + 1) + ' / ' + l.length),
          el('button', { type: 'button', 'aria-label': 'Prospect suivant', onClick: function () { bouger(1); } }, ic('chevronRight', 15))) : null),
      el('div', { key: x.id, class: 'auj-tache-corps' },
        el('button', { type: 'button', class: 'auj-qui', title: 'Ouvrir la fiche', onClick: fiche(x.id) }, el(N.Avatar, { name: nomDe(x), size: 54 }),
          el('span', {}, el('strong', { translate: 'no' }, nomDe(x)), el('small', {}, [x.entreprise ? x.contact : '', x.secteur, x.ville].filter(Boolean).join(' · ')))),
        el('dl', { class: 'auj-faits' },
          el('div', {}, el('dt', {}, 'Prévu'), el('dd', {}, ev ? ev.quoi : 'Appel')),
          el('div', {}, el('dt', {}, 'Dernier échange'), el('dd', {}, der ? [el('span', { key: 'q' }, noms[der.outcome] || 'Appel'), el('small', { key: 'd' }, ilya(quand(der.date, der.time)))] : 'Jamais appelé')),
          el('div', {}, el('dt', {}, 'Score IA'), el('dd', {}, score(x) + ' %')),
          valeur ? el('div', {}, el('dt', {}, 'Valeur possible'), el('dd', {}, valeur)) : null),
        note ? el('p', { class: 'auj-note', translate: 'no', title: note }, note) : null),
      el('div', { class: 'auj-tache-actions' },
        el('button', { type: 'button', class: 'btn btn-lg auj-clair', disabled: !x.telephone, title: x.telephone ? undefined : 'Pas de numéro sur la fiche', onClick: appeler(x.id) }, ic('phone', 17), el('span', {}, 'Appeler')),
        l.length > 1 ? el('button', { type: 'button', class: 'btn btn-lg auj-verre auj-session', onClick: function () { N.session(l.map(function (q) { return q.id; })); } }, ic('zap', 17), el('span', {}, T('Enchaîner les {0} appels', l.length))) : null,
        el('button', { type: 'button', class: 'btn btn-lg auj-verre', onClick: function () { N.ouvrir('reschedule', { id: x.id }); } }, ic('calendarClock', 17), el('span', {}, 'Reporter')),
        x.email ? el('button', { type: 'button', class: 'btn btn-lg btn-icon-only auj-verre', 'aria-label': 'Envoyer un e-mail', title: 'Envoyer un e-mail', onClick: function () { N.ouvrir('email', { id: x.id }); } }, ic('mail', 17)) : null));
  }
  // File vide : la prochaine échéance, et les meilleurs prospects que personne n'a encore prévu d'appeler.
  function RienEnAttente(p) {
    var j = N.aujourdhui(), oublies = p.prospects.filter(function (x) { return (x.statut === 'a_appeler' || x.statut === 'injoignable') && x.telephone && !x.prochaineRelance && !x.nePlusContacter; })
      .map(function (x) { return { id: x.id, s: score(x) }; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 10);
    var suite = p.evs.filter(function (e) { return e.k === 'p' && e.d > j; })[0];
    return el('div', { class: 'auj-tache auj-rien' },
      el('div', { class: 'auj-tache-tete' }, el('h2', {}, 'À faire maintenant'), el('span', { class: 'auj-puce bon' }, ic('check', 13), el('span', {}, 'Tout est à jour'))),
      el('strong', {}, oublies.length ? T(oublies.length > 1 ? '{0} prospects attendent un premier rappel' : '{0} prospect attend un premier rappel', oublies.length) : 'Aucun appel en attente'),
      el('p', {}, suite ? T('Prochaine échéance : {0}, {1}.', suite.qui, N.relatif(suite.d).toLowerCase() + (suite.min != null ? ' ' + deux(Math.floor(suite.min / 60)) + ':' + deux(suite.min % 60) : '')) : 'Ajoutez des prospects ou planifiez vos prochains rappels.'),
      el('div', { class: 'auj-tache-actions' },
        oublies.length ? el('button', { type: 'button', class: 'btn btn-lg auj-clair auj-session', onClick: function () { N.session(oublies.map(function (x) { return x.id; })); } }, ic('phone', 17), el('span', {}, 'Les appeler')) : null,
        el('button', { type: 'button', class: N.classes('btn btn-lg', oublies.length ? 'auj-verre' : 'auj-clair'), onClick: function () { N.ouvrir('schedule', {}); } }, ic('calendarClock', 17), el('span', {}, 'Planifier')),
        N.autorise('prospects') ? el('button', { type: 'button', class: 'btn btn-lg auj-verre', onClick: function () { N.aller('prospects'); } }, el('span', {}, 'Voir les prospects')) : null));
  }

  // Deux anneaux concentriques : appels dehors, rendez-vous dedans.
  function Anneaux(p) {
    return el('svg', { class: 'auj-anneaux', viewBox: '0 0 160 160', 'aria-hidden': 'true' },
      el('defs', {}, p.l.map(function (x, i) { return el('linearGradient', { key: i, id: 'auj-a' + i, x1: 0, y1: 0, x2: 1, y2: 1 }, el('stop', { offset: 0, 'stop-color': x.c[0] }), el('stop', { offset: 1, 'stop-color': x.c[1] })); })),
      p.l.map(function (x, i) {
        var r = 70 - i * 20, tour = 2 * Math.PI * r, part = x.but ? Math.min(1, x.n / x.but) : 0, long = part < 1 ? Math.max(.1, tour * part - 7) : tour;
        return el('g', { key: i }, el('circle', { cx: 80, cy: 80, r: r, class: 'auj-voie' }),
          part ? el('circle', { cx: 80, cy: 80, r: r, class: 'auj-arc', stroke: 'url(#auj-a' + i + ')', 'stroke-dasharray': long.toFixed(1) + ' ' + (tour + 1).toFixed(1), style: { '--l': long.toFixed(1), '--h': x.c[0] }, transform: 'rotate(-' + (part < 1 ? 84 - i * 3 : 90) + ' 80 80)' }) : null);
      }),
      el('text', { x: 80, y: 80, class: 'auj-a-valeur' }, N.nombre(p.l[0].n)), el('text', { x: 80, y: 96, class: 'auj-a-nom' }, p.l[0].n > 1 ? 'appels' : 'appel'));
  }
  function Objectif(p) {
    var o = p.objectifs, reste = o.butAppels - o.appels, l = [
      { nom: 'Appels', n: o.appels, but: o.butAppels, c: ['#A48BFF', '#6D5BFF'] },
      { nom: 'Rendez-vous', n: o.rdv, but: o.butRdv, c: ['#5BD6FF', '#2F8CFF'] }];
    var modele = o.semaine ? (reste > 1 ? 'Encore {0} appels pour votre objectif de la semaine.' : 'Encore {0} appel pour votre objectif de la semaine.') : reste > 1 ? 'Encore {0} appels pour votre objectif du jour.' : 'Encore {0} appel pour votre objectif du jour.';
    return el('div', { class: 'auj-objectif' }, el(Anneaux, { l: l }),
      el('div', { class: 'auj-o-texte' }, el('h2', {}, o.semaine ? 'Objectif de la semaine' : 'Objectif du jour'),
        el('ul', {}, l.map(function (x) { return el('li', { key: x.nom, style: { '--c': x.c[0] } }, el('span', {}, x.nom), el('b', {}, x.n, x.but ? el('small', {}, ' / ' + N.nombre(x.but)) : null)); })),
        el('p', {}, !o.butAppels ? 'Fixez vos objectifs dans les réglages.' : reste > 0 ? T(modele, reste) : [ic('check', 15), el('span', {}, 'Objectif d’appels atteint, bravo !')]),
        p.serie > 1 ? el('p', { class: 'auj-serie', title: 'Jours ouvrés d’affilée avec au moins un appel' }, ic('flame', 15), T('{0} jours d’affilée', p.serie)) : null));
  }

  /* ---------------- Chiffres du jour ---------------- */
  function Ecart(p) {
    var d = p.n - p.avant;
    if (!d) return null;
    return el('span', { class: 'delta ' + (d > 0 ? 'delta-good' : 'delta-bad') }, ic(d > 0 ? 'arrow-up-right' : 'arrow-down-right', 13), (d > 0 ? '+' : '−') + N.nombre(Math.abs(d)));
  }
  function Chiffres(p) {
    var j = N.aujourdhui(), hier = N.ajouter(j, -1), h = p.hier[hier] || vide(), c = p.jours[j] || vide(), sept = [];
    for (var i = 6; i >= 0; i--) sept.push(p.jours[N.ajouter(j, -i)] || vide());
    function une(nom, bulle, lire, entiere) {
      var n = lire(c), avant = lire(entiere ? p.jours[hier] || vide() : h);
      return el(Chiffre, { key: nom, label: nom, value: N.nombre(n), bulle: entiere ? bulle : K.mot(bulle) + '. ' + K.mot('Comparés à hier, à la même heure') + '.', evolution: el(Ecart, { n: n, avant: avant }), sub: n === avant ? 'comme hier' : 'vs. hier', courbe: sept.map(lire) });
    }
    return el('div', { class: 'auj-chiffres' },
      une('Nouveaux prospects', 'Prospects ajoutés aujourd’hui', function (x) { return x.nouveaux; }, true),
      une('Messages envoyés', 'Appels passés et e-mails envoyés aujourd’hui', function (x) { return x.appels + x.emails; }),
      une('Réponses reçues', 'Appels où le contact a décroché aujourd’hui', function (x) { return x.joints; }),
      une('Rendez-vous planifiés', 'Rendez-vous obtenus aujourd’hui', function (x) { return x.rdv; }));
  }

  /* ---------------- Agenda ---------------- */
  var TONS = { purple: 'violet', green: 'emerald', pink: 'pink', sky: 'sky', blue: 'blue', orange: 'orange', amber: 'amber' };
  function LigneAgenda(p) {
    var e = p.e, tache = e.k === 't', x = tache ? null : p.prospect, date = p.date;
    function ouvrir() { if (tache) N.ouvrir('taskForm', { id: e.id }); else N.ouvrir('prospect', { id: e.id }); }
    return el('li', { class: N.classes('auj-ev', 'tone-' + (TONS[e.ton] || 'slate'), p.passe && 'passe') },
      el('time', {}, date ? dite(e.d) : e.min == null ? 'Journée' : deux(Math.floor(e.min / 60)) + ':' + deux(e.min % 60)),
      el('button', { type: 'button', class: 'auj-ev-corps', onClick: ouvrir },
        el('span', { class: 'auj-ev-t' }, el('b', { translate: tache ? undefined : 'no' }, tache ? e.titre : e.qui), el('small', {}, tache ? (e.sous && e.sous !== 'Tâche' ? e.sous : 'Tâche') : [e.quoi, x && x.entreprise ? x.contact : '', x && x.ville].filter(Boolean).join(' · ')))),
      tache ? el(N.BoutonIcone, { icon: 'check', label: 'Terminer la tâche', variant: 'secondary', size: 16, onClick: function () { N.tacheFaite(e.id); N.avis('Tâche terminée', { action: function () { N.tacheFaite(e.id); }, actionLabel: 'Annuler' }); } })
        : el(N.BoutonIcone, { icon: 'phone', label: 'Appeler', variant: 'secondary', size: 16, disabled: !x || !x.telephone, onClick: appeler(e.id) }));
  }
  function Agenda(p) {
    var j = p.jour, s = N.useState(j), t = N.useState(false), tout = t[0], evs = p.evs, parId = {}, jours = [];
    var retard = evs.filter(function (e) { return e.d < j; }), vu = s[0] === 'retard' ? (retard.length ? 'retard' : j) : s[0] < j ? j : s[0];
    p.prospects.forEach(function (x) { parId[x.id] = x; });
    for (var i = 0; i < 7; i++) jours.push(N.ajouter(j, i));
    var liste = vu === 'retard' ? retard : evs.filter(function (e) { return e.d === vu; }), minute = new Date().getHours() * 60 + new Date().getMinutes();
    var vus = tout ? liste : liste.slice(0, 5), reste = liste.length - vus.length, ici = -1;
    if (vu === j) vus.forEach(function (e, k) { if (ici < 0 && e.min != null && e.min > minute) ici = k; });
    function choisir(d) { return function () { s[1](d); t[1](false); }; }
    function onglet(d, haut, bas, n) { return el('button', { key: d, type: 'button', role: 'tab', 'aria-selected': String(vu === d), class: N.classes('auj-jour', vu === d && 'active', d === 'retard' && 'tard'), onClick: choisir(d) }, el('small', {}, haut), el('b', {}, bas), n ? el('span', { class: 'auj-jour-n' }, n) : el('span', { class: 'auj-jour-rien', 'aria-hidden': 'true' })); }
    return el(Carte, { titre: 'Votre agenda', class: 'auj-agenda', sous: vu === 'retard' ? 'Ce qui aurait déjà dû être fait' : N.dateLongue(vu), actions: [
      el(N.Bouton, { key: 'p', size: 'sm', variant: 'secondary', icon: 'plus', onClick: function () { N.ouvrir('schedule', { date: vu === 'retard' ? j : vu }); } }, 'Planifier'),
      N.autorise('agenda') ? el(N.BoutonIcone, { key: 'c', icon: 'calendar', label: 'Ouvrir le calendrier', variant: 'secondary', class: 'auj-petit', onClick: function () { N.aller('agenda'); } }) : null] },
    el('div', { class: 'auj-semaine', role: 'tablist', 'aria-label': 'Choisir un jour' },
      retard.length ? onglet('retard', 'En retard', ic('alert', 17), retard.length) : null,
      jours.map(function (d) { return onglet(d, d === j ? 'Auj.' : dite(d, { weekday: 'short' }).replace('.', ''), String(dateDe(d).getDate()), evs.filter(function (e) { return e.d === d; }).length); })),
    liste.length ? el('ul', { class: 'auj-evs' }, vus.map(function (e, k) {
      var ligne = el(LigneAgenda, { key: e.k + e.id, e: e, prospect: parId[e.id], date: vu === 'retard', passe: vu === j && e.min != null && e.min + e.dur < minute });
      return k === ici && k > 0 ? [el('li', { key: 'ici', class: 'auj-ici', 'aria-hidden': 'true' }, el('time', {}, heureDe(new Date()))), ligne] : ligne;
    })) : el('div', { class: 'auj-libre' }, ic('calendar', 18), el('p', {}, vu === j ? 'Rien de prévu aujourd’hui.' : 'Rien de prévu ce jour-là.'), el('button', { type: 'button', class: 'lien', onClick: function () { N.ouvrir('schedule', { date: vu }); } }, el('span', {}, 'Planifier un appel'), ic('arrowRight', 14))),
    reste > 0 ? el('button', { type: 'button', class: 'auj-plus', onClick: function () { t[1](true); } }, el('span', {}, T(reste > 1 ? 'Voir les {0} autres' : 'Voir l’autre', reste)), ic('chevronDown', 14)) : null);
  }

  /* ---------------- Mes prospects ---------------- */
  var ONGLETS = [
    { id: 'tous', nom: 'Tous', f: function () { return true; } },
    { id: 'contacter', nom: 'À contacter', f: function (p) { return p.statut === 'a_appeler' || p.statut === 'injoignable'; } },
    { id: 'cours', nom: 'En cours', f: function (p) { return p.statut === 'rdv_pris' || p.statut === 'audit_realise' || p.statut === 'proposition_envoyee'; } },
    { id: 'clients', nom: 'Clients', f: function (p) { return p.statut === 'client_signe'; } },
    { id: 'perdus', nom: 'Non intéressés', f: function (p) { return p.statut === 'perdu' || p.statut === 'resilie'; } }
  ];
  var CHALEURS = [['', 'Toutes'], ['haute', 'Chaud'], ['moyenne', 'Tiède'], ['basse', 'Froid']], TRIS = [['action', 'Dernière action'], ['score', 'Score IA'], ['nom', 'Nom']];
  // Gardé d'une visite à l'autre : ouvrir une page puis revenir ne perd ni l'onglet, ni la recherche.
  var memoire = { onglet: 'tous', q: '', secteur: '', prio: '', tri: 'action', page: 0, filtres: false, choisis: {} };
  function Choix(p) {
    return el('label', { class: 'auj-choix' }, el('span', {}, p.nom), el('span', { class: 'select-wrap' },
      el('select', { class: 'select', name: p.cle, value: p.valeur, onChange: function (ev) { p.choisir(ev.target.value); } }, p.options.map(function (o) { return el('option', { key: o[0], value: o[0] }, o[1]); })), ic('chevronDown', 15, 'select-caret')));
  }
  function Prospects(p) {
    var s = N.useState(memoire), u = s[0], telephone = C.useFormat() === 'telephone';
    function poser(x) { var n = {}, k; for (k in memoire) n[k] = memoire[k]; for (k in x) n[k] = x[k]; memoire = n; s[1](n); }
    function filtrer(x) { x.page = 0; poser(x); }
    var tous = N.useMemo(function () { return p.prospects.map(function (x) { return { p: x, s: score(x), d: derniere(x) }; }); }, [p.prospects]);
    var secteurs = N.useMemo(function () { var o = {}; p.prospects.forEach(function (x) { if (x.secteur) o[x.secteur] = 1; }); return Object.keys(o).sort(function (a, b) { return a.localeCompare(b, 'fr'); }); }, [p.prospects]);
    var liste = N.useMemo(function () {
      var o = ONGLETS.filter(function (x) { return x.id === u.onglet; })[0], q = norm(u.q).trim();
      return tous.filter(function (l) {
        var x = l.p;
        return o.f(x) && (!u.secteur || x.secteur === u.secteur) && (!u.prio || x.priorite === u.prio) &&
          (!q || norm([x.entreprise, x.contact, x.ville, x.secteur, x.email, x.telephone, (x.tags || []).join(' ')].join(' ')).indexOf(q) >= 0);
      }).sort(u.tri === 'score' ? function (a, b) { return b.s - a.s || b.d - a.d; } : u.tri === 'nom' ? function (a, b) { return nomDe(a.p).localeCompare(nomDe(b.p), 'fr'); } : function (a, b) { return b.d - a.d; });
    }, [tous, u.onglet, u.q, u.secteur, u.prio, u.tri]);
    var pages = Math.max(1, Math.ceil(liste.length / PAR_PAGE)), page = Math.min(u.page, pages - 1), vus = liste.slice(page * PAR_PAGE, page * PAR_PAGE + PAR_PAGE);
    var choisis = tous.filter(function (l) { return u.choisis[l.p.id]; }), coches = vus.filter(function (l) { return u.choisis[l.p.id]; }).length, actifs = (u.secteur ? 1 : 0) + (u.prio ? 1 : 0);
    function cocher(l, oui) { var n = {}, k; for (k in u.choisis) n[k] = 1; l.forEach(function (x) { if (oui) n[x.p.id] = 1; else delete n[x.p.id]; }); poser({ choisis: n }); }
    function appelerChoisis() { // dans l'ordre affiché, puis ceux que les filtres cachent
      var ordre = liste.filter(function (l) { return u.choisis[l.p.id]; }); choisis.forEach(function (l) { if (ordre.indexOf(l) < 0) ordre.push(l); });
      N.session(ordre.map(function (l) { return l.p.id; }));
    }
    function actions(x) {
      return el('div', { class: 'auj-actions' },
        el(N.BoutonIcone, { icon: 'mail', label: x.email ? 'Envoyer un e-mail' : 'Pas d’e-mail sur la fiche', disabled: !x.email, 'data-mail': x.id, onClick: function (ev) { ev.stopPropagation(); N.ouvrir('email', { id: x.id }); } }),
        el(N.BoutonIcone, { icon: 'phone', label: x.telephone ? 'Appeler' : 'Pas de numéro sur la fiche', disabled: !x.telephone, 'data-appel': x.id, onClick: appeler(x.id) }));
    }
    function qui(x, sous) { return el('div', { class: 'auj-ent' }, el(N.Avatar, { name: nomDe(x), size: 34 }), el('span', { class: 'td-nom' }, el('b', { translate: 'no' }, nomDe(x)), el('small', {}, sous))); }
    return el(Carte, { titre: 'Mes prospects', class: 'card-flush auj-prospects', sous: 'Les fiches à faire avancer, avec leur chance de signer', actions: N.autorise('prospects') ? el(Lien, { onClick: function () { N.aller('prospects'); } }, 'Tout voir') : null },
      el('div', { class: 'tabs auj-onglets', role: 'tablist' }, ONGLETS.map(function (o) {
        return el('button', { key: o.id, type: 'button', role: 'tab', 'aria-selected': String(u.onglet === o.id), class: N.classes('tab', u.onglet === o.id && 'active'), onClick: function () { filtrer({ onglet: o.id }); } }, el('span', {}, o.nom), el('span', { class: 'tab-count' }, tous.filter(function (l) { return o.f(l.p); }).length));
      })),
      el('div', { class: 'auj-barre' },
        el('div', { class: 'search' }, ic('search', 16), el('input', { type: 'search', class: 'search-input', name: 'prospect', placeholder: 'Rechercher un prospect…', 'aria-label': 'Rechercher un prospect', value: u.q, onInput: function (ev) { filtrer({ q: ev.target.value }); } })),
        el('button', { type: 'button', class: N.classes('btn btn-secondary', (u.filtres || actifs) && 'actif'), 'aria-expanded': String(u.filtres), onClick: function () { poser({ filtres: !u.filtres }); } }, ic('filter', 16), el('span', {}, 'Filtres'), actifs ? el('span', { class: 'tab-count' }, actifs) : null)),
      u.filtres ? el('div', { class: 'auj-filtres' },
        el(Choix, { nom: 'Secteur', cle: 'secteur', valeur: u.secteur, options: [['', 'Tous']].concat(secteurs.map(function (x) { return [x, x]; })), choisir: function (v) { filtrer({ secteur: v }); } }),
        el(Choix, { nom: 'Chaleur', cle: 'chaleur', valeur: u.prio, options: CHALEURS, choisir: function (v) { filtrer({ prio: v }); } }),
        el(Choix, { nom: 'Trier par', cle: 'tri', valeur: u.tri, options: TRIS, choisir: function (v) { filtrer({ tri: v }); } }),
        actifs ? el(N.Bouton, { size: 'sm', variant: 'ghost', onClick: function () { filtrer({ secteur: '', prio: '' }); } }, 'Effacer les filtres') : null) : null,
      !vus.length ? el(N.Vide, { compact: true, icon: 'search', title: 'Aucun prospect ne correspond', text: 'Essayez un autre onglet, une autre recherche ou retirez les filtres.' })
        : telephone ? el('ul', { class: 'auj-fiches' }, vus.map(function (l) {
          return el('li', { key: l.p.id, 'data-fiche': l.p.id, onClick: fiche(l.p.id) }, qui(l.p, ilya(l.d)), el('div', { class: 'auj-f-etat' }, el(N.Statut, { statut: l.p.statut }), el(Score, { n: l.s })), actions(l.p));
        }))
          : el('div', { class: 'table-wrap' }, el('table', { class: 'table auj-table' },
            el('thead', {}, el('tr', {}, el('th', { class: 'td-check' }, el(N.Case, { checked: coches === vus.length, indeterminate: coches > 0, label: 'Tout sélectionner', onChange: function (oui) { cocher(vus, oui); } })),
              el('th', {}, 'Entreprise'), el('th', {}, 'Statut'), el('th', {}, 'Score IA'), el('th', { class: 'auj-c-date' }, 'Dernière action'), el('th', { class: 'td-actions' }, el('span', { class: 'sr-only' }, 'Actions')))),
            el('tbody', {}, vus.map(function (l) {
              var x = l.p, oui = !!u.choisis[x.id];
              return el('tr', { key: x.id, 'data-fiche': x.id, class: N.classes('clickable', oui && 'selected'), onClick: fiche(x.id) },
                el('td', { class: 'td-check', onClick: function (ev) { ev.stopPropagation(); } }, el(N.Case, { checked: oui, label: texte('Sélectionner {0}', nomDe(x)), onChange: function (o) { cocher([l], o); } })),
                el('td', {}, qui(x, [x.entreprise ? x.contact : '', x.ville || x.secteur].filter(Boolean).join(' · '))),
                el('td', {}, el(N.Statut, { statut: x.statut })), el('td', {}, el(Score, { n: l.s })), el('td', { class: 'auj-c-date' }, ilya(l.d)), el('td', { class: 'td-actions' }, actions(x)));
            })))),
      el('footer', { class: 'auj-pied' },
        choisis.length ? el('div', { class: 'auj-selection' }, T(choisis.length > 1 ? '{0} prospects choisis' : '{0} prospect choisi', choisis.length), el(N.Bouton, { size: 'sm', variant: 'primary', icon: 'phone', onClick: appelerChoisis }, 'Appeler la sélection'), el(N.Bouton, { size: 'sm', variant: 'ghost', onClick: function () { poser({ choisis: {} }); } }, 'Annuler'))
          : el('span', {}, liste.length ? T('{0} sur {1}', (page * PAR_PAGE + 1) + '–' + (page * PAR_PAGE + vus.length), N.nombre(liste.length)) : '0 prospect'),
        pages > 1 ? el('div', { class: 'auj-pages' },
          el(N.BoutonIcone, { icon: 'chevronLeft', label: 'Page précédente', variant: 'secondary', disabled: !page, onClick: function () { poser({ page: page - 1 }); } }),
          el(N.BoutonIcone, { icon: 'chevronRight', label: 'Page suivante', variant: 'secondary', disabled: page >= pages - 1, onClick: function () { poser({ page: page + 1 }); } })) : null));
  }

  /* ---------------- Activité ---------------- */
  function Activite(p) {
    var s = N.useState(C.lire('bs-aujourdhui-periode', 7) === 30 ? 30 : 7), n = s[0], j = N.aujourdhui(), l = [];
    for (var i = n - 1; i >= 0; i--) {
      var d = N.ajouter(j, -i), c = p.jours[d] || vide();
      l.push({ key: d, label: n === 7 ? dite(d, { weekday: 'short' }).replace('.', '') : String(dateDe(d).getDate()), tipLabel: dite(d, { weekday: 'long', day: 'numeric', month: 'long' }), fort: d === j, appels: c.appels, emails: c.emails, joints: c.joints, rdv: c.rdv });
    }
    var cur = somme(p.jours, N.ajouter(j, 1 - n), j), av = somme(p.jours, N.ajouter(j, 1 - 2 * n), N.ajouter(j, -n)), total = cur.appels + cur.emails;
    var taux = N.part(cur.joints, cur.appels), points = av.appels && cur.appels ? Math.round(taux - N.part(av.joints, av.appels)) : 0;
    return el(Carte, { titre: 'Votre activité', class: 'auj-activite', sous: 'Appels et e-mails par jour', actions: el(N.Segments, { size: 'sm', value: n, options: [{ value: 7, label: '7 jours' }, { value: 30, label: '30 jours' }], onChange: function (v) { s[1](v); C.garder('bs-aujourdhui-periode', v); } }) },
      el('div', { class: 'auj-total' }, el('strong', {}, N.nombre(total)), el(K.Evolution, { valeur: total, avant: av.appels + av.emails }), el('span', {}, n === 7 ? 'vs. 7 jours d’avant' : 'vs. 30 jours d’avant')),
      el(N.Barres, { data: l, height: 128, empile: true, tendance: false, totalLabel: 'Au total', series: [{ key: 'appels', label: 'Appels', color: 'var(--accent)' }, { key: 'emails', label: 'E-mails', color: 'var(--g-5)' }],
        detail: function (x) { return [{ color: 'var(--g-4)', value: x.joints, label: 'Réponses' }, { color: 'var(--g-1)', value: x.rdv, label: 'RDV' }].filter(function (y) { return y.value; }); } }),
      el('dl', { class: 'tdb-reperes auj-reperes' },
        el('div', {}, el('dt', {}, 'Nouveaux prospects'), el('dd', {}, N.nombre(cur.nouveaux), el(K.Evolution, { valeur: cur.nouveaux, avant: av.nouveaux }))),
        el('div', { title: 'Part des appels où le contact a décroché' }, el('dt', {}, 'Taux de réponse'), el('dd', {}, cur.appels ? K.part(cur.joints, cur.appels) : '—', points ? el('span', { class: 'delta ' + (points > 0 ? 'delta-good' : 'delta-bad') }, ic(points > 0 ? 'arrow-up-right' : 'arrow-down-right', 13), (points > 0 ? '+' : '−') + Math.abs(points) + ' pts') : null))));
  }

  // Les six derniers événements de toute l'équipe sur les prospects.
  var FAITS = {
    rdv: ['calendarCheck', 'Rendez-vous obtenu', 'violet'], client: ['checkCircle', 'Client signé', 'emerald'], joint: ['phoneCall', 'Réponse reçue', 'blue'], injoignable: ['phone', 'Appel sans réponse', 'orange'],
    appel: ['phone', 'Appel passé', 'blue'], call: ['phone', 'Appel passé', 'blue'], email: ['mail', 'E-mail envoyé', 'sky'], create: ['userPlus', 'Nouveau prospect', 'violet'], status: ['activity', 'Statut modifié', 'slate'],
    devis: ['fileText', 'Devis', 'plum'], facture: ['receipt', 'Facture', 'amber'], task: ['checkSquare', 'Tâche planifiée', 'amber'], relance: ['calendarClock', 'Relance planifiée', 'blue'], note: ['pencil', 'Note ajoutée', 'slate']
  };
  function derniersFaits(ps) {
    var l = [], fin = Date.now() + 6e4;
    ps.forEach(function (p) {
      (p.callLog || []).slice(0, 10).forEach(function (c) { l.push({ k: c.outcome === 'rdv_pris' ? 'rdv' : c.outcome === 'client_signe' ? 'client' : c.outcome === 'injoignable' ? 'injoignable' : c.outcome ? 'joint' : 'appel', p: p, t: quand(c.date, c.time) }); });
      (p.events || []).slice(0, 10).forEach(function (e) { if (FAITS[e.type]) l.push({ k: e.type, p: p, t: quand(e.date, e.time, e.ts || e.at), x: /^(status|devis|facture)$/.test(e.type) ? e.text : '' }); });
    });
    return l.filter(function (x) { return x.t && x.t <= fin; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 6);
  }
  function Derniers(p) {
    var l = N.useMemo(function () { return derniersFaits(p.prospects); }, [p.prospects]);
    return el(Carte, { titre: 'Dernières activités', class: 'auj-derniers' }, l.length ? el('ul', { class: 'auj-fil' }, l.map(function (x, i) {
      var f = FAITS[x.k];
      return el('li', { key: i, class: 'tone-' + f[2] }, el('button', { type: 'button', onClick: fiche(x.p.id) }, el('span', { class: 'auj-fil-ic' }, ic(f[0], 15)),
        el('span', { class: 'td-nom' }, el('b', {}, x.x || f[1]), el('small', { translate: 'no' }, nomDe(x.p))), el('time', {}, ilya(x.t))));
    })) : el('p', { class: 'tdb-note' }, 'Vos appels, e-mails et rendez-vous apparaîtront ici.'));
  }
  // La carte de l'assistant se dessine elle-même (modules/bs-assistants.js) : on lui donne sa place.
  function Assistant() {
    var place = N.useRef(null);
    N.useEffect(function () { if (window.bsAssistants && place.current) window.bsAssistants.panneau(place.current, { defaut: 'membre', session: function () { N.session(); } }); }, []);
    return el('div', { class: 'auj-assistant', ref: place });
  }

  /* ---------------- Page ---------------- */
  function salut() {
    var u = (window.BS_SERVER || {}).user, n = String(u && u.name || (N.donnees.get().companyInfo || {}).expediteur || '').trim().split(/[\s—-]+/)[0], h = new Date().getHours();
    if (window.bsLangue && window.bsLangue.langue === 'en' && h >= 12 && h < 18) return 'Good afternoon' + (n ? ' ' + n : '');
    return K.mot(h < 18 ? 'Bonjour' : 'Bonsoir') + (n ? ' ' + n : '');
  }
  function Journee(p) {
    var d = p.donnees, ps = p.prospects, j = N.aujourdhui();
    var jours = N.useMemo(function () { return parJour(ps); }, [ps]), hier = N.useMemo(function () { return parJour(ps, heureDe(new Date())); }, [ps, p.minute]);
    return [
      el('section', { key: 'h', class: 'auj-hero' }, p.file.length ? el(Suivant, { file: p.file, evs: p.evs }) : el(RienEnAttente, { prospects: ps, evs: p.evs }), el(Objectif, { objectifs: objectifs(jours, d.settings || {}), serie: N.serieJours(d.prospects) })),
      el(Chiffres, { key: 'c', jours: jours, hier: hier }),
      el('div', { key: 'g', class: 'auj-grille' },
        el('div', { class: 'auj-col' }, el(Agenda, { jour: j, evs: p.evs, prospects: ps }), el(Prospects, { prospects: ps })),
        el('div', { class: 'auj-col' }, window.bsAssistants ? el(Assistant, {}) : null, el(Activite, { jours: jours }), el(Derniers, { prospects: ps })))];
  }
  function Page() {
    var d = N.useStore(N.donnees), m = N.useState(0), v = N.useState(C.lire('bs-aujourdhui-vue', 'jour')), u = (window.BS_SERVER || {}).user, ceo = !!(window.bsCeo && u && u.role === 'admin'), vue = ceo ? v[0] : 'jour';
    N.useStore(N.ecran, function (r) { return r.bsAcces; });
    N.useEffect(function () { var t = setInterval(function () { if (!document.hidden) m[1](function (x) { return x + 1; }); }, 6e4); return function () { clearInterval(t); }; }, []); // l'heure et les retards avancent
    var ps = N.useMemo(function () { return d.prospects.filter(function (p) { return p && !p.supprime && (p.entreprise || p.contact); }); }, [d.prospects]);
    var evs = N.useMemo(function () { return window.bsCalendrier ? window.bsCalendrier.evenements() : []; }, [d.prospects, d.tasks]), attente = file(ps), j = N.aujourdhui();
    var rdv = evs.filter(function (e) { return e.d === j && e.k === 'p' && e.ton === 'purple'; }).length, taches = evs.filter(function (e) { return e.d <= j && e.k === 't'; }).length;
    var resume = vue === 'ceo' ? ['La performance de votre entreprise en un coup d’œil'] : [N.dateLongue(j), attente.length ? N.pluriel(attente.length, 'appel à passer', 'appels à passer') : '', rdv ? N.pluriel(rdv, 'rendez-vous', 'rendez-vous') : '', taches ? N.pluriel(taches, 'tâche') : ''];
    return el('div', { class: 'tdb auj' },
      el(N.EnTete, { title: salut(), subtitle: resume.filter(Boolean).join(' · ') },
        ceo ? el(N.Segments, { value: vue, onChange: function (x) { v[1](x); C.garder('bs-aujourdhui-vue', x); }, options: [{ value: 'jour', label: 'Ma journée' }, { value: 'ceo', label: 'Vue CEO' }] }) : null,
        el(N.Bouton, { variant: 'secondary', icon: 'userPlus', onClick: function () { N.ouvrir('prospectForm'); } }, 'Ajouter un prospect')),
      vue === 'ceo' ? el(window.bsCeo.Vue, {}) : el(Journee, { donnees: d, prospects: ps, evs: evs, file: attente, minute: m[0] }));
  }

  window.bsAujourdhui = {
    brancher: function (noyau) { N = noyau; C = window.bsCoquille; K = window.bsKit; el = C.el; T = K.phrase; texte = K.texte; Carte = K.Carte; Lien = K.Lien; Chiffre = K.Chiffre; },
    Page: Page, score: score
  };
})();
