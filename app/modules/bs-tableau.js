/* Blackstart CRM : tableau de bord.
 *
 * Le cœur affiche window.bsTableau.Page sur la page « dashboard » et lui prête ses outils par brancher().
 * Tous les chiffres viennent des appels, des prospects, des devis et des factures du CRM : rien n'est inventé, et une
 * donnée absente donne un état vide avec l'action qui la crée.
 * - La période se choisit en un clic (Semaine, Mois, 30 jours, 90 jours) ou par dates ; elle est gardée sur cet appareil.
 * - Chaque comparaison porte sur la même durée, juste avant : une semaine en cours n'est pas comparée à une semaine entière.
 * - Les « Points clés » sont des règles de calcul (pointsCles), pas des réponses d'une IA.
 * Styles : styles/tableau.css. Graphiques : modules/bs-graphiques.js.
 */
(function () {
  'use strict';
  if (window.bsTableau) return;
  var N = null, C = null, el = null;
  var CLE = 'bs-tableau', SEMAINES = 4.33;
  var PERIODES = [
    { id: 'week', court: 'Semaine', nom: 'Cette semaine', avant: 'vs semaine préc.' },
    { id: 'month', court: 'Mois', nom: 'Ce mois', avant: 'vs mois préc.' },
    { id: 'd30', court: '30 jours', nom: '30 derniers jours', jours: 30 },
    { id: 'd90', court: '90 jours', nom: '90 derniers jours', jours: 90 },
    { id: 'year', nom: 'Cette année', avant: 'vs année préc.' }
  ];
  // Couleur de chaque résultat d'appel : la même que son étiquette partout dans le CRM. L'ordre suit le parcours.
  var RESULTATS = [['injoignable', 'var(--g-2)'], ['rappel', 'var(--g-5)'], ['rdv_pris', 'var(--g-1)'], ['audit_realise', 'var(--g-3)'],
    ['proposition_envoyee', 'var(--g-6)'], ['client_signe', 'var(--g-4)'], ['perdu', 'var(--g-reste)']];

  /* ---------------- Outils ---------------- */
  function ic(nom, taille, classe) { return C.icone(nom, taille, classe); }
  function T(modele) { // phrase traduite avec ses valeurs en gras : T('Il reste {0} appels', 12)
    var v = Array.prototype.slice.call(arguments, 1), s = window.bsLangue ? window.bsLangue.t(modele) : modele;
    return s.split(/(\{\d\})/).map(function (m) { var k = /^\{(\d)\}$/.exec(m); return k ? el('strong', { translate: 'no' }, v[k[1]]) : m; });
  }
  function texte(modele) { // la même phrase, sans mise en forme (infobulles)
    var v = Array.prototype.slice.call(arguments, 1), s = window.bsLangue ? window.bsLangue.t(modele) : modele;
    return s.replace(/\{(\d)\}/g, function (_, k) { return v[k]; });
  }
  function dec(v) { return v.toLocaleString('fr-FR', { maximumFractionDigits: 1 }); }
  function pc(a, b) { return dec(N.part(a, b)) + ' %'; }
  function propre(l) { return String(l).replace(/[^\p{L}\p{N}\s/’'().-]/gu, '').trim(); } // « Client signé 🎉 » → « Client signé »
  function dateDe(c) { var p = c.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
  function cle(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function ecart(a, b) { return Math.round((dateDe(b) - dateDe(a)) / 864e5); }
  function dite(c, o) { return dateDe(c).toLocaleDateString('fr-FR', o || { day: 'numeric', month: 'short' }); }
  function minutes(s) { return s < 60 ? Math.round(s) + ' s' : s < 3600 ? Math.round(s / 60) + ' min' : Math.floor(s / 3600) + ' h ' + String(Math.round(s % 3600 / 60)).padStart(2, '0'); }
  function chrono(s) { return Math.floor(s / 60) + ' min ' + String(Math.round(s % 60)).padStart(2, '0'); }

  /* ---------------- Période ---------------- */
  function bornes(p) {
    var j = N.aujourdhui(), d = dateDe(j), def = PERIODES.filter(function (x) { return x.id === p.id; })[0], a = j, de, av;
    if (p.id === 'week') { de = N.ajouter(j, -((d.getDay() + 6) % 7)); av = N.ajouter(de, -7); }
    else if (p.id === 'month') { de = j.slice(0, 8) + '01'; av = cle(new Date(d.getFullYear(), d.getMonth() - 1, 1)); }
    else if (p.id === 'year') { de = j.slice(0, 5) + '01-01'; av = (d.getFullYear() - 1) + '-01-01'; }
    else if (p.id === 'perso') { de = p.de; a = p.a; }
    else de = N.ajouter(j, 1 - def.jours);
    var n = ecart(de, a) + 1;
    if (!av) av = N.ajouter(de, -n);
    var ava = N.ajouter(av, n - 1), veille = N.ajouter(de, -1);
    if (ava > veille) ava = veille;
    return { id: p.id, de: de, a: a, jours: n, avantDe: av, avantA: ava, nom: def ? def.nom : 'Dates choisies', avant: def && def.avant || 'vs période préc.',
      bulle: texte('Comparé à la même durée, du {0} au {1}', dite(av), dite(ava)) };
  }
  function lirePeriode() {
    var p = C.lire(CLE, {});
    if (p.id === 'perso' && /^\d{4}-\d\d-\d\d$/.test(p.de || '') && /^\d{4}-\d\d-\d\d$/.test(p.a || '') && p.de <= p.a) return p;
    return PERIODES.some(function (x) { return x.id === p.id; }) ? { id: p.id } : { id: 'week' };
  }
  function dates(b) {
    var annee = b.de.slice(0, 4) !== b.a.slice(0, 4);
    if (b.de === b.a) return dite(b.a, { day: 'numeric', month: 'short', year: 'numeric' });
    return dite(b.de, annee ? { day: 'numeric', month: 'short', year: 'numeric' } : null) + ' – ' + dite(b.a, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  /* ---------------- Calculs ---------------- */
  function entre(log, de, a) { return log.filter(function (x) { return x.date >= de && x.date <= a; }); }
  function chiffres(l) {
    var c = { appels: l.length, contactsJoints: 0, rdv: 0, audits: 0, propositions: 0, clients: 0, duree: 0, par: {}, temps: {} };
    l.forEach(function (x) {
      var o = x.outcome, s = Number(x.duration) || 0;
      if (o !== 'injoignable') c.contactsJoints++;
      if (o === 'rdv_pris') c.rdv++; else if (o === 'audit_realise') c.audits++; else if (o === 'proposition_envoyee') c.propositions++; else if (o === 'client_signe') c.clients++;
      c.duree += s; c.par[o] = (c.par[o] || 0) + 1; c.temps[o] = (c.temps[o] || 0) + s;
    });
    return c;
  }
  // Appels par jour, par semaine ou par mois selon la longueur de la période ; au moins 14 jours pour voir le rythme.
  function rythme(log, b) {
    var de = b.jours < 14 ? N.ajouter(b.a, -13) : b.de, n = ecart(de, b.a) + 1, pas = n <= 31 ? 'jour' : n <= 190 ? 'semaine' : 'mois', l = [], par = {}, k;
    function casier(date) { return pas === 'jour' ? date : pas === 'mois' ? date.slice(0, 7) : N.ajouter(date, -((dateDe(date).getDay() + 6) % 7)); }
    for (var i = 0; i < n; i++) {
      var date = N.ajouter(de, i); k = casier(date);
      if (par[k]) continue;
      par[k] = { key: k, joints: 0, autres: 0, rdv: 0,
        label: pas === 'jour' ? String(dateDe(date).getDate()) : pas === 'mois' ? dite(k + '-01', { month: 'short' }).replace('.', '') : dite(k, { day: 'numeric', month: 'numeric' }),
        tipLabel: pas === 'jour' ? dite(date, { weekday: 'long', day: 'numeric', month: 'long' }) : pas === 'mois' ? dite(k + '-01', { month: 'long', year: 'numeric' }) : 'Semaine du ' + dite(k, { day: 'numeric', month: 'long' }),
        fort: date === N.aujourdhui() };
      l.push(par[k]);
    }
    entre(log, de, b.a).forEach(function (x) {
      var c = par[casier(x.date)];
      if (x.outcome === 'injoignable') c.autres++; else c.joints++;
      if (x.outcome === 'rdv_pris') c.rdv++;
    });
    var total = 0, haut = null, ouvres = 0;
    l.forEach(function (c) { var t = c.joints + c.autres; total += t; if (t && (!haut || t > haut.n)) haut = { n: t, nom: c.tipLabel }; });
    for (i = 0; i < n; i++) if (dateDe(N.ajouter(de, i)).getDay() % 6) ouvres++;
    return { pas: pas, jours: n, liste: l, total: total, haut: haut, moyenne: pas === 'jour' ? total / Math.max(1, ouvres) : total / l.length, vide: !l.some(function (c) { return c.joints + c.autres; }), etendue: b.jours < 14 };
  }
  // Une petite courbe par indicateur : douze points répartis sur la période.
  function mini(l, b, garde) {
    var n = Math.min(12, Math.max(7, b.jours)), jours = Math.max(b.jours, 7), de = N.ajouter(b.a, 1 - jours), v = [];
    for (var i = 0; i < n; i++) v.push(0);
    l.forEach(function (x) { if (x.date >= de && x.date <= b.a && garde(x)) v[Math.min(n - 1, Math.floor(ecart(de, x.date) / jours * n))]++; });
    return v;
  }

  /* ---------------- Points clés ---------------- */
  // Chaque règle dit une chose utile et propose l'action qui va avec. Elle se tait si les données sont trop minces.
  function pointsCles(d, log, cur, avant, b) {
    var l = [], j = N.aujourdhui(), relances = N.aAppeler(d.prospects), retard = N.retards(d.prospects);
    function point(rang, ton, icone, titre, phrase, action, agir) { l.push({ rang: rang, ton: ton, icone: icone, titre: titre, phrase: phrase, action: action, agir: agir }); }
    if (retard) point(1, 'rose', 'clock', 'Relances en retard', T(retard > 1 ? '{0} prospects attendent votre appel depuis plus d’un jour.' : '{0} prospect attend votre appel depuis plus d’un jour.', retard), 'Lancer la session', function () { N.session(); });
    else if (relances.length) point(3, 'blue', 'phone', 'À appeler aujourd’hui', T(relances.length > 1 ? '{0} prospects sont prévus aujourd’hui.' : '{0} prospect est prévu aujourd’hui.', relances.length), 'Lancer la session', function () { N.session(); });

    // Argent en attente.
    var dus = d.factures.filter(function (f) { return N.enRetard(f); }), devis = d.devisList.filter(function (q) { return q.statut === 'envoye' && q.date && q.date <= N.ajouter(j, -7); });
    if (dus.length && N.autorise('payments')) point(2, 'orange', 'receipt', 'Factures impayées', T(dus.length > 1 ? '{0} à encaisser sur {1} factures échues.' : '{0} à encaisser sur {1} facture échue.', N.argent(N.somme(dus, function (f) { return N.total(f.lignes, f.remise).totalTTC; })), dus.length), 'Voir les paiements', function () { N.aller('payments'); });
    if (devis.length && N.autorise('devis')) point(5, 'plum', 'fileText', 'Devis sans réponse', T(devis.length > 1 ? '{0} devis envoyés depuis plus de 7 jours, pour {1}.' : '{0} devis envoyé depuis plus de 7 jours, pour {1}.', devis.length, N.argent(N.somme(devis, function (q) { return N.total(q.lignes, q.remise).totalTTC; }))), 'Voir les devis', function () { N.aller('devis'); });

    // Meilleur créneau des 90 derniers jours : 5 appels au moins, et nettement mieux que la moyenne.
    var h = {}, tous = 0, joints = 0;
    entre(log, N.ajouter(j, -90), j).forEach(function (x) {
      var k = x.time ? parseInt(x.time, 10) : NaN; if (isNaN(k)) return;
      var c = h[k] = h[k] || { h: k, n: 0, ok: 0 }; c.n++; tous++;
      if (x.outcome !== 'injoignable') { c.ok++; joints++; }
    });
    var moyenne = N.part(joints, tous), top = Object.keys(h).map(function (k) { return h[k]; }).filter(function (c) { return c.n >= 5; }).sort(function (x, y) { return y.ok / y.n - x.ok / x.n; })[0];
    if (tous >= 20 && top && N.part(top.ok, top.n) >= moyenne + 8) point(5, 'emerald', 'clock', 'Votre meilleur créneau', T('Entre {0} et {1}, vous joignez {2} des contacts, contre {3} en moyenne.', top.h + ' h', (top.h + 1) + ' h', pc(top.ok, top.n), dec(moyenne) + ' %'), N.autorise('reports') ? 'Voir les rapports' : '', function () { N.aller('reports'); });

    // Prise de rendez-vous, comparée à la période d'avant.
    if (cur.contactsJoints >= 8 && avant.contactsJoints >= 8) {
      var t = N.part(cur.rdv, cur.contactsJoints), ta = N.part(avant.rdv, avant.contactsJoints);
      if (t >= ta + 3) point(6, 'emerald', 'trendUp', 'Plus de rendez-vous', T('{0} des contacts joints acceptent un rendez-vous, contre {1} avant.', dec(t) + ' %', dec(ta) + ' %'), '', null);
      else if (t <= ta - 3) point(4, 'orange', 'trendDown', 'Moins de rendez-vous', T('{0} des contacts joints acceptent un rendez-vous, contre {1} avant.', dec(t) + ' %', dec(ta) + ' %'), N.autorise('entrainement') ? 'S’entraîner' : '', function () { N.aller('entrainement'); });
    }
    // Canal qui signe le mieux.
    var canaux = {};
    d.prospects.forEach(function (p) { var c = canaux[p.canal || ''] = canaux[p.canal || ''] || { nom: p.canal, n: 0, ok: 0 }; c.n++; if (p.statut === 'client_signe') c.ok++; });
    var canal = Object.keys(canaux).map(function (k) { return canaux[k]; }).filter(function (c) { return c.nom && c.n >= 5 && c.ok >= 2; }).sort(function (x, y) { return y.ok / y.n - x.ok / x.n; })[0];
    if (canal) point(7, 'blue', 'zap', 'Canal le plus rentable', T('{0} : {1} clients signés sur {2} prospects.', window.bsLangue ? window.bsLangue.t(canal.nom) : canal.nom, canal.ok, canal.n), N.autorise('sources') ? 'Voir les sources' : '', function () { N.aller('sources'); });
    // Prospects oubliés : ni appel, ni relance prévue.
    var oublies = d.prospects.filter(function (p) { return (p.statut === 'a_appeler' || p.statut === 'injoignable') && !p.prochaineRelance; }).length;
    if (oublies >= 3) point(5, 'amber', 'inbox', 'Prospects sans relance', T('{0} prospects n’ont aucune relance prévue.', oublies), 'Voir les prospects', function () { N.aller('prospects'); });
    return l.sort(function (x, y) { return x.rang - y.rang; }).slice(0, 4);
  }

  /* ---------------- Petits morceaux ---------------- */
  function Evolution(p) {
    var e = p.avant ? N.evolution(p.valeur, p.avant) : null;
    if (e == null) return null;
    var bien = e > 0, nul = e === 0;
    return el('span', { class: N.classes('delta', nul ? 'delta-nul' : bien ? 'delta-good' : 'delta-bad') }, nul ? null : ic(bien ? 'arrow-up-right' : 'arrow-down-right', 13), (e > 0 ? '+' : '') + e + ' %');
  }
  function Chiffre(p) {
    return el('div', { class: N.classes('kpi', 'tdb-chiffre', p.courbe && 'avec-courbe'), title: p.bulle },
      el('div', { class: 'kpi-label' }, p.label),
      el('div', { class: 'kpi-value' }, p.value),
      el('div', { class: 'kpi-foot' }, p.evolution, el('span', { class: 'kpi-sub' }, p.sub)),
      p.courbe ? el('svg', { class: 'tdb-mini', viewBox: '0 0 72 30', 'aria-hidden': 'true', dangerouslySetInnerHTML: { __html: window.bsGraphiques.mini(p.courbe, 72, 30) } }) : null);
  }
  function Carte(p) {
    return el('section', { class: N.classes('card', p.class), 'aria-label': p.titre },
      el('header', { class: 'card-head' },
        el('div', { class: 'card-title-wrap' }, p.icone ? el('span', { class: 'card-icon' }, ic(p.icone, 17)) : null,
          el('div', { class: 'min-w-0' }, el('div', { class: 'tdb-titre' }, el('h2', { class: 'card-title' }, p.titre), p.puce ? el('span', { class: 'puce' }, p.puce) : null), p.sous ? el('p', { class: 'card-sub' }, p.sous) : null)),
        p.actions ? el('div', { class: 'card-actions' }, p.actions) : null),
      p.children);
  }
  function Lien(p) { return el('button', { type: 'button', class: 'lien', onClick: p.onClick }, el('span', {}, p.children), ic('arrowRight', 14)); }

  /* ---------------- Choix de la période ---------------- */
  function Periode(p) {
    var o = N.useState(false), ouvert = o[0], ouvrir = o[1], boite = N.useRef(null), b = p.bornes;
    var s = N.useState({ de: b.de, a: b.a }), perso = s[0], poser = s[1];
    N.useEffect(function () { poser({ de: b.de, a: b.a }); }, [b.de, b.a, ouvert]);
    N.useEffect(function () {
      if (!ouvert) return;
      function dehors(e) { if (boite.current && !boite.current.contains(e.target)) ouvrir(false); }
      function clavier(e) { if (e.key === 'Escape') { e.stopPropagation(); ouvrir(false); var t = boite.current && boite.current.querySelector('button'); if (t) t.focus(); } }
      document.addEventListener('pointerdown', dehors, true); document.addEventListener('keydown', clavier, true);
      return function () { document.removeEventListener('pointerdown', dehors, true); document.removeEventListener('keydown', clavier, true); };
    }, [ouvert]);
    var bon = perso.de && perso.a && perso.de <= perso.a;
    return el('div', { class: 'periode', ref: boite },
      el('button', { type: 'button', class: 'btn btn-secondary periode-btn', 'aria-haspopup': 'dialog', 'aria-expanded': String(ouvert), 'aria-label': 'Choisir la période', onClick: function () { ouvrir(!ouvert); } },
        ic('calendar', 16), el('span', {}, dates(b)), ic('chevronDown', 14)),
      ouvert ? el('div', { class: 'menu periode-menu', role: 'dialog', 'aria-label': 'Choisir la période' },
        el('div', { class: 'periode-liste' }, PERIODES.map(function (x) {
          return el('button', { key: x.id, type: 'button', class: 'menu-item', 'aria-pressed': String(b.id === x.id), onClick: function () { p.choisir({ id: x.id }); ouvrir(false); } },
            el('span', { class: 'menu-label' }, x.nom), b.id === x.id ? ic('check', 15, 'menu-check') : null);
        })),
        el('form', { class: 'periode-dates', onSubmit: function (ev) { ev.preventDefault(); if (bon) { p.choisir({ id: 'perso', de: perso.de, a: perso.a }); ouvrir(false); } } },
          el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'Du'), el('input', { class: 'input', type: 'date', name: 'de', max: N.aujourdhui(), value: perso.de, onInput: function (ev) { poser({ de: ev.target.value, a: perso.a }); } })),
          el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'Au'), el('input', { class: 'input', type: 'date', name: 'a', max: N.aujourdhui(), value: perso.a, onInput: function (ev) { poser({ de: perso.de, a: ev.target.value }); } })),
          el(N.Bouton, { variant: 'primary', size: 'sm', block: true, type: 'submit', disabled: !bon }, 'Appliquer'))) : null);
  }

  /* ---------------- Résultats des appels (anneau) ---------------- */
  function Resultats(p) {
    var m = N.useState('par'), mesure = m[0], mesurer = m[1], v = N.useState(null), vise = v[0], viser = v[1], c = p.chiffres;
    var noms = {}; N.RESULTATS.forEach(function (r) { noms[r.id] = propre(r.label); });
    var parts = RESULTATS.map(function (r) { return { id: r[0], nom: noms[r[0]], couleur: r[1], n: c[mesure][r[0]] || 0 }; }).filter(function (x) { return x.n > 0; });
    var total = N.somme(parts, function (x) { return x.n; }), temps = mesure === 'temps';
    var dessin = N.useMemo(function () { return window.bsGraphiques.anneau(parts.map(function (x) { return { n: x.n, c: x.couleur, a: 'data-r="' + x.id + '"' }; })); }, [JSON.stringify(parts)]);
    var ecrit = function (n) { return temps ? minutes(n) : N.nombre(n); }, montre = parts.filter(function (x) { return x.id === vise; })[0];
    function survoler(ev) { var a = ev.target.closest && ev.target.closest('[data-r]'); viser(a ? a.getAttribute('data-r') : null); }
    return el(Carte, { titre: 'Résultats des appels', class: 'tdb-resultats', actions: c.appels ? el(N.MenuDeroulant, {
      width: 200, trigger: el('button', { type: 'button', class: 'btn btn-secondary btn-sm', 'aria-label': 'Choisir la mesure' }, el('span', {}, temps ? 'Par durée' : 'Par nombre'), ic('chevronDown', 13)),
      items: [{ label: 'Par nombre d’appels', active: !temps, onClick: function () { mesurer('par'); } }, { label: 'Par durée des appels', active: temps, disabled: !c.duree, onClick: function () { mesurer('temps'); } }]
    }) : null },
    el('div', { class: N.classes('tdb-anneau', vise && 'vise', !total && 'vide'), 'data-pres-anim': total ? '' : undefined, 'data-pres-ins': total ? JSON.stringify(insAnneau(parts, total, ecrit)) : undefined, onMouseLeave: function () { viser(null); } },
      el('svg', { viewBox: '0 0 160 160', role: 'img', 'aria-label': 'Résultats des appels', 'data-vise': vise || undefined, onMouseOver: survoler, dangerouslySetInnerHTML: { __html: dessin } }),
      vise ? el('style', {}, '.tdb-anneau.vise [data-r]:not([data-r="' + vise + '"]){opacity:.32}') : null,
      el('div', { class: 'tdb-centre' }, montre ? [el('strong', { key: 'v' }, ecrit(montre.n)), el('span', { key: 'n' }, montre.nom)]
        : [el('strong', { key: 'v' }, ecrit(total)), el('span', { key: 'n' }, temps ? 'au total' : total > 1 ? 'appels' : 'appel')])),
    total ? el('ul', { class: 'tdb-legende' }, parts.map(function (x) {
      return el('li', { key: x.id, class: vise === x.id ? 'vu' : '', style: { '--c': x.couleur }, onMouseEnter: function () { viser(x.id); }, onMouseLeave: function () { viser(null); } },
        el('span', { class: 'tl-nom' }, x.nom), el('span', { class: 'tl-valeur' }, ecrit(x.n)), el('b', {}, pc(x.n, total)));
    })) : el(N.Vide, { compact: true, title: 'Aucun appel sur la période', text: 'Passez vos premiers appels ou choisissez une période plus longue.' },
      el(N.Bouton, { size: 'sm', variant: 'soft', onClick: function () { p.choisir({ id: 'd90' }); } }, '90 derniers jours')));
  }
  function insAnneau(parts, total, ecrit) {
    var l = parts.slice().sort(function (a, b) { return b.n - a.n; });
    return [{ k: 'En tête', v: l[0].nom, big: true }, { k: 'Part', v: pc(l[0].n, total) }].concat(l[1] ? [{ k: 'En 2e position', v: l[1].nom + ' · ' + ecrit(l[1].n) }] : []);
  }

  /* ---------------- Étapes (flux) ---------------- */
  function Etapes(p) {
    var c = p.chiffres, etapes = N.etapesEntonnoir(c), pire = null;
    etapes.forEach(function (e, i) { if (i && etapes[i - 1].value) { var perdu = etapes[i - 1].value - e.value; if (!pire || perdu > pire.n) pire = { n: perdu, nom: e.label, avant: etapes[i - 1].label }; } });
    return el(Carte, { titre: 'Vos appels, étape par étape', puce: 'Entonnoir', class: 'tdb-etapes' },
      el(N.Entonnoir, { steps: etapes }),
      el('div', { class: 'tdb-bilan' },
        el('div', {}, ic('info', 16), el('span', {}, 'Appels qui deviennent un client :'), el('b', { class: c.clients ? 'text-good' : '' }, pc(c.clients, c.appels))),
        pire && pire.n > 0 ? el('div', {}, ic('trendDown', 16), el('span', {}, 'Plus grosse perte :'), el('b', {}, pire.nom), el('small', {}, '−' + N.nombre(pire.n))) : null));
  }

  /* ---------------- Objectifs ---------------- */
  var ouvrirObjectifs = null;
  function modifierObjectifs() {
    if (ouvrirObjectifs) ouvrirObjectifs(true);
    var c = document.querySelector('.tdb-objectifs'); if (c) c.scrollIntoView({ behavior: C.calme() ? 'auto' : 'smooth', block: 'center' });
  }
  function Objectifs(p) {
    var e = N.useState(false), ouvert = e[0], ouvrir = e[1], c = p.chiffres, s = p.reglages, b = p.bornes;
    N.useEffect(function () { ouvrirObjectifs = ouvrir; return function () { ouvrirObjectifs = null; }; }, []);
    var fois = b.id === 'week' ? 1 : b.id === 'month' ? SEMAINES : b.jours / 7;
    var lignes = [
      { cle: 'targetCallsWeek', nom: 'Appels', unite: 'appels', valeur: c.appels, but: Math.round((Number(s.targetCallsWeek) || 0) * fois), pas: 5, champ: 'Appels par semaine', couleur: 'var(--g-1)' },
      { cle: 'targetRdvWeek', nom: 'RDV obtenus', unite: 'RDV', valeur: c.rdv, but: Math.round((Number(s.targetRdvWeek) || 0) * fois), pas: 1, champ: 'RDV par semaine', couleur: 'var(--g-5)' }
    ];
    var j = N.aujourdhui(), fin = b.id === 'week' ? N.ajouter(b.de, 4) : b.id === 'month' ? N.ajouter(cle(new Date(+j.slice(0, 4), +j.slice(5, 7), 1)), -1) : '', restants = 0;
    for (var d = j; fin && d <= fin; d = N.ajouter(d, 1)) if (dateDe(d).getDay() % 6) restants++;
    function regler(cle) { return function (v) { N.donnees.set(function (d) { var n = {}; for (var k in d.settings) n[k] = d.settings[k]; n[cle] = Math.max(0, v); return { settings: n }; }); }; }
    return el(Carte, { titre: 'Vos objectifs', icone: 'target', class: 'tdb-objectifs', sous: b.id === 'week' ? 'Cette semaine' : b.id === 'month' ? 'Ce mois (objectif hebdo × 4,33)' : 'Objectif hebdo ramené à la période' },
      el('div', { class: 'tdb-anneaux' }, lignes.map(function (l) {
        var part = l.but ? Math.round(l.valeur / l.but * 100) : 0;
        return el('div', { key: l.cle, class: 'tdb-but' },
          el(N.AnneauObjectif, { value: l.valeur, max: l.but || 1, size: 112, stroke: 10, color: part >= 100 ? undefined : l.couleur, label: l.but ? part + ' %' : '—' }),
          el('strong', {}, l.nom), el('span', {}, l.valeur + ' / ' + l.but + ' ' + l.unite));
      })),
      el('ul', { class: 'tdb-reste' }, lignes.map(function (l) {
        var reste = Math.max(0, l.but - l.valeur);
        return el('li', { key: l.cle, class: l.but && !reste ? 'ok' : '', style: { '--c': l.but && !reste ? 'var(--good)' : l.couleur } }, el('span', {}, l.nom),
          !l.but ? el('b', {}, 'Aucun objectif') : !reste ? el('b', {}, ic('check', 14), 'Objectif atteint') : el('span', { class: 'tr-reste' }, restants ? T('encore {0}, soit {1} par jour', reste, Math.ceil(reste / restants)) : T('{0} de moins que prévu', reste)));
      })),
      ouvert ? el('div', { class: 'tdb-regler' }, lignes.map(function (l) { return el(N.Champ, { key: l.cle, label: l.champ }, el(N.Pas, { value: Number(s[l.cle]) || 0, step: l.pas, onChange: regler(l.cle) })); })) : null,
      el('div', { class: 'tdb-pied' }, el('button', { type: 'button', class: 'lien', 'aria-expanded': String(ouvert), onClick: function () { ouvrir(!ouvert); } }, el('span', {}, ouvert ? 'Terminé' : 'Modifier mes objectifs'), ic(ouvert ? 'check' : 'arrowRight', 14))));
  }

  /* ---------------- Rythme des appels ---------------- */
  function Rythme(p) {
    var r = p.rythme, b = p.bornes, but = Math.round((Number(p.reglages.targetCallsWeek) || 0) / 5), nom = { jour: 'Appels par jour', semaine: 'Appels par semaine', mois: 'Appels par mois' }[r.pas];
    var series = [{ key: 'joints', label: 'Contacts joints', color: 'var(--accent)' }, { key: 'autres', label: 'Non joints', color: 'var(--g-attenue)' }];
    var cible = r.pas === 'jour' ? but : r.pas === 'semaine' ? Number(p.reglages.targetCallsWeek) || 0 : 0, serie = p.serie;
    return el(Carte, { titre: nom, class: 'tdb-rythme', sous: r.etendue ? '14 derniers jours' : dates(b), actions: el('div', { class: 'legend' }, series.map(function (s) {
      return el('span', { key: s.key, class: 'legend-item' }, el('i', { class: 'legend-swatch', style: { background: s.color } }), s.label);
    }).concat(cible && !r.vide ? el('span', { key: 'but', class: 'legend-item' }, el('i', { class: 'legend-tirets' }), el('span', {}, r.pas === 'jour' ? 'Objectif/jour' : 'Objectif/semaine'), el('b', {}, cible)) : [])) },
    r.vide ? el(N.Vide, { compact: true, icon: 'barChart', title: 'Aucun appel sur la période', text: 'Lancez une session d’appels depuis « Aujourd’hui ».' }, el(N.Bouton, { size: 'sm', variant: 'primary', onClick: function () { N.session(); } }, 'Lancer la session'))
      : [el(N.Barres, { key: 'g', data: r.liste, series: series, empile: true, totalLabel: 'Appels', height: 262, target: cible, targetLabel: false,
        detail: function (x) { return x.rdv ? [{ color: 'var(--g-1)', value: x.rdv, label: 'RDV obtenus' }] : []; } }),
      el('dl', { key: 'r', class: 'tdb-reperes', 'data-pres-skip': '' },
        el('div', {}, el('dt', {}, { jour: 'Moyenne par jour ouvré', semaine: 'Moyenne par semaine', mois: 'Moyenne par mois' }[r.pas]), el('dd', {}, dec(r.moyenne))),
        el('div', {}, el('dt', {}, { jour: 'Meilleur jour', semaine: 'Meilleure semaine', mois: 'Meilleur mois' }[r.pas]), el('dd', {}, r.haut.n, el('small', {}, r.haut.nom))),
        el('div', {}, el('dt', {}, 'Série en cours'), el('dd', {}, serie, el('small', {}, serie > 1 ? 'jours ouvrés d’affilée' : 'jour ouvré'))))]);
  }

  /* ---------------- Points clés ---------------- */
  function Points(p) {
    var l = p.points;
    return el('section', { class: 'card tdb-points', 'aria-label': 'Points clés' },
      el('header', { class: 'card-head' }, el('div', { class: 'card-title-wrap' }, el('span', { class: 'tdb-etincelle' }, ic('sparkles', 19)),
        el('div', {}, el('h2', { class: 'card-title' }, 'Points clés'), el('p', { class: 'card-sub' }, 'Calculés à partir de vos appels et de vos fiches')))),
      l.length ? el('ul', { class: 'tdb-point-liste' }, l.map(function (x, i) {
        return el('li', { key: i, class: 'tone-' + x.ton }, el('span', { class: 'tp-ic' }, ic(x.icone, 16)),
          el('div', {}, el('b', {}, x.titre), el('p', {}, x.phrase), x.action ? el(Lien, { onClick: x.agir }, x.action) : null));
      })) : el('div', { class: 'tdb-point-vide' }, el('b', {}, 'Tout est à jour'), el('p', {}, 'Vos prochains points clés apparaîtront ici dès vos premiers appels.')));
  }

  /* ---------------- Revenus ---------------- */
  function Revenus(p) {
    var d = p.donnees, s = d.settings, b = N.bilan(d.prospects), mois = N.periode(d.prospects, 'month'), evolution = N.useMemo(function () { return N.parMois(d.prospects, 6); }, [d.prospects]);
    var panier = b.activeCount ? Math.round(b.mrr / b.activeCount) : 0, aPayer = d.factures.filter(function (f) { return f.statut === 'a_payer'; });
    var cases = [
      { nom: 'CA signé ce mois', valeur: N.argent(b.caMonth), sous: s.targetCaMonth ? 'Objectif ' + N.argent(s.targetCaMonth) : '', jauge: s.targetCaMonth > 0 ? [b.caMonth, s.targetCaMonth] : null },
      { nom: 'Valeur du pipeline', valeur: N.argent(N.valeurPipeline(d.prospects)), sous: 'projets + 12 mois d’abonnement', page: 'pipeline' },
      { nom: 'Panier moyen', valeur: N.argent(panier) + '/m', sous: 'MRR par client' },
      { nom: 'À encaisser', valeur: N.argent(N.somme(aPayer, function (f) { return N.total(f.lignes, f.remise).totalTTC; })), sous: N.pluriel(aPayer.length, 'facture'), page: 'payments' },
      { nom: 'ROI par appel', valeur: N.argent(mois.appels ? Math.round(b.caMonth / mois.appels) : 0), sous: 'CA signé du mois / appels' },
      { nom: 'Appels par client', valeur: mois.clients ? dec(mois.appels / mois.clients) : '—', sous: 'Coût d’acquisition (mois)' },
      { nom: 'Taux de résiliation', valeur: dec(b.churnRate) + ' %', sous: N.pluriel(b.churned, 'résiliation') },
      { nom: 'ARR', valeur: N.argent(b.arr), sous: 'revenu récurrent annuel' }
    ];
    return el(Carte, { titre: 'Revenus', class: 'tdb-revenus', sous: 'Contrats signés et revenu récurrent' },
      el('div', { class: 'tdb-rev' },
        el('div', { class: 'tdb-mrr' },
          el('div', { class: 'tdb-mrr-tete' }, el('div', {}, el('span', { class: 'kpi-label' }, 'MRR actuel'), el('strong', {}, N.argent(b.mrr)), el('span', { class: 'kpi-sub' }, N.pluriel(b.activeCount, 'client actif', 'clients actifs'))),
            s.targetMrr > 0 ? el('div', { class: 'tdb-mrr-but' }, el('span', {}, pc(b.mrr, s.targetMrr)), el('small', {}, 'Objectif ' + N.argent(s.targetMrr))) : null),
          s.targetMrr > 0 ? el(N.Jauge, { value: b.mrr, max: s.targetMrr, tone: 'accent' }) : null,
          evolution.some(function (m) { return m.mrr; }) ? el(N.Courbe, { data: evolution.map(function (m) { return { label: m.label, value: m.mrr }; }), height: 148, label: 'MRR', format: function (v) { return N.nombre(v) + ' €'; } })
            : el('p', { class: 'tdb-mrr-vide' }, 'La courbe du MRR démarre avec votre premier abonnement signé.')),
        el('div', { class: 'tdb-cases' }, cases.map(function (x) {
          var clic = x.page && N.autorise(x.page);
          return el(clic ? 'button' : 'div', { key: x.nom, type: clic ? 'button' : undefined, class: N.classes('tdb-case', clic && 'clic'), onClick: clic ? function () { N.aller(x.page); } : undefined },
            el('span', { class: 'kpi-label' }, x.nom, clic ? ic('arrow-up-right', 13) : null), el('strong', {}, x.valeur), el('span', { class: 'kpi-sub' }, x.sous),
            x.jauge ? el(N.Jauge, { value: x.jauge[0], max: x.jauge[1], tone: x.jauge[0] >= x.jauge[1] ? 'good' : 'accent' }) : null);
        }))));
  }

  /* ---------------- Derniers appels, pipeline, compétences ---------------- */
  function Derniers(p) {
    var noms = {}; N.RESULTATS.forEach(function (r) { noms[r.id] = r; });
    var l = p.log.slice().sort(function (a, b) { return (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')); }).slice(0, 6), page = N.autorise('telephone') ? 'telephone' : 'prospects';
    return el(Carte, { titre: 'Derniers appels', class: 'card-flush tdb-derniers', actions: l.length && N.autorise(page) ? el(Lien, { onClick: function () { N.aller(page); } }, 'Tout voir') : null },
      l.length ? el('div', { class: 'tdb-lignes' }, l.map(function (x, i) {
        var r = noms[x.outcome] || { label: x.outcome, tone: 'slate' };
        return el('button', { key: i, type: 'button', class: 'tdb-ligne', onClick: function () { N.ouvrir('prospect', { id: x.prospectId }); } },
          el(N.Avatar, { name: x.entreprise, size: 32 }), el('span', { class: 'td-nom' }, el('b', { translate: 'no' }, x.entreprise), el('small', {}, N.relatif(x.date) + (x.time ? ' · ' + x.time : ''))),
          el('span', { class: 'td-duree' }, x.duration ? N.duree(x.duration) : '—'), el(N.Badge, { tone: r.tone }, propre(r.label)));
      })) : el(N.Vide, { compact: true, icon: 'phone', title: 'Aucun appel enregistré', text: 'Chaque appel passé depuis une fiche apparaît ici.' }));
  }
  function Pipeline(p) {
    var ouvertes = N.ETAPES.filter(function (s) { return s !== 'client_signe' && s !== 'perdu'; }), max = 1;
    var l = ouvertes.map(function (s) {
      var f = p.prospects.filter(function (x) { return x.statut === s; }); max = Math.max(max, f.length);
      return { id: s, nom: N.STATUTS[s].label, ton: N.STATUTS[s].tone, n: f.length, valeur: N.somme(f, function (x) { return (Number(x.dealValue) || 0) + (Number(x.mrrValue) || 0) * 12; }) };
    }), total = N.somme(l, function (x) { return x.n; });
    return el(Carte, { titre: 'Pipeline en cours', class: 'tdb-pipeline', sous: total ? N.pluriel(total, 'prospect') : undefined, actions: N.autorise('pipeline') ? el(Lien, { onClick: function () { N.aller('pipeline'); } }, 'Ouvrir') : null },
      total ? el('div', { class: 'tdb-pipe' }, l.map(function (x) {
        return el('div', { key: x.id, class: 'tone-' + x.ton }, el('span', {}, x.nom), el('b', {}, x.n), el('small', {}, x.valeur ? N.argent(x.valeur) : '—'),
          el('i', { class: 'tp-voie' }, el('i', { style: { width: (x.n ? Math.max(3, x.n / max * 100) : 0) + '%' } })));
      })) : el(N.Vide, { compact: true, icon: 'kanban', title: 'Aucun prospect en cours' }, el(N.Bouton, { size: 'sm', variant: 'primary', icon: 'plus', onClick: function () { N.ouvrir('prospectForm'); } }, 'Nouveau prospect')));
  }
  function Competences() {
    var c = window.bsEntrainement && window.bsEntrainement.competences ? window.bsEntrainement.competences() : { n: 0, axes: [] }, vide = !c.n;
    var t = function (s) { return window.bsLangue ? window.bsLangue.t(s) : s; };
    return el(Carte, { titre: 'Vos compétences', icone: 'pentagon', class: 'tdb-competences', sous: vide ? undefined : 'Moyenne de vos simulations notées' },
      el('svg', { class: 'radar', viewBox: '0 0 240 190', role: 'img', 'aria-label': 'Vos compétences', dangerouslySetInnerHTML: { __html: window.bsGraphiques.radar(c.axes.map(function (a) { return { label: t(a.label), value: a.value }; }), vide ? '—' : c.moyenne, t('Score moyen')) } }),
      vide ? el('p', { class: 'tdb-note' }, 'Vos scores apparaîtront après votre première simulation notée.') : null,
      el('div', { class: 'tdb-pied' }, el(Lien, { onClick: function () { N.aller('entrainement'); } }, vide ? 'Faire une simulation' : 'Continuer à s’entraîner')));
  }

  /* ---------------- Page ---------------- */
  function exporter(b, r, l) {
    var t = function (s) { return window.bsLangue ? window.bsLangue.t(s) : s; };
    return [
      { label: 'Chiffres jour par jour (CSV)', icon: 'download', onClick: function () {
        var jours = []; for (var i = 0; i < b.jours; i++) { var j = N.ajouter(b.de, i), c = chiffres(entre(l, j, j)); jours.push({ date: j, appels: c.appels, joints: c.contactsJoints, rdv: c.rdv, audits: c.audits, clients: c.clients, minutes: Math.round(c.duree / 60) }); }
        N.telecharger('tableau-de-bord-' + b.de + '-' + b.a + '.csv', N.csv(jours, [['date', 'Date'], ['appels', 'Appels'], ['joints', 'Contacts joints'], ['rdv', 'RDV obtenus'], ['audits', 'Audits'], ['clients', 'Clients signés'], ['minutes', 'Minutes']].map(function (x) { return { key: x[0], label: t(x[1]) }; })), 'text/csv;charset=utf-8');
      } },
      { label: 'Liste des appels (CSV)', icon: 'download', disabled: !l.length, onClick: function () {
        var noms = {}; N.RESULTATS.forEach(function (x) { noms[x.id] = t(propre(x.label)); });
        N.telecharger('appels-' + b.de + '-' + b.a + '.csv', N.csv(l.map(function (x) { return { date: x.date, heure: x.time || '', entreprise: x.entreprise, resultat: noms[x.outcome] || x.outcome, duree: x.duration || 0, note: x.note || '' }; }), [['date', 'Date'], ['heure', 'Heure'], ['entreprise', 'Entreprise'], ['resultat', 'Résultat'], ['duree', 'Durée (s)'], ['note', 'Note']].map(function (x) { return { key: x[0], label: t(x[1]) }; })), 'text/csv;charset=utf-8');
      } },
      '-', { label: 'Imprimer ou PDF', icon: 'printer', onClick: function () { window.print(); } }
    ];
  }
  function Page() {
    var d = N.useStore(N.donnees), jour = N.aujourdhui(), e = N.useState(lirePeriode), choix = e[0], poser = e[1], format = C.useFormat();
    var s = N.useState(null), place = s[0], placer = s[1];
    N.useStore(N.ecran, function (r) { return r.bsAcces; });
    function choisir(p) { poser(p); C.garder(CLE, p); }
    var b = N.useMemo(function () { return bornes(choix); }, [choix, jour]);
    var log = N.useMemo(function () { return N.appels(d.prospects); }, [d.prospects]);
    var liste = N.useMemo(function () { return entre(log, b.de, b.a); }, [log, b]);
    var cur = N.useMemo(function () { return chiffres(liste); }, [liste]), avant = N.useMemo(function () { return chiffres(entre(log, b.avantDe, b.avantA)); }, [log, b]);
    var r = N.useMemo(function () { return rythme(log, b); }, [log, b]);
    var points = N.useMemo(function () { return pointsCles(d, log, cur, avant, b); }, [d, log, cur, avant]);
    // Les dates se règlent dans la barre du haut quand elle a la place, sinon à côté du titre.
    N.useLayoutEffect(function () { placer(format === 'ordinateur' && window.innerWidth >= 1240 ? document.getElementById('tb-contexte') : null); }, [format]);
    var moyenne = cur.appels ? cur.duree / cur.appels : 0, periode = el(Periode, { bornes: b, choisir: choisir });

    return el('div', { class: 'tdb' },
      place ? N.portail(periode, place) : null,
      el(N.EnTete, { title: 'Tableau de bord', subtitle: 'Vos appels, vos rendez-vous et vos revenus, face à vos objectifs' },
        el(N.Segments, { value: choix.id, onChange: function (id) { choisir({ id: id }); }, options: PERIODES.filter(function (x) { return x.court; }).map(function (x) { return { value: x.id, label: x.court, title: x.nom }; }) }),
        place ? null : periode,
        el(N.MenuDeroulant, { width: 240, trigger: el('button', { type: 'button', class: 'btn btn-secondary tdb-exporter', 'aria-label': 'Exporter' }, ic('download', 16), el('span', {}, 'Exporter')), items: exporter(b, r, liste) })),

      el('div', { class: 'tdb-chiffres' },
        el(Chiffre, { label: 'Appels émis', value: N.nombre(cur.appels), bulle: b.bulle, evolution: el(Evolution, { valeur: cur.appels, avant: avant.appels }), sub: avant.appels ? b.avant : cur.appels ? 'première période suivie' : 'aucun appel', courbe: cur.appels ? mini(log, b, function () { return true; }) : null }),
        el(Chiffre, { label: 'Contacts joints', value: N.nombre(cur.contactsJoints), sub: pc(cur.contactsJoints, cur.appels) + ' de joignabilité' }),
        el(Chiffre, { label: 'RDV obtenus', value: N.nombre(cur.rdv), bulle: b.bulle, evolution: el(Evolution, { valeur: cur.rdv, avant: avant.rdv }), sub: pc(cur.rdv, cur.contactsJoints) + ' des contacts' }),
        el(Chiffre, { label: 'Clients signés', value: N.nombre(cur.clients), bulle: b.bulle, evolution: el(Evolution, { valeur: cur.clients, avant: avant.clients }), sub: pc(cur.clients, cur.appels) + ' des appels' }),
        el(Chiffre, { label: 'Durée moyenne', value: moyenne ? chrono(moyenne) : '—', sub: cur.duree ? [minutes(cur.duree) + ' ', 'au total'] : 'aucun appel chronométré' })),

      el('div', { class: 'tdb-haut' },
        el(Resultats, { chiffres: cur, choisir: choisir }), el(Etapes, { chiffres: cur }), el(Objectifs, { chiffres: cur, reglages: d.settings, bornes: b })),
      el('div', { class: 'tdb-milieu' }, el(Rythme, { rythme: r, bornes: b, reglages: d.settings, serie: N.serieJours(d.prospects) }), el(Points, { points: points })),
      el(Revenus, { donnees: d }),
      el('div', { class: 'tdb-bas' }, el(Derniers, { log: log }), el(Pipeline, { prospects: d.prospects }), N.autorise('entrainement') ? el(Competences, {}) : null));
  }

  window.bsTableau = {
    brancher: function (noyau) { N = noyau; C = window.bsCoquille; el = C.el; },
    Page: Page, bornes: bornes, chiffres: chiffres, rythme: rythme
  };
})();
