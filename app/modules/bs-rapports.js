/* Blackstart CRM : page « Rapports & analyses ».
 *
 * Le cœur affiche window.bsRapports.Page sur la page « reports » et lui prête ses outils par brancher().
 * Tout vient des vraies données du CRM : appels enregistrés sur les fiches, prospects (canal, secteur, étape, signature,
 * montants), relances et tâches planifiées, et, pour les administrateurs, les simulations IA de l'équipe.
 * - La période (3, 6 ou 12 mois, mois en cours compris) est gardée sur cet appareil et vaut pour toute la page.
 * - Chaque évolution compare la période à la même durée juste avant, arrêtée au même jour.
 * - Les recommandations sont des calculs sur ces chiffres (conseils), pas des réponses d'une IA.
 * Styles : styles/rapports.css et pièces du tableau de bord. Graphiques : modules/bs-graphiques.js.
 */
(function () {
  'use strict';
  if (window.bsRapports) return;
  var N = null, C = null, K = null, el = null, T = null, texte = null, pc = null, Carte = null, Lien = null, Chiffre = null, Evolution = null;
  var CLE = 'bs-rapports-mois', DUREES = [3, 6, 12], AUTRES = 'Autres';
  // Barres des listes : chaque ligne porte son nom, la couleur ne fait que rythmer (bleus, cyan pour ce qui avance).
  var ISSUES = [['injoignable', 'var(--g-1)'], ['rappel', 'var(--g-8)'], ['rdv_pris', 'var(--g-3)'], ['audit_realise', 'var(--g-1)'],
    ['proposition_envoyee', 'var(--g-3)'], ['client_signe', 'var(--g-1)'], ['perdu', 'var(--g-perdu)']];
  var CANAUX = ['var(--g-1)', 'var(--g-3)', 'var(--g-2)', 'var(--g-5)'];
  // Simulations d'un membre, par note : réussies, à revoir, ratées.
  var NOTES = [{ key: 'haut', label: '70 et plus', color: 'var(--g-1)' }, { key: 'milieu', label: '50 à 69', color: 'var(--g-2)' }, { key: 'bas', label: 'Moins de 50', color: 'var(--g-3)' }];
  var AVANCEES = ['rdv_pris', 'audit_realise', 'proposition_envoyee', 'client_signe'];

  /* ---------------- Outils ---------------- */
  function ic(nom, taille, classe) { return C.icone(nom, taille, classe); }
  function deux(n) { return String(n).padStart(2, '0'); }
  function cle(d) { return d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate()); }
  function dateDe(c) { var p = c.split('-'); return new Date(+p[0], p[1] - 1, +(p[2] || 1)); }
  function dite(c, o) {
    var d = dateDe(c).toLocaleDateString('fr-FR', o || { day: 'numeric', month: 'short' });
    return window.bsLangue && window.bsLangue.langue === 'en' ? d : d.replace(/^1 /, '1er ');
  }
  function dec(v) { return v.toLocaleString('fr-FR', { maximumFractionDigits: 1 }); }
  function propre(l) { return String(l).replace(/[^\p{L}\p{N}\s/’'().-]/gu, '').trim(); }
  function joint(x) { return !!x.outcome && x.outcome !== 'injoignable'; }
  function lireMois() { var n = Number(C.lire(CLE, 6)); return DUREES.indexOf(n) >= 0 ? n : 6; }

  /* ---------------- Calculs ---------------- */
  // Bilan d'un intervalle : un prospect appelé plusieurs fois ne compte qu'une fois dans les contactés.
  function bilan(prospects, log, de, a) {
    var l = log.filter(function (x) { return x.date >= de && x.date <= a; }), vus = {};
    l.forEach(function (x) { vus[x.prospectId] = 1; });
    var signes = prospects.filter(function (p) { return p.signedAt && p.signedAt >= de && String(p.signedAt).slice(0, 10) <= a; });
    var contactes = Object.keys(vus).length, rdv = l.filter(function (x) { return x.outcome === 'rdv_pris'; }).length;
    return { appels: l.length, contactes: contactes, rdv: rdv, taux: N.part(rdv, contactes), joints: l.filter(joint).length,
      clients: signes.length, ca: N.somme(signes, function (p) { return p.dealValue; }), payants: signes.filter(function (p) { return Number(p.dealValue) > 0; }).length, log: l };
  }
  function rapport(prospects, n) {
    var j = N.aujourdhui(), d = dateDe(j), log = N.appels(prospects), cumul = 0, mois = [];
    for (var i = n - 1; i >= 0; i--) {
      var m = new Date(d.getFullYear(), d.getMonth() - i, 1), k = cle(m), fin = i ? cle(new Date(d.getFullYear(), d.getMonth() - i + 1, 0)) : j, b = bilan(prospects, log, k, fin);
      cumul += b.ca;
      b.cle = k.slice(0, 7); b.label = m.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', ''); b.long = m.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
      b.cum = cumul; b.encours = !i;
      b.mrr = N.somme(prospects.filter(function (p) { return p.signedAt && String(p.signedAt).slice(0, 7) <= b.cle && p.statut !== 'resilie'; }), function (p) { return p.mrrValue; });
      mois.push(b);
    }
    // Même durée juste avant, arrêtée au même jour du mois : six mois entamés ne sont pas comparés à six mois pleins.
    var de = mois[0].cle + '-01', avDe = cle(new Date(d.getFullYear(), d.getMonth() - 2 * n + 1, 1)), dernier = new Date(d.getFullYear(), d.getMonth() - n + 1, 0).getDate();
    var avA = cle(new Date(d.getFullYear(), d.getMonth() - n, Math.min(d.getDate(), dernier)));
    // Le mois en cours face au mois précédent, arrêté au même jour.
    var veilleDe = cle(new Date(d.getFullYear(), d.getMonth() - 1, 1)), fin1 = new Date(d.getFullYear(), d.getMonth(), 0).getDate(), veilleA = cle(new Date(d.getFullYear(), d.getMonth() - 1, Math.min(d.getDate(), fin1)));
    return { n: n, mois: mois, de: de, a: j, total: bilan(prospects, log, de, j), avant: bilan(prospects, log, avDe, avA), avDe: avDe, avA: avA, tous: log,
      precedent: bilan(prospects, log, veilleDe, veilleA), veilleDe: veilleDe, veilleA: veilleA };
  }
  function canaux(prospects) {
    var g = {};
    prospects.forEach(function (p) { var k = String(p.canal || '').trim() || AUTRES; (g[k] = g[k] || { id: k, nom: k, n: 0, signes: 0 }).n++; if (p.statut === 'client_signe' || p.statut === 'resilie') g[k].signes++; });
    var l = Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return (a.id === AUTRES) - (b.id === AUTRES) || b.n - a.n; });
    if (l.length > CANAUX.length + 1) l = l.slice(0, CANAUX.length).concat([l.slice(CANAUX.length).reduce(function (s, x) { s.n += x.n; s.signes += x.signes; return s; }, { id: AUTRES, nom: AUTRES, n: 0, signes: 0 })]);
    l.forEach(function (x, i) { x.couleur = x.id === AUTRES || i >= CANAUX.length ? 'var(--g-reste)' : CANAUX[i]; });
    return l;
  }
  function parHeure(log) {
    var l = [];
    for (var h = 8; h <= 18; h++) {
      var a = log.filter(function (x) { return x.time && parseInt(x.time, 10) === h; });
      l.push({ h: h, label: h + 'h', tipLabel: K.heure(h) + ' – ' + K.heure(h + 1), n: a.length, ok: a.filter(joint).length, taux: Math.round(N.part(a.filter(joint).length, a.length)) });
    }
    // Un seul appel réussi ne fait pas un « meilleur créneau » : il en faut trois.
    var top = l.filter(function (x) { return x.n >= 3 && x.ok; }).sort(function (a, b) { return b.ok / b.n - a.ok / a.n || b.n - a.n; })[0];
    if (top) top.fort = true;
    return { heures: l, top: top, vide: !l.some(function (x) { return x.n; }) };
  }
  // Conseils : chaque règle demande assez de données, sinon elle se tait.
  function conseils(prospects, r) {
    var l = [], g = {}, tous = prospects.length ? N.part(prospects.filter(function (p) { return AVANCEES.indexOf(p.statut) >= 0; }).length, prospects.length) : 0;
    function conseil(ton, icone, titre, phrase, action, agir) { l.push({ ton: ton, icone: icone, titre: titre, phrase: phrase, action: action, agir: agir }); }
    prospects.forEach(function (p) { if (p.secteur) (g[p.secteur] = g[p.secteur] || []).push(p); });
    var secteur = Object.keys(g).filter(function (k) { return g[k].length >= 3; }).map(function (k) { return { nom: k, taux: N.part(g[k].filter(function (p) { return AVANCEES.indexOf(p.statut) >= 0; }).length, g[k].length) }; }).sort(function (a, b) { return b.taux - a.taux; })[0];
    if (secteur && secteur.taux > tous) conseil('violet', 'target', texte('Ciblez davantage le secteur {0}', K.mot(secteur.nom)), T('{0} de ses prospects sont allés jusqu’au rendez-vous ou plus loin, contre {1} en moyenne.', dec(secteur.taux) + ' %', dec(tous) + ' %'), N.autorise('prospects') ? 'Voir les prospects' : '', function () { N.aller('prospects'); });

    var h = parHeure(r.tous), avecHeure = r.tous.filter(function (x) { return x.time; }), moyenne = N.part(avecHeure.filter(joint).length, avecHeure.length);
    if (h.top && N.part(h.top.ok, h.top.n) > moyenne) conseil('emerald', 'clock', texte('Appelez entre {0} et {1}', K.heure(h.top.h), K.heure(h.top.h + 1)), T('Vous joignez {0} des contacts sur ce créneau, contre {1} en moyenne.', pc(h.top.ok, h.top.n), dec(moyenne) + ' %'), 'Voir les créneaux', montrerCreneaux);

    // À quel appel le rendez-vous arrive-t-il ? La moitié des rendez-vous est obtenue à cet appel, ou avant.
    var rangs = [], par = {};
    r.tous.slice().sort(function (a, b) { return (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')); }).forEach(function (x) { par[x.prospectId] = (par[x.prospectId] || 0) + 1; if (x.outcome === 'rdv_pris') rangs.push(par[x.prospectId]); });
    rangs.sort(function (a, b) { return a - b; });
    var rang = rangs.length >= 5 ? rangs[Math.floor(rangs.length / 2)] : 0;
    var oublies = rang > 1 ? prospects.filter(function (p) { return p.statut === 'injoignable' && (par[p.id] || 0) < rang; }).length : 0;
    if (oublies) conseil('blue', 'phone', 'Relancez avant d’abandonner', T('Vos rendez-vous arrivent souvent à l’appel n° {0}. Prospects injoignables appelés moins souvent : {1}.', rang, oublies), N.autorise('prospects') ? 'Voir les prospects' : '', function () { N.aller('prospects'); });

    if (!l.some(function (x) { return x.icone === 'target'; }) && !Object.keys(g).length) conseil('violet', 'target', 'Renseignez le secteur de vos prospects', 'Les recommandations se précisent à mesure que vos appels et vos fiches sont enregistrés dans le CRM.', N.autorise('prospects') ? 'Voir les prospects' : '', function () { N.aller('prospects'); });
    return l.slice(0, 3);
  }
  function montrerCreneaux() {
    var c = document.querySelector('.rap-creneaux'); if (!c) return;
    c.scrollIntoView({ behavior: C.calme() ? 'auto' : 'smooth', block: 'center' });
    c.classList.add('vu'); setTimeout(function () { c.classList.remove('vu'); }, 1800);
  }
  // Des semaines entières, du lundi au dimanche : appels de chaque jour, série en cours et records.
  function regularite(log, semaines) {
    var par = {}, j = N.aujourdhui(), d = dateDe(j), debut = N.ajouter(j, -((d.getDay() + 6) % 7) - 7 * (semaines - 1)), l = [];
    log.forEach(function (x) { var c = par[x.date] = par[x.date] || { n: 0, rdv: 0 }; c.n++; if (x.outcome === 'rdv_pris') c.rdv++; });
    for (var k = debut; k <= j; k = N.ajouter(k, 1)) l.push({ jour: k, n: par[k] ? par[k].n : 0, rdv: par[k] ? par[k].rdv : 0 });
    var max = Math.max.apply(null, [1].concat(l.map(function (x) { return x.n; }))), serie = 0, record = 0, cours = 0, i = l.length - 1;
    l.forEach(function (x) { x.ton = x.n ? Math.max(1, Math.round(4 * Math.log(1 + x.n) / Math.log(1 + max))) : 0; // échelle resserrée : une journée record n'efface pas les autres
      cours = x.n ? cours + 1 : 0; record = Math.max(record, cours); });
    if (i >= 0 && !l[i].n) i--; // aujourd'hui encore vide ne casse pas la série
    for (; i >= 0 && l[i].n; i--) serie++;
    var meilleur = l.filter(function (x) { return x.n; }).sort(function (a, b) { return b.n - a.n || (a.jour < b.jour ? 1 : -1); })[0];
    var semaine = [0, 1, 2, 3, 4, 5, 6].map(function (w) { var c = l.filter(function (_, q) { return q % 7 === w; }); return { jour: N.ajouter(debut, w), n: N.somme(c, function (x) { return x.n; }) }; }).sort(function (a, b) { return b.n - a.n; })[0];
    return { jours: l, total: N.somme(l, function (x) { return x.n; }), actifs: l.filter(function (x) { return x.n; }).length, serie: serie, record: record, meilleur: meilleur, semaine: semaine };
  }

  /* ---------------- Performance et chiffre d'affaires ---------------- */
  function Points(p) { // évolution d'un taux, en points
    if (p.avant == null) return null;
    var e = Math.round((p.valeur - p.avant) * 10) / 10;
    return el('span', { class: N.classes('delta', !e ? 'delta-nul' : e > 0 ? 'delta-good' : 'delta-bad') }, e ? ic(e > 0 ? 'arrow-up' : 'arrow-down', 13) : null, K.signe(e, texte('{0} pts', dec(Math.abs(e)))));
  }
  function Legende(p) {
    return el('div', { class: 'legend' }, p.series.map(function (s) { return el('span', { key: s.key, class: 'legend-item' }, el('i', { class: 'legend-swatch', style: { background: s.color } }), s.label); }));
  }
  // Bouton discret en haut à droite d'une carte : la page qui détaille ce qu'elle résume.
  function Aller(p) { return N.autorise(p.page) ? el(N.BoutonIcone, { class: 'rap-aller', icon: 'arrow-up-right', size: 18, label: p.label, onClick: function () { N.aller(p.page); } }) : null; }
  function Performance(p) {
    var r = p.rapport, t = r.total, series = [{ key: 'contactes', label: 'Prospects contactés', color: 'var(--g-1)' }, { key: 'rdv', label: 'Rendez-vous obtenus', color: 'var(--g-2)' }, { key: 'clients', label: 'Clients signés', color: 'var(--g-3)' }];
    var lignes = [{ key: 'appels', label: 'Appels passés', color: 'var(--g-5)', aire: true }, { key: 'taux', label: 'Taux de conversion', color: 'var(--g-4)', droite: true, fmt: function (v) { return dec(v) + ' %'; } }];
    return el(Carte, { icone: 'chart-column', titre: 'Performance commerciale', sous: 'Prospects contactés, rendez-vous obtenus et taux de conversion', class: 'rap-performance' },
      t.appels ? [
        el(Legende, { key: 'l', series: series.concat(lignes) }),
        el(N.Barres, { key: 'g', data: r.mois.map(function (m) { return { label: m.label, tipLabel: m.long, contactes: m.contactes, rdv: m.rdv, appels: m.appels, clients: m.clients, taux: m.contactes ? m.taux : null }; }), series: series, lignes: lignes, height: 238 })]
        : el(N.Vide, { icon: 'barChart', title: 'Aucun appel enregistré sur la période', text: 'Chaque appel passé depuis une fiche alimente ce graphique.' }, el(N.Bouton, { size: 'sm', variant: 'primary', onClick: function () { N.session(); } }, 'Lancer la session')));
  }
  function ChiffreAffaires(p) {
    var r = p.rapport, t = r.total, euros = function (v) { return N.argent(v); }, der = r.mois[r.mois.length - 1];
    return el(Carte, { icone: 'chart-line', titre: 'Évolution du chiffre d’affaires', sous: 'Revenus générés par mois (cumulés)', class: 'rap-ca' },
      el('div', { class: 'rap-valeur' }, el('strong', {}, N.argent(t.ca)), t.ca ? el('span', { class: 'puce rap-plus', title: 'Chiffre d’affaires signé ce mois-ci' }, el('span', { translate: 'no' }, der.label + ' +' + K.mot(N.argent(der.ca)))) : null),
      t.ca > der.ca ? el('p', { class: 'rap-evolution' }, el(Evolution, { valeur: t.ca, avant: t.ca - der.ca }), el('span', {}, 'vs. mois précédent')) : null,
      t.ca ? el(N.Courbe, { data: r.mois.map(function (x) { return { label: x.label, tipLabel: x.long, value: x.cum, ca: x.ca, clients: x.clients }; }), height: 214, label: 'Cumulé sur la période', format: euros,
        detail: function (x) { return [{ value: N.argent(x.ca), label: 'Signé ce mois-là' }, { value: N.nombre(x.clients), label: 'Clients signés' }]; } })
        : el(N.Vide, { compact: true, icon: 'euro', title: 'Aucune vente sur la période', text: 'Le montant d’un projet compte dès que la fiche passe en client.' }));
  }

  /* ---------------- Sources, résultats, créneaux ---------------- */
  function Sources(p) {
    var l = canaux(p.prospects);
    return el(Carte, { icone: 'target', titre: 'Sources de conversion', sous: 'Origine des prospects', class: 'rap-sources', actions: l.length ? el(Aller, { page: 'sources', label: 'Voir les sources' }) : null },
      l.length ? el(K.Anneau, { parts: l, large: true, label: 'Origine des prospects', unite: 'prospects', unite1: 'prospect' })
        : el(N.Vide, { compact: true, icon: 'target', title: 'Aucun prospect', text: 'Ajoutez des prospects pour voir leur origine.' }));
  }
  // Lignes à barre : un nom, sa barre, son nombre ; la part et le reste dans la bulle. Partagées par les issues et le pipeline.
  function Lignes(p) {
    var max = Math.max.apply(null, [1].concat(p.lignes.map(function (x) { return x.n; }))), total = N.somme(p.lignes, function (x) { return x.n; }), clic = p.onClick;
    return el('div', { class: 'rap-lignes', 'data-pres-anim': '', 'data-bsc': JSON.stringify({ t: 'bar', d: p.lignes.filter(function (x) { return x.n; }).map(function (x) { return { l: K.mot(x.nom), v: [x.n], f: [N.nombre(x.n)] }; }) }) }, p.lignes.map(function (x) {
      return el(clic ? 'button' : 'div', { key: x.id, type: clic ? 'button' : undefined, class: 'rap-ligne', style: { '--c': x.couleur }, title: K.mot(x.nom) + ' : ' + [pc(x.n, total), x.bulle].filter(Boolean).join(' · '), onClick: clic ? function () { clic(x); } : undefined },
        el('span', {}, x.nom), el('i', { class: 'rap-voie' }, el('i', { style: { width: (x.n ? Math.max(3, x.n / max * 100) : 0) + '%' } })), el('b', {}, N.nombre(x.n)));
    }));
  }
  function Issues(p) {
    var t = p.rapport.total, noms = {};
    N.RESULTATS.forEach(function (x) { noms[x.id] = propre(x.label); });
    var l = ISSUES.map(function (x) { return { id: x[0], nom: noms[x[0]], couleur: x[1], n: t.log.filter(function (c) { return c.outcome === x[0]; }).length }; });
    return el(Carte, { icone: 'phone', tuile: true, titre: 'Résultats des appels', sous: 'Issue de chaque appel sur la période', class: 'rap-issues',
      actions: t.appels ? el('div', { class: 'rap-total', title: texte('{0} de contacts joints', pc(t.joints, t.appels)) }, el('strong', {}, N.nombre(t.appels)), el('span', {}, 'Appels')) : null },
      t.appels ? el(Lignes, { lignes: l }) : el(N.Vide, { compact: true, icon: 'phone', title: 'Aucun appel enregistré sur la période' }));
  }
  function Creneaux(p) {
    var h = parHeure(p.rapport.total.log);
    return el(Carte, { icone: 'clock', titre: 'Meilleurs créneaux d’appel', sous: 'Taux de réponse des prospects', class: 'rap-creneaux' },
      h.vide ? el(N.Vide, { compact: true, icon: 'clock', title: 'Pas encore d’horaires', text: 'Les heures d’appel s’affichent dès que des appels sont enregistrés.' })
        : [el(N.Barres, { key: 'g', data: h.heures, series: [{ key: 'taux', label: 'Taux de réponse', color: 'var(--accent)', fmt: function (v) { return v + ' %'; } }], format: function (v) { return v + ' %'; }, height: 226, max: 100, palette: ['var(--g-1)', 'var(--g-6)', 'var(--g-7)'], tendance: false, record: false,
          detail: function (x) { return [{ value: N.nombre(x.n), label: 'Appels passés' }]; } }),
        el('p', { key: 'n', class: 'rap-note', 'data-pres-skip': '' }, ic(h.top ? 'clock' : 'info', 15), el('span', {}, h.top ? T('Entre {0} et {1}, {2} de vos appels aboutissent.', K.heure(h.top.h), K.heure(h.top.h + 1), h.top.taux + ' %') : 'Il faut au moins trois appels sur une même heure pour désigner le meilleur créneau.'))]);
  }

  /* ---------------- Recommandations, rendez-vous ---------------- */
  function Conseils(p) {
    var l = p.conseils;
    return el(Carte, { icone: 'sparkles', titre: 'Recommandations', sous: 'Calculées à partir de vos appels et de vos fiches', class: 'tdb-points rap-conseils' },
      l.length ? el('ul', { class: 'tdb-point-liste' }, l.map(function (x, i) {
        return el('li', { key: i }, el('span', { class: 'tp-ic' }, ic(x.icone, 19)), el('div', {}, el('b', {}, x.titre), el('p', {}, x.phrase), x.action ? el(Lien, { onClick: x.agir }, x.action) : null));
      })) : el('div', { class: 'tdb-point-vide' }, el('b', {}, 'Pas encore assez de données'), el('p', {}, 'Les recommandations se précisent à mesure que vos appels et vos fiches sont enregistrés dans le CRM.')));
  }
  function RendezVous() {
    var evs = window.bsCalendrier && window.bsCalendrier.evenements ? window.bsCalendrier.evenements() : [], j = N.aujourdhui(), d = new Date(), maintenant = d.getHours() * 60 + d.getMinutes();
    var l = evs.filter(function (e) { return e.d === j && e.min !== null; }), jour = l.length > 0;
    if (!jour) l = evs.filter(function (e) { return e.d > j && e.min !== null; });
    return el(Carte, { icone: 'activity', titre: 'Activité commerciale', sous: jour ? 'Rendez-vous du jour' : 'Prochains rendez-vous', class: 'rap-rdv', actions: el(Aller, { page: 'agenda', label: 'Voir le calendrier' }) },
      l.length ? el('div', { class: 'rap-rendezvous' }, l.slice(0, 5).map(function (e) {
        var etat = e.d !== j || maintenant < e.min ? ['À venir', 'blue'] : maintenant < e.min + e.dur ? ['En cours', 'emerald'] : ['Passé', 'slate'];
        return el('button', { key: e.k + e.id, type: 'button', class: 'rap-rendez', onClick: function () { if (e.k === 'p') N.ouvrir('prospect', { id: e.id }); else N.ouvrir('taskForm', { id: e.id }); } },
          ic(e.k === 't' ? 'calendar-check' : 'calendar-days', 22), el('time', {}, deux(Math.floor(e.min / 60)) + ':' + deux(e.min % 60), e.d === j ? null : el('small', {}, dite(e.d))),
          el('span', { class: 'td-nom' }, el('b', {}, e.quoi || e.titre), el('small', { translate: 'no' }, e.qui || e.sous || '')), el(N.Badge, { tone: etat[1] }, etat[0]));
      })) : el(N.Vide, { compact: true, icon: 'calendar', title: 'Aucun rendez-vous planifié', text: 'Planifiez vos relances depuis le Calendrier.' }));
  }

  /* ---------------- Revenu récurrent, pipeline ---------------- */
  function Recurrent(p) {
    var m = p.rapport.mois, der = m[m.length - 1], avant = m[m.length - 2], vide = !m.some(function (x) { return x.mrr; });
    return el(Carte, { icone: 'repeat', titre: 'Revenu récurrent (MRR)', sous: 'Abonnements actifs en fin de mois', class: 'rap-mrr' },
      vide ? el(N.Vide, { compact: true, icon: 'trendUp', title: 'Aucun abonnement', text: 'La courbe du MRR démarre avec votre premier abonnement signé.' })
        : [el('div', { key: 'v', class: 'rap-valeur' }, el('strong', {}, N.argent(der.mrr)), el('span', { class: 'puce rap-plus', title: 'Revenu récurrent annuel (MRR × 12)' }, 'ARR ' + N.argent(der.mrr * 12))),
          el('p', { key: 'e', class: 'rap-evolution' }, avant && avant.mrr ? [el(Evolution, { valeur: der.mrr, avant: avant.mrr }), el('span', {}, 'vs. mois précédent')] : el('span', {}, N.pluriel(N.bilan(p.prospects).activeCount, 'client actif', 'clients actifs'))),
          el(N.Courbe, { key: 'c', data: m.map(function (x) { return { label: x.label, tipLabel: x.long, value: x.mrr }; }), height: 240, label: 'MRR', format: function (v) { return N.argent(v); } })]);
  }
  function Pipeline(p) {
    var teintes = { pink: 'var(--g-8)', plum: 'var(--g-3)', slate: 'var(--g-9)' };
    var l = N.ETAPES.map(function (s) {
      var f = p.prospects.filter(function (x) { return x.statut === s; }), v = N.somme(f, function (x) { return x.dealValue; }), ton = N.STATUTS[s].tone;
      return { id: s, nom: N.STATUTS[s].label, couleur: teintes[ton] || (ton === 'violet' ? 'var(--g-8)' : 'var(--g-1)'), n: f.length, bulle: v ? N.argent(v) : '' };
    });
    return el(Carte, { icone: 'kanban', titre: 'Répartition du pipeline', sous: 'Prospects par étape', class: 'rap-pipeline', actions: el(Aller, { page: 'pipeline', label: 'Ouvrir le pipeline' }) },
      p.prospects.length ? el(Lignes, { lignes: l, onClick: N.autorise('pipeline') ? function () { N.aller('pipeline'); } : null }) : el(N.Vide, { compact: true, icon: 'kanban', title: 'Aucun prospect' }));
  }

  /* ---------------- Régularité, équipe ---------------- */
  function Regularite(p) {
    var semaines = 12, g = N.useMemo(function () { return regularite(p.log, semaines); }, [p.log]), mois = [], parSemaine = [];
    for (var s = 0; s < semaines; s++) {
      var a = g.jours[s * 7].jour, b = s ? g.jours[s * 7 - 7].jour : '', n = N.somme(g.jours.slice(s * 7, s * 7 + 7), function (x) { return x.n; });
      mois.push(a.slice(0, 7) !== b.slice(0, 7) ? dite(a, { month: 'short' }).replace('.', '') : '');
      parSemaine.push({ l: texte('Semaine du {0}', dite(a)), v: [n], f: [N.nombre(n)] });
    }
    if (mois[1]) mois[0] = ''; // un mois qui ne garde qu'une semaine n'a pas la place d'être nommé
    function tuile(nom, valeur, unite, sous) { return el('div', { key: nom, class: 'rap-case' }, el('dt', {}, nom), el('dd', {}, valeur, unite ? el('small', {}, unite) : null), sous ? el('dd', { class: 'rap-case-sous' }, sous) : null); }
    return el(Carte, { icone: 'calendar', tuile: true, titre: 'Régularité', sous: texte('Appels par jour, {0} dernières semaines', semaines), class: 'rap-regularite' },
      el('div', { class: 'rap-reg' },
        el('div', { class: 'rap-carreaux', style: { '--s': semaines }, 'data-pres-anim': '', 'data-bsc': JSON.stringify({ t: 'bar', s: ['Appels'], d: parSemaine }) },
          el('div', { class: 'rap-mois', 'aria-hidden': 'true' }, mois.map(function (x, i) { return el('span', { key: i }, x); })),
          el('div', { class: 'rap-noms', 'aria-hidden': 'true' }, [0, 2, 4, 6].map(function (i) { return el('span', { key: i, style: { gridRow: i + 1 } }, dite(N.ajouter(g.jours[0].jour, i), { weekday: 'short' }).replace('.', '')); })),
          el('div', { class: 'rap-grille', role: 'img', 'aria-label': texte('{0} appels sur {1} semaines', g.total, semaines) }, g.jours.map(function (x) {
            return el('i', { key: x.jour, class: 'rap-jour n' + x.ton, title: dite(x.jour, { weekday: 'long', day: 'numeric', month: 'long' }) + ' : ' + N.pluriel(x.n, 'appel') + (x.rdv ? ' · ' + x.rdv + ' RDV' : '') });
          })),
          el('div', { class: 'rap-echelle', 'aria-hidden': 'true' }, el('span', {}, 'Moins'), [0, 1, 2, 3, 4].map(function (i) { return el('i', { key: i, class: 'rap-jour n' + i }); }), el('span', {}, 'Plus'))),
        el('dl', { class: 'rap-cases', 'data-pres-skip': '' },
          tuile('Appels', N.nombre(g.total), null, texte('sur {0} semaines', semaines)),
          tuile('Jours actifs', g.actifs, '/' + g.jours.length, 'avec au moins un appel'),
          tuile('Série en cours', g.serie, ' ' + K.mot(g.serie > 1 ? 'jours' : 'jour'), texte('Record {0}', g.record)),
          tuile('Jour le plus actif', g.total ? el('span', { class: 'rap-jour-nom' }, dite(g.semaine.jour, { weekday: 'long' })) : '—', null, g.meilleur ? texte('Meilleur jour : {0} ({1})', dite(g.meilleur.jour), g.meilleur.n) : null))));
  }
  function Equipe(p) {
    var d = p.equipe, debut = p.rapport.de, l = d && d.membres ? d.membres.map(function (m) {
      var s = d.simulations.filter(function (x) { return x.userId === m.id && String(x.at).slice(0, 10) >= debut; }), nb = function (de, a) { return s.filter(function (x) { return x.note >= de && x.note < a; }).length; };
      var nom = m.name || '?', haut = nb(70, 101);
      return { id: m.id, label: nom, n: s.length, ok: Math.round(N.part(haut, s.length)), note: s.length ? Math.round(N.somme(s, function (x) { return x.note; }) / s.length) : 0, valeurs: { haut: haut, milieu: nb(50, 70), bas: nb(-1, 50) },
        avant: m.photo ? el('img', { class: 'rap-photo', src: m.photo, alt: '' }) : el(N.Avatar, { name: nom, size: 26 }) };
    }).filter(function (x) { return x.n; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 6) : [];
    l.forEach(function (x) { x.apres = x.ok + ' %'; });
    return el(Carte, { icone: 'users', titre: 'Performance par équipe', sous: 'Simulations IA et taux de réussite par membre', class: 'rap-equipe', actions: l.length ? el(Aller, { page: 'entrainement', label: 'Ouvrir les simulations' }) : null },
      d === null ? el('div', { class: 'rap-attente', dangerouslySetInnerHTML: { __html: window.BlackStartLoader.zone('Chargement de l’équipe…') } })
        : l.length ? [el(Legende, { key: 'l', series: NOTES }),
          el(N.Piles, { key: 'g', lignes: l, series: NOTES, totalLabel: 'Simulations IA', format: function (v) { return N.nombre(v); },
            detail: function (x) { return [{ value: x.ok + ' %', label: 'Taux de réussite' }, { value: x.note + ' / 100', label: 'Note moyenne' }]; } })]
          : el(N.Vide, { compact: true, icon: 'users', title: 'Aucune simulation sur la période', text: 'Les simulations IA de l’équipe apparaîtront ici.' }));
  }

  /* ---------------- Détail mois par mois ---------------- */
  var COLONNES = [['mois', 'Mois'], ['contactes', 'Prospects contactés'], ['appels', 'Appels'], ['rdv', 'Rendez-vous obtenus'], ['taux', 'Taux de conversion (%)'], ['clients', 'Clients signés'], ['ca', 'CA nouveau (€)'], ['cum', 'CA cumulé (€)'], ['mrr', 'MRR (€)']];
  function exporter(r) {
    N.telecharger('rapport-' + r.a + '.csv', N.csv(r.mois.map(function (m) { return { mois: m.long, contactes: m.contactes, appels: m.appels, rdv: m.rdv, taux: m.taux, clients: m.clients, ca: m.ca, cum: m.cum, mrr: m.mrr }; }), COLONNES.map(function (c) { return { key: c[0], label: K.mot(c[1]) }; })), 'text/csv;charset=utf-8');
  }
  function Detail(p) {
    var r = p.rapport, t = r.total, max = Math.max.apply(null, [1].concat(r.mois.map(function (m) { return m.taux; }))), der = r.mois[r.mois.length - 1];
    return el(Carte, { icone: 'table', titre: 'Détail mois par mois', class: 'card-flush rap-detail', actions: el(N.Bouton, { variant: 'secondary', size: 'sm', icon: 'download', onClick: function () { exporter(r); } }, 'Exporter en CSV') },
      el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Mois'), el('th', { class: 'right large' }, 'Prospects contactés'), el('th', { class: 'right' }, 'Appels'), el('th', { class: 'right' }, 'Rendez-vous obtenus'), el('th', { class: 'large' }, 'Taux de conversion'), el('th', { class: 'right large' }, 'Clients signés'), el('th', { class: 'right rap-somme' }, 'CA signé'), el('th', { class: 'right large' }, 'MRR'))),
        el('tbody', {}, r.mois.slice().reverse().map(function (m) {
          return el('tr', { key: m.cle }, el('td', {}, el('span', { class: 'cell-main rap-nom-mois' }, m.long), m.encours ? el('span', { class: 'puce' }, 'En cours') : null), el('td', { class: 'right num large' }, N.nombre(m.contactes)), el('td', { class: 'right num' }, N.nombre(m.appels)), el('td', { class: 'right num' }, N.nombre(m.rdv)),
            el('td', { class: 'large' }, el('span', { class: 'rap-taux' }, el('i', { class: 'rap-voie' }, el('i', { style: { width: m.taux / max * 100 + '%' } })), el('b', {}, dec(m.taux) + ' %'))), el('td', { class: 'right num large' }, N.nombre(m.clients)), el('td', { class: 'right num rap-somme' }, m.ca ? N.argent(m.ca) : '—'), el('td', { class: 'right num large' }, m.mrr ? N.argent(m.mrr) : '—'));
        })),
        el('tfoot', {}, el('tr', {}, el('td', {}, 'Total sur la période'), el('td', { class: 'right num large' }, N.nombre(t.contactes)), el('td', { class: 'right num' }, N.nombre(t.appels)), el('td', { class: 'right num' }, N.nombre(t.rdv)), el('td', { class: 'large num rap-total-taux' }, dec(t.taux) + ' %'), el('td', { class: 'right num large' }, N.nombre(t.clients)), el('td', { class: 'right num rap-somme' }, N.argent(t.ca)), el('td', { class: 'right num large' }, N.argent(der.mrr)))))),
      el('p', { class: 'rap-pied' }, 'Un prospect appelé plusieurs fois ne compte qu’une fois : le total des contactés n’est pas la somme des mois.', t.rdv ? [' ', texte('Il faut en moyenne {0} appels pour un rendez-vous.', dec(t.appels / t.rdv))] : null, t.payants ? [' ', texte('Montant moyen d’un client signé : {0}.', N.argent(Math.round(t.ca / t.payants)))] : null));
  }

  /* ---------------- Page ---------------- */
  // Le suivi du client idéal (modules/bs-niche.js) dessine lui-même son contenu : la page ne lui donne qu'un élément.
  function Niche() {
    var boite = N.useRef(null);
    N.useEffect(function () { if (window.bsNiche && boite.current) window.bsNiche.monter(boite.current); }, []);
    return el('div', { class: 'bsn-root', ref: boite });
  }
  function Page() {
    var d = N.useStore(N.donnees), jour = N.aujourdhui(), e = N.useState(lireMois), n = e[0], poser = e[1], q = N.useState(null), equipe = q[0], recevoir = q[1];
    var admin = !!(window.BS_SERVER && window.BS_SERVER.user && window.BS_SERVER.user.role === 'admin');
    N.useStore(N.ecran, function (s) { return s.bsAcces; });
    var prospects = N.useMemo(function () { return d.prospects.filter(function (p) { return p && !p.supprime; }); }, [d.prospects]);
    var r = N.useMemo(function () { return rapport(prospects, n); }, [prospects, n, jour]), t = r.total, av = r.avant, m = r.mois, der = m[m.length - 1];
    var avis = N.useMemo(function () { return conseils(prospects, r); }, [prospects, r]);
    N.useEffect(function () {
      if (!admin) return;
      var ici = true;
      fetch('/api/equipe/apercu', { credentials: 'same-origin', headers: { 'X-Requested-With': 'blackstart' } }).then(function (x) { if (!x.ok) throw new Error(String(x.status)); return x.json(); })
        .then(function (x) { if (ici) recevoir(x); }).catch(function () { if (ici) recevoir({ membres: [], simulations: [] }); });
      return function () { ici = false; };
    }, [admin]);
    var pr = r.precedent, bulle = texte('Comparé au mois précédent, arrêté au même jour (du {0} au {1})', dite(r.veilleDe, { day: 'numeric', month: 'long' }), dite(r.veilleA, { day: 'numeric', month: 'long' }));
    function sous(avant, ceMois) { return avant ? 'vs. mois précédent' : texte('{0} ce mois-ci', ceMois); }

    return el('div', { class: 'tdb rap' },
      el(N.EnTete, { title: 'Rapports & analyses', subtitle: texte('Vos résultats commerciaux du {0} au {1}', dite(r.de, { day: 'numeric', month: 'long' }), dite(r.a, { day: 'numeric', month: 'long', year: 'numeric' })) },
        el(N.Segments, { value: n, onChange: function (v) { poser(v); C.garder(CLE, v); }, options: DUREES.map(function (x) { return { value: x, label: texte('{0} mois', x), title: texte('{0} derniers mois', x) }; }) }),
        el('button', { type: 'button', class: 'btn btn-primary tdb-exporter', 'aria-label': 'Exporter le rapport', onClick: function () { exporter(r); } }, ic('download', 16), el('span', {}, 'Exporter le rapport'))),

      el('div', { class: 'tdb-chiffres rap-chiffres' },
        el(Chiffre, { icone: 'users', label: 'Prospects contactés', value: N.nombre(t.contactes), bulle: bulle, evolution: el(Evolution, { valeur: der.contactes, avant: pr.contactes }), sub: sous(pr.contactes, N.nombre(der.contactes)), courbe: t.contactes ? m.map(function (x) { return x.contactes; }) : null, couleur: 'var(--g-1)' }),
        el(Chiffre, { icone: 'calendar-days', label: 'Rendez-vous obtenus', value: N.nombre(t.rdv), bulle: bulle, evolution: el(Evolution, { valeur: der.rdv, avant: pr.rdv }), sub: sous(pr.rdv, N.nombre(der.rdv)), courbe: t.rdv ? m.map(function (x) { return x.rdv; }) : null, couleur: 'var(--g-1)' }),
        el(Chiffre, { icone: 'percent', label: 'Taux de conversion', value: dec(t.taux) + ' %', bulle: bulle, evolution: pr.contactes && der.contactes ? el(Points, { valeur: der.taux, avant: pr.taux }) : null, sub: pr.contactes && der.contactes ? 'vs. mois précédent' : 'rendez-vous par prospect contacté', courbe: t.rdv ? m.map(function (x) { return x.taux; }) : null, couleur: 'var(--g-reste)' }),
        el(Chiffre, { icone: 'euro', label: 'Revenus générés', value: N.argent(t.ca), bulle: texte('{0} signés ce mois-ci', N.argent(der.ca)), evolution: el(Evolution, { valeur: t.ca, avant: t.ca - der.ca }), sub: sous(t.ca - der.ca, N.argent(der.ca)), courbe: t.ca ? m.map(function (x) { return x.cum; }) : null, couleur: 'var(--g-3)' })),

      el('div', { class: 'rap-deux' }, el(Performance, { rapport: r }), el(ChiffreAffaires, { rapport: r })),
      el('div', { class: 'rap-moities' }, el(Sources, { prospects: prospects }), admin ? el(Equipe, { equipe: equipe, rapport: r }) : el(Issues, { rapport: r })),
      el('div', { class: 'rap-moities' }, el(RendezVous, { donnees: d }), el(Creneaux, { rapport: r })),
      el(Conseils, { conseils: avis }),
      el('div', { class: 'rap-moities' }, el(Recurrent, { rapport: r, prospects: prospects }), el(Pipeline, { prospects: prospects })),
      el('div', { class: admin ? 'rap-reg-issues' : '' }, el(Regularite, { log: r.tous }), admin ? el(Issues, { rapport: r }) : null),
      el(Detail, { rapport: r }),
      el(Niche, {}));
  }

  window.bsRapports = {
    brancher: function (noyau) {
      N = noyau; C = window.bsCoquille; K = window.bsKit; el = C.el;
      T = K.phrase; texte = K.texte; pc = K.part; Carte = K.Carte; Lien = K.Lien; Chiffre = K.Chiffre; Evolution = K.Evolution;
    },
    Page: Page,
    rapport: function (n) { return rapport(N.donnees.get().prospects, n || lireMois()); }
  };
})();
