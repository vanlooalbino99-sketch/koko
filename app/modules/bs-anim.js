/* Blackstart CRM : apparition des pages, des chiffres et des graphiques.
 *
 * Une page s'installe en un geste court : ses cartes montent de quelques pixels, les chiffres clés comptent jusqu'à leur
 * valeur, les barres poussent depuis l'axe, les courbes se tracent. Ce qui est plus bas attend d'être vu. Chaque élément
 * ne joue qu'une fois, en moins d'une seconde ; ensuite plus rien ne bouge.
 * Tout passe par l'API Web Animations : la page dessinée par l'interface n'est jamais modifiée (seul le texte d'un chiffre
 * change pendant qu'il compte). « Réduire les animations » (Réglages, ou le réglage du système) coupe tout.
 */
(function () {
  'use strict';
  if (window.bsAnim) return;

  var DOUX = 'cubic-bezier(.2,.7,.2,1)', TRACE = 'cubic-bezier(.5,.05,.25,1)';
  function calme() { return window.bsCoquille ? window.bsCoquille.calme() : matchMedia('(prefers-reduced-motion: reduce)').matches; }
  // « backwards » : après son mouvement, l'élément n'en garde aucune trace (une transformation qui reste décalerait les
  // fenêtres posées dessus).
  function jouer(el, images, duree, retard, allure) {
    if (el && el.animate) el.animate(images, { duration: duree, delay: retard || 0, easing: allure || DOUX, fill: 'backwards' });
  }
  function chacun(liste, f) { Array.prototype.forEach.call(liste, f); }
  function paraitre(el, retard) { jouer(el, [{ opacity: 0 }, { opacity: 1 }], 320, retard); }

  /* ---------------- Chiffres ---------------- */
  // Le premier nombre du texte compte de zéro à sa valeur, dans l'écriture de la langue : 1 234,5 ou 1,234.5.
  function compter(el, retard, duree) {
    var noeuds = el && document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n;
    while (noeuds && (n = noeuds.nextNode())) if (/\d/.test(n.data)) break;
    if (!n || n.bsCompte) return;
    var m = /\d[\d\s\u00a0\u202f.,]*\d|\d/.exec(n.data), brut = m[0], fin = n.data, avant = fin.slice(0, m.index), apres = fin.slice(m.index + brut.length);
    var virgule = /(?:^|[^\d])\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(brut) || /^\d+\.\d+$/.test(brut) ? '.' : ',';
    var parts = brut.split(virgule), dec = parts.length > 1 ? parts[1].length : 0, cible = parseFloat(parts[0].replace(/\D/g, '') + '.' + (parts[1] || '0'));
    if (!(cible > 1) || /\d\s*[:/]\s*\d/.test(fin)) return; // une heure ou une date ne compte pas
    var groupe = (parts[0].match(/\D/) || [''])[0], debut = 0, ecrit;
    function ecrire(v) {
      var s = v.toFixed(dec).split('.');
      return avant + (groupe ? s[0].replace(/\B(?=(\d{3})+$)/g, groupe) : s[0]) + (dec ? virgule + s[1] : '') + apres;
    }
    n.bsCompte = true; n.data = ecrit = ecrire(0);
    function image(t) {
      if (n.data !== ecrit) { n.bsCompte = false; return; } // l'interface a changé la valeur entre-temps
      debut = debut || t;
      var k = Math.min(1, (t - debut) / duree);
      n.data = ecrit = k === 1 ? fin : ecrire(cible * (1 - Math.pow(1 - k, 4)));
      if (k < 1) requestAnimationFrame(image); else n.bsCompte = false;
    }
    setTimeout(function () { requestAnimationFrame(image); }, retard || 0);
  }

  /* ---------------- Graphiques ---------------- */
  function tracer(trait, duree, retard) {
    var l = 0; try { l = trait.getTotalLength(); } catch (e) { /* tracé absent de la page */ }
    if (l) jouer(trait, [{ strokeDasharray: l + ' ' + l, strokeDashoffset: l }, { strokeDasharray: l + ' ' + l, strokeDashoffset: 0 }], duree, retard, TRACE);
  }
  function graphique(c, r) {
    var barres = c.querySelectorAll('.bs-cat'), trait = c.querySelector('.g-trait'), n = barres.length;
    if (n) {
      chacun(barres, function (b, i) { jouer(b, [{ transform: 'scaleY(0)' }, { transform: 'none' }], 460, r + 260 * i / n); });
      chacun(c.querySelectorAll('.bs-trends > *, .bs-val, .g-objectif'), function (x) { paraitre(x, r + 480); });
    } else if (trait) {
      tracer(trait, 760, r);
      jouer(c.querySelector('[data-bs-area]'), [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], 760, r, TRACE);
      chacun(c.querySelectorAll('.g-point, .bs-val'), function (x) { paraitre(x, r + 620); });
    }
  }
  function classement(el, r) {
    chacun(el.querySelectorAll('.hbar-fill'), function (b, i) { jouer(b, [{ clipPath: 'inset(0 100% 0 0 round 4px)' }, { clipPath: 'inset(0 0 0 0 round 4px)' }], 520, r + Math.min(i, 8) * 32); });
  }
  function entonnoir(el, r) {
    var debout = el.classList.contains('debout');
    jouer(el.querySelector('.flux'), [{ clipPath: debout ? 'inset(-20px -20px 100% -20px)' : 'inset(-20px 100% -20px -20px)' }, { clipPath: 'inset(-20px -20px -20px -20px)' }], 760, r, TRACE);
  }
  function anneau(el, r) { jouer(el.querySelector('svg'), [{ opacity: 0, transform: 'rotate(-38deg) scale(.94)' }, { opacity: 1, transform: 'none' }], 640, r); }
  function objectif(el, r) {
    var a = el.querySelector('.ring-arc'), d = a && (a.getAttribute('stroke-dasharray') || '').split(' ');
    if (d && d[1]) jouer(a, [{ strokeDasharray: '0 ' + d[1] }, { strokeDasharray: d.join(' ') }], 760, r, TRACE);
  }
  var GENRES = [['.chart', graphique], ['.hbars', classement], ['.funnel', entonnoir], ['.anneau', anneau], ['.ring', objectif], ['.kpi', function (el, r) { compter(el.querySelector('.kpi-value'), r, 620); }]];
  var CIBLES = GENRES.map(function (g) { return g[0]; }).join(',');
  function animer(el, retard) { GENRES.some(function (g) { if (el.matches(g[0])) { g[1](el, retard || 0); return true; } }); }

  /* ---------------- Au bon moment ---------------- */
  var vus = new WeakSet(), file = [], attente = 0;
  var regard = new IntersectionObserver(function (l) {
    l.forEach(function (e) { if (e.isIntersecting) { regard.unobserve(e.target); file.push(e.target); } });
    if (file.length && !attente) attente = setTimeout(function () {
      attente = 0;
      file.splice(0).forEach(function (el, i) { animer(el, 60 + Math.min(i, 8) * 40); });
    }, 20);
  }, { threshold: .12 });
  function inscrire(el) {
    if (vus.has(el) || (el.matches('.chart') && !el.querySelector('svg')) || el.closest('#bs-pres')) return; // pas encore dessiné
    vus.add(el);
    if (!calme()) regard.observe(el);
  }
  function chercher(el) {
    if (el.nodeType !== 1) return;
    if (el.matches(CIBLES)) inscrire(el);
    if (el.matches('.chart > svg')) inscrire(el.parentNode);
    chacun(el.querySelectorAll(CIBLES), inscrire);
  }
  // Nouvelle page : ses cartes visibles montent l'une après l'autre.
  var page = null;
  function installer() {
    var main = document.getElementById('main'), neuve = main && main.firstElementChild, n = 0;
    if (!neuve || neuve === page) return;
    page = neuve;
    if (!calme()) chacun(main.querySelectorAll('.card, .kpi'), function (c) {
      if (n > 11 || c.parentNode.closest('.card') || c.getBoundingClientRect().top > innerHeight) return;
      jouer(c, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 380, 26 * n++);
    });
  }

  function demarrer() {
    var racine = document.getElementById('root'), ajouts = [], prevu = 0;
    if (!racine) return;
    new MutationObserver(function (l) {
      l.forEach(function (m) { chacun(m.addedNodes, function (n) { ajouts.push(n); }); });
      if (!prevu) prevu = requestAnimationFrame(function () { prevu = 0; installer(); ajouts.splice(0).forEach(chercher); });
    }).observe(racine, { childList: true, subtree: true });
    installer(); chercher(racine);
  }
  if (document.body) demarrer(); else document.addEventListener('DOMContentLoaded', demarrer);

  window.bsAnim = { animer: animer, jouer: jouer, countUp: compter, CIBLES: CIBLES };
})();
