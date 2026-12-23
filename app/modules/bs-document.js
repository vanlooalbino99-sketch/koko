/* Blackstart CRM : devis et factures, dans leur langue et leur devise.
 *
 * - page(p)      : la page A4 (aperçu, impression, pièce jointe), écrite directement en français ou en anglais.
 * - Editeur      : la fenêtre « Nouveau devis », « Modifier la facture »…
 * - Email        : la fenêtre « Composer un email », avec ses modèles dans les deux langues. Modeles : leur page (Outils).
 * - numero, rang : DEV-2026-012 ou FAC-… en français, QUO-… ou INV-… en anglais ; une seule suite par année.
 * - langue(d)    : la langue choisie sur le document, sinon celle de l'entreprise (companyInfo.langueDocs), sinon celle
 *                  du CRM. Elle est inscrite sur le document dès qu'il part chez le client.
 * Le cœur prête ses outils (window.__bsNoyau) et appelle ce module pour afficher, créer et numéroter.
 */
(function () {
  'use strict';
  if (window.bsDocument) return;

  function N() { return window.__bsNoyau; }
  function D() { return window.bsDevise; }
  function el() { return window.bsCoquille.el.apply(null, arguments); }
  function t(s) { return window.bsLangue ? window.bsLangue.t(s) : s; }
  function societe() { return N().donnees.get().companyInfo || {}; }

  /* ---------------- Langue ---------------- */
  function langueCrm() { return window.bsLangue && window.bsLangue.langue === 'en' ? 'en' : 'fr'; }
  function valide(l) { return l === 'fr' || l === 'en' ? l : ''; }
  function langue(d) { return valide(d && d.langue) || valide(societe().langueDocs) || langueCrm(); }
  function maj(kind, id, patch) {
    var cle = kind === 'devis' ? 'devisList' : 'factures';
    N().donnees.set(function (s) { var r = {}; r[cle] = s[cle].map(function (x) { return x.id === id ? Object.assign({}, x, patch) : x; }); return r; });
  }
  // Un document parti chez le client garde sa langue, même si le CRM ou l'entreprise en change ensuite.
  function figer(d) { return valide(d.langue) ? {} : { langue: langue(d) }; }

  /* ---------------- Numéros ---------------- */
  var PREFIXES = { devis: { fr: 'DEV', en: 'QUO' }, facture: { fr: 'FAC', en: 'INV' } };
  function rang(numero) { return String(numero || '').replace(/^\D+/, ''); } // « 2026-012 » : l'ordre ne dépend pas de la langue
  function numero(kind, liste, l) {
    var p = PREFIXES[kind], an = new Date().getFullYear(), forme = new RegExp('^(?:' + p.fr + '|' + p.en + ')-' + an + '-(\\d+)$'), max = 0;
    (liste || []).forEach(function (x) { var m = forme.exec(x.numero || ''); if (m) max = Math.max(max, +m[1]); });
    return p[l === 'en' ? 'en' : 'fr'] + '-' + an + '-' + String(max + 1).padStart(3, '0');
  }

  /* ---------------- Dates et mots ---------------- */
  var MOIS = {
    fr: 'janvier,février,mars,avril,mai,juin,juillet,août,septembre,octobre,novembre,décembre'.split(','),
    en: 'January,February,March,April,May,June,July,August,September,October,November,December'.split(',')
  };
  var COURTS = { fr: 'janv.,févr.,mars,avr.,mai,juin,juil.,août,sept.,oct.,nov.,déc.'.split(','), en: 'Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec'.split(',') };
  var JOURS = { fr: 'dimanche,lundi,mardi,mercredi,jeudi,vendredi,samedi'.split(','), en: 'Sunday,Monday,Tuesday,Wednesday,Thursday,Friday,Saturday'.split(',') };
  function parts(iso) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso || ''); return m && { a: m[1], m: +m[2] - 1, j: +m[3], s: new Date(+m[1], +m[2] - 1, +m[3]).getDay() }; }
  function americain(c) { return c === 'USD' || c === 'CAD'; }
  function jour(iso, l, c) { // « 23 déc. 2026 », « 23 Dec 2026 », « Dec 23, 2026 » pour un document en dollars
    var p = parts(iso); if (!p) return '—';
    if (l === 'en' && americain(c)) return COURTS.en[p.m] + ' ' + p.j + ', ' + p.a;
    return (l === 'fr' && p.j === 1 ? '1er' : p.j) + ' ' + COURTS[l][p.m] + ' ' + p.a;
  }
  function jourLong(iso, l) { var p = parts(iso); return !p ? '' : l === 'en' ? JOURS.en[p.s] + ', ' + MOIS.en[p.m] + ' ' + p.j : JOURS.fr[p.s] + ' ' + (p.j === 1 ? '1er' : p.j) + ' ' + MOIS.fr[p.m]; }
  function nombre(n, l) { return (Number(n) || 0).toLocaleString(l === 'en' ? 'en-US' : 'fr-FR', { maximumFractionDigits: 2 }); }
  function pourcent(n, l) { return nombre(n, l) + (l === 'en' ? '%' : '\u00a0%'); }
  function taxe(l, c) { return c === 'AUD' || c === 'INR' ? 'GST' : americain(c) ? (l === 'en' ? 'Tax' : 'Taxe') : l === 'en' ? 'VAT' : 'TVA'; }

  // Phrases que le CRM écrit lui-même dans un devis : elles suivent la langue du document. Le reste est à l'utilisateur.
  var PHRASES = [
    ['Mise en place standard IA Blackstart', 'Blackstart AI standard setup'],
    ['Abonnement mensuel Blackstart AI', 'Blackstart AI monthly subscription']
  ];
  function phrase(s, l) {
    var x = PHRASES.filter(function (p) { return p.indexOf(String(s || '').trim()) >= 0; })[0];
    return x ? x[l === 'en' ? 1 : 0] : s;
  }
  var MENTION = "Paiement à 30 jours. Pénalités de retard : 3 fois le taux d'intérêt légal. Indemnité forfaitaire pour frais de recouvrement : 40 €.";
  var MENTION_EUR = 'Payment due within 30 days. Late payment penalty: 3 times the legal interest rate. Fixed compensation for recovery costs: €40.';
  function mentions(a, l, c) {
    if (l !== 'en') return a.mentions || '';
    if (a.mentionsEn) return a.mentionsEn;
    return a.mentions === MENTION ? (c === 'EUR' ? MENTION_EUR : 'Payment is due within 30 days of the invoice date.') : a.mentions || '';
  }

  var MOTS = {
    fr: { devis: 'Devis', facture: 'Facture', no: 'N°', date: 'Date', emission: 'Date d’émission', validite: 'Valable jusqu’au', echeance: 'Échéance', total: 'Total', ttc: 'Total TTC', du: 'À payer', regleLe: 'Payé', payee: 'Payée',
      de: 'Émetteur', a: 'Facturé à', pour: 'Destinataire', attention: 'À l’attention de ', siret: 'SIRET ', tva: 'TVA ', ein: 'EIN ', designation: 'Désignation', qte: 'Qté', pu: 'PU HT', puSeul: 'Prix unitaire', montant: 'Total HT', montantSeul: 'Montant',
      ht: 'Total HT', sous: 'Sous-total', remise: 'Remise', net: 'Net HT', netSeul: 'Net', conditions: 'Conditions', reglement: 'Règlement', modes: 'Modes de règlement acceptés à la commande :',
      deja: 'Déjà réglé', reste: 'Reste à payer', reference: 'Référence', virement: 'Virement', iban: 'IBAN', bic: 'BIC', enLigne: 'Payer en ligne', carte: 'Carte bancaire (Stripe)', banque: 'Banque', routage: 'Routing number (ABA)', compte: 'Numéro de compte', type: 'Type de compte',
      qrVirement: 'Virement : scannez avec votre appli bancaire', qrEnLigne: 'Paiement en ligne (carte, PayPal)', signature: 'Pour ', accord: 'Bon pour accord : date et signature du client', montants: 'Montants en {0} ({1})', entreprise: 'Votre entreprise' },
    en: { devis: 'Quote', facture: 'Invoice', no: 'No.', date: 'Date', emission: 'Issue date', validite: 'Valid until', echeance: 'Due date', total: 'Total', ttc: 'Total', du: 'Amount due', regleLe: 'Amount paid', payee: 'Paid',
      de: 'From', a: 'Bill to', pour: 'Prepared for', attention: 'Attn: ', siret: 'SIRET ', tva: 'VAT No. ', ein: 'EIN ', designation: 'Description', qte: 'Qty', pu: 'Unit price', puSeul: 'Unit price', montant: 'Amount', montantSeul: 'Amount',
      ht: 'Subtotal', sous: 'Subtotal', remise: 'Discount', net: 'Net', netSeul: 'Net', conditions: 'Terms', reglement: 'Payment', modes: 'Accepted payment methods:',
      deja: 'Already paid', reste: 'Balance due', reference: 'Reference', virement: 'Bank transfer', iban: 'IBAN', bic: 'BIC / SWIFT', enLigne: 'Pay online', carte: 'Card (Stripe)', banque: 'Bank', routage: 'Routing number (ABA)', compte: 'Account number', type: 'Account type',
      qrVirement: 'Bank transfer: scan with your banking app', qrEnLigne: 'Pay online (card, PayPal)', signature: 'For ', accord: 'Accepted by the client: date and signature', montants: 'All amounts in {0} ({1})', entreprise: 'Your company' }
  };

  /* ---------------- Page A4 ---------------- */
  function arrondi(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function calcul(d, facture) { // montants d'un document : totaux, déjà réglé, reste
    var s = N().total(d.lignes, d.remise), regle = facture ? arrondi((d.paiements || []).reduce(function (x, p) { return x + (Number(p.montant) || 0); }, 0)) : 0;
    return { t: s, regle: regle, reste: facture && d.statut === 'payee' ? 0 : arrondi(Math.max(0, s.totalTTC - regle)) };
  }
  // Coordonnées bancaires à afficher : le compte américain pour un document en dollars, sinon l'IBAN.
  function banqueUS(a, c) { var b = a.banqueUS || {}; return c === 'USD' && b.compte ? b : null; }
  function reglement(d, a, k, l, c, facture) {
    var T = MOTS[l], R = window.bsReglement, liens = a.paymentLinks || {}, us = banqueUS(a, c), payee = facture && d.statut === 'payee', lignes = [], qrs = [];
    var enLigne = facture && window.BS_PAY_LINKS && window.BS_PAY_LINKS[d.id];
    // Facture PayPal créée depuis le compte connecté (page Paiements) : elle passe avant le lien PayPal.me.
    var pp = facture && !payee && window.BS_PAYPAL_LINKS && window.BS_PAYPAL_LINKS[d.id];
    var autres = [[T.carte, liens.stripe], ['PayPal', pp ? (pp === enLigne ? '' : pp) : facture ? R.paypalMe(liens.paypal, k.reste, c) : liens.paypal], ['Payoneer', liens.payoneer]].filter(function (x) { return x[1]; });
    if (!a.iban && !us && !autres.length && !enLigne) return null;
    function ligne(nom, valeur, fort) { lignes.push(el('div', { key: nom, class: 'pp-ligne' }, el('span', {}, nom), el(fort ? 'strong' : 'span', {}, valeur))); }
    if (!facture) lignes.push(el('p', { key: 'modes', class: 'pp-muted' }, T.modes));
    if (k.regle > 0 && !payee) { ligne(T.deja, D().texte(k.regle, true, c, l)); ligne(T.reste, D().texte(k.reste, true, c, l), true); }
    if (facture && !payee && d.numero) ligne(T.reference, d.numero, true);
    if (us) {
      ligne(T.virement, a.nom || ''); if (us.banque) ligne(T.banque, us.banque);
      if (us.routage) ligne(T.routage, us.routage, true);
      ligne(T.compte, us.compte, true); if (us.type) ligne(T.type, us.type);
    } else if (a.iban) { ligne(T.virement, a.nom || ''); ligne(T.iban, a.iban, true); if (a.bic) ligne(T.bic, a.bic); }
    if (enLigne && !payee) ligne(T.enLigne, enLigne, true);
    autres.forEach(function (x) { ligne(x[0], x[1]); });
    if (facture && !payee && k.reste > 0) {
      if (c === 'EUR' && R.sepa(a.iban)) qrs.push([T.qrVirement, R.qr(R.virement({ nom: a.nom, iban: a.iban, bic: a.bic, montant: k.reste, reference: d.numero }))]);
      if (enLigne) qrs.push([T.qrEnLigne, R.qr(enLigne)]);
    }
    return el('div', { class: 'pp-pay' }, el('div', { class: 'pp-pay-texte' }, el('div', { class: 'pp-box-label' }, T.reglement), lignes),
      qrs.length ? el('div', { class: 'pp-qrs' }, qrs.map(function (q) { return el('div', { key: q[0], class: 'pp-qr' }, el('img', { src: q[1], alt: q[0], width: 104, height: 104 }), q[0]); })) : null);
  }
  // p : { kind: 'devis' | 'facture', d: document, company: entreprise, prospect: fiche liée, accent: couleur du thème }
  function page(p) {
    var d = p.d, a = p.company || {}, facture = p.kind === 'facture', l = langue(d), c = D().du(d), T = MOTS[l], k = calcul(d, facture), s = k.t, payee = facture && d.statut === 'payee';
    var accent = p.accent || '#0468FF', marque = /^#0468ff$/i.test(accent); // le thème Blackstart ajoute le bleu nuit
    // Sans taxe, la colonne disparaît ; un document français en euros la garde (0 %), comme l'usage le veut.
    var taxes = (l === 'fr' && c === 'EUR') || s.tvaDetail.some(function (x) { return x.taux > 0; }), nomTaxe = taxe(l, c);
    function ex(n) { return D().texte(n, true, c, l); }
    function somme(nom, valeur, classe) { return el('div', { key: nom, class: classe }, el('span', { class: classe ? undefined : 'pp-muted' }, nom), el('span', {}, valeur)); }
    function case_(nom, valeur, classe) { return el('div', { class: classe }, el('span', { class: 'pp-box-label' }, nom), el('strong', {}, valeur)); }
    var pied = mentions(a, l, c), client = d.clientNom || (p.prospect && p.prospect.entreprise) || '—';
    return el('div', { class: 'paper', translate: 'no', lang: l, style: { '--doc-accent': accent, '--doc-plein': marque ? '#0B1C34' : accent } },
      el('div', { class: 'pp-head' },
        el('div', {}, el('div', { class: 'pp-logo' }, window.bsLogo ? window.bsLogo.doc(N().h, a) : null, el('span', { class: 'pp-company' }, a.nom || T.entreprise)),
          el('div', { class: 'pp-muted pp-adresse' }, [a.adresse, a.telephone, a.email, a.site].filter(Boolean).join('\n'))),
        el('div', { class: 'pp-type' }, el('h1', {}, T[p.kind]), el('div', { class: 'pp-numero' }, T.no + ' ' + d.numero), payee ? el('div', { class: 'pp-stamp' }, T.payee) : null)),
      el('div', { class: 'pp-cases' },
        case_(facture ? T.emission : T.date, jour(facture ? d.dateEmission : d.dateCreation, l, c)),
        case_(facture ? T.echeance : T.validite, jour(facture ? d.dateEcheance : d.dateValidite, l, c)),
        case_(payee ? T.regleLe : facture ? T.du : taxes ? T.ttc : T.total, ex(payee ? s.totalTTC : facture ? k.reste : s.totalTTC), 'fort')),
      el('div', { class: 'pp-parties' },
        el('div', { class: 'pp-box' }, el('div', { class: 'pp-box-label' }, T.de), el('strong', {}, a.nom),
          a.siret ? el('div', { class: 'pp-muted' }, T.siret + a.siret) : null, a.tvaIntra ? el('div', { class: 'pp-muted' }, T.tva + a.tvaIntra) : null, a.ein ? el('div', { class: 'pp-muted' }, T.ein + a.ein) : null),
        el('div', { class: 'pp-box' }, el('div', { class: 'pp-box-label' }, facture ? T.a : T.pour), el('strong', {}, client),
          p.prospect && p.prospect.contact ? el('div', {}, T.attention + p.prospect.contact) : null, d.clientAdresse ? el('div', { class: 'pp-muted' }, d.clientAdresse) : null)),
      el('table', { class: 'pp-table' },
        el('thead', {}, el('tr', {}, el('th', {}, T.designation), el('th', { class: 'r' }, T.qte), el('th', { class: 'r' }, taxes ? T.pu : T.puSeul), taxes ? el('th', { class: 'r' }, nomTaxe) : null, el('th', { class: 'r' }, taxes ? T.montant : T.montantSeul))),
        el('tbody', {}, d.lignes.map(function (x, i) {
          return el('tr', { key: x.id || i }, el('td', {}, phrase(x.designation, l)), el('td', { class: 'r' }, nombre(x.quantite, l)), el('td', { class: 'r' }, ex(x.prixUnitaire)),
            taxes ? el('td', { class: 'r' }, pourcent(x.tva, l)) : null, el('td', { class: 'r' }, ex((Number(x.quantite) || 0) * (Number(x.prixUnitaire) || 0))));
        }))),
      el('div', { class: 'pp-totals' },
        taxes || s.remiseMontant > 0 ? somme(taxes ? T.ht : T.sous, ex(s.brutHT)) : null,
        s.remiseMontant > 0 ? somme(T.remise + ' ' + pourcent(d.remise, l), '− ' + ex(s.remiseMontant)) : null,
        s.remiseMontant > 0 && taxes ? somme(T.net, ex(s.totalHT)) : null,
        taxes ? s.tvaDetail.map(function (x) { return somme(nomTaxe + ' ' + pourcent(x.taux, l), ex(x.montant)); }) : null,
        somme(taxes ? T.ttc : T.total, ex(s.totalTTC), 'grand'),
        l === 'en' || c !== 'EUR' ? el('p', { class: 'pp-devise' }, T.montants.replace('{0}', D().noms(c, l)).replace('{1}', c)) : null),
      d.notes ? el('div', { class: 'pp-notes' }, el('div', { class: 'pp-box-label' }, T.conditions), el('div', { style: { whiteSpace: 'pre-wrap' } }, d.notes)) : null,
      reglement(d, a, k, l, c, facture),
      facture ? null : el('div', { class: 'pp-sign' }, el('div', { class: 'pp-box' }, el('div', { class: 'pp-box-label' }, T.signature + (a.nom || ''))), el('div', { class: 'pp-box' }, el('div', { class: 'pp-box-label' }, T.accord))),
      el('div', { class: 'pp-foot' }, facture && pied ? el('div', { class: 'pp-mentions' }, pied) : null, [a.nom, a.siret && T.siret + a.siret, a.email, a.telephone].filter(Boolean).join(' · ')));
  }
  function nomFichier(kind, d) { return MOTS[langue(d)][kind] + ' ' + (d.numero || '') + (d.clientNom ? ' - ' + d.clientNom : ''); }

  /* ---------------- Choix de la langue ---------------- */
  function Langue(p) { // Français | English, écrits chacun dans leur langue
    return el('div', { class: N().classes('segmented', p.petit && 'segmented-sm'), role: 'tablist', 'aria-label': p.titre || 'Langue du document', translate: 'no' },
      [['fr', 'Français'], ['en', 'English']].map(function (x) {
        return el('button', { key: x[0], type: 'button', role: 'tab', lang: x[0], 'aria-selected': p.valeur === x[0] ? 'true' : 'false', class: N().classes('seg', p.valeur === x[0] && 'active'), 'data-langue': x[0], onClick: function () { p.choisir(x[0]); } }, el('span', {}, x[1]));
      }));
  }
  function langueApercu(kind, d) { return el(Langue, { petit: true, valeur: langue(d), choisir: function (l) { maj(kind, d.id, { langue: l }); } }); }
  // Rappel sous l'aperçu : des mentions écrites en français partiraient telles quelles sur une facture en anglais.
  function rappel(kind, d) {
    var a = societe();
    if (kind !== 'facture' || langue(d) !== 'en' || !a.mentions || a.mentionsEn || a.mentions === MENTION || !D().peutChanger()) return null;
    return el('div', { class: 'callout tone-sky mb-16' }, el(N().Icone, { name: 'info', size: 16 }),
      el('span', {}, 'Vos mentions légales n’ont pas encore de version anglaise : elles restent en français sur cette facture. ', el('button', { type: 'button', class: 'link-btn', onClick: function () { N().fermer(); N().aller('settings'); } }, 'Les traduire dans Réglages › Entreprise')));
  }

  /* ---------------- Éditeur ---------------- */
  var RAPIDES = [['+ Mise en place', 0, 1800], ['+ Abonnement', 1, 220]];
  function Taxe(p) { // taux usuels de la devise dans une liste, « Autre » pour en taper un
    var usuels = D().taxes(p.devise), v = Number(p.valeur) || 0, libre = N().useState(false);
    if (!usuels || libre[0] || usuels.indexOf(v) < 0) return el('div', { class: 'input-suffix' },
      el('input', { class: 'input', type: 'number', inputMode: 'decimal', min: '0', max: '100', step: 'any', value: p.valeur, 'aria-label': 'Taux de taxe', onInput: function (e) { p.changer(e.target.value); } }), el('span', {}, '%'));
    return el(N().Liste, { value: String(v), 'aria-label': 'Taux de taxe', onChange: function (e) { if (e.target.value === 'autre') libre[1](true); else p.changer(Number(e.target.value)); },
      options: usuels.map(function (x) { return { value: String(x), label: pourcent(x, langueCrm()) }; }).concat([{ value: 'autre', label: 'Autre…' }]) });
  }
  function Editeur(p) {
    var n = N(), d = n.donnees.get(), kind = p.kind, liste = kind === 'devis' ? d.devisList : d.factures, tous = d.devisList.concat(d.factures);
    var existe = p.ov.id ? liste.filter(function (x) { return x.id === p.ov.id; })[0] : null;
    var lie = p.ov.prospectId ? d.prospects.filter(function (x) { return x.id === p.ov.prospectId; })[0] : null;
    function dernier(garde) { return tous.filter(garde).sort(function (a, b) { return rang(b.numero).localeCompare(rang(a.numero)); })[0]; }
    function taxeDe(c) { var x = dernier(function (y) { return D().du(y) === c && y.lignes.length; }); return x ? Number(x.lignes[0].tva) || 0 : D().taxe(c); }
    function vierge(c, plus) { return Object.assign({ id: n.id(), designation: '', quantite: 1, prixUnitaire: 0, tva: taxeDe(c) }, plus); }
    var etat = n.useState(function () {
      if (existe) return Object.assign(JSON.parse(JSON.stringify(existe)), { devise: D().du(existe) });
      // Un client garde la devise et la langue de son dernier document.
      var avant = lie && dernier(function (x) { return x.prospectId === lie.id; }), c = avant ? D().du(avant) : D().code(), auj = n.aujourdhui();
      return { prospectId: lie ? lie.id : '', clientNom: lie ? lie.entreprise : '', clientAdresse: lie ? [lie.adresse, lie.ville].filter(Boolean).join(', ') : '', devise: c, langue: valide(avant && avant.langue),
        lignes: [vierge(c)], remise: 0, dateValidite: n.ajouter(auj, 30), dateEmission: auj, dateEcheance: n.ajouter(auj, 30), notes: '' };
    });
    var u = etat[0], poser = etat[1], c = u.devise, l = langue(u), s = n.total(u.lignes, u.remise), prixDans = n.useState(c);
    var avecTaxe = s.tvaDetail.some(function (x) { return x.taux > 0; }), pret = u.clientNom.trim() && u.lignes.some(function (x) { return x.designation.trim(); });
    var chiffres = u.lignes.some(function (x) { return Number(x.prixUnitaire) > 0; });
    function change(plus) { poser(function (x) { return Object.assign({}, x, plus); }); }
    function champ(cle) { return function (e) { var x = {}; x[cle] = e.target.value; change(x); }; }
    function ligne(id, cle, v) { poser(function (x) { return Object.assign({}, x, { lignes: x.lignes.map(function (y) { if (y.id !== id) return y; var z = Object.assign({}, y); z[cle] = v; return z; }) }); }); }
    function ajouter(plus) { poser(function (x) { return Object.assign({}, x, { lignes: x.lignes.concat([vierge(x.devise, Object.assign({ tva: x.lignes[x.lignes.length - 1].tva }, plus))]) }); }); }
    function client(e) {
      var x = d.prospects.filter(function (y) { return y.id === e.target.value; })[0], avant = x && dernier(function (y) { return y.prospectId === x.id; });
      change({ prospectId: e.target.value, clientNom: x ? x.entreprise : u.clientNom, clientAdresse: (x && [x.adresse, x.ville].filter(Boolean).join(', ')) || u.clientAdresse });
      if (avant && !existe && !chiffres) { devise(D().du(avant)); if (valide(avant.langue)) change({ langue: avant.langue }); }
    }
    function devise(v) { // les lignes au taux habituel de l'ancienne devise prennent celui de la nouvelle
      poser(function (x) {
        var avant = taxeDe(x.devise), memes = x.lignes.every(function (y) { return Number(y.tva) === avant; });
        return Object.assign({}, x, { devise: v, lignes: memes ? x.lignes.map(function (y) { return Object.assign({}, y, { tva: taxeDe(v) }); }) : x.lignes });
      });
      if (!chiffres) prixDans[1](v);
    }
    function convertir() {
      var de = prixDans[0], k = Math.pow(10, D().decimales(c));
      poser(function (x) { return Object.assign({}, x, { lignes: x.lignes.map(function (y) { return Object.assign({}, y, { prixUnitaire: Math.round(D().convertir(y.prixUnitaire, de, c) * k) / k }); }) }); });
      prixDans[1](c);
    }
    function rapide(x) { // au dernier prix pratiqué dans cette devise, sinon au prix de base converti
      var noms = PHRASES[x[1]], doc = dernier(function (y) { return D().du(y) === c && y.lignes.some(function (z) { return noms.indexOf(z.designation) >= 0; }); });
      var prix = doc ? doc.lignes.filter(function (z) { return noms.indexOf(z.designation) >= 0; })[0].prixUnitaire : D().rond(D().convertir(x[2], 'EUR', c));
      ajouter({ designation: noms[l === 'en' ? 1 : 0], prixUnitaire: prix });
    }
    function enregistrer() {
      if (!pret) return;
      var x = Object.assign({}, u, { prospectId: u.prospectId || null, remise: Number(u.remise) || 0, lignes: u.lignes.filter(function (y) { return y.designation.trim(); }).map(function (y) {
        return Object.assign({}, y, { quantite: Number(y.quantite) || 0, prixUnitaire: Number(y.prixUnitaire) || 0, tva: Number(y.tva) || 0 });
      }) });
      n.remplacer(kind, { id: n.enregistrer(kind, x) });
    }
    function ex(v) { return D().texte(v, true, c); }
    function Ch(props) { return el.apply(null, [n.Champ, props].concat([].slice.call(arguments, 1))); }
    var designations = tous.reduce(function (r, x) { (x.lignes || []).forEach(function (y) { if (y.designation && r.indexOf(y.designation) < 0) r.push(y.designation); }); return r; }, []).slice(0, 40);
    return el(n.Fenetre, { title: existe ? t('Modifier {0}').replace('{0}', existe.numero) : kind === 'devis' ? 'Nouveau devis' : 'Nouvelle facture', subtitle: existe ? existe.clientNom : 'Les numéros sont attribués automatiquement', icon: kind === 'devis' ? 'fileText' : 'receipt', size: 'lg', onClose: p.onClose,
      footer: [el('div', { key: 't', class: 'grow sm text-2 hide-mobile' }, el('span', {}, 'Total'), ' ', el('strong', { class: 'text-accent num', translate: 'no' }, ex(s.totalTTC))),
        el(n.Bouton, { key: 'a', variant: 'ghost', onClick: p.onClose }, 'Annuler'),
        el(n.Bouton, { key: 'v', variant: 'primary', icon: 'check', disabled: !pret, onClick: enregistrer }, existe ? 'Enregistrer' : kind === 'devis' ? 'Créer le devis' : 'Créer la facture')] },
      el('div', { class: 'stack doc-editeur' },
        el('div', { class: 'grid-2' },
          Ch({ label: 'Prospect / client existant' }, el(n.Liste, { value: u.prospectId || '', onChange: client }, [el('option', { key: '', value: '' }, '— Client libre —')].concat(d.prospects.slice().sort(function (a, b) { return a.entreprise.localeCompare(b.entreprise, 'fr'); }).map(function (x) { return el('option', { key: x.id, value: x.id, translate: 'no' }, x.entreprise); })))),
          Ch({ label: 'Nom du client / entreprise', required: true }, el(n.Entree, { value: u.clientNom, onInput: champ('clientNom'), placeholder: 'Agence Immo du Centre' })),
          Ch({ label: 'Adresse de facturation', class: 'span-2' }, el(n.Entree, { value: u.clientAdresse, onInput: champ('clientAdresse'), placeholder: '12 rue des Lilas, 75000 Paris' })),
          Ch({ label: 'Devise du document' }, el(n.Liste, { value: c, name: 'devise', translate: 'no', onChange: function (e) { devise(e.target.value); }, options: D().codes.map(function (x) { return { value: x, label: D().nom(x) + ' (' + D().symbole(x) + ')' }; }) })),
          el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Langue du document'), el(Langue, { valeur: l, choisir: function (v) { change({ langue: v, lignes: u.lignes.map(function (y) { return Object.assign({}, y, { designation: phrase(y.designation, v) }); }) }); } }))),
        prixDans[0] !== c && chiffres ? el('div', { class: 'callout tone-sky' }, el(n.Icone, { name: 'info', size: 16 }), el('span', { class: 'grow' }, 'Les prix ont gardé les mêmes nombres. ', el('button', { type: 'button', class: 'link-btn', onClick: convertir },
          t('Les convertir au taux du jour ({0} = {1})').replace('{0}', D().texte(1, false, prixDans[0])).replace('{1}', D().ecrire(D().taux(c) / D().taux(prixDans[0]), 4, c))))) : null,
        el('div', {},
          el('div', { class: 'field-label mb-8' }, 'Prestations'),
          el('datalist', { id: 'designations' }, designations.map(function (x) { return el('option', { key: x, value: x }); })),
          el('div', { class: 'doc-lines' },
            el('div', { class: 'doc-line doc-line-head' }, el('span', {}, 'Désignation'), el('span', {}, 'Qté'), el('span', {}, avecTaxe ? 'Prix unit. HT' : 'Prix unitaire'), el('span', {}, taxe(langueCrm(), c)), el('span', {})),
            u.lignes.map(function (x) {
              return el('div', { key: x.id, class: 'doc-line' },
                el(n.Entree, { class: 'dl-desc', list: 'designations', value: x.designation, onInput: function (e) { ligne(x.id, 'designation', e.target.value); }, placeholder: 'Désignation de la prestation' }),
                el(n.Entree, { type: 'number', inputMode: 'decimal', min: '0', step: 'any', value: x.quantite, onInput: function (e) { ligne(x.id, 'quantite', e.target.value); }, 'aria-label': 'Quantité' }),
                el('div', { class: 'input-suffix', 'data-long': D().symbole(c).length > 1 ? '' : undefined }, el(n.Entree, { type: 'number', inputMode: 'decimal', min: '0', step: 'any', value: x.prixUnitaire, onInput: function (e) { ligne(x.id, 'prixUnitaire', e.target.value); if (!chiffres) prixDans[1](c); }, 'aria-label': 'Prix unitaire' }), el('span', { translate: 'no' }, D().symbole(c))),
                el(Taxe, { key: 'taxe' + c, devise: c, valeur: x.tva, changer: function (v) { ligne(x.id, 'tva', v); } }),
                el(n.BoutonIcone, { icon: 'trash', label: 'Supprimer la ligne', disabled: u.lignes.length < 2, onClick: function () { change({ lignes: u.lignes.filter(function (y) { return y.id !== x.id; }) }); } }));
            })),
          el('div', { class: 'row-wrap mt-12' }, el(n.Bouton, { size: 'sm', icon: 'plus', onClick: function () { ajouter(); } }, 'Ajouter une ligne'),
            RAPIDES.map(function (x) { return el(n.Bouton, { key: x[0], size: 'sm', variant: 'ghost', onClick: function () { rapide(x); } }, x[0]); }))),
        el('div', { class: 'grid-2', style: { alignItems: 'start' } },
          el('div', { class: 'stack-sm' },
            Ch({ label: 'Remise globale' }, el('div', { class: 'input-suffix' }, el(n.Entree, { type: 'number', inputMode: 'decimal', min: '0', max: '100', value: u.remise, onInput: champ('remise') }), el('span', {}, '%'))),
            kind === 'devis' ? Ch({ label: 'Date de validité' }, el(n.Entree, { type: 'date', value: u.dateValidite, onInput: champ('dateValidite') }))
              : el('div', { class: 'grid-2' }, Ch({ label: 'Date d’émission' }, el(n.Entree, { type: 'date', value: u.dateEmission, onInput: champ('dateEmission') })), Ch({ label: 'Échéance' }, el(n.Entree, { type: 'date', value: u.dateEcheance, onInput: champ('dateEcheance') })))),
          el('div', { class: 'totals-box card' },
            avecTaxe || s.remiseMontant > 0 ? el('div', { class: 't-row' }, el('span', { class: 'text-2' }, avecTaxe ? 'Total HT' : 'Sous-total'), el('span', { class: 'num' }, ex(s.brutHT))) : null,
            s.remiseMontant > 0 ? el('div', { class: 't-row' }, el('span', { class: 'text-2' }, el('span', {}, 'Remise'), ' ', el('span', { translate: 'no' }, pourcent(u.remise, langueCrm()))), el('span', { class: 'num' }, '− ' + ex(s.remiseMontant))) : null,
            avecTaxe ? s.tvaDetail.map(function (x) { return el('div', { key: x.taux, class: 't-row' }, el('span', { class: 'text-2', translate: 'no' }, taxe(langueCrm(), c) + ' ' + pourcent(x.taux, langueCrm())), el('span', { class: 'num' }, ex(x.montant))); }) : null,
            el('div', { class: 't-row t-total' }, el('span', {}, avecTaxe ? 'Total TTC' : 'Total'), el('span', { class: 'num' }, ex(s.totalTTC))))),
        Ch({ label: 'Notes / conditions particulières' }, el(n.Zone, { value: u.notes, onInput: champ('notes'), placeholder: 'Modalités de paiement, délais de mise en service, remarques…' }))));
  }

  /* ---------------- E-mails ---------------- */
  // Version anglaise des modèles livrés avec le CRM. Un modèle retouché garde la sienne dans « en », s'il en a une.
  var ANGLAIS = {
    premier_contact: ['{entreprise} — Blackstart AI, never miss a call again', 'Hi {contact},\n\nI’m getting in touch about how incoming calls are handled at {entreprise}.\n\nBlackstart AI helps businesses in {secteur} never miss a customer when the line is busy or outside opening hours.\n\nWould you be available for a free 20-minute audit this week?\n\nBest regards,\n{expediteur}'],
    relance_rdv: ['Following up on our conversation — {entreprise}', 'Hi {contact},\n\nThank you for taking the time to talk on the phone. As agreed, I’m getting back to you about {entreprise}.\n\nPlease feel free to contact me if you have any questions before we next speak.\n\nBest regards,\n{expediteur}'],
    confirmation_rdv: ['Your audit is confirmed — {entreprise}', 'Hi {contact},\n\nThis is to confirm our meeting for the free audit of {entreprise}{rdv}.\n\nThis 20-minute conversation will help us pinpoint your needs and put a price on the right solution for you.\n\nSpeak soon,\n{expediteur}'],
    envoi_devis: ['Your Blackstart AI quote — {entreprise}', 'Hi {contact},\n\nFollowing our conversation, please find attached the quote prepared for {entreprise}.\n\nI’m happy to answer any questions or make adjustments.\n\nBest regards,\n{expediteur}'],
    relance_devis: ['Your quote for {entreprise} — still available', 'Hi {contact},\n\nI’m following up on the quote I recently sent you for {entreprise}.\n\nIt is still valid, and I’d be glad to discuss it or adjust it if needed.\n\nBest regards,\n{expediteur}'],
    envoi_facture: ['Your Blackstart AI invoice — {entreprise}', 'Hi {contact},\n\nPlease find your invoice attached. You can pay it directly using the payment details below.\n\n{paiement}\n\nThank you for your business,\n{expediteur}'],
    libre: ['{entreprise}', 'Hi {contact},\n\n']
  };
  function dOrigine(m) { return N().MODELES.filter(function (x) { return x.id === m.id && x.subject === m.subject && x.body === m.body; }).length > 0; }
  // Objet et texte d'un modèle dans une langue. manque : le modèle a été écrit en français seulement.
  function modele(m, l) {
    if (l !== 'en') return { subject: m.subject, body: m.body };
    if (m.en) return m.en;
    if (ANGLAIS[m.id] && dOrigine(m)) return { subject: ANGLAIS[m.id][0], body: ANGLAIS[m.id][1] };
    return { subject: m.subject, body: m.body, manque: true };
  }
  function moyens(a, f, l) { // {paiement} : comment régler, une ligne par moyen
    var liens = a.paymentLinks || {}, T = MOTS[l], c = f ? D().du(f) : D().code(), us = banqueUS(a, c), p = l === 'en' ? ': ' : ' : ', enLigne = f && window.BS_PAY_LINKS && window.BS_PAY_LINKS[f.id];
    var ref = f && f.numero ? (l === 'en' ? ', reference ' : ', référence ') + f.numero : '';
    return [enLigne && (l === 'en' ? 'Pay online (card or PayPal)' : 'Payer en ligne (carte bancaire ou PayPal)') + p + enLigne,
      liens.stripe && (l === 'en' ? 'Card' : 'Carte bancaire') + p + liens.stripe,
      liens.paypal && 'PayPal' + p + (f ? window.bsReglement.paypalMe(liens.paypal, calcul(f, true).reste, c) : liens.paypal),
      liens.payoneer && 'Payoneer' + p + liens.payoneer,
      us ? T.virement + p + [us.banque, us.routage && 'routing number ' + us.routage, (l === 'en' ? 'account number ' : 'compte ') + us.compte].filter(Boolean).join(', ') + ref
        : a.iban && T.virement + p + 'IBAN ' + a.iban + (a.bic ? ', BIC ' + a.bic : '') + ref].filter(Boolean).join('\n') ||
      (l === 'en' ? '(add your payment links on the Payments page)' : '(ajoutez vos liens de paiement dans la page Paiements)');
  }
  function variables(x, a, f, l) {
    var en = l === 'en', secteur = x.secteur ? (en ? t2(x.secteur) : x.secteur) : '';
    return { entreprise: x.entreprise, contact: x.contact || (en ? 'there' : 'Madame, Monsieur'), secteur: secteur ? (en ? secteur.toLowerCase() : secteur) : en ? 'your sector' : 'votre secteur', ville: x.ville || '',
      expediteur: a.expediteur || a.nom || 'Blackstart AI',
      rdv: x.statut === 'rdv_pris' && x.prochaineRelance ? (en ? ' on ' : ' le ') + jourLong(x.prochaineRelance, l) + (x.prochaineRelanceHeure ? (en ? ' at ' : ' à ') + x.prochaineRelanceHeure : '') : '',
      paiement: moyens(a, f, l) };
  }
  function t2(s) { return (window.BS_EN && window.BS_EN[s]) || s; } // en anglais, même quand le CRM est en français
  function remplir(s, v) { return String(s || '').replace(/\{(\w+)\}/g, function (_, k) { return v[k] != null ? v[k] : ''; }); }

  function Email(p) {
    var n = N(), d = n.donnees.get(), a = d.companyInfo, x = d.prospects.filter(function (y) { return y.id === p.ov.id; })[0], modeles = d.templates;
    function trouver(l, id) { return id ? l.filter(function (y) { return y.id === id; })[0] || null : null; }
    var devis = trouver(d.devisList, p.ov.devisId), facture = trouver(d.factures, p.ov.factureId), doc = devis || facture, kind = devis ? 'devis' : 'facture';
    var depart = p.ov.template || (facture ? 'envoi_facture' : devis ? 'envoi_devis' : x && x.statut === 'rdv_pris' ? 'confirmation_rdv' : x && (x.callLog || []).length ? 'relance_rdv' : 'premier_contact');
    var dernier = x && d.devisList.concat(d.factures).filter(function (y) { return y.prospectId === x.id && valide(y.langue); }).sort(function (y, z) { return rang(z.numero).localeCompare(rang(y.numero)); })[0];
    function ecrire(id, l) {
      var m = trouver(modeles, id) || modeles[0], q = modele(m, l), v = x ? variables(x, a, facture, l) : {};
      return { id: m.id, l: l, manque: q.manque, sujet: remplir(q.subject, v), texte: remplir(q.body, v) };
    }
    var etat = n.useState(function () { return ecrire(depart, doc ? langue(doc) : langue(dernier)); }), m = etat[0], vers = n.useState((x && x.email) || ''), copie = n.useState(false);
    if (!x) return null;
    function garde(plus) { etat[1](function (y) { return Object.assign({}, y, plus); }); }
    var montant = doc ? D().texte(n.total(doc.lignes, doc.remise).totalTTC, true, D().du(doc), m.l) : '';
    var corps = doc ? m.texte + '\n\n— ' + MOTS[m.l][kind] + ' ' + doc.numero + (m.l === 'en' ? ': ' : ' : ') + montant + (m.l === 'fr' && n.total(doc.lignes, doc.remise).totalTVA > 0 ? ' TTC' : '') + ' —' : m.texte;
    function langueDuDoc() { if (doc && doc.langue !== m.l) maj(kind, doc.id, { langue: m.l }); } // le document joint suit la langue du message
    function parti(ou) {
      langueDuDoc();
      n.noter(x.id, 'email', 'Email « ' + m.sujet + ' »' + (ou ? ' (' + ou + ')' : ''));
      if (devis && devis.statut === 'brouillon') n.statutDevis(devis.id, 'envoye'); else n.avis('Email préparé — vérifiez votre messagerie');
    }
    var lien = 'mailto:' + encodeURIComponent(vers[0]) + '?subject=' + encodeURIComponent(m.sujet) + '&body=' + encodeURIComponent(corps);
    var gmail = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(vers[0]) + '&su=' + encodeURIComponent(m.sujet) + '&body=' + encodeURIComponent(corps);
    var interne = window.BS_SERVER && window.bsMail;
    return el(n.Fenetre, { title: 'Composer un email', subtitle: x.entreprise, icon: 'mail', size: 'lg', onClose: p.onClose, noAutoFocus: true,
      footer: [el(n.Bouton, { key: 'c', icon: copie[0] ? 'check' : 'copy', onClick: function () { n.copier((m.l === 'en' ? 'Subject: ' : 'Objet : ') + m.sujet + '\n\n' + corps).then(function (ok) { if (ok) { copie[1](true); setTimeout(function () { copie[1](false); }, 1600); } }); } }, copie[0] ? 'Copié !' : 'Copier'),
        el('span', { key: 'e', class: 'spacer' }),
        el('a', { key: 'g', class: 'btn btn-secondary btn-md', href: gmail, target: '_blank', rel: 'noopener', onClick: function () { parti('Gmail'); } }, el(n.Icone, { name: 'external', size: 15 }), 'Gmail'),
        el('a', { key: 'm', class: 'btn btn-md ' + (interne ? 'btn-secondary' : 'btn-primary'), href: lien, onClick: function () { parti(''); setTimeout(p.onClose, 300); } }, el(n.Icone, { name: 'external', size: 15 }), 'Ouvrir dans ma messagerie'),
        interne ? el(n.Bouton, { key: 'i', variant: 'primary', icon: 'send', onClick: function () { langueDuDoc(); window.bsMail.composer({ a: vers[0], sujet: m.sujet, texte: corps, prospectId: x.id, joindre: doc ? { kind: kind, id: doc.id } : null }); p.onClose(); } }, 'Envoyer depuis le CRM') : null] },
      el('div', { class: 'stack' },
        x.email ? null : el('div', { class: 'callout tone-amber' }, el(n.Icone, { name: 'alert', size: 16 }), el('span', {}, 'Ce prospect n\'a pas d\'adresse email enregistrée. Saisissez-la ci-dessous, ou copiez le message.')),
        el('div', { class: 'grid-2' },
          el(n.Champ, { label: 'Modèle' }, el(n.Liste, { value: m.id, onChange: function (e) { etat[1](ecrire(e.target.value, m.l)); }, options: modeles.map(function (y) { return { value: y.id, label: y.label }; }) })),
          el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Langue du message'), el(Langue, { titre: 'Langue du message', valeur: m.l, choisir: function (l) { etat[1](ecrire(m.id, l)); } })),
          el(n.Champ, { label: 'Destinataire', class: 'span-2' }, el(n.Entree, { type: 'email', value: vers[0], onInput: function (e) { vers[1](e.target.value); }, placeholder: 'adresse@entreprise.fr' }))),
        m.manque && m.l === 'en' ? el('div', { class: 'callout tone-sky' }, el(n.Icone, { name: 'info', size: 16 }), el('span', {}, 'Ce modèle n’a pas encore de version anglaise : écrivez-la dans Outils › Modèles d’e-mail, elle servira à chaque fois.')) : null,
        el(n.Champ, { label: 'Objet' }, el(n.Entree, { value: m.sujet, onInput: function (e) { garde({ sujet: e.target.value }); } })),
        el(n.Champ, { label: 'Message', hint: doc ? t(kind === 'devis' ? 'La référence du devis {0} est ajoutée en fin de message, et le PDF suit la langue du message.' : 'La référence de la facture {0} est ajoutée en fin de message, et le PDF suit la langue du message.').replace('{0}', doc.numero) : 'Modifiez librement le texte avant l\'envoi.' },
          el(n.Zone, { value: m.texte, onInput: function (e) { garde({ texte: e.target.value }); }, style: { minHeight: 240 } })),
        doc ? el(n.Bouton, { size: 'sm', icon: 'printer', style: { alignSelf: 'flex-start' }, onClick: function () { n.imprimer(kind, Object.assign({}, doc, { langue: m.l })); } }, 'Générer le PDF à joindre') : null));
  }

  function Modeles() { // page Outils › Modèles d'e-mail
    var n = N(), l = n.useStore(n.donnees, function (s) { return s.templates; }), choix = n.useState(l[0] ? l[0].id : null), vue = n.useState(langue(null));
    var m = l.filter(function (x) { return x.id === choix[0]; })[0] || l[0], en = vue[0] === 'en', q = m && modele(m, vue[0]);
    function change(patch) { n.donnees.set(function (s) { return { templates: s.templates.map(function (x) { return x.id === m.id ? Object.assign({}, x, patch) : x; }) }; }); }
    function ecrire(cle) {
      return function (e) {
        var x = {}; x[cle] = e.target.value;
        // La version anglaise livrée tient tant que le modèle français n'a pas bougé : on l'inscrit avant de le modifier.
        if (en) change({ en: Object.assign({ subject: q.subject, body: q.body }, x) });
        else { if (!m.en && !modele(m, 'en').manque) x.en = modele(m, 'en'); change(x); }
      };
    }
    var variables_ = ['entreprise', 'contact', 'secteur', 'ville', 'expediteur', 'rdv', 'paiement'].map(function (x) { return '{' + x + '}'; }).join(' ');
    return el('div', { class: 'layout-2' },
      el(n.Carte, { title: m ? m.label : 'Modèle', icon: 'mail', actions: m ? [el(Langue, { key: 'l', petit: true, titre: 'Langue du modèle', valeur: vue[0], choisir: vue[1] }), l.length > 1 ? el(n.BoutonIcone, { key: 's', icon: 'trash', label: 'Supprimer ce modèle', onClick: function () {
        n.ouvrir('confirm', { title: t('Supprimer le modèle « {0} » ?').replace('{0}', t(m.label)), danger: true, confirmLabel: 'Supprimer', onConfirm: function () { n.donnees.set(function (s) { return { templates: s.templates.filter(function (x) { return x.id !== m.id; }) }; }); choix[1](null); } });
      } }) : null] : null }, m ? el('div', { class: 'stack' },
        q.manque ? el('div', { class: 'callout tone-sky' }, el(n.Icone, { name: 'info', size: 16 }), el('span', {}, 'Ce modèle est encore en français : écrivez ici sa version anglaise.')) : null,
        el(n.Champ, { label: 'Nom du modèle' }, el(n.Entree, { value: m.label, onInput: function (e) { change({ label: e.target.value }); } })),
        el(n.Champ, { label: 'Objet' }, el(n.Entree, { value: q.subject, onInput: ecrire('subject') })),
        el(n.Champ, { label: 'Message', hint: el('span', {}, el('span', {}, 'Variables, remplies toutes seules :'), ' ', el('span', { translate: 'no' }, variables_)) }, el(n.Zone, { value: q.body, onInput: ecrire('body'), style: { minHeight: 260 } })))
        : el(n.Vide, { compact: true, title: 'Choisissez un modèle' })),
      el(n.Carte, { title: 'Modèles', icon: 'list', pad: false, subtitle: n.pluriel(l.length, 'modèle') },
        l.map(function (x) {
          return el('button', { key: x.id, class: n.classes('list-item clickable', m && x.id === m.id && 'selected'), onClick: function () { choix[1](x.id); } }, el(n.Icone, { name: 'mail', size: 15, class: 'text-3' }),
            el('div', { class: 'li-main' }, el('div', { class: 'li-title sm' }, x.label), el('div', { class: 'li-sub', translate: 'no' }, modele(x, vue[0]).subject)));
        }),
        el('div', { class: 'p-section row-wrap' },
          el(n.Bouton, { size: 'sm', icon: 'plus', onClick: function () {
            var id = n.id();
            n.donnees.set(function (s) { return { templates: s.templates.concat([{ id: id, label: t('Nouveau modèle'), subject: '{entreprise}', body: 'Bonjour {contact},\n\n\n\nCordialement,\n{expediteur}', en: { subject: '{entreprise}', body: 'Hi {contact},\n\n\n\nBest regards,\n{expediteur}' } }]) }; });
            choix[1](id);
          } }, 'Nouveau modèle'),
          el(n.Bouton, { size: 'sm', variant: 'ghost', icon: 'refresh', onClick: function () { n.ouvrir('confirm', { title: 'Restaurer les modèles par défaut ?', text: 'Vos modifications de modèles seront remplacées.', confirmLabel: 'Restaurer', onConfirm: function () { n.donnees.set({ templates: n.MODELES }); choix[1](n.MODELES[0].id); } }); } }, 'Par défaut'))));
  }

  /* ---------------- Réglages › Entreprise ---------------- */
  function Reglage() {
    var n = N(), a = n.useStore(n.donnees, function (s) { return s.companyInfo; });
    function poser(patch) { n.donnees.set(function (s) { return { companyInfo: Object.assign({}, s.companyInfo, patch) }; }); }
    var l = valide(a.langueDocs);
    return el(n.Carte, { title: 'Devise et langue des documents', subtitle: 'Pour les montants du CRM, les devis, les factures et les e-mails', icon: 'coins' },
      el('div', { class: 'setting-row' }, el('div', { class: 'sr-text' }, el('div', { class: 'sr-label' }, 'Devise du CRM'), el('div', { class: 'sr-hint' }, 'Vous choisissez de convertir vos montants ou de garder les mêmes nombres.')),
        el('div', { class: 'row gap-8' }, el('strong', { translate: 'no' }, D().nom() + ' (' + D().symbole() + ')'), el(n.Bouton, { size: 'sm', onClick: D().ouvrir }, 'Changer de devise'))),
      el('div', { class: 'setting-row' }, el('div', { class: 'sr-text' }, el('div', { class: 'sr-label' }, 'Langue des devis, factures et e-mails'), el('div', { class: 'sr-hint' }, 'Chaque document peut aussi avoir la sienne, dans sa fenêtre.')),
        el('div', { class: 'segmented', role: 'tablist', 'aria-label': 'Langue des documents' }, [['', 'Comme le CRM'], ['fr', 'Français'], ['en', 'English']].map(function (x) {
          return el('button', { key: x[0], type: 'button', role: 'tab', 'aria-selected': l === x[0] ? 'true' : 'false', class: n.classes('seg', l === x[0] && 'active'), translate: x[0] ? 'no' : undefined, onClick: function () { poser({ langueDocs: x[0] }); } }, el('span', {}, x[1]));
        }))),
      el(n.Champ, { label: 'Mentions légales en anglais (bas de facture)', class: 'mt-12', hint: 'Vide : la version anglaise des mentions standard, ou votre texte français s’il est à vous.' },
        el(n.Zone, { rows: 2, value: a.mentionsEn || '', placeholder: mentions(Object.assign({}, a, { mentionsEn: '' }), 'en', D().code()), onInput: function (e) { poser({ mentionsEn: e.target.value }); } })));
  }
  function CompteUS() { // page Paiements : compte américain, imprimé sur les factures en dollars
    var n = N(), b = n.useStore(n.donnees, function (s) { return s.companyInfo.banqueUS; }) || {};
    function champ(cle, nom, exemple) {
      return el(n.Champ, { label: nom }, el(n.Entree, { value: b[cle] || '', placeholder: exemple, onInput: function (e) { var x = {}; x[cle] = e.target.value; n.donnees.set(function (s) { return { companyInfo: Object.assign({}, s.companyInfo, { banqueUS: Object.assign({}, s.companyInfo.banqueUS, x) }) }; }); } }));
    }
    return el(n.Carte, { title: 'Compte bancaire américain', subtitle: 'Affiché sur vos factures en dollars, à la place de l’IBAN', icon: 'landmark' },
      el('div', { class: 'grid-2' }, champ('banque', 'Banque', 'Mercury'), champ('type', 'Type de compte', 'Checking'), champ('routage', 'Routing number (ABA)', '021000021'), champ('compte', 'Numéro de compte', '000123456789')));
  }

  window.bsDocument = { page: page, Editeur: Editeur, Email: Email, Modeles: Modeles, Reglage: Reglage, CompteUS: CompteUS, langue: langue, langueApercu: langueApercu, rappel: rappel, figer: figer, numero: numero, rang: rang, nomFichier: nomFichier, modele: modele };
})();
