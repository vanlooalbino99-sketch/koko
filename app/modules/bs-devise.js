/* Blackstart CRM : devise des montants.
 *
 * Le CRM tient ses montants dans une devise, celle de l'entreprise (companyInfo.devise, l'euro par défaut) : fiches,
 * objectifs, budgets, tableaux de bord. Chaque devis et chaque facture garde la sienne (champ « devise », absent = euro) ;
 * les totaux du CRM les convertissent. Tous les montants s'écrivent ici, déjà dans la langue de l'interface :
 * « 1 234,50 $ » en français, « $1,234.50 » en anglais.
 * Taux : ceux du serveur (/api/devises/taux, Banque centrale européenne), sinon ceux de la liste ci-dessous (23/12/2026).
 * Chargé avant bs-langue.js, qui reconnaît les montants d'un texte grâce à « signes ».
 */
(function () {
  'use strict';
  if (window.bsDevise) return;

  // fr, en : signe dans chaque langue. dec : décimales d'un montant exact. taux : pour 1 euro. taxes : taux de taxe usuels
  // (sans liste, le taux se tape). taxe : celui d'une première ligne. noms : au pluriel, pour « Montants en … ».
  var DEVISES = {
    EUR: { fr: '€', en: '€', nom: 'Euro', name: 'Euro', noms: 'euros', names: 'euros', taux: 1, taxes: [0, 5.5, 10, 20], taxe: 20, icone: 'euro' },
    USD: { fr: '$', en: '$', nom: 'Dollar américain', name: 'US dollar', noms: 'dollars américains', names: 'US dollars', taux: 1.0678, taxe: 0, icone: 'dollar-sign' },
    GBP: { fr: '£', en: '£', nom: 'Livre sterling', name: 'Pound sterling', noms: 'livres sterling', names: 'pounds sterling', taux: 0.8367, taxes: [0, 5, 20], taxe: 20, icone: 'pound-sterling' },
    CHF: { fr: 'CHF', en: 'CHF', nom: 'Franc suisse', name: 'Swiss franc', noms: 'francs suisses', names: 'Swiss francs', taux: 0.9249, taxes: [0, 2.6, 3.8, 8.1], taxe: 8.1 },
    CAD: { fr: '$\u00a0CA', en: 'CA$', nom: 'Dollar canadien', name: 'Canadian dollar', noms: 'dollars canadiens', names: 'Canadian dollars', taux: 1.5356, taxe: 0, icone: 'dollar-sign' },
    AUD: { fr: '$\u00a0AU', en: 'A$', nom: 'Dollar australien', name: 'Australian dollar', noms: 'dollars australiens', names: 'Australian dollars', taux: 1.6437, taxes: [0, 10], taxe: 10, icone: 'dollar-sign' },
    XOF: { fr: 'F\u00a0CFA', en: 'CFA', dec: 0, nom: 'Franc CFA (UEMOA)', name: 'CFA franc (WAEMU)', noms: 'francs CFA (XOF)', names: 'CFA francs (XOF)', taux: 655.957, taxes: [0, 9, 10, 18], taxe: 18 },
    XAF: { fr: 'FCFA', en: 'FCFA', dec: 0, nom: 'Franc CFA (CEMAC)', name: 'CFA franc (CEMAC)', noms: 'francs CFA (XAF)', names: 'CFA francs (XAF)', taux: 655.957, taxes: [0, 18, 19.25], taxe: 19.25 },
    MAD: { fr: 'DH', en: 'MAD', nom: 'Dirham marocain', name: 'Moroccan dirham', noms: 'dirhams marocains', names: 'Moroccan dirhams', taux: 11.0246, taxes: [0, 10, 20], taxe: 20 },
    DZD: { fr: 'DA', en: 'DZD', nom: 'Dinar algérien', name: 'Algerian dinar', noms: 'dinars algériens', names: 'Algerian dinars', taux: 149.7853, taxes: [0, 9, 19], taxe: 19 },
    TND: { fr: 'DT', en: 'TND', dec: 3, nom: 'Dinar tunisien', name: 'Tunisian dinar', noms: 'dinars tunisiens', names: 'Tunisian dinars', taux: 3.3192, taxes: [0, 7, 13, 19], taxe: 19 },
    KES: { fr: 'KSh', en: 'KSh', nom: 'Shilling kényan', name: 'Kenyan shilling', noms: 'shillings kényans', names: 'Kenyan shillings', taux: 139.1584, taxes: [0, 8, 16], taxe: 16 },
    NGN: { fr: '₦', en: '₦', nom: 'Naira nigérian', name: 'Nigerian naira', noms: 'nairas nigérians', names: 'Nigerian nairas', taux: 1491.7601, taxes: [0, 7.5], taxe: 7.5 },
    ZAR: { fr: 'R', en: 'R', nom: 'Rand sud-africain', name: 'South African rand', noms: 'rands sud-africains', names: 'South African rands', taux: 18.9923, taxes: [0, 15], taxe: 15 },
    AED: { fr: 'AED', en: 'AED', nom: 'Dirham des Émirats', name: 'UAE dirham', noms: 'dirhams des Émirats', names: 'UAE dirhams', taux: 3.9231, taxes: [0, 5], taxe: 5 },
    INR: { fr: '₹', en: '₹', nom: 'Roupie indienne', name: 'Indian rupee', noms: 'roupies indiennes', names: 'Indian rupees', taux: 99.145, taxes: [0, 5, 18, 40], taxe: 18 }
  };
  var CODES = Object.keys(DEVISES), HORS_BCE = { MAD: 1, DZD: 1, TND: 1, KES: 1, NGN: 1, AED: 1 }; // sans cours de la Banque centrale européenne

  function langue() { return window.bsLangue ? window.bsLangue.langue : 'fr'; }
  function societe() { var R = window.__bsStore; return (R && R.get().companyInfo) || {}; }
  function fiche(c) { return DEVISES[c] || DEVISES.EUR; }
  function code() { var c = societe().devise; return DEVISES[c] ? c : 'EUR'; }
  function du(doc) { return doc && DEVISES[doc.devise] ? doc.devise : 'EUR'; } // devise d'un devis ou d'une facture
  function decimales(c) { var d = fiche(c).dec; return d == null ? 2 : d; }

  /* ---------------- Écriture ---------------- */
  function ecrire(n, min, max, c, l, unite) {
    var v = Number(n) || 0, s = Math.abs(v).toLocaleString(l === 'en' ? 'en-US' : 'fr-FR', { minimumFractionDigits: min, maximumFractionDigits: max });
    var signe = v < 0 && /[1-9]/.test(s) ? '-' : '', d = fiche(c); // « -0 » n'existe pas
    if (l === 'en') return signe + devant(d.en) + s + unite;
    return signe + s + '\u00a0' + (unite ? unite + '\u00a0' : '') + d.fr;
  }
  // texte(1234.5) : montant rond ; texte(1234.5, true) : montant exact, avec les décimales de sa devise.
  function texte(n, exact, c, l) {
    c = c || code();
    var k = exact ? decimales(c) : 0;
    return ecrire(n, k, k, c, l || langue(), '');
  }
  function court(n, c, l) { // « 12,5 k € », « $12.5k »
    var a = Math.abs(Number(n) || 0), u = a >= 1e6 ? ['M', 1e6] : a >= 1e4 ? ['k', 1e3] : ['', 1];
    return ecrire((Number(n) || 0) / u[1], 0, u[0] ? 1 : 0, c || code(), l || langue(), u[0]);
  }
  function symbole(c, l) { return fiche(c || code())[(l || langue()) === 'en' ? 'en' : 'fr']; }
  function nom(c, l) { return fiche(c || code())[(l || langue()) === 'en' ? 'name' : 'nom']; }
  function noms(c, l) { return fiche(c || code())[(l || langue()) === 'en' ? 'names' : 'noms']; }
  // « Montant projet (€) » : le libellé dans la langue de l'interface, avec le signe de la devise du CRM.
  function libelle(s) { return (window.bsLangue ? window.bsLangue.t(s) : s).replace('€', symbole()); }
  function icone(c) { return fiche(c || code()).icone || 'coins'; }

  /* ---------------- Conversion ---------------- */
  var duJour = { valeurs: {}, date: '2026-12-23' }, chargement = null;
  function taux(c) { return duJour.valeurs[c] || fiche(c).taux; }
  function convertir(n, de, vers) { n = Number(n) || 0; return de === vers ? n : n / taux(de) * taux(vers); }
  // Total TTC d'un devis ou d'une facture, dans la devise du CRM (ou dans « vers »). __bsTotal : le calcul de la version classique.
  function total(doc, vers) { return convertir((window.__bsTotal || window.__bsNoyau.total)(doc.lignes, doc.remise).totalTTC, du(doc), vers || code()); }
  function charger() {
    if (!window.BS_SERVER) return Promise.resolve(duJour);
    return chargement = chargement || fetch('/api/devises/taux', { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (b) { if (b && b.valeurs) duJour = b; return duJour; })
      .catch(function () { chargement = null; return duJour; }); // hors ligne : les taux déjà connus suffisent
  }

  /* ---------------- Changer la devise du CRM ---------------- */
  function rond(n) { // un objectif reste un chiffre rond : 5 339 devient 5 300
    var p = Math.pow(10, Math.max(0, Math.floor(Math.log(Math.max(1, Math.abs(n))) / Math.LN10) - 1));
    return Math.round(n / p) * p;
  }
  var EN_COURS = { devis: { envoye: 1 }, facture: { a_payer: 1 } };
  function concernes(d) { // les documents en cours, qu'on peut faire passer dans la nouvelle devise
    var c = code();
    function garde(l, statuts) { return (l || []).filter(function (x) { return statuts[x.statut] && du(x) !== undefined && du(x) === c; }); }
    return { brouillons: garde(d.devisList, { brouillon: 1 }), envoyes: garde(d.devisList, EN_COURS.devis).concat(garde(d.factures, EN_COURS.facture)) };
  }
  // vers : la nouvelle devise. o.facteur : 1 garde les nombres, sinon multiplie. Renvoie la fonction qui annule tout.
  function changer(vers, o) {
    var R = window.__bsStore, k = o.facteur, quoi = concernes(R.get()), choisis = {}, journal = {};
    (o.brouillons ? quoi.brouillons : []).concat(o.envoyes ? quoi.envoyes : []).forEach(function (x) { choisis[x.id] = true; });
    function maj(cle, liste, champs) { // liste modifiée ; le journal garde les anciennes valeurs de chaque fiche
      var vieux = journal[cle] = {};
      return (liste || []).map(function (x) {
        var neuf = champs(x); if (!neuf) return x;
        vieux[x.id] = {}; Object.keys(neuf).forEach(function (f) { vieux[x.id][f] = x[f]; });
        return Object.assign({}, x, neuf);
      });
    }
    function montant(v) { v = Number(v) || 0; return v && k !== 1 ? Math.max(1, Math.round(v * k)) : v; }
    function document_(x) {
      if (!choisis[x.id]) return null;
      var p = Math.pow(10, decimales(vers));
      return { devise: vers, lignes: x.lignes.map(function (l) { return Object.assign({}, l, { prixUnitaire: k === 1 ? l.prixUnitaire : Math.round((Number(l.prixUnitaire) || 0) * k * p) / p }); }) };
    }
    R.set(function (s) {
      var b = Object.assign({}, s.settings), m = s.marketing || {}, r = {};
      journal.reglages = { targetCaMonth: b.targetCaMonth, targetMrr: b.targetMrr }; journal.devise = s.companyInfo.devise;
      if (k !== 1) { b.targetCaMonth = rond(b.targetCaMonth * k); b.targetMrr = rond(b.targetMrr * k); }
      r.settings = b;
      r.companyInfo = Object.assign({}, s.companyInfo, { devise: vers });
      r.prospects = maj('prospects', s.prospects, function (p) { return k !== 1 && (Number(p.dealValue) || Number(p.mrrValue)) ? { dealValue: montant(p.dealValue), mrrValue: montant(p.mrrValue) } : null; });
      r.devisList = maj('devisList', s.devisList, document_);
      r.factures = maj('factures', s.factures, document_);
      if (Array.isArray(m.budgets)) r.marketing = Object.assign({}, m, { budgets: maj('budgets', m.budgets, function (x) { return k !== 1 && Number(x.mensuel) ? { mensuel: rond(x.mensuel * k), modifieLe: new Date().toISOString() } : null; }) });
      return r;
    });
    return function () {
      function rendre(cle, liste) { return (liste || []).map(function (x) { return journal[cle][x.id] ? Object.assign({}, x, journal[cle][x.id]) : x; }); }
      R.set(function (s) {
        var r = { settings: Object.assign({}, s.settings, journal.reglages), companyInfo: Object.assign({}, s.companyInfo, { devise: journal.devise }),
          prospects: rendre('prospects', s.prospects), devisList: rendre('devisList', s.devisList), factures: rendre('factures', s.factures) };
        if (journal.budgets) r.marketing = Object.assign({}, s.marketing, { budgets: rendre('budgets', s.marketing.budgets) });
        return r;
      });
    };
  }

  /* ---------------- Fenêtre « Devise du CRM » ---------------- */
  function mot(s) { return window.bsLangue ? window.bsLangue.t(s) : s; }
  function phrase(s) { var v = arguments; return mot(s).replace(/\{(\d)\}/g, function (_, k) { return v[+k + 1]; }); }
  function peutChanger() { return !window.bsAcces || !window.bsAcces.peut || window.bsAcces.peut('settings.company'); }
  function ouvrir() {
    if (!peutChanger()) return window.__bsNoyau.avis('Cette rubrique n’est pas ouverte à votre compte.', { tone: 'error' });
    window.__bsNoyau.ouvrir('devise');
  }
  function Choix(p) { // carte à cocher : un titre, ce que ça change
    var el = window.bsCoquille.el;
    return el('label', { class: window.__bsNoyau.classes('dev-choix', p.actif && 'actif') },
      el('input', { type: p.multiple ? 'checkbox' : 'radio', name: p.nom, checked: p.actif, disabled: p.inactif, onChange: p.choisir }),
      el('span', {}, el('b', {}, p.titre), el('small', {}, p.texte)));
  }
  function Fenetre(p) {
    var N = window.__bsNoyau, el = window.bsCoquille.el, d = N.donnees.get(), avant = code();
    var c = N.useState(avant), mode = N.useState('convertir'), tape = N.useState(''), docs = N.useState({ brouillons: true, envoyes: false }), jour = N.useState(duJour);
    N.useEffect(function () { charger().then(jour[1]); }, []);
    var vers = c[0], change = vers !== avant, quoi = concernes(d);
    var auto = taux(vers) / taux(avant), saisi = parseFloat(String(tape[0]).replace(',', '.')), k = mode[0] === 'garder' ? 1 : saisi > 0 ? saisi : auto;
    var exemple = (d.prospects.filter(function (x) { return Number(x.dealValue) > 0; })[0] || {}).dealValue || 1800;
    var chiffre = Number(auto.toPrecision(auto < 1 ? 4 : 5));
    function valider() {
      var annuler = changer(vers, { facteur: k, brouillons: docs[0].brouillons, envoyes: docs[0].envoyes });
      p.onClose();
      N.avis(phrase('Le CRM est maintenant en {0}', noms(vers)), { action: annuler, actionLabel: 'Rétablir', duration: 9000 });
    }
    function devient(f) { return texte(exemple, false, avant) + ' → ' + texte(Math.round(exemple * f), false, vers); }
    function doc(cle, titre, liste) {
      return liste.length ? el(Choix, { key: cle, multiple: true, actif: docs[0][cle], titre: phrase(titre, liste.length), texte: cle === 'brouillons' ? 'Pas encore envoyés : ils suivent la devise du CRM.' : 'Déjà chez vos clients : sans cocher, ils gardent leur devise.',
        choisir: function () { var x = Object.assign({}, docs[0]); x[cle] = !x[cle]; docs[1](x); } }) : null;
    }
    return el(N.Fenetre, { title: 'Devise du CRM', subtitle: 'Fiches, objectifs, budgets, tableaux de bord et nouveaux devis', icon: 'coins', onClose: p.onClose, noAutoFocus: true,
      footer: [el(N.Bouton, { key: 'a', variant: 'ghost', onClick: p.onClose }, 'Annuler'), el(N.Bouton, { key: 'v', variant: 'primary', icon: 'check', disabled: !change, onClick: valider }, change ? phrase('Passer en {0}', noms(vers)) : 'Devise actuelle')] },
      el('div', { class: 'dev-liste', role: 'radiogroup', 'aria-label': 'Devise du CRM', translate: 'no' }, CODES.map(function (x) {
        return el('button', { key: x, type: 'button', role: 'radio', 'aria-checked': x === vers ? 'true' : 'false', class: N.classes('dev-carte', x === vers && 'actif'), 'data-devise': x, onClick: function () { c[1](x); tape[1](''); } },
          el('i', {}, symbole(x)), el('span', {}, el('b', {}, nom(x)), el('small', {}, x)));
      })),
      change ? el('div', { class: 'dev-suite' },
        el('h3', {}, 'Vos montants actuels'),
        el('div', { class: 'dev-choix-2' },
          el(Choix, { nom: 'dev-mode', actif: mode[0] === 'convertir', titre: 'Convertir au taux du jour', texte: devient(saisi > 0 ? saisi : auto), choisir: function () { mode[1]('convertir'); } }),
          el(Choix, { nom: 'dev-mode', actif: mode[0] === 'garder', titre: 'Garder les mêmes nombres', texte: devient(1), choisir: function () { mode[1]('garder'); } })),
        mode[0] === 'convertir' ? el('label', { class: 'dev-taux' }, el('span', { translate: 'no' }, texte(1, false, avant) + ' ='),
          el('input', { class: 'input', name: 'taux', inputMode: 'decimal', value: tape[0] || String(chiffre).replace('.', langue() === 'en' ? '.' : ','), onInput: function (e) { tape[1](e.target.value); }, 'aria-label': 'Taux de conversion' }),
          el('span', { translate: 'no' }, symbole(vers)),
          el('small', {}, phrase(HORS_BCE[vers] || HORS_BCE[avant] ? 'Taux du marché, {0}' : 'Banque centrale européenne, {0}', new Date(jour[0].date + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })))) : null,
        quoi.brouillons.length || quoi.envoyes.length ? el('h3', {}, 'Vos devis et factures en cours') : null,
        doc('brouillons', '{0} devis en brouillon', quoi.brouillons),
        doc('envoyes', '{0} devis envoyés ou factures à encaisser', quoi.envoyes),
        el('p', { class: 'dev-note' }, 'Les devis acceptés et les factures payées ne changent jamais.')) : null);
  }

  // Les taux du jour arrivent après l'ouverture : les totaux qui mêlent plusieurs devises s'en servent ensuite.
  if (window.BS_SERVER) setTimeout(charger, 2500);

  var tous = {}; // chaque signe et ce qu'on écrit avant le nombre en anglais : { '€': '€', 'DH': 'MAD ' }
  function devant(s) { return s + (/[A-Za-z]{2}$/.test(s) ? '\u00a0' : ''); }
  CODES.forEach(function (c) { tous[DEVISES[c].fr] = tous[DEVISES[c].en] = devant(DEVISES[c].en); });
  window.bsDevise = {
    rond: rond, ecrire: function (n, dec, c) { return ecrire(n, 0, dec, c || code(), langue(), ''); }, // rond : chiffre rond ; ecrire : jusqu'à « dec » décimales
    codes: CODES, code: code, du: du, decimales: decimales, texte: texte, court: court, symbole: symbole, nom: nom, noms: noms, libelle: libelle, icone: icone,
    taux: taux, convertir: convertir, total: total, charger: charger, changer: changer, ouvrir: ouvrir, peutChanger: peutChanger, Fenetre: Fenetre,
    taxes: function (c) { return fiche(c).taxes || null; }, taxe: function (c) { return fiche(c).taxe; },
    avant: function (signe) { return tous[signe.replace(/\s/g, '\u00a0')] || signe; },
    // Les signes, du plus long au plus court, pour une expression régulière.
    signes: Object.keys(tous).sort(function (a, b) { return b.length - a.length; }).map(function (s) { return s.replace(/[$]/g, '\\$&').replace(/\u00a0/g, '\\s'); }).join('|')
  };
})();
