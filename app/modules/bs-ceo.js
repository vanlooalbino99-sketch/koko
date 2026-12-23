/* Blackstart CRM : vue d'ensemble CEO, en haut de la page « Aujourd'hui » des administrateurs (maquette d'albino,
 * 27 octobre 2026). Uniquement de vraies données :
 * - équipe, simulations IA (note sur 100), formation, messages et requêtes Claude : /api/equipe/apercu ;
 * - appels, rendez-vous, clients signés et objectifs : les prospects et les Réglages du CRM.
 * Sans donnée, un encart le dit et propose l'action qui la crée (aucun chiffre inventé).
 */
(function () {
  'use strict';
  if (window.bsCeo || !window.BS_SERVER || typeof window.BS_SERVER !== 'object') return;

  var USER = window.BS_SERVER.user || null;
  var J = 86400000;
  var SALES = 'https://blackstart-sales.onrender.com';
  var FAMILLES = [
    ['prospection', 'Prospection', 'var(--vg-1)'], ['decouverte', 'Découverte', 'var(--vg-2)'], ['objections', 'Objections', 'var(--vg-3)'],
    ['closing', 'Closing', 'var(--vg-4)'], ['relance', 'Relance', 'var(--vg-5)'], ['autre', 'Autres', 'var(--vg-6)'],
  ];
  var SERIES = [['Simulations', 'var(--vg-1)'], ['Décrochés', 'var(--vg-3)'], ['RDV', 'var(--vg-4)']];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function deux(n) { return (n < 10 ? '0' : '') + n; }
  function jour(d) { d = d || new Date(); return d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate()); }
  function decale(n) { var d = new Date(); d.setDate(d.getDate() + n); return jour(d); }
  function nb(n) { return Number(n || 0).toLocaleString('fr-FR'); }
  var EXTRA = {
    'ceo-fleche': '<path d="M5 12h14M13 6l6 6-6 6"/>',
    'ceo-haut': '<path d="M12 19V5M6 11l6-6 6 6"/>',
    'ceo-bas': '<path d="M12 5v14M6 13l6 6 6-6"/>',
    'ceo-chevron': '<path d="M6 9l6 6 6-6"/>',
    'ceo-envoi': '<path d="M5 12h12M12 6l6 6-6 6"/>',
  };
  function ic(name, size) {
    var pl = window.bsIcones && window.bsIcones.plein && window.bsIcones.plein(name);
    var hs = window.__bsHs ? window.__bsHs() : null;
    var inner = pl || EXTRA[name] || (window.bsIcones && window.bsIcones.svg(name)) || (hs && hs[name]) || '';
    return '<svg class="ic" width="' + (size || 16) + '" height="' + (size || 16) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
  }
  function initiales(n) { var m = String(n || '?').trim().split(/\s+/); return ((m[0] || '?')[0] + (m[1] ? m[1][0] : '')).toUpperCase(); }
  function teinte(s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function avatar(m, taille) {
    return '<span class="bsceo-av" style="--h:' + teinte(m && m.name) + ';--t:' + (taille || 38) + 'px">' + (m && m.photo ? '<img src="' + esc(m.photo) + '" alt="">' : esc(initiales(m && m.name))) + '</span>';
  }
  function ilya(t) {
    var s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return 'À l’instant';
    if (s < 3600) return 'Il y a ' + Math.floor(s / 60) + ' min';
    if (s < 86400) return 'Il y a ' + Math.floor(s / 3600) + ' h';
    var j = Math.floor(s / 86400);
    return j < 31 ? 'Il y a ' + j + ' j' : new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  }
  // Évolution : en % (quantités) ou en points (taux). Rien à comparer : rien d'affiché.
  function evol(a, b, pts) {
    if (a == null || b == null) return '';
    var v = pts ? Math.round(a - b) : b ? Math.round((a - b) / b * 100) : null;
    if (v === null) return a > 0 ? '<em class="bsceo-ev up">' + ic('ceo-haut', 12) + 'nouveau</em>' : '';
    if (!v) return '<em class="bsceo-ev nul">=</em>';
    return '<em class="bsceo-ev ' + (v > 0 ? 'up' : 'down') + '">' + ic(v > 0 ? 'ceo-haut' : 'ceo-bas', 12) + (v > 0 ? '+' : '') + v + (pts ? ' pts' : ' %') + '</em>';
  }
  function moyenne(l) { return l.length ? Math.round(l.reduce(function (a, b) { return a + b; }, 0) / l.length) : null; }

  // ---------------------------------------------------------------- données
  var S = { d: null, err: '', ia: null, perf: 7, survol: -1, survolEvo: -1, q: '' };
  var racine = null;
  function etat() { var r = window.__bsStore; return r && r.get ? r.get() : {}; }
  function prospects() { return (etat().prospects || []).filter(function (p) { return p && !p.supprime; }); }
  function reglages() {
    var s = etat().settings || {};
    return { appels: Number(s.targetCallsWeek) || 175, rdv: Number(s.targetRdvWeek) || 10, ca: Number(s.targetCaMonth) || 5000 };
  }
  function appels() {
    var l = [];
    prospects().forEach(function (p) { (p.callLog || []).forEach(function (c) { if (c && c.date) l.push(c); }); });
    return l;
  }
  function api(url) {
    return fetch(url, { credentials: 'same-origin', headers: { 'X-Requested-With': 'blackstart' } })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { if (!r.ok) throw new Error(b.error || 'Erreur ' + r.status); return b; }); });
  }
  function charger() {
    api('/api/equipe/apercu').then(function (b) { S.d = b; S.err = ''; dessiner(); }, function (e) { S.err = e.message; dessiner(); });
    api('/api/ia/etat').then(function (b) { S.ia = !!b.ia; dessiner(); }, function () { S.ia = false; });
  }
  function ms(iso) { var t = Date.parse(iso); return isNaN(t) ? 0 : t; }
  function simsEntre(du, au, uid) { return ((S.d && S.d.simulations) || []).filter(function (s) { var t = ms(s.at); return t >= du && t < au && (!uid || s.userId === uid); }); }
  function notes(l) { return l.map(function (s) { return s.note; }); }
  function membre(id) { return ((S.d && S.d.membres) || []).filter(function (m) { return m.id === id; })[0] || null; }
  // Actif sur une période : connexion, message, simulation ou module de formation.
  function actifs(du, au) {
    var d = S.d, a = {};
    d.membres.forEach(function (m) { var t = ms(m.connexion); if (t >= du && t < au) a[m.id] = 1; });
    d.messages.forEach(function (x) { var t = ms(x.jour + 'T12:00:00'); if (t >= du && t < au) a[x.userId] = 1; });
    d.simulations.forEach(function (x) { var t = ms(x.at); if (t >= du && t < au) a[x.userId] = 1; });
    d.formation.forEach(function (x) { var t = ms(x.vuLe); if (t >= du && t < au) a[x.userId] = 1; });
    return Object.keys(a).filter(function (id) { return membre(id); }).length;
  }
  function modulesFormation() { var f = window.bsFormation; return f && f.modules && f.modules.length ? f.modules.length : 0; }
  function debutSemaine() { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; }

  // ---------------------------------------------------------------- encarts
  function zoneHero() {
    var n = USER && USER.name ? String(USER.name).trim().split(/\s+/)[0] : '';
    var d = S.d, now = Date.now();
    var k = [];
    if (d) {
      var a30 = actifs(now - 30 * J, now), a60 = actifs(now - 60 * J, now - 30 * J);
      var s7 = simsEntre(now - 7 * J, now), s14 = simsEntre(now - 14 * J, now - 7 * J);
      var r30 = simsEntre(now - 30 * J, now), r60 = simsEntre(now - 60 * J, now - 30 * J);
      var reussite = function (l) { return l.length ? Math.round(l.filter(function (s) { return s.note >= 70; }).length / l.length * 100) : null; };
      var t30 = reussite(r30), t60 = reussite(r60);
      var mois = d.ia.mois, part = d.ia.moisPrecedent ? Math.round(mois / d.ia.moisPrecedent * 100) : null;
      k = [
        { i: 'users', l: 'Équipe active', v: nb(a30), e: evol(a30, a60), s: 'sur les 30 derniers jours · ' + d.membres.length + ' membre' + (d.membres.length > 1 ? 's' : ''), t: 'Membres connectés ou actifs (messages, simulations, formation) ces 30 derniers jours' },
        { i: 'target', l: 'Simulations réalisées', v: nb(s7.length), e: evol(s7.length, s14.length), s: 'sur les 7 derniers jours', t: 'Simulations IA notées, toute l’équipe' },
        { i: 'star', l: 'Taux de réussite', v: t30 === null ? '–' : t30 + ' %', e: t30 === null ? '' : evol(t30, t60, true), s: 'simulations notées 70 ou plus', t: 'Part des simulations des 30 derniers jours notées 70/100 ou plus' },
        { i: 'database', l: 'Consommation IA', v: nb(mois), e: '', s: 'requêtes Claude ce mois' + (part === null ? '' : ' · ' + part + ' % du mois dernier'), barre: part === null ? null : Math.min(100, part), t: 'Requêtes envoyées à Claude (simulations, assistants, rédaction) depuis le 1er du mois' },
      ];
    }
    return '<section class="card bsceo-c bsceo-hero"><span class="bsceo-terre" aria-hidden="true"></span>' +
      '<div class="bsceo-hero-t"><span class="bsceo-badge">' + ic('award', 14) + 'Vue d’ensemble CEO</span>' +
      '<h1>' + (new Date().getHours() >= 18 ? 'Bonsoir' : 'Bonjour') + (n ? ' ' + esc(n) : '') + ',</h1><p>Voici un aperçu de la performance de votre entreprise aujourd’hui.</p></div>' +
      '<blockquote class="bsceo-citation">Les meilleures équipes ne sont pas les plus grandes, mais celles qui apprennent le plus vite.<cite>Blackstart AI</cite></blockquote>' +
      '<div class="bsceo-kpis">' + (d ? k.map(function (x) {
        return '<div class="bsceo-kpi" title="' + esc(x.t) + '"><span class="bsceo-kpi-ic">' + ic(x.i, 20) + '</span><div><small>' + esc(x.l) + '</small><b>' + x.v + x.e + '</b>' +
          (x.barre != null ? '<i class="bsceo-jauge"><i style="width:' + x.barre + '%"></i></i>' : '') + '<span>' + esc(x.s) + '</span></div></div>';
      }).join('') : '<p class="bsceo-charge">' + (S.err ? esc(S.err) : BlackStartLoader.mini({ texte: 'Chargement des chiffres de l’équipe…', taille: 26 })) + '</p>') + '</div></section>';
  }

  function zoneIA() {
    var d = S.d, now = Date.now(), points = [];
    if (d) {
      var s7 = simsEntre(now - 7 * J, now).length, s14 = simsEntre(now - 14 * J, now - 7 * J).length;
      points.push(s7 || s14 ? 'Simulations cette semaine : ' + s7 + (s14 ? ' (' + (s7 >= s14 ? '+' : '') + Math.round((s7 - s14) / s14 * 100) + ' %)' : '') : 'Aucune simulation cette semaine : lancez l’équipe sur Simulations IA');
      var faibles = d.membres.filter(function (m) { var l = notes(simsEntre(now - 30 * J, now, m.id)); return l.length && moyenne(l) < 60; }).length;
      points.push(faibles + ' membre' + (faibles > 1 ? 's' : '') + ' à accompagner (score < 60)');
      var ps = prospects(), j = jour(), retard = ps.filter(function (p) { return p.prochaineRelance && p.prochaineRelance < j && ['client_signe', 'perdu', 'resilie'].indexOf(p.statut) < 0; }).length;
      points.push(retard ? retard + ' relance' + (retard > 1 ? 's' : '') + ' en retard sur les prospects' : 'Aucune relance en retard');
      points.push('Requêtes Claude ce mois : ' + nb(d.ia.mois));
    }
    var etatIa = S.ia === null ? '' : S.ia ? '<span class="bsceo-ligne on">En ligne</span>' : '<span class="bsceo-ligne">Clé Claude à coller</span>';
    return '<section class="card bsceo-c bsceo-ia"><div class="bsceo-tete"><span class="bsceo-logo">' + ic('sparkles', 16) + '</span><h2>Assistant IA</h2>' + etatIa + '</div>' +
      '<div class="bsceo-ia-box"><p>Voici les points clés à surveiller cette semaine :</p><ul>' + points.map(function (x) { return '<li>' + esc(x).replace(/ (%|:)/g, '\u00a0$1') + '</li>'; }).join('') + '</ul>' +
      '<a class="btn btn-primary btn-sm bsceo-rapport" href="#/dashboard">Voir le rapport détaillé' + ic('ceo-fleche', 15) + '</a></div>' +
      '<form class="bsceo-q"><input name="q" maxlength="600" placeholder="Posez une question à votre assistant…" aria-label="Question pour l’assistant CEO" value="' + esc(S.q) + '"><button type="submit" class="btn btn-primary" aria-label="Envoyer à l’assistant CEO">' + ic('send', 16) + '</button></form></section>';
  }

  // Courbes lissées (Bézier) ; les jours sans donnée coupent la courbe.
  function courbe(pts) {
    var out = '', prev = null;
    pts.forEach(function (p) {
      if (!p) { prev = null; return; }
      if (!prev) out += 'M' + p[0].toFixed(1) + ' ' + p[1].toFixed(1);
      else { var cx = (prev[0] + p[0]) / 2; out += 'C' + cx.toFixed(1) + ' ' + prev[1].toFixed(1) + ' ' + cx.toFixed(1) + ' ' + p[1].toFixed(1) + ' ' + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }
      prev = p;
    });
    return out;
  }
  function seriesPerf(n) {
    var jours = [], i, ap = appels();
    for (i = n - 1; i >= 0; i--) jours.push(decale(-i));
    return jours.map(function (dj) {
      var sims = ((S.d && S.d.simulations) || []).filter(function (s) { return jour(new Date(ms(s.at))) === dj; });
      var a = ap.filter(function (c) { return c.date === dj; }), joints = a.filter(function (c) { return c.outcome && c.outcome !== 'injoignable'; });
      var rdv = joints.filter(function (c) { return c.outcome === 'rdv_pris'; }).length;
      return { d: dj, v: [moyenne(notes(sims)), a.length ? Math.round(joints.length / a.length * 100) : null, joints.length ? Math.round(rdv / joints.length * 100) : null], n: [sims.length, a.length, rdv] };
    });
  }
  // Largeur utile d'un encart : les graphiques sont dessinés à l'échelle 1, leurs textes et leurs tubes gardent leur taille.
  function largeur(nom) {
    var el = racine && racine.querySelector('[data-z=' + nom + ']'); if (!el) return 360;
    var st = getComputedStyle(el), w = el.clientWidth - (parseFloat(st.paddingLeft) || 0) - (parseFloat(st.paddingRight) || 0);
    return w > 200 ? Math.round(w) : 360;
  }
  // Hauteur utile : le graphique remplit la carte quand sa voisine est plus haute (le dessin, posé en absolu, ne la pousse pas).
  function hauteur(nom, min) {
    var g = racine && racine.querySelector('[data-z=' + nom + '] .bsceo-graph');
    return g ? Math.min(420, Math.max(min, g.clientHeight)) : min;
  }
  // Cadre invisible du groupe filtré : sans lui, une courbe toute plate n'aurait pas de hauteur et le filtre l'effacerait.
  function cadre(W, H) { return '<rect width="' + W + '" height="' + H + '" fill="none"/>'; }
  function zonePerf() {
    var n = S.perf, l = seriesPerf(n), W = largeur('perf'), H = hauteur('perf', 208), G = 30, B = 26, T = 10;
    var x = function (k) { return G + 6 + k * (W - G - 16) / Math.max(1, n - 1); }, y = function (v) { return T + (100 - v) / 100 * (H - B - T); };
    var vide = l.every(function (j) { return j.v.every(function (v) { return v === null; }); });
    var grille = [0, 25, 50, 75, 100].map(function (v) { return '<line x1="' + G + '" x2="' + W + '" y1="' + y(v) + '" y2="' + y(v) + '" class="bsceo-grille"/><text x="' + (G - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '</text>'; }).join('');
    var pas = n > 7 ? Math.ceil(n / Math.max(3, Math.floor((W - G) / 62))) : Math.ceil(n * 50 / (W - G));
    var axe = l.map(function (j, k) { return (n - 1 - k) % pas ? '' : '<text x="' + x(k).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (k === n - 1 ? 'end' : 'middle') + '"' + (k === n - 1 ? ' dx="8"' : '') + '>' + esc(new Date(j.d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })) + '</text>'; }).join('');
    var traits = '', reperes = '';
    SERIES.forEach(function (s, si) {
      var pts = l.map(function (j, k) { return j.v[si] === null ? null : [x(k), y(j.v[si])]; });
      traits += '<path d="' + courbe(pts) + '" fill="none" stroke="' + s[1] + '" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>';
      // Un repère par jour sur une semaine ; sur un mois, seulement les jours isolés, que la courbe ne relie pas.
      pts.forEach(function (p, k) { if (p && (n <= 7 || (!pts[k - 1] && !pts[k + 1]))) reperes += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="4" fill="#fff" stroke="' + s[1] + '" stroke-width="2.4"/>'; });
    });
    var sv = S.survol >= 0 && S.survol < n ? l[S.survol] : null;
    var bulle = sv ? '<div class="bsceo-bulle" style="left:' + Math.min(Math.max(x(S.survol), 82), W - 82).toFixed(0) + 'px"><b>' + esc(new Date(sv.d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long' })) + '</b>' +
      SERIES.map(function (s, si) { return '<span><i style="background:' + s[1] + '"></i>' + s[0] + '<b>' + (sv.v[si] === null ? '–' : sv.v[si] + ' %') + '</b></span>'; }).join('') + '</div>' : '';
    return '<div class="bsceo-tete">' + ic('chart-line', 18) + '<h2>Performance des équipes</h2><select data-f="perf" aria-label="Période"><option value="7"' + (n === 7 ? ' selected' : '') + '>7 derniers jours</option><option value="30"' + (n === 30 ? ' selected' : '') + '>30 derniers jours</option></select></div>' +
      '<div class="bsceo-legende">' + SERIES.map(function (s, si) { return '<span title="' + ['Note moyenne des simulations IA', 'Part des appels où le contact a décroché', 'Part des appels décrochés qui donnent un rendez-vous'][si] + '"><i style="background:' + s[1] + '"></i>' + s[0] + '</span>'; }).join('') + '</div>' +
      '<div class="bsceo-graph" data-graph="perf"><svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Note des simulations, appels décrochés et rendez-vous par jour, en pourcentage">' + grille + axe +
      (sv ? '<line x1="' + x(S.survol) + '" x2="' + x(S.survol) + '" y1="' + T + '" y2="' + (H - B) + '" class="bsceo-curseur"/>' : '') + '<g class="vs-fil">' + cadre(W, H) + traits + '</g>' + reperes + '</svg>' + bulle +
      (vide ? '<p class="bsceo-vide-g">Pas encore de simulation ni d’appel sur la période.</p>' : '') + '</div>';
  }

  function donut(parts, total) {
    return '<svg viewBox="0 0 160 160" class="bsceo-donut" role="img" aria-label="' + total + ' simulations">' + window.bsGraphiques.anneau(parts) + '</svg>';
  }
  function zoneFormations() {
    var d0 = new Date(); d0.setDate(1); d0.setHours(0, 0, 0, 0);
    var l = simsEntre(d0.getTime(), Date.now() + 60000), total = l.length;
    var parts = FAMILLES.map(function (f) { return { l: f[1], c: f[2], n: l.filter(function (s) { return s.famille === f[0]; }).length }; });
    return '<div class="bsceo-tete">' + ic('chart-pie', 18) + '<h2>Répartition des formations</h2><span class="bsceo-puce">Ce mois-ci</span></div>' +
      '<div class="bsceo-forma"><div class="bsceo-donut-w">' + donut(parts, total) + '<div><b>' + nb(total) + '</b><span>simulation' + (total > 1 ? 's' : '') + '</span></div></div>' +
      '<ul>' + parts.map(function (p) { return '<li><i style="background:' + p.c + '"></i>' + esc(p.l) + '<b>' + (total ? Math.round(p.n / total * 100) : 0) + '\u00a0%</b></li>'; }).join('') + '</ul></div>' +
      (total ? '' : '<a class="bsceo-lien" href="#/entrainement">Lancer une simulation IA' + ic('ceo-fleche', 14) + '</a>');
  }

  function zoneActivite() {
    var d = S.d, l = [];
    if (d) {
      d.simulations.slice(0, 12).forEach(function (s) { l.push({ t: ms(s.at), m: membre(s.userId), x: 'a terminé une simulation', b: s.note + ' / 100', bon: s.note >= 70, sous: s.titre }); });
      var titres = {}; ((window.bsFormation && window.bsFormation.modules) || []).forEach(function (m) { if (m && m.f) titres[m.f] = m.t; });
      d.formation.forEach(function (f) { if (f.vuLe) l.push({ t: ms(f.vuLe), m: membre(f.userId), x: 'a complété un module de formation', b: f.quiz == null ? '' : 'Quiz ' + f.quiz + '/10', bon: f.quiz >= 7, sous: titres[f.module] || '' }); });
      d.membres.forEach(function (m) { l.push({ t: ms(m.creeLe), m: m, x: 'a rejoint l’équipe', b: '', sous: m.poste || '' }); });
    }
    l = l.filter(function (a) { return a.m && a.t && a.t <= Date.now() + 60000; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 5);
    return '<div class="bsceo-tete">' + ic('activity', 18) + '<h2>Activité récente</h2></div>' +
      (l.length ? '<ul class="bsceo-act">' + l.map(function (a) {
        return '<li>' + avatar(a.m, 36) + '<div><b>' + esc(a.m.name) + '</b><span>' + esc(a.x) + (a.sous ? ' · ' + esc(a.sous) : '') + '</span><small>' + esc(ilya(a.t)) + '</small></div>' + (a.b ? '<em class="' + (a.bon ? 'bon' : '') + '">' + esc(a.b) + '</em>' : '') + '</li>';
      }).join('') + '</ul>' : d ? '<p class="bsceo-vide">Les simulations, formations et arrivées de l’équipe apparaîtront ici.</p>' : BlackStartLoader.zone('Chargement de l’activité…'));
  }

  function duree(s) { s = Math.round(s); return s >= 60 ? Math.floor(s / 60) + 'm ' + deux(s % 60) + 's' : s + 's'; }
  function zoneEvolution() {
    var now = Date.now(), d30 = decale(-29), d60 = decale(-59), ap = appels();
    var cur = ap.filter(function (c) { return c.date >= d30; }), av = ap.filter(function (c) { return c.date >= d60 && c.date < d30; });
    var dur = function (l) { var x = l.map(function (c) { return Number(c.duration) || 0; }).filter(function (v) { return v > 0; }); return x.length ? x.reduce(function (a, b) { return a + b; }, 0) / x.length : null; };
    var taux = function (l) { return l.length ? Math.round(l.filter(function (c) { return c.outcome === 'rdv_pris'; }).length / l.length * 100) : null; };
    var signes = function (l) { return l.filter(function (c) { return c.outcome === 'client_signe'; }).length; };
    var sc = moyenne(notes(simsEntre(now - 30 * J, now))), scAv = moyenne(notes(simsEntre(now - 60 * J, now - 30 * J)));
    var du1 = dur(cur), du0 = dur(av), t1 = taux(cur), t0 = taux(av);
    var tuiles = [
      ['Score moyen', sc === null ? '–' : sc + ' %', sc === null ? '' : evol(sc, scAv, true), 'Note moyenne des simulations IA sur 30 jours'],
      ['Durée d’appel', du1 === null ? '–' : duree(du1), du1 === null ? '' : evol(du1, du0), 'Appels avec une durée enregistrée, 30 jours'],
      ['Conversion', t1 === null ? '–' : t1 + ' %', t1 === null ? '' : evol(t1, t0, true), 'Appels qui donnent un rendez-vous, 30 jours'],
      ['Clients signés', nb(signes(cur)), evol(signes(cur), signes(av)), 'Appels conclus par une signature, 30 jours'],
    ];
    // Courbe : note moyenne des simulations par jour sur 30 jours.
    var jours = [], i;
    for (i = 29; i >= 0; i--) jours.push(decale(-i));
    var v = jours.map(function (dj) { return moyenne(notes(((S.d && S.d.simulations) || []).filter(function (s) { return jour(new Date(ms(s.at))) === dj; }))); });
    var W = largeur('evo'), H = hauteur('evo', 168), G = 40, B = 26, T = 10, x = function (k) { return G + 4 + k * (W - G - 14) / 29; }, y = function (q) { return T + (100 - q) / 100 * (H - B - T); };
    var pts = v.map(function (q, k) { return q === null ? null : [x(k), y(q)]; }), defs = pts.filter(Boolean);
    var lisse = courbe(defs), aire = defs.length > 1 ? lisse + ' L' + defs[defs.length - 1][0].toFixed(1) + ' ' + (H - B) + ' L' + defs[0][0].toFixed(1) + ' ' + (H - B) + ' Z' : '';
    var dernier = defs[defs.length - 1], kSv = S.survolEvo >= 0 && v[S.survolEvo] !== null ? S.survolEvo : -1;
    if (kSv < 0 && S.survolEvo >= 0) { var best = -1; v.forEach(function (q, k) { if (q !== null && (best < 0 || Math.abs(k - S.survolEvo) < Math.abs(best - S.survolEvo))) best = k; }); kSv = best; }
    var vise = kSv >= 0 ? pts[kSv] : dernier;
    var grille = [0, 25, 50, 75, 100].map(function (q) { return '<line x1="' + G + '" x2="' + W + '" y1="' + y(q) + '" y2="' + y(q) + '" class="bsceo-grille"/><text x="' + (G - 8) + '" y="' + (y(q) + 4) + '" text-anchor="end">' + q + ' %</text>'; }).join('');
    var pas = Math.max(5, Math.ceil(29 / Math.max(2, Math.floor((W - G) / 66))));
    var axe = jours.map(function (dj, k) { return (29 - k) % pas ? '' : '<text x="' + x(k).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (k === 29 ? 'end' : 'middle') + '"' + (k === 29 ? ' dx="8"' : '') + '>' + esc(new Date(dj + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })) + '</text>'; }).join('');
    return '<div class="bsceo-tete">' + ic('chart-spline', 18) + '<h2>Évolution des performances</h2><span class="bsceo-puce">30 jours</span></div>' +
      '<div class="bsceo-tuiles">' + tuiles.map(function (t) { return '<div title="' + esc(t[3]) + '"><small>' + esc(t[0]) + '</small><b>' + t[1] + '</b>' + (t[2] || '<em class="bsceo-ev nul">&nbsp;</em>') + '</div>'; }).join('') + '</div>' +
      '<div class="bsceo-graph" data-graph="evo"><svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Score moyen des simulations par jour sur 30 jours">' +
      '<defs><linearGradient id="bsceoAire" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--vs-a)" stop-opacity=".3"/><stop offset="1" stop-color="var(--vs-a)" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="bsceoFil" gradientUnits="userSpaceOnUse" x1="' + G + '" y1="0" x2="' + W + '" y2="0"><stop offset="0" stop-color="var(--vs-a)"/><stop offset="1" stop-color="var(--vs-b)"/></linearGradient></defs>' + grille + axe +
      (aire ? '<path d="' + aire + '" fill="url(#bsceoAire)"/>' : '') + '<g class="vs-fil">' + cadre(W, H) + '<path d="' + lisse + '" fill="none" stroke="url(#bsceoFil)" stroke-width="5.4" stroke-linecap="round" stroke-linejoin="round"/></g>' +
      (vise ? '<circle cx="' + vise[0].toFixed(1) + '" cy="' + vise[1].toFixed(1) + '" r="6" fill="#fff" stroke="var(--vs-b)" stroke-width="3"/>' : '') + '</svg>' +
      (kSv >= 0 ? '<div class="bsceo-bulle" style="left:' + Math.min(Math.max(x(kSv), 82), W - 82).toFixed(0) + 'px"><b>' + esc(new Date(jours[kSv] + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })) + '</b><span>Score moyen<b>' + v[kSv] + ' %</b></span></div>' : '') +
      (defs.length ? '' : '<p class="bsceo-vide-g">La courbe se remplit avec les simulations notées.</p>') + '</div>';
  }

  var POSTES = [[/vent|commerc|sales|clos|business|bdr|sdr/i, 'users', 'var(--vg-1)'], [/market|commun|content/i, 'megaphone', 'var(--vg-3)'], [/produit|product|tech|dev/i, 'package', 'var(--vg-2)'],
    [/support|service|client|succ/i, 'headset', 'var(--vg-4)'], [/direct|ceo|fond|gérant|manag|chef|respons/i, 'briefcase', 'var(--vg-5)']];
  function zoneDepartements() {
    var d = S.d, now = Date.now(), g = {};
    if (d) d.membres.forEach(function (m) { var k = (m.poste || (m.role === 'admin' ? 'Direction' : 'Équipe')).trim(); (g[k] = g[k] || []).push(m); });
    var l = Object.keys(g).map(function (k) {
      var ids = g[k].map(function (m) { return m.id; });
      var cur = notes(simsEntre(now - 30 * J, now).filter(function (s) { return ids.indexOf(s.userId) >= 0; })), av = notes(simsEntre(now - 60 * J, now - 30 * J).filter(function (s) { return ids.indexOf(s.userId) >= 0; }));
      var st = POSTES.filter(function (p) { return p[0].test(k); })[0] || [null, 'users-round', 'var(--vg-6)'];
      return { k: k, n: g[k].length, v: moyenne(cur), av: moyenne(av), i: st[1], c: st[2] };
    }).sort(function (a, b) { return b.n - a.n || (b.v || 0) - (a.v || 0); }).slice(0, 5);
    return '<div class="bsceo-tete">' + ic('building', 18) + '<h2>Répartition par département</h2><span class="bsceo-puce">30 jours</span></div>' +
      (l.length ? '<ul class="bsceo-dep">' + l.map(function (x) {
        return '<li><span class="bsceo-dep-ic" style="--c:' + x.c + '">' + ic(x.i, 18) + '</span><div><b>' + esc(x.k) + '</b><small>' + x.n + ' membre' + (x.n > 1 ? 's' : '') + '</small></div>' +
          '<i class="bsceo-barre"><i style="width:' + (x.v || 0) + '%"></i></i><strong>' + (x.v === null ? '–' : x.v + ' %') + '</strong>' + (x.v === null ? '<em class="bsceo-ev nul">&nbsp;</em>' : evol(x.v, x.av, true)) + '</li>';
      }).join('') + '</ul><p class="bsceo-note">Score moyen des simulations par poste (organigramme).</p>' : BlackStartLoader.zone('Chargement des départements…'));
  }

  function zoneObjectifs() {
    var o = reglages(), deb = jour(debutSemaine()), mois = jour().slice(0, 7), ap = appels();
    var sem = ap.filter(function (c) { return c.date >= deb; }), rdv = sem.filter(function (c) { return c.outcome === 'rdv_pris'; }).length;
    var ca = ap.filter(function (c) { return c.outcome === 'client_signe' && String(c.date).slice(0, 7) === mois; }).reduce(function (a, c) { return a + (Number(c.dealValue) || 0); }, 0);
    var nbMod = modulesFormation(), d = S.d, formes = null;
    if (d && nbMod) {
      var vus = {};
      d.formation.forEach(function (f) { if (f.vuLe) vus[f.userId] = (vus[f.userId] || 0) + 1; });
      formes = d.membres.length ? Math.round(d.membres.filter(function (m) { return (vus[m.id] || 0) >= nbMod; }).length / d.membres.length * 100) : 0;
    }
    var pct = function (a, b) { return b ? Math.min(100, Math.round(a / b * 100)) : 0; };
    var pr = pct(rdv, o.rdv);
    var items = [
      ['Appels de la semaine', pct(sem.length, o.appels), nb(sem.length) + ' / ' + nb(o.appels)],
      ['Chiffre d’affaires du mois', pct(ca, o.ca), nb(ca) + ' € / ' + nb(o.ca) + ' €'],
    ];
    if (formes !== null) items.push(['Former 100 % de l’équipe', formes, formes + ' % formés']);
    return '<div class="bsceo-tete">' + ic('target', 18) + '<h2>Objectifs &amp; progression</h2><a class="bsceo-voir" href="#/settings">Modifier' + ic('ceo-fleche', 13) + '</a></div>' +
      '<div class="bsceo-obj-main"><span class="bsceo-obj-ic">' + ic('target', 22) + '</span><div><small>Objectif de la semaine</small><b>' + nb(o.rdv) + ' rendez-vous obtenus en appel</b>' +
      '<i class="bsceo-barre grand"><i style="width:' + pr + '%"></i></i><span>' + rdv + ' / ' + o.rdv + ' rendez-vous</span></div><strong>' + pr + ' %</strong></div>' +
      '<ul class="bsceo-obj">' + items.map(function (x) {
        return '<li><span class="bsceo-ok' + (x[1] >= 100 ? ' fini' : x[1] > 0 ? ' encours' : '') + '">' + ic(x[1] >= 100 ? 'circle-check' : 'loader-circle', 17) + '</span><span>' + esc(x[0]) + '<small>' + esc(x[2]) + '</small></span><b>' + x[1] + ' %</b></li>';
      }).join('') + '</ul>';
  }

  // Portrait entouré de son anneau de verre : la note moyenne des simulations sur 30 jours.
  function portrait(m, v) {
    var R = 36, C = 2 * Math.PI * R, l = v ? v / 100 * C : 0;
    return '<span class="bsceo-portrait"><svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="' + R + '" class="vs-rigole" stroke-width="7"/>' +
      (l ? '<circle cx="42" cy="42" r="' + R + '" class="vs-fil" fill="none" stroke="url(#vsAccent)" stroke-width="7" stroke-linecap="round" stroke-dasharray="' + Math.max(.1, l - (v < 100 ? 7 : 0)).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-84 42 42)"/>' : '') + '</svg>' + avatar(m, 52) + '</span>';
  }
  function zoneEquipes() {
    var d = S.d, now = Date.now();
    var l = d ? d.membres.map(function (m) {
      var cur = notes(simsEntre(now - 30 * J, now, m.id)), av = notes(simsEntre(now - 60 * J, now - 30 * J, m.id));
      return { m: m, v: moyenne(cur), av: moyenne(av), n: cur.length };
    }).sort(function (a, b) { return (b.v == null ? -1 : b.v) - (a.v == null ? -1 : a.v) || b.n - a.n; }) : [];
    return '<div class="bsceo-tete">' + ic('crown', 18) + '<h2>Vos équipes en un coup d’œil</h2><a class="bsceo-voir" href="#/messages" data-act="organigramme">Voir tous les membres' + ic('ceo-fleche', 13) + '</a></div>' +
      (l.length ? '<div class="bsceo-eq">' + l.slice(0, 5).map(function (x) {
        var moi = USER && x.m.id === USER.id;
        return '<div class="bsceo-membre">' + portrait(x.m, x.v) + '<div class="bsceo-membre-t"><b title="' + esc(x.m.name) + '">' + esc(x.m.name) + '</b><small>' + esc(x.m.poste || (x.m.role === 'admin' ? 'Administrateur' : 'Membre')) + '</small></div>' +
          '<div class="bsceo-membre-b">' + (x.v == null ? '<small>pas de simulation</small>' : '<b>' + x.v + '\u00a0%</b>' + evol(x.v, x.av, true)) + '</div>' +
          '<button type="button" class="bsceo-rond" ' + (moi ? 'data-act="organigramme" aria-label="Voir l’organigramme"' : 'data-ecrire="' + esc(x.m.id) + '" aria-label="Écrire à ' + esc(x.m.name) + '"') + '>' + ic('ceo-fleche', 14) + '</button></div>';
      }).join('') + '</div>' : BlackStartLoader.zone('Chargement de l’équipe…'));
  }

  function zoneOffre() {
    return '<span class="bsceo-voix" aria-hidden="true"></span>' +
      '<div class="bsceo-offre-t"><h2>Passez au niveau supérieur</h2><p>Entraînez toute l’équipe avec Blackstart AI Sales Intelligence : appels vocaux avec des prospects IA, analyse de chaque appel et coaching.</p>' +
      '<a class="btn btn-primary bsceo-offre-btn" href="' + SALES + '" target="_blank" rel="noopener">Voir les options Enterprise' + ic('ceo-fleche', 15) + '</a></div>';
  }

  // ---------------------------------------------------------------- page
  function dessiner() {
    if (!racine || !racine.isConnected) return;
    var garder = racine.querySelector('.bsceo-q input'), focus = garder && document.activeElement === garder;
    if (!racine.querySelector('.bsceo')) {
      racine.innerHTML = '<div class="bsceo">' +
        '<div data-z="hero" class="bsceo-z-hero"></div><div data-z="ia" class="bsceo-z-ia"></div>' +
        '<section class="card bsceo-c" data-z="perf"></section><section class="card bsceo-c" data-z="forma"></section><section class="card bsceo-c bsceo-z-act" data-z="act"></section>' +
        '<section class="card bsceo-c" data-z="evo"></section><section class="card bsceo-c" data-z="dep"></section><section class="card bsceo-c" data-z="obj"></section>' +
        '<section class="card bsceo-c bsceo-z-eq" data-z="eq"></section><section class="card bsceo-c bsceo-offre" data-z="offre"></section></div>';
      racine.querySelector('[data-z=offre]').innerHTML = zoneOffre();
    }
    var z = function (n) { return racine.querySelector('[data-z=' + n + ']'); };
    z('hero').innerHTML = zoneHero();
    if (!focus) z('ia').innerHTML = zoneIA();
    z('perf').innerHTML = zonePerf();
    z('forma').innerHTML = zoneFormations();
    z('act').innerHTML = zoneActivite();
    z('evo').innerHTML = zoneEvolution();
    z('dep').innerHTML = zoneDepartements();
    z('obj').innerHTML = zoneObjectifs();
    z('eq').innerHTML = zoneEquipes();
    // Toutes les cartes en place : les deux courbes prennent la hauteur qui reste dans la leur.
    [['perf', zonePerf], ['evo', zoneEvolution]].forEach(function (g) {
      var svg = z(g[0]).querySelector('.bsceo-graph svg');
      if (svg && Math.abs(hauteur(g[0], 0) - svg.getAttribute('height')) > 2) z(g[0]).innerHTML = g[1]();
    });
  }
  function brancher(el) {
    el.addEventListener('change', function (ev) { var t = ev.target; if (t.dataset && t.dataset.f === 'perf') { S.perf = Number(t.value) || 7; S.survol = -1; dessiner(); } });
    el.addEventListener('input', function (ev) { if (ev.target.name === 'q' && ev.target.closest('.bsceo-q')) S.q = ev.target.value; });
    el.addEventListener('submit', function (ev) {
      var f = ev.target.closest('.bsceo-q'); if (!f) return;
      ev.preventDefault();
      var q = (f.querySelector('input').value || '').trim(), A = window.bsAssistants;
      if (!q || !A) return;
      // Question posée à l'Assistant CEO, réponse sur la page des assistants.
      try { localStorage.setItem('bs-assistants-choisi', 'ceo'); } catch (e) { /* facultatif */ }
      if (A.etat) A.etat().choisi = 'ceo';
      A.envoyer('ceo', q);
      S.q = ''; location.hash = '#/assistants';
    });
    el.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-ecrire],[data-act]'); if (!b || !el.contains(b)) return;
      if (b.dataset.ecrire && window.bsMessages && window.bsMessages.ecrireA) { ev.preventDefault(); window.bsMessages.ecrireA(b.dataset.ecrire); return; }
      if (b.dataset.act === 'organigramme' && window.bsMessages && window.bsMessages.organigramme) { ev.preventDefault(); window.bsMessages.organigramme(); }
    });
    el.addEventListener('pointermove', function (ev) {
      var g = ev.target.closest && ev.target.closest('[data-graph]');
      if (!g) return;
      var r = g.getBoundingClientRect(), perf = g.dataset.graph === 'perf', n = perf ? S.perf : 30, G = perf ? 36 : 44;
      var k = Math.round((ev.clientX - r.left - G) / Math.max(1, r.width - G - 10) * (n - 1));
      k = Math.max(0, Math.min(n - 1, k));
      if (g.dataset.graph === 'perf' && k !== S.survol) { S.survol = k; racine.querySelector('[data-z=perf]').innerHTML = zonePerf(); }
      if (g.dataset.graph === 'evo' && k !== S.survolEvo) { S.survolEvo = k; racine.querySelector('[data-z=evo]').innerHTML = zoneEvolution(); }
    });
    el.addEventListener('pointerleave', function () {
      if (S.survol >= 0) { S.survol = -1; var p = racine.querySelector('[data-z=perf]'); if (p) p.innerHTML = zonePerf(); }
      if (S.survolEvo >= 0) { S.survolEvo = -1; var e = racine.querySelector('[data-z=evo]'); if (e) e.innerHTML = zoneEvolution(); }
    });
  }

  // Monté par la page Aujourd'hui (administrateurs) : se recharge à chaque visite et suit les prospects du CRM.
  function monter(el) {
    if (!el || !USER || USER.role !== 'admin') return false;
    css();
    if (racine !== el) {
      racine = el; brancher(el);
      var large = el.clientWidth;
      if (window.ResizeObserver) new ResizeObserver(function () { if (el.clientWidth && el.clientWidth !== large) { large = el.clientWidth; rafraichir(); } }).observe(el);
    }
    dessiner(); charger();
    return true;
  }
  var minuteur = 0;
  function rafraichir() { clearTimeout(minuteur); minuteur = setTimeout(dessiner, 250); }

  var cssFait = false;
  function css() {
    if (cssFait) return; cssFait = true;
    var st = document.createElement('style'); st.id = 'bs-ceo-css';
    st.textContent = [
      '.bsceo{--ligne:var(--vs-ligne,var(--border));display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,.94fr);gap:18px;margin-bottom:26px}',
      '.bsceo-z-hero{grid-column:1/3;display:flex}.bsceo-z-ia{display:flex}.bsceo-z-eq{grid-column:1/3}',
      '.bsceo-c{position:relative;display:flex;flex-direction:column;padding:20px 22px!important;min-width:0}',
      '.bsceo-tete{display:flex;align-items:center;gap:10px;margin-bottom:14px;color:var(--text)}.bsceo-tete>.ic{color:var(--neon,var(--accent))}',
      '.bsceo-tete h2{margin:0;font-size:16px;line-height:1.2;font-weight:700;flex:1;min-width:0}',
      '.bsceo-tete select,.bsceo-puce{font:inherit;font-size:12.5px;font-weight:550;color:var(--text);background:var(--surface);border:1px solid var(--ligne);border-radius:10px;padding:6px 10px}',
      '.bsceo-voir,.bsceo-lien{font-size:13px;font-weight:600;color:var(--accent-text);text-decoration:none;display:inline-flex;align-items:center;gap:5px;white-space:nowrap}.bsceo-lien{margin-top:12px}',
      // Bandeau : la Terre vue de l'espace (images calculées en 3D, de jour en clair et de nuit en sombre), le texte sur la partie calme.
      '.bsceo-hero.bsceo-c{flex:1;overflow:hidden;isolation:isolate;display:grid;grid-template-columns:minmax(0,1fr) minmax(190px,.34fr);grid-template-rows:1fr auto;gap:18px;min-height:404px;padding:26px!important;background:linear-gradient(115deg,#040e26 40%,#17417e)!important}',
      'html[data-scheme="light"] .bsceo-hero{background:linear-gradient(115deg,#fff 40%,#cfe4ff)!important}',
      '.bsceo-terre{position:absolute;inset:0;z-index:-1;background:url(/verre/v1/terre-nuit.webp) 100% 0/cover no-repeat}',
      'html[data-scheme="light"] .bsceo-terre{background-image:linear-gradient(90deg,#fff 26%,rgb(255 255 255/0) 52%),url(/verre/v1/terre-jour.webp);background-size:auto,cover}',
      '.bsceo-hero-t{min-width:0}.bsceo-hero h1{margin:16px 0 8px;font-family:var(--display);font-size:clamp(32px,3.1vw,46px);font-weight:700;letter-spacing:-.045em;line-height:1.05;color:var(--text)}.bsceo-hero p{margin:0;max-width:20em;color:var(--text);font-size:15.5px;line-height:1.5}',
      '.bsceo-badge{display:inline-flex;align-items:center;gap:7px;font-size:12.5px;font-weight:650;color:var(--text);padding:7px 13px;border-radius:999px;border:1px solid var(--ligne);background:color-mix(in srgb,var(--surface) 78%,transparent)}',
      '.bsceo-citation{align-self:start;justify-self:end;margin:0;max-width:250px;padding:15px 17px;font-size:13.5px;font-weight:550;line-height:1.5;color:var(--text)}',
      '.bsceo-citation cite{display:block;margin-top:8px;font-style:normal;font-size:12px;font-weight:500;color:var(--text-2)}.bsceo-citation cite::before{content:"— "}',
      '.bsceo-kpis{grid-column:1/-1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;align-self:end}',
      // Plaques de verre posées sur la Terre : assez pleines pour que le texte se lise partout.
      '.bsceo-kpi,.bsceo-citation{border-radius:18px;border:1px solid rgb(255 255 255/.14);background:linear-gradient(160deg,rgb(16 32 74/.78),rgb(10 21 54/.68));box-shadow:inset 0 1px 0 rgb(255 255 255/.16),0 18px 34px -22px rgb(0 0 0/.9);-webkit-backdrop-filter:blur(18px) saturate(1.5);backdrop-filter:blur(18px) saturate(1.5)}',
      'html[data-scheme="light"] :is(.bsceo-kpi,.bsceo-citation){border-color:rgb(255 255 255/.95);background:linear-gradient(160deg,rgb(255 255 255/.93),rgb(255 255 255/.78));box-shadow:0 0 0 1px rgb(40 60 160/.07),0 22px 40px -22px rgb(20 40 130/.42)}',
      '.bsceo-kpi{display:grid;grid-template-columns:minmax(0,1fr) auto;align-content:start;gap:3px 6px;padding:14px;min-width:0}.bsceo-kpi .nul{display:none}',
      '.bsceo-kpi-ic{grid-area:1/2;align-self:start;display:grid;place-items:center;width:38px;height:38px;margin:-2px -3px 0 0;border-radius:13px;color:#fff;background:var(--accent)}.bsceo-kpi>div{display:contents}',
      '.bsceo-kpi small{grid-area:1/1;display:flex;align-items:center;min-height:2.7em;font-size:13px;line-height:1.3;font-weight:600;color:var(--text)}.bsceo-kpi b{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:baseline;column-gap:9px;font-size:30px;line-height:1.1;font-weight:700;letter-spacing:-.045em;color:var(--text);white-space:nowrap}',
      '.bsceo-kpi>div>span{grid-column:1/-1;font-size:12px;line-height:1.4;color:var(--text-2)}.bsceo-jauge{grid-column:1/-1;margin:4px 0}',
      '.bsceo-ev{display:inline-flex;align-items:center;gap:3px;font-size:12px;font-weight:700;font-style:normal;letter-spacing:0;white-space:nowrap;color:var(--good)}.bsceo-ev.down{color:var(--bad)}.bsceo-ev.nul{color:var(--text-3)}',
      '.bsceo-charge{grid-column:1/-1;color:var(--text-2);font-size:13.5px}',
      // Assistant
      '.bsceo-ia{flex:1}.bsceo-logo{display:grid;place-items:center;width:34px;height:34px;border-radius:11px;color:#fff;background:linear-gradient(135deg,var(--vs-a,#3b82f6),var(--vs-b,#6366f1))}',
      '.bsceo-ligne{font-size:12px;font-weight:550;color:var(--text-2);display:inline-flex;align-items:center;gap:6px}.bsceo-ligne::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}.bsceo-ligne.on{color:var(--good)}',
      '.bsceo-ia-box{flex:1;padding:17px 18px;border-radius:16px;border:1px solid var(--ligne);background:color-mix(in srgb,var(--accent) 5%,var(--surface))}',
      '.bsceo-ia-box p{margin:0 0 8px;font-size:14px;font-weight:600;color:var(--text)}.bsceo-ia-box ul{list-style:none;margin:0 0 16px;padding:0;display:grid;gap:7px;font-size:13.5px;line-height:1.45;color:var(--text)}',
      '.bsceo-ia-box li{position:relative;padding-left:17px}.bsceo-ia-box li::before{content:"";position:absolute;left:0;top:.42em;width:8px;height:8px;border-radius:50%;background:radial-gradient(circle at 34% 28%,#fff 0 12%,transparent 34%),linear-gradient(135deg,var(--vs-a,#3b82f6),var(--vs-b,#6366f1))}',
      '.bsceo-rapport{display:inline-flex;align-items:center;gap:7px;text-decoration:none}',
      '.bsceo-q{display:flex;gap:6px;margin-top:14px;padding:6px 6px 6px 15px;border-radius:15px;border:1px solid var(--ligne);background:var(--surface)}.bsceo-q:focus-within{border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft)}',
      '.bsceo-q input{flex:1;min-width:0;border:0;background:none;color:var(--text);font:inherit;font-size:14px;text-overflow:ellipsis;outline:none}.bsceo-q input::placeholder{font-size:12.6px}.bsceo-q .btn{width:38px;height:38px;padding:0;display:grid;place-items:center;border-radius:11px}',
      // Graphiques
      '.bsceo-legende{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:13px;font-weight:550;color:var(--text);margin:-2px 0 10px}.bsceo-legende span{display:inline-flex;align-items:center;gap:7px}',
      '.bsceo-legende i,.bsceo-bulle i,.bsceo-forma li i{flex:none;width:10px;height:10px;border-radius:50%;box-shadow:inset 0 -2px 2px rgb(20 10 70/.22),inset 0 1.5px 1px rgb(255 255 255/.7)}',
      '.bsceo-graph{position:relative;flex:1;min-height:208px}[data-graph=evo]{min-height:168px}.bsceo-graph svg{position:absolute;inset:0;overflow:visible}',
      '.bsceo-graph text{font-size:11.5px;fill:var(--text-2);font-variant-numeric:tabular-nums}.bsceo-grille{stroke:var(--ligne)}.bsceo-curseur{stroke:var(--accent);stroke-opacity:.5;stroke-dasharray:3 4}',
      '.bsceo-bulle{position:absolute;top:0;transform:translateX(-50%);pointer-events:none;z-index:2;min-width:154px;padding:11px 13px;border-radius:14px;font-size:12.5px;color:var(--text);background:var(--surface);border:1px solid var(--ligne);box-shadow:0 20px 40px -18px rgb(10 20 80/.45)}',
      '.bsceo-bulle>b{display:block;margin-bottom:6px}.bsceo-bulle>b::first-letter{text-transform:uppercase}.bsceo-bulle span{display:flex;align-items:center;gap:8px;line-height:1.7}.bsceo-bulle span b{margin-left:auto;padding-left:12px}',
      '.bsceo-vide-g{position:absolute;inset:36% 0 auto 30px;text-align:center;font-size:13px;color:var(--text);margin:0}',
      '.bsceo-vide{font-size:13.5px;color:var(--text-2);margin:6px 0}.bsceo-note{font-size:12px;color:var(--text-2);margin:14px 0 0}',
      // Formations
      '.bsceo-forma{flex:1;display:flex;flex-wrap:wrap;align-content:center;align-items:center;justify-content:center;gap:22px 26px}.bsceo-donut-w{position:relative;flex:none;width:196px;height:196px}.bsceo-donut{display:block;width:100%;height:100%;overflow:visible}',
      '.bsceo-donut-w>div{position:absolute;inset:0;display:grid;place-content:center;text-align:center}.bsceo-donut-w b{font-size:32px;line-height:1;font-weight:700;letter-spacing:-.05em;color:var(--text)}.bsceo-donut-w span{margin-top:4px;font-size:12.5px;color:var(--text-2)}',
      '.bsceo-forma ul{list-style:none;margin:0;padding:0;flex:1 1 210px;min-width:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));gap:11px 22px;font-size:13.5px;color:var(--text)}.bsceo-forma li{display:flex;align-items:center;gap:9px}.bsceo-forma li b{margin-left:auto;white-space:nowrap;font-variant-numeric:tabular-nums}',
      // Activité
      '.bsceo-act{list-style:none;margin:0;padding:0;display:grid;gap:15px}.bsceo-act li{display:flex;align-items:center;gap:12px;min-width:0}.bsceo-act li>div{flex:1;min-width:0}',
      '.bsceo-act b{display:block;font-size:13.5px;color:var(--text)}.bsceo-act li>div>span{display:block;font-size:12.5px;line-height:1.45;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bsceo-act small{font-size:12px;color:var(--text-2)}',
      '.bsceo-act em{flex:none;font-style:normal;font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;color:var(--accent-text);background:var(--accent-soft)}.bsceo-act em.bon{color:var(--good);background:color-mix(in srgb,var(--good) 14%,transparent)}',
      '.bsceo-av{flex:none;display:grid;place-items:center;width:var(--t);height:var(--t);border-radius:50%;overflow:hidden;font-size:calc(var(--t) * .36);font-weight:700;color:#fff;background:linear-gradient(145deg,hsl(var(--h) 62% 58%),hsl(calc(var(--h) + 24) 62% 40%));box-shadow:0 0 0 2px var(--surface),0 6px 12px -5px hsl(var(--h) 60% 40%/.6)}.bsceo-av img{width:100%;height:100%;object-fit:cover}',
      // Évolution
      '.bsceo-tuiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:10px;margin-bottom:16px}.bsceo-tuiles>div{padding:11px 13px;border-radius:14px;border:1px solid var(--ligne);background:color-mix(in srgb,var(--accent) 5%,var(--surface));min-width:0}',
      '.bsceo-tuiles small{display:block;font-size:12.5px;line-height:1.3;color:var(--text)}.bsceo-tuiles b{display:block;white-space:nowrap;font-size:22px;font-weight:700;letter-spacing:-.04em;color:var(--text);margin:3px 0 1px}.bsceo-tuiles .bsceo-ev{display:flex}',
      // Départements
      '.bsceo-dep{list-style:none;margin:0;padding:0;display:grid;gap:15px}.bsceo-dep li{display:grid;grid-template-columns:44px minmax(0,1fr) auto auto;align-items:center;gap:4px 12px}',
      '.bsceo-dep-ic{grid-row:1/3;display:grid;place-items:center;width:44px;height:44px;border-radius:14px;color:#fff;background:var(--c)}.bsceo-dep li>div{display:flex;align-items:baseline;gap:8px;min-width:0}.bsceo-dep .bsceo-barre{grid-area:2/2/3/5}',
      '.bsceo-dep b{font-size:14px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bsceo-dep small{font-size:12px;white-space:nowrap;color:var(--text-2)}.bsceo-dep strong{font-size:14px;color:var(--text);text-align:right;font-variant-numeric:tabular-nums}',
      // Objectifs
      '.bsceo-obj-main{display:flex;align-items:center;gap:14px;padding:16px;border-radius:16px;border:1px solid var(--ligne);background:color-mix(in srgb,var(--accent) 5%,var(--surface))}',
      '.bsceo-obj-ic{flex:none;display:grid;place-items:center;width:50px;height:50px;border-radius:16px;color:#fff;background:var(--accent)}',
      '.bsceo-obj-main>div{flex:1;min-width:0}.bsceo-obj-main small{font-size:12.5px;color:var(--text)}.bsceo-obj-main b{display:block;font-size:15px;line-height:1.3;color:var(--text)}.bsceo-obj-main>div>span{font-size:12.5px;color:var(--text)}.bsceo-obj-main strong{font-size:22px;letter-spacing:-.04em;color:var(--text)}.bsceo-barre.grand{margin:9px 0 7px}',
      '.bsceo-obj{list-style:none;margin:8px 0 0;padding:0;display:grid}.bsceo-obj li{display:flex;align-items:center;gap:12px;padding:11px 2px;font-size:13.5px;color:var(--text)}.bsceo-obj li+li{border-top:1px solid var(--ligne)}',
      '.bsceo-obj li>span:nth-child(2){flex:1;min-width:0;font-weight:550}.bsceo-obj small{display:block;font-size:12px;font-weight:400;color:var(--text-2)}.bsceo-obj li>b{font-size:14px;font-variant-numeric:tabular-nums}',
      '.bsceo-ok{display:grid;place-items:center;color:var(--text-3)}.bsceo-ok.encours{color:var(--warn)}.bsceo-ok.fini{color:var(--good)}',
      // Équipes
      '.bsceo-eq{display:grid;grid-template-columns:repeat(auto-fit,minmax(126px,1fr));gap:12px}',
      '.bsceo-membre{position:relative;display:grid;justify-items:center;align-content:center;gap:11px;min-width:0;padding:18px 10px 15px;border-radius:16px;border:1px solid var(--ligne);background:color-mix(in srgb,var(--accent) 4%,var(--surface));text-align:center}',
      '.bsceo-membre-t{min-width:0;max-width:100%}.bsceo-membre-t b{display:block;font-size:14px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bsceo-membre-t small{display:block;font-size:12px;color:var(--text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.bsceo-membre-b{display:flex;align-items:baseline;justify-content:center;gap:7px;min-height:22px}.bsceo-membre-b>b{font-family:var(--display);font-size:18px;font-weight:700;letter-spacing:-.04em;color:var(--text)}.bsceo-membre-b small{font-size:12px;color:var(--text-2)}',
      '.bsceo-portrait{position:relative;display:grid;place-items:center;width:84px;height:84px;margin-bottom:-2px}.bsceo-portrait svg{position:absolute;inset:0;overflow:visible}',
      '.bsceo-rond{position:absolute;top:9px;right:9px;display:grid;place-items:center;width:28px;height:28px;padding:0;border-radius:50%;border:1px solid var(--ligne);background:var(--surface);color:var(--text);cursor:pointer}.bsceo-rond:hover{border-color:var(--accent);color:var(--accent-text)}',
      // Offre : la voix en verre du SaaS, sur un fond clair de jour et profond de nuit.
      '.bsceo-offre{overflow:hidden;isolation:isolate;align-items:flex-start;min-height:276px}',
      '.bsceo-voix{position:absolute;z-index:-1;right:-6px;bottom:-34px;left:-6px;height:190px;background:url(/verre/v1/voix.webp) 50% 100%/cover no-repeat}html:not([data-scheme="light"]) .bsceo-voix{background-image:url(/verre/v1/voix-nuit.webp)}',
      '.bsceo-offre h2{margin:0 0 8px;font-family:var(--display);font-size:20px;font-weight:700;letter-spacing:-.035em;color:var(--text)}.bsceo-offre p{margin:0 0 14px;font-size:13.5px;line-height:1.5;color:var(--text)}',
      '.bsceo-offre-btn{display:inline-flex;align-items:center;gap:7px;text-decoration:none}',
      '@media (max-width:1280px){.bsceo{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.bsceo-z-hero,.bsceo-z-eq{grid-column:1/-1}}',
      '@media (max-width:760px){.bsceo{grid-template-columns:minmax(0,1fr);gap:14px}.bsceo-hero.bsceo-c{grid-template-columns:1fr;padding:20px!important}.bsceo-citation{display:none}.bsceo-kpis{grid-template-columns:1fr 1fr}' +
      // Sur téléphone, la Terre se lève derrière les chiffres : le bonjour reste sur un fond uni.
      '.bsceo-terre{top:96px;-webkit-mask:linear-gradient(transparent,#000 70px);mask:linear-gradient(transparent,#000 70px)}html[data-scheme="light"] .bsceo-terre{background:url(/verre/v1/terre-jour.webp) 100% 0/cover no-repeat}}',
          ].join('\n');
    document.head.appendChild(st);
  }

  window.bsCeo = { brancher: function () {}, Vue: function () { return null; }, monter: monter, rafraichir: rafraichir, recharger: charger };
})();
