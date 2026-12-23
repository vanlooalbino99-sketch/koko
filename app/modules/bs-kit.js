/* Blackstart CRM : pièces communes des pages.
 *
 * Cartes, chiffres clés, anneau et sa légende, nombres qui changent, panneau latéral, drapeaux : une page se compose avec
 * ces pièces au lieu de refaire les siennes. Le cœur prête ses outils par brancher(), avant d'afficher les pages.
 * Styles : styles/main.css (« Pièces communes »).
 */
(function () {
  'use strict';
  if (window.bsKit) return;
  var N = null, el = null;

  function ic(nom, taille, classe) { return window.bsCoquille.icone(nom, taille, classe); }

  /* ---------------- Textes ---------------- */
  function mot(s) { return window.bsLangue ? window.bsLangue.t(s) : s; } // hors de la page : canevas, fichiers exportés
  function valeur(v) { return window.bsLangue ? window.bsLangue.nombres(v) : v; } // « 34,8 % » dans l'écriture de la langue
  function phrase(modele) { // phrase traduite avec ses valeurs en gras : phrase('Il reste {0} appels', 12)
    var v = Array.prototype.slice.call(arguments, 1);
    return mot(modele).split(/(\{\d\})/).map(function (m) { var k = /^\{(\d)\}$/.exec(m); return k ? el('strong', { translate: 'no' }, valeur(v[k[1]])) : m; });
  }
  function texte(modele) { // la même phrase, sans mise en forme (infobulles)
    var v = Array.prototype.slice.call(arguments, 1);
    return mot(modele).replace(/\{(\d)\}/g, function (_, k) { return valeur(v[k]); });
  }
  function heure(h) { return window.bsLangue && window.bsLangue.langue === 'en' ? h + ':00' : h + ' h'; }
  function part(a, b) { return N.part(a, b).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' %'; }

  /* ---------------- Pays ---------------- */
  var noms = null, couleurs = null;
  function pays(code) {
    if (!code) return '';
    try { noms = noms || new Intl.DisplayNames([window.bsLangue ? window.bsLangue.langue : 'fr'], { type: 'region' }); return noms.of(code) || code; } catch (e) { return code; }
  }
  // Windows n'a pas de drapeaux : il écrit deux lettres à la place. On regarde une fois si le dessin a des couleurs.
  function drapeauxDessines() {
    if (couleurs != null) return couleurs;
    couleurs = false;
    try {
      var c = document.createElement('canvas'), x, d; c.width = c.height = 24;
      x = c.getContext('2d', { willReadFrequently: true });
      x.font = '20px sans-serif'; x.textBaseline = 'top'; x.fillText('\ud83c\uddeb\ud83c\uddf7', 0, 0);
      d = x.getImageData(0, 0, 24, 24).data;
      for (var i = 0; i < d.length && !couleurs; i += 4) couleurs = d[i + 3] > 40 && Math.abs(d[i] - d[i + 2]) > 60;
    } catch (e) { /* canevas refusé : le code du pays suffit */ }
    return couleurs;
  }
  function Drapeau(p) {
    if (!/^[A-Z]{2}$/.test(p.code || '')) return null;
    var dessine = drapeauxDessines();
    return el('span', { class: N.classes('drapeau', !dessine && 'code'), 'aria-hidden': 'true', translate: 'no' },
      dessine ? String.fromCodePoint(0x1f1e6 + p.code.charCodeAt(0) - 65, 0x1f1e6 + p.code.charCodeAt(1) - 65) : p.code);
  }

  /* ---------------- Cartes ---------------- */
  function Carte(p) {
    return el('section', { class: N.classes('card', p.class), 'aria-label': p.titre },
      el('header', { class: 'card-head' },
        el('div', { class: 'card-title-wrap' }, p.icone ? el('span', { class: N.classes('card-icon', p.tuile && 'tuile') }, ic(p.icone, p.tuile ? 19 : 28)) : null,
          el('div', { class: 'min-w-0' }, el('div', { class: 'card-titre' }, el('h2', { class: 'card-title' }, p.titre), p.puce ? el('span', { class: 'puce' }, p.puce) : null), p.sous ? el('p', { class: 'card-sub' }, p.sous) : null)),
        p.actions ? el('div', { class: 'card-actions' }, p.actions) : null),
      p.children);
  }
  function Lien(p) { return el('button', { type: 'button', class: 'lien', onClick: p.onClick }, el('span', {}, p.children), ic('arrowRight', 14)); }

  // Nombre qui change pendant qu'on le regarde : le nouveau arrive d'en bas. Aucun mouvement à l'ouverture de la page.
  function Nombre(p) {
    var r = N.useRef({ valeur: p.value, fois: 0 });
    if (r.current.valeur !== p.value) r.current = { valeur: p.value, fois: r.current.fois + 1 };
    return el('span', { class: 'nombre' }, el('span', { key: r.current.fois, class: r.current.fois ? 'nombre-neuf' : undefined }, p.children == null ? p.value : p.children));
  }
  // Le signe est à part : dans une pastille étroite, la flèche le montre déjà et il ne reste que pour les lecteurs d'écran.
  function signe(n, ecrit) { return el('span', {}, n ? el('span', { class: 'delta-signe' }, n > 0 ? '+' : '−') : null, ecrit); }
  function Evolution(p) {
    var e = p.avant ? N.evolution(p.valeur, p.avant) : null;
    if (e == null) return null;
    var bien = e > 0, nul = e === 0;
    return el('span', { class: N.classes('delta', nul ? 'delta-nul' : bien ? 'delta-good' : 'delta-bad') }, nul ? null : ic(bien ? 'arrow-up' : 'arrow-down', 13),
      e >= 1000 ? '× ' + (p.valeur / p.avant).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) : signe(e, Math.abs(e).toLocaleString('fr-FR') + ' %')); // de 2 à 29 appels : « × 14,5 » se lit mieux que « +1350 % »
  }
  // Avec une icône, l'évolution se range sous elle ; sans icône, elle précède la précision. couleur : celle de la courbe.
  function Chiffre(p) {
    return el('div', { class: N.classes('kpi', 'chiffre', p.icone && 'avec-icone', p.courbe && 'avec-courbe', p.class), title: p.bulle },
      p.icone ? el('span', { class: 'kpi-icon' }, ic(p.icone, 34)) : null,
      el('div', { class: 'kpi-label' }, p.label),
      el('div', { class: 'kpi-value' }, el(Nombre, { value: p.value })),
      p.icone ? el('div', { class: 'chiffre-evolution' }, p.evolution) : null,
      el('div', { class: 'kpi-foot' }, p.icone ? null : p.evolution, el('span', { class: 'kpi-sub' }, p.sub)),
      p.courbe ? el('svg', { class: 'chiffre-courbe', viewBox: '0 0 72 30', 'aria-hidden': 'true', dangerouslySetInnerHTML: { __html: window.bsGraphiques.mini(p.courbe, 72, 30, p.couleur) } }) : null,
      p.children);
  }

  /* ---------------- Anneau et sa légende ---------------- */
  // parts : { id, nom, couleur, n }. Survoler une part, ou sa ligne, isole la même chose des deux côtés.
  // large : la liste passe à droite de l'anneau, avec une barre fine sous chaque ligne.
  function Anneau(p) {
    var v = N.useState(null), vise = v[0], viser = v[1], parts = p.parts.filter(function (x) { return x.n > 0; }), ecrit = p.ecrire || N.nombre;
    var total = N.somme(parts, function (x) { return x.n; }), montre = parts.filter(function (x) { return x.id === vise; })[0];
    var dessin = N.useMemo(function () { return window.bsGraphiques.anneau(parts.map(function (x, i) { return { n: x.n, c: x.couleur, a: 'data-r="' + i + '"' }; })); }, [JSON.stringify(parts)]);
    var rang = montre ? parts.indexOf(montre) : -1, svg = N.useRef(null);
    N.useLayoutEffect(function () {
      if (svg.current) Array.prototype.forEach.call(svg.current.querySelectorAll('[data-r]'), function (x) { x.classList.toggle('en-retrait', rang >= 0 && +x.getAttribute('data-r') !== rang); });
    }, [rang, dessin]);
    function survoler(ev) { var a = ev.target.closest && ev.target.closest('[data-r]'); viser(a ? parts[+a.getAttribute('data-r')].id : null); }
    var tete = parts.slice().sort(function (a, b) { return b.n - a.n; });
    var lecture = [{ k: 'En tête', v: total ? tete[0].nom : '', big: true }, { k: 'Part', v: total ? part(tete[0].n, total) : '' }].concat(tete[1] ? [{ k: 'En 2e position', v: tete[1].nom + ' · ' + ecrit(tete[1].n) }] : []);
    var contenu = [
      el('div', { key: 'a', class: N.classes('anneau', montre && 'vise', !total && 'vide'), 'data-pres-anim': total ? '' : undefined, 'data-pres-ins': total ? JSON.stringify(lecture) : undefined, onMouseLeave: function () { viser(null); } },
        el('svg', { ref: svg, viewBox: '0 0 160 160', role: 'img', 'aria-label': p.label, onMouseOver: survoler, dangerouslySetInnerHTML: { __html: dessin } }),
        el('div', { class: 'anneau-centre' }, montre ? [el('strong', { key: 'v' }, ecrit(montre.n)), el('span', { key: 'n' }, montre.nom)] : [el('strong', { key: 'v' }, ecrit(total)), el('span', { key: 'n' }, total > 1 || !p.unite1 ? p.unite : p.unite1)])),
      total ? el('ul', { key: 'l', class: 'anneau-legende' }, parts.map(function (x) {
        return el('li', { key: x.id, class: vise === x.id ? 'vu' : '', style: { '--c': x.couleur }, onMouseEnter: function () { viser(x.id); }, onMouseLeave: function () { viser(null); } },
          el('span', { class: 'al-nom' }, x.nom), el('span', { class: 'al-valeur' }, ecrit(x.n)), el('b', {}, p.large ? Math.round(N.part(x.n, total)) + ' %' : part(x.n, total)),
          p.large ? el('i', { class: 'al-voie' }, el('i', { style: { width: Math.max(1.5, N.part(x.n, total)) + '%' } })) : null);
      })) : null];
    return p.large ? el('div', { class: 'anneau-large' }, contenu) : contenu;
  }

  // Lignes à barre : un nom, sa barre, son nombre ; la part du total et la précision (bulle) se lisent en survolant.
  function Lignes(p) {
    var total = N.somme(p.lignes, function (x) { return x.n; });
    return el(N.Classement, { format: p.ecrire || N.nombre, onClick: p.onClick, data: p.lignes.map(function (x) {
      return { id: x.id, label: x.nom, value: x.n, color: x.couleur, sub: x.sub, avant: x.avant, apres: x.apres, bulle: [part(x.n, total), x.bulle].filter(Boolean).join(' · ') };
    }) });
  }

  /* ---------------- Panneau latéral ---------------- */
  // Le tiroir du cœur, posé au-dessus de la page entière : Échap et un clic à côté le ferment, le focus revient ensuite.
  function Tiroir(p) {
    var boite = N.useRef(null), fermer = N.useRef(p.onClose);
    fermer.current = p.onClose;
    N.useEffect(function () {
      var avant = document.activeElement, t = boite.current && boite.current.closest('.drawer');
      if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); if (p.label) t.setAttribute('aria-label', mot(p.label)); }
      function clavier(e) { if (e.key === 'Escape') { e.stopPropagation(); fermer.current(); } }
      document.addEventListener('keydown', clavier, true);
      return function () { document.removeEventListener('keydown', clavier, true); if (avant && avant.isConnected && avant.focus) avant.focus({ preventScroll: true }); };
    }, []);
    return N.portail(el(N.Tiroir, { onClose: p.onClose, width: p.width, class: p.class }, el('div', { class: 'tiroir', ref: boite },
      el('div', { class: 'drawer-head' }, el('div', { class: 'grow min-w-0' }, p.tete), el(N.BoutonIcone, { icon: 'x', size: 18, label: 'Fermer', onClick: p.onClose })),
      el('div', { class: 'drawer-body' }, p.children))), document.body);
  }

  window.bsKit = {
    brancher: function (noyau) { N = noyau; el = window.bsCoquille.el; },
    mot: mot, phrase: phrase, texte: texte, heure: heure, part: part, pays: pays,
    Drapeau: Drapeau, Carte: Carte, Lien: Lien, Nombre: Nombre, Evolution: Evolution, signe: signe, Chiffre: Chiffre, Anneau: Anneau, Lignes: Lignes, Tiroir: Tiroir
  };
})();
