/* Blackstart CRM : mode présentation (bouton « Présenter », ou la touche P sur une page qui a des graphiques).
 *
 * La page ouverte devient un diaporama plein écran : le titre, les chiffres clés, une diapositive par graphique avec ce
 * qu'il faut en retenir (calculé à partir des mêmes données), puis le résumé à copier. Rien n'est inventé : tout vient de
 * la page. Les diapositives sont des copies, la page elle-même ne change pas.
 * Clavier : flèches, Espace (pause), F (plein écran), Début, Échap. Les diapositives défilent seules, sauf en pause.
 *
 * Ce qu'une page peut préciser :
 * - data-pres-large sur une carte : le graphique prend toute la largeur, les points à retenir passent dessous ;
 * - .chart porte ses données dans data-bsc (modules/bs-graphiques.js) ;
 * - data-pres-ins='[{k, v, big, tone}]' : ses propres points à retenir (anneau de modules/bs-kit.js) ;
 * - data-pres-skip : un élément de la carte qui n'a rien à faire sur une diapositive ;
 * - data-pres-carte, data-pres-t, data-pres-s, data-pres-vide, data-pres-kpi, data-pres-val : pages qui ne sont pas
 *   faites de .card et de .kpi.
 * Styles : styles/presentation.css.
 */
(function () {
  'use strict';
  if (window.bsPresentation) return;

  var P = null; // la présentation en cours
  var DUREES = { titre: 6000, chiffres: 9000, graphique: 9000 }; // le temps de lire ; le résumé, lui, reste affiché
  var VISIBLES = '.chart svg, .hbar, .funnel-row, .ring, .anneau:not(.vide), [data-pres-anim]';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function txt(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function tous(el, choix) { return Array.prototype.slice.call(el.querySelectorAll(choix)); }
  function ic(nom, taille) { return window.bsIcones.icon(nom, taille); }
  function json(s) { try { return JSON.parse(s) || null; } catch (e) { return null; } }
  function pct(v, signe) { return (signe && v > 0 ? '+' : '') + v.toLocaleString('fr-FR', { maximumFractionDigits: Math.abs(v) < 10 ? 1 : 0 }) + ' %'; }

  /* ---------------- Ce qu'il faut retenir d'un graphique ---------------- */
  // Une suite de jours, de mois… a un meilleur moment et une évolution ; des catégories ont une première place. Toutes les
  // étiquettes doivent dire la même chose : « Lost / Declined » n'est pas un mois de décembre.
  var TEMPS = [
    [/^de \d+ h|^from \d+ h/i, 'Heure la plus active', null, 'Moyenne par heure'],
    [/lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|monday|tuesday|wednesday|thursday|friday|saturday|sunday/i, 'Meilleur jour', 'Dernier jour vs veille', 'Moyenne par jour'],
    [/\bsem\b|semaine|\bweek\b/i, 'Meilleure semaine', 'Dernière semaine vs précédente', 'Moyenne par semaine'],
    [/^(janv|f[ée]vr|mars|avr|mai|juin|juil|ao[ûu]t|sept|oct|nov|d[ée]c|jan|feb|mar|apr|may|jun|jul|aug|sep)[a-zéû]*\.?( \d{4})?$/i, 'Meilleur mois', 'Dernier mois vs précédent', 'Moyenne par mois']
  ];
  function lireSuite(d, carte) {
    var points = d.d, v = points.map(function (p) { return +(p.v && p.v[0]) || 0; }), n = v.length, haut = v.indexOf(Math.max.apply(null, v)), l = [];
    var ecrit = function (i) { return points[i].f ? String(points[i].f[0]) : v[i].toLocaleString('fr-FR'); }, temps = TEMPS.filter(function (t) { return points.every(function (p) { return t[0].test(p.l); }); })[0];
    var suite = d.s && d.s.length > 1 ? ' · ' + d.s[0] : '';
    if (!(v[haut] > 0)) return l;
    if (d.t === 'line') {
      var debut = v.findIndex(Boolean);
      l.push({ k: 'Aujourd’hui', v: ecrit(n - 1), big: true });
      if (debut < n - 1) l.push(ecart(window.bsKit.texte('Depuis {0}', points[debut].l), v[n - 1], v[debut]));
      l.push(v[n - 1] < v[haut] ? { k: 'Plus haut', v: points[haut].l + ' · ' + ecrit(haut) } : { k: 'Record', v: 'Niveau le plus haut atteint', tone: 'up' });
      return l;
    }
    var montre = function (x) { // même écriture que le graphique : 1 234 €, 1 234
      return /€/.test(ecrit(haut)) ? window.__bsNoyau.argent(x) : x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
    };
    if (/%/.test(ecrit(haut))) { // des taux ne s'additionnent pas
      var vrais = v.filter(function (x) { return x > 0; }), bas = v.indexOf(Math.min.apply(null, vrais));
      l.push({ k: temps ? temps[1] : 'En tête', v: points[haut].l + ' · ' + ecrit(haut), big: true });
      if (vrais.length > 1) l.push({ k: 'Le plus faible', v: points[bas].l + ' · ' + ecrit(bas) });
      return l;
    }
    var total = v.reduce(function (a, b) { return a + b; }, 0), pente = carte.querySelector('.bs-trend-t');
    l.push({ k: (temps ? 'Total sur la période' : 'Total') + suite, v: montre(total), big: true }, { k: temps ? temps[1] : 'En tête', v: points[haut].l + ' · ' + ecrit(haut) });
    if (pente) l.push({ k: 'Tendance', v: txt(pente).replace(/^(Tendances?|Trends?)\s*/, ''), tone: /↗/.test(txt(pente)) ? 'up' : /↘/.test(txt(pente)) ? 'down' : '' });
    // Une dernière période à zéro vient souvent de commencer : la moyenne en dit alors plus long.
    else if (temps && temps[2] && v[n - 2] > 0 && v[n - 1] > 0) l.push(ecart(temps[2], v[n - 1], v[n - 2]));
    else if (temps && n > 1) l.push({ k: temps[3], v: montre(total / n) });
    return l;
  }
  function ecart(nom, apres, avant) { var e = (apres - avant) / avant * 100; return { k: nom, v: pct(e, true), tone: e >= 0 ? 'up' : 'down' }; }
  function lire(carte) {
    var propre = carte.querySelector('[data-pres-ins]'), suite = carte.querySelector('[data-bsc]'), d = suite && json(suite.getAttribute('data-bsc'));
    if (propre) return json(propre.getAttribute('data-pres-ins')) || [];
    if (d && d.d && d.d.length) return lireSuite(d, carte);
    var rangs = tous(carte, '.hbar'), etapes = tous(carte, '.funnel-row'), jauge = carte.querySelector('.ring-value');
    var nom = function (r) { return txt(r.querySelector('.hbar-nom')); }, valeur = function (r) { return Array.prototype.map.call(r.querySelector('.hbar-value').childNodes, function (x) { return x.nodeType === 1 ? ' · ' + txt(x) : x.data; }).join('').replace(/\s+/g, ' ').replace(/^ · /, '').trim(); };
    if (rangs.length) return [{ k: 'En tête', v: nom(rangs[0]), big: true }, { k: 'Valeur', v: valeur(rangs[0]) }].concat(rangs[1] ? [{ k: 'En 2e position', v: nom(rangs[1]) + ' · ' + valeur(rangs[1]) }] : []);
    if (etapes.length > 1) {
      var a = etapes[0], z = etapes[etapes.length - 1], etape = function (r) { return txt(r.querySelector('.funnel-label span')); }, n = function (r) { return +txt(r.querySelector('.funnel-value')).replace(/\D/g, '') || 0; };
      return [{ k: etape(a) + ' → ' + etape(z), v: n(a) ? pct(n(z) / n(a) * 100) : '—', big: true }, { k: etape(a), v: txt(a.querySelector('.funnel-value')) }, { k: etape(z), v: txt(z.querySelector('.funnel-value')) }];
    }
    return jauge ? [{ k: txt(carte.querySelector('.ring-sub')) || 'Progression', v: txt(jauge), big: true }] : [];
  }

  /* ---------------- Diapositives ---------------- */
  function construire(main) {
    var titre = txt(main.querySelector('.page-title, [data-pres-titre]')), l = [{ type: 'titre', titre: titre, sous: txt(main.querySelector('.page-sub, [data-pres-sous]')) }];
    var chiffres = tous(main, '.kpi, [data-pres-kpi]');
    for (var i = 0; i < chiffres.length; i += 6) l.push({ type: 'chiffres', titre: 'Les chiffres clés', noeuds: chiffres.slice(i, i + 6) });
    tous(main, '.card, [data-pres-carte]').forEach(function (c) {
      if (c.matches('.kpi') || !c.querySelector(VISIBLES) || c.querySelector('[data-pres-vide]') || c.querySelector('.card, [data-pres-carte]')) return;
      l.push({ type: 'graphique', titre: txt(c.querySelector('.card-title, [data-pres-t]')), sous: txt(c.querySelector('.card-sub, [data-pres-s]')), carte: c, points: lire(c) });
    });
    l.push({ type: 'resume', titre: 'En résumé' });
    return l;
  }
  function copie(noeud) {
    var c = noeud.cloneNode(true);
    tous(c, '.chart-tip, .bsr-bulle, .card-actions, .field, .stepper, [data-pres-skip]').forEach(function (x) { x.remove(); });
    tous(c, 'button').forEach(function (b) { b.tabIndex = -1; });
    // Un graphique dessiné en pixels s'agrandit avec la diapositive.
    tous(c, '.chart > svg, .flux, [data-pres-anim] > svg').forEach(function (s) {
      var l = +s.getAttribute('width'), h = +s.getAttribute('height');
      if (l && h) { s.setAttribute('viewBox', '0 0 ' + l + ' ' + h); s.removeAttribute('width'); s.removeAttribute('height'); s.style.aspectRatio = l + ' / ' + h; }
      if (l && h && s.closest('.funnel')) s.closest('.funnel').style.setProperty('--r', l / h);
    });
    return c;
  }
  function societe() { var i = window.__bsNoyau.donnees.get().companyInfo; return (i && i.nom) || 'Blackstart AI'; }
  function bouton(role, nom, icone, texte) { return '<button type="button" data-p="' + role + '" title="' + esc(nom) + '"' + (texte ? '' : ' aria-label="' + esc(nom) + '"') + '>' + (icone ? ic(icone, 17) : '') + (texte ? '<span>' + texte + '</span>' : '') + '</button>'; }
  function point(x) { return '<div class="pres-point' + (x.big ? ' grand' + (String(x.v).length > 16 ? ' long' : '') : '') + '"><dt>' + esc(x.k) + '</dt><dd' + (x.tone ? ' class="' + x.tone + '"' : '') + '>' + esc(x.v) + '</dd></div>'; }
  function dessiner(s) {
    var el = document.createElement('section'), jour = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    el.className = 'pres-diapo pres-' + s.type;
    if (s.type === 'titre') {
      el.innerHTML = '<div class="pres-une"><p class="pres-jour">' + esc(jour) + '</p><h1>' + esc(s.titre) + '</h1>' + (s.sous ? '<p class="pres-sous">' + esc(s.sous) + '</p>' : '') +
        '<p class="pres-touches"><span><kbd>→</kbd> <span>Suivante</span></span><span><kbd>Barre d’espace</kbd> <span>Pause</span></span><span><kbd>Échap</kbd> <span>Quitter</span></span></p></div>' +
        '<div class="bscl pres-courbe" style="--bscl-k:' + Math.max(.6, Math.min(innerWidth * .4 / 400, innerHeight * .56 / 300)).toFixed(3) + '">' + window.BlackStartLoader.dessin() + '</div>';
      return el;
    }
    el.innerHTML = '<header><h2>' + esc(s.titre) + '</h2>' + (s.sous ? '<p class="pres-sous">' + esc(s.sous) + '</p>' : '') + '</header>';
    if (s.type === 'chiffres') {
      var grille = document.createElement('div'); grille.className = 'pres-grille'; grille.style.setProperty('--n', s.noeuds.length); grille.setAttribute('data-n', s.noeuds.length);
      s.noeuds.forEach(function (n) { grille.appendChild(copie(n)); });
      el.appendChild(grille);
    } else if (s.type === 'graphique') {
      var corps = document.createElement('div'), viz = document.createElement('div'), large = s.carte.querySelector('.chart > svg, .flux');
      viz.className = 'pres-viz';
      Array.prototype.forEach.call(s.carte.children, function (x) { if (!x.classList.contains('card-head') && !x.hasAttribute('data-pres-skip')) viz.appendChild(copie(x)); });
      corps.className = 'pres-corps' + (large && (s.carte.hasAttribute('data-pres-large') || large.getAttribute('width') / large.getAttribute('height') > 2.4) ? ' large' : '');
      corps.appendChild(viz);
      if (s.points.length) corps.insertAdjacentHTML('beforeend', '<dl class="pres-points">' + s.points.map(point).join('') + '</dl>');
      el.appendChild(corps);
    } else {
      var l = P.diapos.filter(function (x) { return x.points && x.points[0]; });
      el.insertAdjacentHTML('beforeend', '<ul class="pres-bilan' + (l.length > 6 ? ' dense' : '') + '">' + l.map(function (x) {
        return '<li><span>' + esc(x.titre) + '</span><b>' + esc(x.points[0].v) + '</b><small>' + esc(x.points[0].k) + (x.points[1] ? ' · ' + esc(x.points[1].k) + ' : ' + esc(x.points[1].v) : '') + '</small></li>';
      }).join('') + '</ul><div class="pres-suite">' + bouton('copier', 'Copier le résumé', 'copy', 'Copier le résumé') + bouton('debut', 'Revoir la présentation', 'refresh', 'Revoir la présentation') + bouton('fermer', 'Fermer', '', 'Fermer') + '</div>');
      P.resume = P.diapos[0].titre + ' — ' + new Date().toLocaleDateString('fr-FR') + '\n' + l.map(function (x) { return '• ' + x.titre + ' : ' + x.points.slice(0, 2).map(function (y) { return y.k + ' : ' + y.v; }).join(' · '); }).join('\n');
    }
    return el;
  }

  /* ---------------- Déroulement ---------------- */
  function aller(n) {
    if (n < 0 || n >= P.diapos.length || n === P.i) return;
    var sens = n > P.i ? 1 : -1, s = P.diapos[n], el = dessiner(s), avant = P.vue, A = window.bsAnim, calme = window.bsCoquille.calme();
    if (avant && !calme) avant.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(' + -24 * sens + 'px)' }], { duration: 180, easing: 'ease-in', fill: 'forwards' }).onfinish = function () { avant.remove(); };
    else if (avant) avant.remove();
    P.i = n; P.vue = el;
    P.racine.setAttribute('data-type', s.type);
    P.racine.querySelector('.pres-scene').appendChild(el);
    if (!calme) {
      A.jouer(el, [{ opacity: 0, transform: 'translateX(' + 36 * sens + 'px)' }, { opacity: 1, transform: 'none' }], 460, avant ? 120 : 0);
      tous(el, '.pres-une > *, .pres-point, .pres-bilan > li').forEach(function (x, i) { A.jouer(x, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], 460, 220 + i * 70); });
      tous(el, A.CIBLES).forEach(function (x) { A.animer(x, 260); });
      tous(el, '[data-pres-anim]').forEach(function (x) { x.dispatchEvent(new CustomEvent('bs:animer', { bubbles: true, detail: { delay: 260 } })); });
    }
    tous(P.racine, '.pres-etape').forEach(function (e, i) { e.className = 'pres-etape' + (i < n ? ' vue' : i === n ? ' ici' : ''); e.setAttribute('aria-current', String(i === n)); });
    P.racine.querySelector('.pres-rang').textContent = n + 1 + ' / ' + P.diapos.length;
    defiler();
  }
  function defiler() { // la diapositive suivante, une fois celle-ci lue
    clearTimeout(P.delai);
    var trait = P.racine.querySelector('.pres-etape.ici i'), duree = DUREES[P.diapos[P.i].type];
    trait.getAnimations().forEach(function (a) { a.cancel(); });
    if (!P.lecture || !duree) return;
    trait.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: duree, easing: 'linear', fill: 'forwards' });
    P.delai = setTimeout(function () { aller(P.i + 1); }, duree);
  }
  function lecture() {
    P.lecture = !P.lecture;
    var b = P.racine.querySelector('[data-p="lecture"]'), nom = P.lecture ? 'Pause (Espace)' : 'Lecture (Espace)';
    b.innerHTML = ic(P.lecture ? 'pause' : 'play', 17); b.title = nom; b.setAttribute('aria-label', nom);
    defiler();
  }
  function plein() {
    if (document.fullscreenElement) { P.voulu = true; document.exitFullscreen(); }
    else if (P.racine.requestFullscreen) P.racine.requestFullscreen().catch(function () { /* refusé : le diaporama remplit déjà la fenêtre */ });
  }
  function copier() {
    navigator.clipboard.writeText(P.resume).then(function () { var s = P && P.racine.querySelector('[data-p="copier"] span'); if (s) s.textContent = 'Résumé copié'; },
      function () { window.__bsNoyau.avis('Copie refusée par le navigateur', { tone: 'error' }); });
  }
  function eveiller() { // les commandes s'effacent quand la souris ne bouge plus
    clearTimeout(P.repos); P.racine.classList.remove('repos');
    P.repos = setTimeout(function () { if (P) P.racine.classList.add('repos'); }, 3000);
  }
  function possible() { var m = document.getElementById('main'); return !!m && !!m.querySelector(VISIBLES); }
  function ouvrir() {
    var main = document.getElementById('main'), marque = document.querySelector('.brand-mark'), r = document.createElement('div');
    if (P || !possible()) return;
    r.id = 'bs-pres'; r.tabIndex = -1; r.setAttribute('role', 'dialog'); r.setAttribute('aria-modal', 'true'); r.setAttribute('aria-label', 'Mode présentation');
    P = { racine: r, diapos: construire(main), i: -1, lecture: true, focus: document.activeElement };
    r.innerHTML = '<header class="pres-tete"><span class="pres-marque" translate="no">' + (marque ? marque.outerHTML : '') + esc(societe()) + '</span><span class="pres-rang" aria-live="polite"></span></header>' +
      '<div class="pres-scene"></div><footer class="pres-pied"><div class="pres-etapes">' + P.diapos.map(function (d, i) { return '<button type="button" class="pres-etape" data-i="' + i + '" title="' + esc(d.titre) + '" aria-label="' + esc(d.titre) + '"><i></i></button>'; }).join('') + '</div>' +
      '<div class="pres-commandes">' + bouton('avant', 'Précédente (←)', 'chevronLeft') + bouton('lecture', 'Pause (Espace)', 'pause') + bouton('apres', 'Suivante (→)', 'chevronRight') + bouton('plein', 'Plein écran (F)', 'maximize') + bouton('fermer', 'Quitter (Échap)', 'x') + '</div></footer>';
    document.body.appendChild(r); r.focus();
    r.addEventListener('mousemove', eveiller);
    r.addEventListener('click', function (e) {
      var b = e.target.closest('button'), role = b && b.getAttribute('data-p');
      eveiller();
      if (!b) aller(P.i + 1);
      else if (b.hasAttribute('data-i')) aller(+b.getAttribute('data-i'));
      else if (role) ({ avant: function () { aller(P.i - 1); }, apres: function () { aller(P.i + 1); }, debut: function () { aller(0); }, lecture: lecture, plein: plein, copier: copier, fermer: fermer })[role]();
    });
    if (!matchMedia('(hover: none)').matches) plein();
    eveiller(); aller(0);
  }
  function fermer() {
    var r = P.racine, focus = P.focus;
    clearTimeout(P.delai); clearTimeout(P.repos); P = null;
    function rendre() { if (focus && focus.isConnected) focus.focus({ preventScroll: true }); }
    r.classList.add('fin'); setTimeout(function () { r.remove(); }, 200);
    if (document.fullscreenElement === r) document.exitFullscreen().then(rendre, rendre); else rendre(); // en plein écran, la page derrière refuse le focus
  }
  // Échap en plein écran n'est vu que du navigateur : sortir du plein écran termine la présentation, sauf avec F.
  document.addEventListener('fullscreenchange', function () {
    if (!P || document.fullscreenElement) return;
    if (P.voulu) P.voulu = false; else fermer();
  });
  document.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase(), agir;
    if (P) {
      if (k === 'tab' || e.ctrlKey || e.metaKey || e.altKey) return;
      agir = { escape: fermer, arrowright: 1, pagedown: 1, arrowleft: -1, pageup: -1, ' ': lecture, f: plein, home: function () { aller(0); }, end: function () { aller(P.diapos.length - 1); } }[k];
      if (k === 'enter' && !e.target.closest('button')) agir = 1;
      e.stopPropagation(); eveiller();
      if (agir) { e.preventDefault(); if (typeof agir === 'number') aller(P.i + agir); else agir(); }
      return;
    }
    if (k !== 'p' || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (possible() && !document.querySelector('[role="dialog"], .modal, .drawer, .overlay, #bs-amb-zen')) { e.preventDefault(); e.stopPropagation(); ouvrir(); }
  }, true);

  /* ---------------- Bouton « Présenter » dans l'en-tête des pages ---------------- */
  function poser() {
    var tete = document.querySelector('#main .page-head'), b;
    if (!tete || tete.querySelector('.bs-pres-btn') || !possible()) return;
    b = document.createElement('button');
    b.type = 'button'; b.className = 'btn btn-secondary bs-pres-btn'; b.title = 'Mode présentation : diaporama plein écran (touche P)'; b.setAttribute('aria-label', 'Présenter');
    b.innerHTML = ic('play', 16) + '<span>Présenter</span><kbd class="kbd">P</kbd>';
    b.addEventListener('click', ouvrir);
    (tete.querySelector('.page-actions') || tete).appendChild(b);
  }
  function demarrer() {
    var racine = document.getElementById('root'), prevu = 0;
    if (!racine) return;
    new MutationObserver(function () { if (!prevu) prevu = requestAnimationFrame(function () { prevu = 0; poser(); }); }).observe(racine, { childList: true, subtree: true });
    poser();
  }
  if (document.body) demarrer(); else document.addEventListener('DOMContentLoaded', demarrer);

  window.bsPresentation = { ouvrir: ouvrir, lire: lire };
})();
