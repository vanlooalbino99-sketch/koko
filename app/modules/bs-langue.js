/* Blackstart CRM : langue de l'interface (français ou anglais).
 *
 * Le CRM est écrit en français. En anglais, ce module traduit l'affichage à la volée : chaque texte de la page
 * (et les attributs title, placeholder, aria-label, alt) est cherché dans le dictionnaire window.BS_EN
 * (modules/bs-langue-en.js, généré depuis i18n/en/*.txt), puis dans quelques formes avec des nombres, et enfin avec ses
 * nombres remplacés par {0}, {1}… (« 3 fiches sur 12 » est cherché sous la forme « {0} fiches sur {1} »).
 * Les textes saisis (champs, messages de la messagerie, corps des mails, notes) ne sont jamais touchés.
 * Le choix est gardé dans ce navigateur (localStorage « bs-langue ») ; changer de langue recharge la page.
 */
(function () {
  'use strict';
  if (window.bsLangue) return;
  var CLE = 'bs-langue';
  var langue = 'fr';
  try { langue = localStorage.getItem(CLE) === 'en' ? 'en' : 'fr'; } catch (e) { /* stockage bloqué */ }

  function choisir(l) {
    try { localStorage.setItem(CLE, l === 'en' ? 'en' : 'fr'); } catch (e) { /* stockage bloqué */ }
    if (window.BlackStartLoader && document.body) window.BlackStartLoader.plein(); // dans la langue choisie, le temps de recharger
    location.reload();
  }
  var D = null;
  // Formes avec un nombre ou une partie variable : « 3 prospects », « Il y a 2 jours »…
  var MOTIFS = [];
  function motif(re, f) { MOTIFS.push([re, f]); }

  // Signes des devises (bs-devise.js). Les montants arrivent déjà écrits dans la langue de l'interface ; ceux d'un texte
  // enregistré en français (historique d'une fiche) sont convertis ici, sauf les signes d'une ou deux lettres.
  var SIGNES = window.bsDevise.signes, SURS = SIGNES.split('|').filter(function (x) { return !/^[A-Z]{1,2}$/.test(x); }).join('|');

  // Texte du dictionnaire, à la ponctuation près.
  function connu(s) {
    var v = D[s];
    if (typeof v === 'string') return v;
    // Ponctuation à la française : « Statut : » → « Status: », « Chargement… »
    var m = /^(.*?)\s*([:!?;])$/.exec(s);
    if (m && m[1] && typeof D[m[1]] === 'string') return D[m[1]] + m[2];
    m = /^(.*?)(…|\.\.\.|\.)$/.exec(s);
    if (m && m[1] && typeof D[m[1]] === 'string') return D[m[1]] + m[2];
    m = /^([·•—–\-+(]\s*)(.+?)(\s*[)·•])?$/.exec(s);
    return m && typeof D[m[2]] === 'string' ? m[1] + D[m[2]] + (m[3] || '') : null;
  }
  // Phrase avec des nombres, cherchée avec {0}, {1}… à leur place, l'unité (%, €) comprise ou non.
  var CHIFFRE = '(?:(?:' + SIGNES + ')\\s?)?\\d+(?:[\\s.,:]\\d+)*(?:\\s?[kM](?![A-Za-z]))?';
  var PLACES = [new RegExp(CHIFFRE + '(?:\\s?(?:%|' + SURS + ')(?![A-Za-z]))?', 'g'), new RegExp(CHIFFRE, 'g')];
  function gabarit(s) {
    if (!/\d/.test(s)) return null;
    for (var i = 0; i < 2; i++) {
      var v = [], r = connu(s.replace(PLACES[i], function (x) { return '{' + (v.push(x) - 1) + '}'; }));
      if (r != null) return r.replace(/\{(\d+)\}/g, function (_, k) { return chiffres(v[k], true); });
    }
    return null;
  }
  function brut(s) {
    if (!D) return null;
    s = s.replace(/[’‘]/g, "'");
    var v = connu(s);
    if (v == null) v = gabarit(s);
    if (v != null) return v;
    // Morceaux séparés par « · », « • » ou « — » : chacun traduit à part (noms et nombres gardés).
    var sep = / · | • | — | : /.exec(s) && s.split(/( · | • | — | : )/);
    if (sep && sep.length > 1) {
      var fait = false;
      for (var k = 0; k < sep.length; k += 2) { var y = sep[k] && brut(sep[k]); if (y != null) { sep[k] = y; fait = true; } }
      if (fait) return sep.map(function (x) { return x === ' : ' ? ': ' : x; }).join('');
    }
    for (var i = 0; i < MOTIFS.length; i++) {
      var x = MOTIFS[i][0].exec(s);
      if (x) { var r = MOTIFS[i][1].apply(null, x); if (r != null) return r; }
    }
    return null;
  }
  // Nombres à l'anglaise : « 1 234,5 € » → « €1,234.5 », « 34,8 % » → « 34.8% ». Le CRM sépare les milliers par une espace
  // insécable, que personne ne tape : un numéro de téléphone garde ses espaces.
  var NOMBRE = new RegExp('^(?:[\\d\\s.,+\\-−–%×/()→↗↘≈<>:·]|' + SIGNES + ')*(?:[kM]\\s?)?(?:' + SIGNES + ')?(?:/m(?:ois)?)?$');
  var MONTANT = new RegExp('(\\d{1,3}(?:\\s\\d{3})+(?:\\.\\d+)?|\\d[\\d.,]*)\\s?([kM])?\\s?(' + SURS + ')(?![\\dA-Za-z])', 'g');
  var PAR_MOIS = new RegExp('((?:' + SIGNES + ')\\s?[\\d.,]*\\d[kM]?)(\\s?/\\s?)(mois(?![a-z])|m$)', 'g');
  function mensuel(s) { return s.replace(PAR_MOIS, function (_, n, barre, m) { return n + barre + (m === 'm' ? 'mo' : 'month'); }); }
  function chiffres(s, espaces) {
    return mensuel(s.replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2')
      .replace(espaces ? /(\d)\s(?=\d{3}(?!\d))/g : /(\d)[\u00a0\u202f](?=\d{3}(?!\d))/g, '$1,')
      .replace(/(\d)\s%/g, '$1%')
      .replace(MONTANT, function (_, n, k, signe) { return window.bsDevise.avant(signe) + n.replace(/\s/g, ',') + (k || ''); }));
  }
  // Une somme au milieu d'un texte inconnu (« ARR 20 976 € ») prend quand même l'écriture anglaise.
  var SOMME = new RegExp('(^|[^\\d.,])(\\d{1,3}(?:\\s\\d{3})+(?:,\\d{1,2})?|\\d+(?:,\\d{1,2})?)\\s?([kM])?\\s?(' + SURS + ')(?![\\dA-Za-z])', 'g');
  function sommes(s) {
    return mensuel(s.replace(SOMME, function (_, debut, n, k, signe) { return debut + window.bsDevise.avant(signe) + n.replace(/\s/g, ',').replace(/,(\d{1,2})$/, '.$1') + (k || ''); }));
  }
  function nombres(s) { return langue === 'en' && typeof s === 'string' && /\d/.test(s) && NOMBRE.test(s) ? chiffres(s) : s; }

  // Traduit un texte en gardant ses espaces autour ; renvoie le texte tel quel s'il est inconnu.
  function t(s) {
    if (langue !== 'en' || s == null) return s;
    s = String(s);
    var a = /^\s*/.exec(s)[0], z = /\s*$/.exec(s)[0];
    var c = s.slice(a.length, s.length - z.length);
    if (!c || c.indexOf('{{') >= 0) return s; // modèles de messages : texte de l'utilisateur
    if (!/[A-Za-zÀ-ÿ]/.test(c) && !/\d/.test(c)) return s;
    if (/\d/.test(c) && NOMBRE.test(c)) return a + chiffres(c) + z;
    var r = brut(c.replace(/\s+/g, ' '));
    return r == null ? a + sommes(c) + z : a + (/\d/.test(r) ? chiffres(r, /\d[\u00a0\u202f]\d{3}/.test(c)) : r) + z;
  }
  window.bsLangue = { langue: langue, choisir: choisir, t: t, nombres: nombres, motif: motif };
  if (langue !== 'en') return;

  document.documentElement.lang = 'en';
  // Nombres suivis d'un mot connu : « 12 prospects », « 3 relance(s) en retard ».
  motif(new RegExp('^((?:' + SIGNES + ')?\\s?\\d[\\d\\s.,]*)\\s*(%|' + SURS + ')?\\s+(.+)$'), function (_, n, u, reste) {
    var r = n === '0' && !u && !/[sx]$/.test(reste) && brut(reste + 's') || brut(reste); // zéro est au pluriel en anglais : « 0 prospects »
    return r == null ? null : n + (u || '') + ' ' + r;
  });
  // Texte connu suivi d'un nombre ou d'un compte entre parenthèses : « Clients (12) », « Relancer 3 ». Un numéro
  // attaché (« DEV-2026-003 ») n'est pas un compte.
  motif(/^(.*?[^\s\d\-/.#])\s*(\(\d[^)]*\)|\d[\d\s  .,]*)$/, function (_, debut, n) {
    var r = brut(debut); return r == null ? null : r + ' ' + n;
  });
  // Texte connu suivi d'un avancement : « Analyse… 12/41 ».
  motif(/^(.+?…) (\d+\/\d+)$/, function (_, debut, n) { var r = brut(debut); return r == null ? null : r + ' ' + n; });
  motif(/^(Bonjour|Bonsoir|Bon après-midi|Bonne nuit) ([^,.!?:;]{1,40})(,)?$/, function (_, b, x, v) { return D[b] + ' ' + x + (v || ''); });
  motif(/^Assistant IA - (.+)$/, function (_, x) { return 'AI assistant - ' + x; });
  motif(/^Sélectionner (.+)$/, function (_, x) { return 'Select ' + x; });
  motif(/^Appeler (.+)$/, function (_, x) { return 'Call ' + x; });
  motif(/^Ouvrir la fiche de (.+)$/, function (_, x) { return "Open " + x + "'s record"; });
  motif(/^Planifier le (\S+) à (\S+)$/, function (_, d, h) { return 'Schedule on ' + d + ' at ' + h; });
  motif(/^(\d+) sur (\d+) jours$/, function (_, a, b) { return a + ' of ' + b + ' days'; });
  motif(/^(\d+) accepté sur (\d+) décidés?$/, function (_, a, b) { return a + ' accepted out of ' + b + ' decided'; });
  motif(/^Votre question à (.+)$/, function (_, x) { return 'Your question to ' + x; });
  motif(/^Écouter (?:le son )?(.+)$/, function (_, x) { return 'Listen to ' + t(x); });
  motif(/^vérifiée le (.+)$/, function (_, d) { return 'checked on ' + d; });
  motif(/^Icône de « (.+) »$/, function (_, x) { return 'Icon of "' + t(x) + '"'; });
  motif(/^Idées pour « (.+) »$/, function (_, x) { return 'Ideas for "' + t(x) + '"'; });
  motif(/^Connecté à la version équipe(?: \(v(.+)\))?\.$/, function (_, v) { return 'Connected to the team version' + (v ? ' (v' + v + ')' : '') + '.'; });
  motif(/^Trouvez le gérant, les dirigeants et les responsables de (.+) sur LinkedIn : ils arrivent ici, et le décideur devient le contact principal\.$/, function (_, x) { return 'Find the owner, directors and managers of ' + x + ' on LinkedIn: they appear here, and the decision maker becomes the main contact.'; });
  motif(/^Payée le (.+)$/, function (_, d) { return 'Paid on ' + d; });
  motif(/^dernière (\d.*)$/, function (_, d) { return 'last ' + d; });
  motif(/^(.+) \(vous\)$/, function (_, x) { return x + ' (you)'; });
  motif(/^Suspendu le (.+?)(?: par (.+))?$/, function (_, d, x) { return 'Suspended on ' + d + (x ? ' by ' + x : ''); });
  motif(/^(\d\d\/\d\d\/\d{4}) à (\d\d:\d\d)$/, function (_, d, h) { return d + ' at ' + h; });
  motif(/^Aucun compte ne correspond à « (.+) »$/, function (_, x) { return 'No account matches "' + x + '"'; });
  motif(/^Compte de (.+) (suspendu|réactivé)$/, function (_, x, k) { return x + "'s account " + (k === 'suspendu' ? 'suspended' : 'reactivated'); });
  motif(/^Panier moyen (.+)$/, function (_, x) { return 'Average basket ' + t(x); });
  motif(/^Mise à jour le (.+)$/, function (_, d) { return 'Updated on ' + d; });
  motif(/^Marquer « (.+) » comme faite$/, function (_, x) { return 'Mark "' + t(x) + '" as done'; });
  motif(/^Personne d'autre pour l'instant : les membres de « (.+) » sont prévenus et peuvent rejoindre\.$/, function (_, x) { return 'Nobody else for now: the members of "' + t(x) + '" have been notified and can join.'; });
  motif(/^Écrire à (.+?)(…)?$/, function (_, x, e) { return 'Write to ' + t(x) + (e || ''); });
  motif(/^Relancer le devis (\S+)$/, function (_, x) { return 'Chase quote ' + x; });
  motif(/^Relancer la facture (\S+)$/, function (_, x) { return 'Chase invoice ' + x; });
  motif(/^Créée par l'automatisation « (.+) »\.?$/, function (_, x) { var r = brut(x); return 'Created by the automation "' + (r == null ? x : r) + '".'; });
  motif(/^(Facture|Devis) (\S+) (en retard de|sans réponse depuis) (\d+) jours$/, function (_, k, n, q, j) {
    return (k === 'Facture' ? 'Invoice ' : 'Quote ') + n + (q === 'en retard de' ? ' overdue by ' : ' unanswered for ') + j + ' days';
  });
  motif(/^Client sans contact depuis (\d+) jours$/, function (_, j) { return 'Client without contact for ' + j + ' days'; });
  motif(/^, (\S+ %) des prospects deviennent clients\.$/, function (_, x) { return ', ' + x + ' of prospects become clients.'; });
  motif(/^La source est celle de la fiche du prospect\. Dépense = budget mensuel × (\S+) mois\.$/, function (_, x) { return "The source is the one on the prospect's record. Spend = monthly budget × " + x + ' months.'; });
  motif(/^(Tendances?) (.+)$/, function (_, k, x) { return (k === 'Tendance' ? 'Trend ' : 'Trends ') + x.replace(/période/g, 'period').replace(/jour/g, 'day').replace(/semaine/g, 'week').replace(/mois/g, 'month').replace(/créneau/g, 'slot').replace(/\bRDV\b/g, 'Meetings'); });
  motif(/^Mise à jour le (.+)$/, function (_, x) { return 'Updated on ' + x; });
  motif(/^Marquer « (.+) » comme faite$/, function (_, x) { return 'Mark "' + x + '" as done'; });
  motif(/^Nouvelle tâche pour (.+?)(…)?$/, function (_, x, e) { return 'New task for ' + x + (e || ''); });
  motif(/^Notes de la fiche (.+)$/, function (_, x) { return 'Record notes: ' + x; });
  motif(/^(Aujourd'hui|Demain|Hier) à (\S+)$/, function (_, j, h) { return D[j] + ' at ' + h; });
  motif(/^Bonjour ! Je suis (.+), votre assistant IA\.$/, function (_, x) { return "Hello! I'm " + x + ', your AI assistant.'; });
  // Date d'une relance, le jour étant déjà en anglais : « Friday 18 December à 11:00 (en retard) ».
  motif(/^((?:[A-Z][a-z]+ )?\d\d? [A-Z][a-z]+(?: \d{4})?)(?: à (\d\d?:\d\d))?( \(en retard\))?$/, function (_, j, h, r) { return h || r ? j + (h ? ' at ' + h : '') + (r ? ' (overdue)' : '') : null; });
  motif(/^secteur (.+)$/, function (_, x) { var r = brut(x); return 'sector ' + (r == null ? x : r); });
  motif(/^(.+) \/ mois$/, function (_, x) { return x + ' / month'; });
  motif(/^Semaine du (.+)$/, function (_, x) { return 'Week of ' + x; });
  motif(/^Ciblez davantage le secteur (.+)$/, function (_, x) { var r = brut(x); return 'Focus more on the ' + (r == null ? x : r) + ' sector'; });
  motif(/^Ce secteur présente un taux de conversion de (\S+) %, soit \+(\d+) pts au-dessus de la moyenne\.$/, function (_, a, b) { return 'This sector converts at ' + a + '%, ' + b + ' pts above average.'; });
  motif(/^Privilégiez les appels entre (\d+)h et (\d+)h$/, function (_, a, b) { return 'Favour calls between ' + a + ':00 and ' + b + ':00'; });
  motif(/^Ce créneau génère (\S+) % de réponses en plus que la moyenne\.$/, function (_, x) { return 'This time slot gets ' + x + '% more answers than average.'; });
  motif(/^(\d+) h – (\d+) h$/, function (_, a, b) { return a + ':00 – ' + b + ':00'; });
  motif(/^(\d+) \/ (\d+) rendez-vous$/, function (_, a, b) { return a + ' / ' + b + ' meetings'; });
  motif(/^(\d+ \/ \d+) (.+)$/, function (_, n, x) { var r = brut(x); return r == null ? null : n + ' ' + r; });
  motif(/^(\d+) j$/, function (_, n) { return n + ' d'; });
  motif(/^(\d+) derniers jours$/, function (_, n) { return 'Last ' + n + ' days'; });
  motif(new RegExp('^Objectif ((?:' + SIGNES + ')?\\s?\\d[\\d\\s.,]*[kM]?\\s?(?:' + SURS + '|%)?)$'), function (_, x) { return 'Goal ' + x; });
  motif(/^(\S+) sur (\S+)$/, function (_, a, b) { return /\d/.test(a) && /\d/.test(b) ? a + ' of ' + b : null; });
  motif(/^(Module|Tuto) (\d+) sur (\d+)( ·)?$/, function (_, k, a, b, p) { return (k === 'Tuto' ? 'Tutorial ' : 'Module ') + a + ' of ' + b + (p || ''); });
  // Messages posés par le serveur dans les conversations.
  motif(/^(.+) a créé le groupe « (.+) »$/, function (_, a, g) { return a + ' created the group “' + g + '”'; });
  motif(/^(.+) a lancé une visio$/, function (_, a) { return a + ' started a video call'; });
  motif(/^Visio terminée \((\d+) min\)$/, function (_, n) { return 'Video call ended (' + n + ' min)'; });
  motif(/^depuis le (.+)$/, function (_, x) { return 'since ' + x; });
  motif(/^[Ii]l y a (\d+) (min|minutes?|h|heures?|j|jours?|semaines?|mois|ans?)$/, function (_, n, u) {
    var U = { min: 'min', minute: 'minute', minutes: 'minutes', h: 'h', heure: 'hour', heures: 'hours', j: 'd', jour: 'day', jours: 'days', semaine: 'week', semaines: 'weeks', mois: n > 1 ? 'months' : 'month', an: 'year', ans: 'years' };
    return n + ' ' + U[u] + ' ago';
  });
  motif(/^Dans (\d+) (min|minutes?|h|heures?|jours?|semaines?|mois)$/, function (_, n, u) {
    var U = { min: 'min', minute: 'minute', minutes: 'minutes', h: 'h', heure: 'hour', heures: 'hours', jour: 'day', jours: 'days', semaine: 'week', semaines: 'weeks', mois: n > 1 ? 'months' : 'month' };
    return 'In ' + n + ' ' + U[u];
  });

  // Dates et heures en anglais.
  var FR = /^fr(-|$)/i;
  function loc(l) { return (l == null || (typeof l === 'string' && FR.test(l)) || (Array.isArray(l) && FR.test(l[0] || ''))) ? 'en-GB' : l; }
  function mois(s) { return s.replace(/\bSept\b/, 'Sep'); } // trois lettres, comme les onze autres
  ['toLocaleDateString', 'toLocaleTimeString', 'toLocaleString'].forEach(function (k) {
    var f = Date.prototype[k];
    Date.prototype[k] = function (l, o) { return mois(f.call(this, loc(l), o)); };
  });
  var DTF = Intl.DateTimeFormat;
  var DTF2 = function (l, o) { return new DTF(loc(l), o); };
  DTF2.prototype = DTF.prototype; DTF2.supportedLocalesOf = DTF.supportedLocalesOf;
  Intl.DateTimeFormat = DTF2;
  if (Intl.RelativeTimeFormat) {
    var RTF = Intl.RelativeTimeFormat;
    var RTF2 = function (l, o) { return new RTF(loc(l), o); };
    RTF2.prototype = RTF.prototype; RTF2.supportedLocalesOf = RTF.supportedLocalesOf;
    Intl.RelativeTimeFormat = RTF2;
  }
  ['alert', 'confirm', 'prompt'].forEach(function (k) {
    var f = window[k];
    window[k] = function (msg, def) { return f.call(window, t(msg), def); };
  });

  // Zones jamais traduites : ce que les gens écrivent ou reçoivent.
  var IGNORE = 'script,style,textarea,[contenteditable=""],[contenteditable=true],.bsm-txt,.bsm-auteur,code,pre,[translate=no],.notranslate,[data-brut]';
  var ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  function ignore(el) { return !!(el && el.closest && el.closest(IGNORE)); }
  // Ce que ce module vient d'écrire n'est pas du français : « Analyser » donne « Analyse », qui donnerait à son tour « Analytics ».
  var ecrits = new WeakMap();
  function texte(n) {
    var p = n.parentNode;
    if (!p || p.nodeType !== 1 || ignore(p) || ecrits.get(n) === n.data) return;
    var v = n.data, r = t(v);
    if (r !== v) { ecrits.set(n, r); n.data = r; }
  }
  function attrs(el) {
    if (el.tagName !== 'TEXTAREA' && ignore(el)) return;
    var deja = ecrits.get(el);
    for (var i = 0; i < ATTRS.length; i++) {
      var v = el.getAttribute(ATTRS[i]);
      if (!v || deja && deja[ATTRS[i]] === v) continue;
      var r = t(v);
      if (r === v) continue;
      if (!deja) ecrits.set(el, deja = {});
      deja[ATTRS[i]] = r; el.setAttribute(ATTRS[i], r);
    }
    if (el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit') && el.value) { var w = t(el.value); if (w !== el.value) el.value = w; }
  }
  function arbre(racine) {
    if (racine.nodeType === 3) { texte(racine); return; }
    if (racine.nodeType !== 1 && racine.nodeType !== 9 && racine.nodeType !== 11) return;
    if (racine.nodeType === 1) { attrs(racine); if (ignore(racine)) return; }
    var w = document.createTreeWalker(racine, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        if (n.nodeType !== 1 || !n.matches(IGNORE)) return NodeFilter.FILTER_ACCEPT;
        if (n.tagName === 'TEXTAREA') attrs(n);
        return NodeFilter.FILTER_REJECT;
      },
    });
    var n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) texte(n); else attrs(n); }
  }
  var obs = new MutationObserver(function (list) {
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.type === 'childList') for (var j = 0; j < m.addedNodes.length; j++) arbre(m.addedNodes[j]);
      else if (m.type === 'characterData') texte(m.target);
      else if (m.type === 'attributes') attrs(m.target);
    }
  });
  function demarrer() {
    D = window.BS_EN || {};
    arbre(document.documentElement);
    obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat(['value']) });
  }
  if (window.BS_EN) demarrer();
  else window.addEventListener('bs-langue-en', demarrer, { once: true });
})();
