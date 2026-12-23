/* Blackstart CRM : page « Calendrier » (maquette d'albino, 27 octobre 2026). Remplace l'ancien agenda.
 * Vues Jour / Semaine / Mois, fuseau horaire au choix, mini-calendrier, prochains rendez-vous et statistiques.
 * Les rendez-vous sont les vraies relances des prospects (date + heure) et les tâches à échéance du CRM :
 * un clic sur un rendez-vous ouvre sa fiche, un clic sur un créneau libre (ou « Planifier ») en planifie un.
 * Styles : styles/calendrier.css.
 */
(function () {
  'use strict';
  if (window.bsCalendrier) return;

  // Les dates s'écrivent directement dans la langue choisie (le reste passe par le dictionnaire de bs-langue).
  var EN = !!(window.bsLangue && window.bsLangue.langue === 'en');
  var JOURS = EN ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] : ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  var INITIALES = EN ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  var MOIS = EN ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
    : ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  var MOIS_C = EN ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    : ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  function tr(x) { return window.bsLangue && window.bsLangue.t ? window.bsLangue.t(x) : x; }
  // Couleur de chaque type de rendez-vous, prise dans la palette des graphiques (styles/jetons.css).
  var TONS = { purple: 'var(--g-1)', blue: 'var(--g-5)', orange: 'var(--g-7)', pink: 'var(--g-3)', green: 'var(--g-4)', sky: 'var(--g-9)', amber: 'var(--g-reste)' };
  // Type de rendez-vous selon le statut du prospect : préfixe du titre, icône, étiquette, couleur, durée (min).
  var TYPES = {
    a_appeler: ['Appel', 'phone', 'Prospection', 'blue', 30, 'Appel de prospection'],
    injoignable: ['Rappel', 'phone', 'Relance', 'orange', 30, 'Rappel'],
    rdv_pris: ['Rendez-vous', 'users', 'Rendez-vous', 'purple', 60, 'Rendez-vous client'],
    audit_realise: ['Suivi audit', 'clipboard-check', 'Audit', 'pink', 60, 'Suivi d’audit'],
    proposition_envoyee: ['Suivi proposition', 'file-text', 'Négociation', 'green', 30, 'Suivi de proposition'],
    client_signe: ['Suivi client', 'user-check', 'Client', 'sky', 30, 'Suivi client'],
  };
  var FUSEAUX = [
    ['Indian/Antananarivo', 'Madagascar'], ['Europe/Paris', 'Paris'], ['Europe/Brussels', 'Bruxelles'], ['Europe/Zurich', 'Zurich'],
    ['Europe/London', 'Londres'], ['Africa/Casablanca', 'Casablanca'], ['Africa/Abidjan', 'Abidjan'], ['Africa/Dakar', 'Dakar'],
    ['Africa/Douala', 'Douala'], ['Africa/Kinshasa', 'Kinshasa'], ['Indian/Reunion', 'La Réunion'], ['Indian/Mauritius', 'Maurice'],
    ['America/Montreal', 'Montréal'], ['America/New_York', 'New York'], ['UTC', 'UTC'],
  ];
  var RH = 68; // hauteur d'une heure dans la grille (px)

  var LOCAL = (function () { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; } })();
  var S = { vue: '', curseur: '', mini: '', tz: lire('bs-cal-fuseau') || LOCAL, tout: false };
  var racine = null, desabo = null, minuteur = 0, horloge = 0;

  function lire(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function ecrire(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* facultatif */ } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function deux(n) { return (n < 10 ? '0' : '') + n; }
  function jour(d) { return d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate()); }
  function date(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function plus(s, n) { var d = date(s); d.setDate(d.getDate() + n); return jour(d); }
  function lundi(s) { var d = date(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return jour(d); }
  function hm(min) { return deux(Math.floor(min / 60) % 24) + ':' + deux(min % 60); }
  function majuscule(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function ic(nom, taille, classe) { return window.bsCoquille.svg(nom, taille, classe); }
  function rond(attribut, nom, icone, taille) { return '<button type="button" class="icon-btn" ' + attribut + ' aria-label="' + nom + '" title="' + nom + '">' + ic(icone, taille) + '</button>'; }

  // ---------------------------------------------------------------- fuseau horaire
  var formats = {};
  function parts(tz, ts) {
    var f = formats[tz] || (formats[tz] = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
    var o = {};
    f.formatToParts(new Date(ts)).forEach(function (p) { o[p.type] = p.value; });
    return { d: o.year + '-' + o.month + '-' + o.day, min: (+o.hour % 24) * 60 + +o.minute };
  }
  function decalage(tz, ts) { var p = parts(tz, ts), d = date(p.d); return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 0, p.min) - Math.floor(ts / 60000) * 60000) / 60000); }
  function fuseauValide(tz) { try { parts(tz, Date.now()); return true; } catch (e) { return false; } }
  // Heure locale de l'appareil (celle des relances enregistrées) → jour et minute dans le fuseau choisi.
  function versZone(d, min) {
    if (S.tz === LOCAL) return { d: d, min: min };
    var x = date(d); x.setMinutes(min);
    return parts(S.tz, x.getTime());
  }
  // Créneau du fuseau choisi → jour et heure locales de l'appareil (pour l'enregistrer).
  function versLocal(d, min) {
    if (S.tz === LOCAL) return { d: d, h: hm(min) };
    var x = date(d), g = Date.UTC(x.getFullYear(), x.getMonth(), x.getDate(), 0, min);
    var ts = g - decalage(S.tz, g) * 60000; ts = g - decalage(S.tz, ts) * 60000;
    var l = new Date(ts);
    return { d: jour(l), h: hm(l.getHours() * 60 + l.getMinutes()) };
  }
  function nomFuseau(tz) {
    var o = decalage(tz, Date.now()), signe = o < 0 ? '-' : '+', a = Math.abs(o);
    var ville = (FUSEAUX.filter(function (f) { return f[0] === tz; })[0] || [0, String(tz).split('/').pop().replace(/_/g, ' ')])[1];
    return 'UTC' + signe + deux(Math.floor(a / 60)) + ':' + deux(a % 60) + ' (' + ville + ')';
  }
  function aujourdhui() { return S.tz === LOCAL ? jour(new Date()) : parts(S.tz, Date.now()).d; }
  function maintenant() { return S.tz === LOCAL ? (function (d) { return d.getHours() * 60 + d.getMinutes(); })(new Date()) : parts(S.tz, Date.now()).min; }

  // ---------------------------------------------------------------- données
  function R() { return window.__bsStore || null; }
  function etat() { var r = R(); return r && r.get ? r.get() : {}; }
  function reglages() { return etat().settings || {}; }
  function minutes(h) { var m = /^(\d{1,2}):(\d{2})/.exec(String(h || '')); return m ? Math.min(23, +m[1]) * 60 + Math.min(59, +m[2]) : null; }
  // Tous les rendez-vous du CRM, dans le fuseau choisi.
  function evenements() {
    var st = etat(), out = [], parId = {};
    (st.prospects || []).forEach(function (p) {
      if (!p || p.supprime) return;
      parId[p.id] = p;
      var ty = TYPES[p.statut];
      if (!ty || !p.prochaineRelance) return;
      var m = minutes(p.prochaineRelanceHeure), z = m === null ? { d: p.prochaineRelance, min: null } : versZone(p.prochaineRelance, m);
      out.push({ k: 'p', id: p.id, d: z.d, min: z.min, dur: ty[4], titre: tr(ty[0]) + ' - ' + (p.entreprise || p.contact || 'Prospect'),
        sous: [p.contact && p.entreprise ? p.contact : '', p.ville || p.secteur || ''].filter(Boolean).join(' · '), tag: ty[2], ton: ty[3], ic: ty[1],
        quoi: ty[5], qui: p.entreprise || p.contact || '' });
    });
    (st.tasks || []).forEach(function (t) {
      if (!t || t.done || !t.due) return;
      var m = minutes(t.heure), z = m === null ? { d: t.due, min: null } : versZone(t.due, m), p = t.prospectId && parId[t.prospectId];
      out.push({ k: 't', id: t.id, d: z.d, min: z.min, dur: 30, titre: t.title || 'Tâche', sous: p ? p.entreprise || p.contact || '' : 'Tâche', tag: 'Tâche', ton: 'amber', ic: 'square-check',
        quoi: t.title || 'Tâche', qui: p ? p.entreprise || p.contact || '' : 'Tâche' });
    });
    out.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : (a.min === null ? -1 : a.min) - (b.min === null ? -1 : b.min); });
    return out;
  }
  function parJour(evs) { var o = {}; evs.forEach(function (e) { (o[e.d] = o[e.d] || []).push(e); }); return o; }

  // ---------------------------------------------------------------- dessin
  function titrePeriode() {
    var c = date(S.curseur);
    if (S.vue === 'jour') return majuscule(c.toLocaleDateString(EN ? 'en-GB' : 'fr-FR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }).replace(',', ''));
    if (S.vue === 'mois') return majuscule(MOIS[c.getMonth()]) + ' ' + c.getFullYear();
    var a = date(lundi(S.curseur)), b = date(plus(lundi(S.curseur), 6)), memeMois = a.getMonth() === b.getMonth();
    function dit(d, annee) { return d.getDate() + ' ' + (memeMois ? MOIS : MOIS_C)[d.getMonth()] + (annee ? ' ' + d.getFullYear() : ''); }
    return (memeMois ? a.getDate() : dit(a, a.getFullYear() !== b.getFullYear())) + ' – ' + dit(b, true);
  }
  function couleur(e) { return TONS[e.ton] || TONS.blue; }
  function carte(e, style) {
    return '<button type="button" class="bscal-ev" data-ev="' + e.k + ':' + esc(e.id) + '" style="--t:' + couleur(e) + (style || '') + '" title="' + esc((e.min === null ? '' : hm(e.min) + ' · ') + e.titre + ' · ' + tr(e.tag)) + '"><span class="bscal-ev-t">' +
      (e.min === null ? '<small>Journée</small>' : '<small>' + hm(e.min) + '<s> – ' + hm(e.min + e.dur) + '</s></small>') +
      '<b>' + esc(e.titre) + '</b>' + (e.sous ? '<span>' + esc(e.sous) + '</span>' : '') + '<em>' + esc(e.tag) + '</em></span></button>';
  }
  // Rendez-vous qui se chevauchent : côte à côte.
  function couloirs(l) {
    var fin = [], groupe = [], out = [];
    function clore() { var n = Math.max.apply(null, groupe.map(function (x) { return x.c; })) + 1; groupe.forEach(function (x) { x.n = n; out.push(x); }); groupe = []; fin = []; }
    l.forEach(function (e) {
      var d = e.min, f = e.min + Math.max(e.dur, 60);
      if (groupe.length && fin.every(function (x) { return x <= d; })) clore();
      var c = fin.findIndex(function (x) { return x <= d; }); if (c < 0) { c = fin.length; fin.push(f); } else fin[c] = f;
      groupe.push({ e: e, c: c });
    });
    if (groupe.length) clore();
    return out;
  }
  function grille(jours, evs) {
    var o = reglages(), h0 = Math.max(0, Math.min(23, Number(o.workStart) || 8)), h1 = Math.max(h0, Math.min(23, Number(o.workEnd) || 18));
    var pj = parJour(evs), auj = aujourdhui(), journee = false;
    jours.forEach(function (d) { (pj[d] || []).forEach(function (e) {
      if (e.min === null) { journee = true; return; }
      h0 = Math.min(h0, Math.floor(e.min / 60)); h1 = Math.max(h1, Math.min(23, Math.floor((e.min + Math.max(e.dur, 60) - 1) / 60)));
    }); });
    var n = h1 - h0 + 1, cols = 'grid-template-columns:58px repeat(' + jours.length + ',minmax(0,1fr))';
    var tete = '<div class="bscal-g-tete" style="' + cols + '"><span></span>' + jours.map(function (d) {
      var x = date(d);
      return '<button type="button" class="bscal-jt' + (d === auj ? ' auj' : '') + '" data-jour="' + d + '"><span>' + JOURS[(x.getDay() + 6) % 7] + '</span><b>' + x.getDate() + '</b></button>';
    }).join('') + '</div>';
    var haut = journee ? '<div class="bscal-g-journee" style="' + cols + '"><span>Journée</span>' + jours.map(function (d) {
      return '<div class="' + (d === auj ? 'auj' : '') + '">' + (pj[d] || []).filter(function (e) { return e.min === null; }).map(function (e) {
        return '<button type="button" class="bscal-pastille" data-ev="' + e.k + ':' + esc(e.id) + '" style="--t:' + couleur(e) + '" title="' + esc(e.titre + ' · ' + tr(e.tag)) + '"><i></i><span>' + esc(e.titre) + '</span></button>';
      }).join('') + '</div>';
    }).join('') + '</div>' : '';
    var heures = '';
    for (var h = h0; h <= h1; h++) heures += '<span style="height:' + RH + 'px">' + deux(h) + ':00</span>';
    var corps = '<div class="bscal-g-corps" style="' + cols + '"><div class="bscal-heures">' + heures + '</div>' + jours.map(function (d) {
      var l = (pj[d] || []).filter(function (e) { return e.min !== null; });
      return '<div class="bscal-col' + (d === auj ? ' auj' : '') + '" data-col="' + d + '" data-h0="' + h0 + '" style="height:' + n * RH + 'px;--rh:' + RH + 'px">' +
        couloirs(l).map(function (x) {
          var top = (x.e.min - h0 * 60) / 60 * RH + 3, haut = Math.max(x.e.dur, 60) / 60 * RH - 6;
          return carte(x.e, ';top:' + top.toFixed(1) + 'px;height:' + haut.toFixed(1) + 'px;left:calc(' + (x.c / x.n * 100).toFixed(2) + '% + 4px);width:calc(' + (100 / x.n).toFixed(2) + '% - 8px)');
        }).join('') + (d === auj ? '<i class="bscal-ici" hidden></i>' : '') + '</div>';
    }).join('') + '</div>';
    return '<div class="bscal-g' + (jours.length === 1 ? ' un' : '') + '">' + tete + haut + '<div class="bscal-g-defil">' + corps + '</div></div>';
  }
  function vueMois(evs) {
    var c = date(S.curseur), debut = lundi(jour(new Date(c.getFullYear(), c.getMonth(), 1))), pj = parJour(evs), auj = aujourdhui(), cases = [];
    for (var i = 0; i < 42; i++) {
      var d = plus(debut, i), x = date(d);
      if (i >= 35 && x.getMonth() !== c.getMonth() && i % 7 === 0) break;
      var l = pj[d] || [];
      cases.push('<div class="bscal-mc' + (x.getMonth() !== c.getMonth() ? ' hors' : '') + (d === auj ? ' auj' : '') + '" data-mois-jour="' + d + '"><b>' + x.getDate() + '</b>' +
        l.slice(0, 3).map(function (e) { return '<button type="button" class="bscal-mc-ev" data-ev="' + e.k + ':' + esc(e.id) + '" style="--t:' + couleur(e) + '" title="' + esc(e.titre) + '"><i></i>' + (e.min === null ? '' : '<small>' + hm(e.min) + '</small>') + '<span>' + esc(e.titre) + '</span></button>'; }).join('') +
        (l.length > 3 ? '<span class="bscal-mc-plus">+' + (l.length - 3) + '</span>' : '') + '</div>');
    }
    return '<div class="bscal-m"><div class="bscal-m-tete">' + JOURS.map(function (j) { return '<span>' + j + '</span>'; }).join('') + '</div><div class="bscal-m-g">' + cases.join('') + '</div></div>';
  }
  function miniCal() {
    var m = date(S.mini), debut = lundi(jour(new Date(m.getFullYear(), m.getMonth(), 1))), auj = aujourdhui(), sel = lundi(S.curseur), cases = '';
    for (var i = 0; i < 42; i++) {
      var d = plus(debut, i), x = date(d);
      if (i >= 35 && x.getMonth() !== m.getMonth() && i % 7 === 0) break;
      var dansSem = S.vue !== 'mois' && d >= sel && d < plus(sel, 7);
      cases += '<button type="button" data-mini="' + d + '" class="' + [x.getMonth() !== m.getMonth() ? 'hors' : '', d === auj ? 'auj' : '', d === S.curseur ? 'sel' : '', dansSem ? 'sem' : ''].join(' ').trim() + '">' + x.getDate() + '</button>';
    }
    return '<section class="card bscal-mini"><div class="bscal-titre"><h2>' + majuscule(MOIS[m.getMonth()]) + ' ' + m.getFullYear() + '</h2>' +
      rond('data-mini-nav="-1"', 'Mois précédent', 'chevronLeft', 16) + rond('data-mini-nav="1"', 'Mois suivant', 'chevronRight', 16) + '</div>' +
      '<div class="bscal-mini-g">' + INITIALES.map(function (j) { return '<span>' + j + '</span>'; }).join('') + cases + '</div></section>';
  }
  function prochains(evs) {
    var auj = aujourdhui(), mn = maintenant();
    var l = evs.filter(function (e) { return e.d > auj || (e.d === auj && (e.min === null || e.min >= mn)); });
    var n = S.tout ? 12 : 4;
    return '<section class="card bscal-pro"><div class="bscal-titre"><h2>Prochains rendez-vous</h2>' + (l.length > 4 ? '<button type="button" class="lien" data-act="tout">' + (S.tout ? 'Réduire' : 'Voir tout') + '</button>' : '') + '</div>' +
      (l.length ? '<ul>' + l.slice(0, n).map(function (e) {
        var x = date(e.d), quand = e.d === auj ? '' : EN ? JOURS[(x.getDay() + 6) % 7] + ' ' + x.getDate() + ' ' + MOIS_C[x.getMonth()] : JOURS[(x.getDay() + 6) % 7].toLowerCase() + '. ' + x.getDate() + ' ' + MOIS_C[x.getMonth()];
        return '<li><button type="button" data-ev="' + e.k + ':' + esc(e.id) + '"><i style="--t:' + couleur(e) + '"></i><time>' + (e.min === null ? '' : hm(e.min)) + '</time>' +
          '<span><b>' + esc(e.quoi) + '</b><small>' + esc([e.qui, quand, e.min === null ? 'journée' : ''].filter(Boolean).join(' · ')) + '</small></span></button></li>';
      }).join('') + '</ul>' : '<p class="bscal-vide">Aucun rendez-vous à venir. Touchez un créneau libre pour en planifier un.</p>') + '</section>';
  }
  function stats(evs) {
    var sel = lundi(S.vue === 'semaine' ? S.curseur : aujourdhui()), fin = plus(sel, 7);
    var rdv = evs.filter(function (e) { return e.k === 'p' && e.d >= sel && e.d < fin; }).length;
    var ps = (etat().prospects || []).filter(function (p) { return p && !p.supprime; });
    var actifs = ps.filter(function (p) { return ['perdu', 'resilie'].indexOf(p.statut) < 0; }).length;
    var opp = ps.filter(function (p) { return ['rdv_pris', 'audit_realise', 'proposition_envoyee'].indexOf(p.statut) >= 0; }).length;
    var l = [['calendar-days', rdv, 'rendez-vous cette semaine'], ['users', actifs, 'contacts actifs'], ['trending-up', opp, 'opportunités en cours']];
    return '<section class="card bscal-stats"><div class="bscal-titre"><h2>Statistiques rapides</h2></div><ul>' + l.map(function (x) {
      return '<li>' + ic(x[0], 24) + '<span>' + x[2] + '</span><b>' + x[1].toLocaleString('fr-FR') + '</b></li>';
    }).join('') + '</ul></section>';
  }
  function optionsFuseau() {
    var l = FUSEAUX.slice();
    if (!l.some(function (f) { return f[0] === LOCAL; })) l.unshift([LOCAL, LOCAL.split('/').pop().replace(/_/g, ' ')]);
    if (!l.some(function (f) { return f[0] === S.tz; })) l.unshift([S.tz, S.tz]);
    return l.filter(function (f) { return fuseauValide(f[0]); }).map(function (f) {
      return '<option value="' + esc(f[0]) + '"' + (f[0] === S.tz ? ' selected' : '') + '>' + esc(nomFuseau(f[0])) + '</option>';
    }).join('');
  }
  function dessiner() {
    if (!racine || !racine.isConnected) return;
    var evs = evenements(), defil = racine.querySelector('.bscal-g-defil'), y = defil ? defil.scrollTop : null;
    var jours = S.vue === 'jour' ? [S.curseur] : Array.from({ length: 7 }, function (_, i) { return plus(lundi(S.curseur), i); });
    racine.innerHTML = '<div class="page-head bscal-tete"><div class="page-head-text">' + window.bsCoquille.pageIcone() + '<h1 class="page-title">Calendrier</h1><p class="page-sub">Gérez vos rendez-vous, suivez vos prospects et ne manquez aucune opportunité.</p></div>' +
      '<div class="page-actions"><button type="button" class="btn btn-secondary" data-act="planifier" aria-label="Planifier un rendez-vous">' + ic('plus', 16) + '<span>Planifier</span></button></div></div>' +
      '<div class="bscal"><section class="card bscal-cal"><div class="bscal-barre">' +
      '<div class="bscal-periode">' + (S.curseur !== aujourdhui() ? '<button type="button" class="btn btn-secondary btn-sm" data-act="auj">Aujourd’hui</button>' : '') +
      rond('data-nav="-1"', 'Précédent', 'chevronLeft', 18) + rond('data-nav="1"', 'Suivant', 'chevronRight', 18) +
      '<b>' + esc(titrePeriode()) + '</b><label class="icon-btn bscal-choix-date" title="Aller à une date">' + ic('calendar', 17) + '<input type="date" data-aller value="' + S.curseur + '" aria-label="Aller à une date"></label></div>' +
      '<label class="select-wrap bscal-fuseau"><select class="input select" data-tz aria-label="Fuseau horaire">' + optionsFuseau() + '</select>' + ic('chevronDown', 15, 'select-caret') + '</label>' +
      '<div class="segmented segmented-sm" role="tablist">' + [['jour', 'Jour'], ['semaine', 'Semaine'], ['mois', 'Mois']].map(function (v) {
        return '<button type="button" role="tab" aria-selected="' + (S.vue === v[0]) + '" class="seg' + (S.vue === v[0] ? ' active' : '') + '" data-vue="' + v[0] + '">' + v[1] + '</button>';
      }).join('') + '</div></div>' +
      (S.vue === 'mois' ? vueMois(evs) : grille(jours, evs)) + '</section>' +
      '<aside class="bscal-cote">' + miniCal() + prochains(evs) + stats(evs) + '</aside></div>';
    placerHeure();
    var nd = racine.querySelector('.bscal-g-defil');
    if (nd) {
      if (y !== null) nd.scrollTop = y;
    }
  }

  // Un trait bleu dans la colonne du jour : l'heure qu'il est, dans le fuseau choisi.
  function placerHeure() {
    var trait = racine && racine.isConnected && racine.querySelector('.bscal-ici');
    if (!trait) return;
    var haut = (maintenant() / 60 - Number(trait.parentNode.getAttribute('data-h0'))) * RH;
    trait.hidden = haut < 0 || haut > trait.parentNode.offsetHeight;
    trait.style.top = haut.toFixed(1) + 'px';
  }

  // ---------------------------------------------------------------- actions
  function ouvrir(type, extra) {
    var Y = window.__bsY; if (!Y || !Y.set) return;
    Y.set(function (s) { return { overlays: (s.overlays || []).concat([Object.assign({ key: 'bscal' + Date.now() + Math.random().toString(36).slice(2, 6), type: type }, extra || {})]) }; });
  }
  function aller(d) { S.curseur = d; S.mini = d; dessiner(); }
  function brancher(el) {
    el.addEventListener('click', function (ev) {
      var t = ev.target, b = t.closest('button,[data-col],[data-mois-jour]');
      if (!b || !el.contains(b)) return;
      var d = b.dataset;
      if (d.ev) { var p = d.ev.split(':'), id = d.ev.slice(2); if (p[0] === 'p') ouvrir('prospect', { id: id }); else ouvrir('taskForm', { id: id }); return; }
      if (d.vue) { S.vue = d.vue; ecrire('bs-cal-vue', S.vue); dessiner(); return; }
      if (d.nav) {
        var c = date(S.curseur), n = Number(d.nav);
        if (S.vue === 'jour') c.setDate(c.getDate() + n); else if (S.vue === 'semaine') c.setDate(c.getDate() + 7 * n); else { c.setDate(1); c.setMonth(c.getMonth() + n); }
        aller(jour(c)); return;
      }
      if (d.jour) { S.vue = 'jour'; aller(d.jour); return; }
      if (d.moisJour && !t.closest('.bscal-mc-ev')) { S.vue = 'jour'; aller(d.moisJour); return; }
      if (d.mini) { aller(d.mini); return; }
      if (d.miniNav) { var m = date(S.mini); m.setDate(1); m.setMonth(m.getMonth() + Number(d.miniNav)); S.mini = jour(m); dessiner(); return; }
      if (d.act === 'auj') { aller(aujourdhui()); return; }
      if (d.act === 'tout') { S.tout = !S.tout; dessiner(); return; }
      if (d.act === 'planifier') { ouvrir('schedule', { date: S.curseur < aujourdhui() ? aujourdhui() : S.curseur, heure: '' }); return; }
      if (d.col) {
        // Créneau libre : l'heure touchée, à la demi-heure.
        var r = b.getBoundingClientRect(), min = Number(d.h0) * 60 + Math.floor((ev.clientY - r.top) / RH * 2) * 30;
        var l = versLocal(d.col, Math.max(0, Math.min(23 * 60 + 30, min)));
        ouvrir('schedule', { date: l.d, heure: l.h });
      }
    });
    el.addEventListener('change', function (ev) {
      var t = ev.target;
      if (t.matches('[data-tz]')) { S.tz = fuseauValide(t.value) ? t.value : LOCAL; ecrire('bs-cal-fuseau', S.tz); dessiner(); return; }
      if (t.matches('[data-aller]') && /^\d{4}-\d{2}-\d{2}$/.test(t.value)) aller(t.value);
    });
  }

  function monter(el) {
    if (!el) return;
    if (!horloge) horloge = setInterval(placerHeure, 6e4);
    if (!fuseauValide(S.tz)) S.tz = LOCAL;
    if (!S.vue) S.vue = { jour: 1, semaine: 1, mois: 1 }[lire('bs-cal-vue')] ? lire('bs-cal-vue') : (window.innerWidth < 760 ? 'jour' : 'semaine');
    if (!S.curseur) { S.curseur = aujourdhui(); S.mini = S.curseur; }
    if (racine !== el) { racine = el; brancher(el); }
    dessiner();
    if (desabo) { try { desabo(); } catch (e) { /* déjà fait */ } desabo = null; }
    var r = R();
    if (r && r.subscribe) {
      var avant = null, avantT = null;
      var sub = r.subscribe(function (s) {
        if (!racine || !racine.isConnected) { if (desabo) { desabo(); desabo = null; } return; }
        if (avant === s.prospects && avantT === s.tasks) return;
        avant = s.prospects; avantT = s.tasks; clearTimeout(minuteur); minuteur = setTimeout(dessiner, 150);
      });
      desabo = typeof sub === 'function' ? sub : null;
    }
  }

  window.bsCalendrier = { monter: monter, evenements: evenements, couleur: couleur, etat: function () { return S; } };
})();
