/* Blackstart CRM : l'équipe d'assistants IA (Claude).
 *
 * Assistant de l'équipe, CEO, VP Sales, Directeur de production, Chasseur de leads, Marketing, Finance, Clients :
 * le serveur (/api/ia/assistants) donne la liste de ceux ouverts au membre connecté ; un administrateur les voit
 * tous et choisit qui a accès à chacun.
 * - panneau(el, o) : la conversation avec un assistant. Compacte sur la page Aujourd'hui (choix de l'assistant, raccourcis
 *   vers les rubriques) ; en grand sur la page Assistants IA (compétences et leur méthode, questions proposées).
 * - contexte() : l'état du CRM envoyé à Claude avec la question. Chiffres, entreprises, statuts, montants, dates ;
 *   jamais les noms, téléphones ni e-mails des contacts.
 * Les conversations restent dans ce navigateur (une par assistant et par membre).
 * Styles : styles/assistants.css.
 */
(function () {
  'use strict';
  if (window.bsAssistants) return;

  var CONF = window.BS_SERVER && typeof window.BS_SERVER === 'object' ? window.BS_SERVER : null;
  var USER = CONF && CONF.user ? CONF.user : null;
  var API = '/api/ia';
  var MAX_MSG = 40;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function deux(n) { return (n < 10 ? '0' : '') + n; }
  function jour(d) { d = d || new Date(); return d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate()); }
  function euros(n) { return (Number(n) || 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }); }
  var EXTRA = {
    'ia-send': '<path d="M3.7 3.2 21 12 3.7 20.8a.5.5 0 0 1-.7-.6L5.6 12 3 3.8a.5.5 0 0 1 .7-.6Z"/><path d="M5.6 12H12"/>',
    'chev-down': '<path d="m6 9 6 6 6-6"/>',
  };
  function ic(name, size) {
    var pl = window.bsIcones && window.bsIcones.plein && window.bsIcones.plein(name);
    var hs = window.__bsHs ? window.__bsHs() : null;
    var inner = pl || EXTRA[name] || (window.bsIcones && window.bsIcones.svg(name)) || (hs && hs[name]) || '';
    return '<svg class="ic" width="' + (size || 16) + '" height="' + (size || 16) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
  }
  function api(method, path, body) {
    return fetch(API + path, { method: method, credentials: 'same-origin', headers: Object.assign({ 'X-Requested-With': 'blackstart' }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { if (!r.ok) { var e = new Error(b.error || 'Le serveur ne répond pas : réessayez.'); e.code = b.code; e.status = r.status; throw e; } return b; }); });
  }
  function prenom() {
    var n = (USER && USER.name) || '';
    if (!n) { var s = etat(); n = ((s.companyInfo || {}).expediteur || '').split(/[\s—-]/)[0]; }
    return String(n).trim().split(/\s+/)[0] || '';
  }

  // ---------------------------------------------------------------- état du CRM pour Claude
  function etat() { var r = window.__bsStore; return r && r.get ? r.get() : {}; }
  var STATUTS = { a_appeler: 'À appeler', injoignable: 'Injoignable', rdv_pris: 'RDV pris', audit_realise: 'Audit réalisé', proposition_envoyee: 'Proposition envoyée', client_signe: 'Client actif', resilie: 'Résilié', perdu: 'Perdu' };
  var FERMES = ['client_signe', 'perdu', 'resilie'];
  function appels(ps, du, au) {
    var n = 0, joints = 0, rdv = 0;
    ps.forEach(function (p) { (p.callLog || []).forEach(function (c) { if (c.date >= du && c.date <= au) { n++; if (c.outcome !== 'injoignable') joints++; if (c.outcome === 'rdv_pris') rdv++; } }); });
    return { n: n, joints: joints, rdv: rdv };
  }
  // refs : « P3 » → identifiant du prospect, pour les actions proposées par l'assistant.
  function contexteComplet() {
    var s = etat(), ps = (s.prospects || []).filter(function (p) { return p && !p.supprime; }), t = jour(), lignes = [];
    var refs = {}, refDe = {}, nRef = 0;
    function ref(p) { if (!refDe[p.id]) { nRef++; refDe[p.id] = 'P' + nRef; refs['P' + nRef] = p.id; } return '[' + refDe[p.id] + '] '; }
    var d7 = new Date(); d7.setDate(d7.getDate() - 6); d7 = jour(d7);
    var d30 = new Date(); d30.setDate(d30.getDate() - 29); d30 = jour(d30);
    var parStatut = {};
    ps.forEach(function (p) { parStatut[p.statut] = (parStatut[p.statut] || 0) + 1; });
    var aAppeler = ps.filter(function (p) { return p.prochaineRelance && p.prochaineRelance <= t && FERMES.indexOf(p.statut) < 0 && !p.nePlusContacter; });
    var retard = aAppeler.filter(function (p) { return p.prochaineRelance < t; });
    var a1 = appels(ps, t, t), a7 = appels(ps, d7, t), a30 = appels(ps, d30, t);
    var clients = ps.filter(function (p) { return p.statut === 'client_signe'; });
    var mrr = clients.reduce(function (x, p) { return x + (Number(p.mrrValue) || 0); }, 0);
    var st = s.settings || {};
    lignes.push('Date : ' + new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
    if (s.companyInfo && s.companyInfo.nom) lignes.push('Entreprise : ' + s.companyInfo.nom);
    lignes.push('Prospects : ' + ps.length + ' (' + Object.keys(parStatut).map(function (k) { return (STATUTS[k] || k) + ' ' + parStatut[k]; }).join(', ') + ')');
    lignes.push('Appels prévus aujourd’hui : ' + aAppeler.length + ', dont ' + retard.length + ' en retard');
    lignes.push('Appels aujourd’hui : ' + a1.n + ' (' + a1.joints + ' joints, ' + a1.rdv + ' RDV) ; 7 derniers jours : ' + a7.n + ' (' + a7.joints + ' joints, ' + a7.rdv + ' RDV) ; 30 jours : ' + a30.n + ' (' + a30.joints + ' joints, ' + a30.rdv + ' RDV)');
    lignes.push('Objectifs : ' + (st.targetCallsWeek || 0) + ' appels et ' + (st.targetRdvWeek || 0) + ' RDV par semaine, ' + euros(st.targetCaMonth) + ' signés par mois, MRR visé ' + euros(st.targetMrr));
    lignes.push('Clients actifs : ' + clients.length + ', MRR ' + euros(mrr));
    var nouveaux = ps.filter(function (p) { return p.createdAt && p.createdAt >= d7; }).length;
    lignes.push('Nouveaux prospects sur 7 jours : ' + nouveaux);
    var secteurs = {};
    ps.forEach(function (p) { if (p.secteur) secteurs[p.secteur] = (secteurs[p.secteur] || 0) + 1; });
    // Sources des prospects (champ « canal ») et combien sont devenus clients, pour le ROI des sources.
    var sources = {};
    ps.forEach(function (p) { var k = String(p.canal || '').trim(); if (!k) return; var x = sources[k] || (sources[k] = { n: 0, c: 0 }); x.n++; if (p.statut === 'client_signe') x.c++; });
    if (Object.keys(sources).length) lignes.push('Sources des prospects : ' + Object.keys(sources).sort(function (a, b) { return sources[b].n - sources[a].n; }).slice(0, 10).map(function (k) { return k + ' ' + sources[k].n + ' (' + sources[k].c + ' clients)'; }).join(', '));
    lignes.push('Secteurs : ' + Object.keys(secteurs).sort(function (a, b) { return secteurs[b] - secteurs[a]; }).slice(0, 8).map(function (k) { return k + ' ' + secteurs[k]; }).join(', '));
    // Affaires en cours (entreprise, secteur, ville, statut, valeur, relance, dernier appel), sans les contacts.
    var enCours = ps.filter(function (p) { return FERMES.indexOf(p.statut) < 0; }).sort(function (a, b) { return String(a.prochaineRelance || '9999').localeCompare(String(b.prochaineRelance || '9999')); }).slice(0, 40);
    if (enCours.length) {
      lignes.push('Affaires en cours (40 au plus, relance la plus proche d’abord) :');
      enCours.forEach(function (p) {
        var dernier = (p.callLog || [])[0];
        lignes.push('- ' + ref(p) + [p.entreprise, p.secteur, p.ville].filter(Boolean).join(' · ') + ' | ' + (STATUTS[p.statut] || p.statut) +
          (p.priorite ? ' | priorité ' + p.priorite : '') + (p.dealValue ? ' | ' + euros(p.dealValue) : '') +
          (p.prochaineRelance ? ' | relance ' + p.prochaineRelance + (p.prochaineRelance < t ? ' (en retard)' : '') : '') +
          (dernier ? ' | dernier appel ' + dernier.date + ' : ' + (STATUTS[dernier.outcome] || dernier.outcome) : ''));
      });
    }
    if (clients.length) {
      lignes.push('Clients actifs (25 au plus, les plus récents d’abord) :');
      clients.slice().sort(function (a, b) { return String(b.signedAt || '').localeCompare(String(a.signedAt || '')); }).slice(0, 25).forEach(function (p) {
        var dernier = (p.callLog || [])[0];
        lignes.push('- ' + ref(p) + [p.entreprise, p.secteur, p.ville].filter(Boolean).join(' · ') + (p.signedAt ? ' | client depuis ' + p.signedAt : '') +
          (p.mrrValue ? ' | ' + euros(p.mrrValue) + ' par mois' : '') + (dernier ? ' | dernier appel ' + dernier.date : ' | aucun appel noté'));
      });
    }
    var fact = (s.factures || []).filter(function (f) { return f && f.statut === 'a_payer'; });
    if (fact.length) {
      lignes.push('Factures à payer : ' + fact.length);
      fact.slice(0, 15).forEach(function (f) {
        var p = ps.filter(function (x) { return x.id === f.prospectId; })[0];
        lignes.push('- ' + (f.numero || 'Facture') + (p ? ' · ' + ref(p) + p.entreprise : '') + (f.echeance ? ' · échéance ' + f.echeance : '') + (f.date ? ' · émise le ' + f.date : ''));
      });
    }
    var taches = (s.tasks || []).filter(function (x) { return x && !x.done && x.due && x.due <= t; });
    if (taches.length) lignes.push('Tâches à faire aujourd’hui ou en retard : ' + taches.slice(0, 12).map(function (x) { return x.title; }).join(' ; '));
    return { texte: lignes.join('\n').slice(0, 29000), refs: refs };
  }
  function contexte() { return contexteComplet().texte; }

  // ---------------------------------------------------------------- liste et conversations
  var S = { liste: null, ia: null, charge: null, err: '', conv: {}, envoi: {}, choisi: null };
  var cleConv = 'bs-assistants-conv-' + (USER ? USER.id : 'local');
  try { S.conv = JSON.parse(localStorage.getItem(cleConv) || '{}') || {}; } catch (e) { S.conv = {}; }
  try { S.choisi = localStorage.getItem('bs-assistants-choisi') || null; } catch (e) { /* facultatif */ }
  function garder() { try { localStorage.setItem(cleConv, JSON.stringify(S.conv)); } catch (e) { /* facultatif */ } }
  var abonnes = [];
  function prevenir() { abonnes = abonnes.filter(function (f) { return f(); }); }
  function charger(force) {
    if (!CONF) { S.liste = []; S.ia = false; return Promise.resolve(S.liste); }
    if (S.charge && !force) return S.charge;
    S.charge = api('GET', '/assistants').then(function (b) { S.liste = b.assistants || []; S.ia = !!b.ia; S.err = ''; prevenir(); return S.liste; })
      .catch(function (e) { S.liste = S.liste || []; S.err = e.message; S.charge = null; prevenir(); return S.liste; });
    return S.charge;
  }
  function assistant(id) { return (S.liste || []).filter(function (a) { return a.id === id; })[0] || null; }
  function messages(id) { return S.conv[id] || (S.conv[id] = []); }
  // comp : la compétence lancée ({ id, titre }), dont le serveur met la méthode en avant.
  function envoyer(id, texte, comp) {
    texte = String(texte || '').trim();
    if (!texte || S.envoi[id]) return;
    var l = messages(id);
    l.push(Object.assign({ de: 'moi', texte: texte, at: Date.now() }, comp ? { comp: { id: comp.id, titre: comp.titre } } : {}));
    if (l.length > MAX_MSG) l.splice(0, l.length - MAX_MSG);
    garder();
    if (!CONF) { l.push({ de: 'ia', texte: 'L’assistant IA fonctionne avec la version en ligne du CRM (connexion de l’équipe).', at: Date.now(), info: true }); garder(); prevenir(); return; }
    S.envoi[id] = true; prevenir();
    var ctx = contexteComplet();
    api('POST', '/assistants/' + encodeURIComponent(id), { messages: l.filter(function (m) { return !m.info; }).map(function (m) { return { de: m.de, texte: m.texte + resumeActions(m) }; }), contexte: ctx.texte, competence: comp ? comp.id : undefined, langue: window.bsLangue ? window.bsLangue.langue : undefined })
      .then(function (b) { l.push({ de: 'ia', texte: b.texte || '…', at: Date.now(), actions: Array.isArray(b.actions) ? b.actions : [], refs: ctx.refs }); })
      .catch(function (e) {
        var t = e.code === 'SANS_CLE'
          ? (USER && USER.role === 'admin' ? 'L’IA n’est pas encore branchée. Collez votre clé IA dans Simulations IA (lien « Clé IA »), puis reposez votre question.' : 'L’IA n’est pas encore branchée : demandez à un administrateur de coller la clé IA dans Simulations IA.')
          : e.message;
        l.push({ de: 'ia', texte: t, at: Date.now(), info: true });
      })
      .then(function () { S.envoi[id] = false; garder(); prevenir(); });
  }
  function effacer(id) { S.conv[id] = []; garder(); prevenir(); }

  // ---------------------------------------------------------------- actions proposées (les « employés IA »)
  var STATUT_LABEL = { a_appeler: 'À appeler', injoignable: 'Injoignable', rdv_pris: 'RDV pris', audit_realise: 'Audit réalisé', proposition_envoyee: 'Proposition envoyée', client_signe: 'Client actif', perdu: 'Perdu' };
  var CANAL_LABEL = { email: 'e-mail', sms: 'SMS', linkedin: 'LinkedIn', whatsapp: 'WhatsApp', appel: 'script d’appel' };
  function prospectDe(m, a) { var id = a.prospect && m.refs ? m.refs[a.prospect] : null; return id ? (etat().prospects || []).filter(function (p) { return p.id === id; })[0] || null : null; }
  function dateCourte(d, h) { if (!d) return h || ''; try { return new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) + (h ? ' à ' + h : ''); } catch (e) { return d; } }
  // Ce que l'assistant avait proposé, rappelé dans l'historique envoyé à Claude.
  function resumeActions(m) {
    if (!m.actions || !m.actions.length) return '';
    return '\n(Actions proposées : ' + m.actions.map(function (a) { return a.type + (a.prospect ? ' ' + a.prospect : '') + (a.titre ? ' « ' + a.titre + ' »' : '') + (a.fait ? ' [appliquée]' : ''); }).join(' ; ') + ')';
  }
  function decrire(m, a) {
    var p = prospectDe(m, a), ent = p ? (p.entreprise || p.contact) : '';
    switch (a.type) {
      case 'tache': return { i: 'list-checks', t: 'Tâche : ' + (a.titre || 'sans titre'), d: [dateCourte(a.date, a.heure), ent].filter(Boolean).join(' · ') };
      case 'relance': return { i: 'calendar-check', t: 'Relance : ' + (ent || '?'), d: dateCourte(a.date, a.heure) || 'Date à choisir', manque: !p || !a.date };
      case 'statut': return { i: 'activity', t: 'Statut : ' + (ent || '?') + ' → ' + (STATUT_LABEL[a.statut] || '?'), d: '', manque: !p || !a.statut };
      case 'note': return { i: 'sticky-note', t: 'Note sur ' + (ent || '?'), d: a.texte.slice(0, 160) + (a.texte.length > 160 ? '…' : ''), manque: !p || !a.texte };
      case 'email': return { i: 'mail', t: 'E-mail à ' + (ent || '?') + (a.objet ? ' : ' + a.objet : ''), d: a.texte.slice(0, 160) + (a.texte.length > 160 ? '…' : ''), manque: !p, mail: true };
      case 'modele': return { i: 'library', t: 'Modèle ' + (CANAL_LABEL[a.canal] || 'de message') + ' : ' + (a.titre || 'sans titre'), d: a.texte.slice(0, 160) + (a.texte.length > 160 ? '…' : ''), manque: !a.texte };
    }
    return { i: 'circle', t: a.type, d: '', manque: true };
  }
  function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
  function heureNow() { var n = new Date(); return deux(n.getHours()) + ':' + deux(n.getMinutes()); }
  function evenement(pid, type, texte) {
    var r = window.__bsStore; if (!r || !r.set) return;
    var ev = { id: uid(), ts: new Date().toISOString(), date: jour(), time: heureNow(), type: type, text: texte };
    r.set(function (s) { return { prospects: (s.prospects || []).map(function (x) { return x.id === pid ? Object.assign({}, x, { events: [ev].concat(x.events || []).slice(0, 200), updatedAt: jour() }) : x; }) }; });
  }
  function toast(t, tone) {
    var Y = window.__bsY; if (!Y || !Y.set) return;
    var x = { id: uid(), message: t, tone: tone || 'success', action: null, actionLabel: 'Annuler' };
    Y.set(function (s) { return { toasts: (s.toasts || []).slice(-2).concat([x]) }; });
    setTimeout(function () { Y.set(function (s) { return { toasts: (s.toasts || []).filter(function (y) { return y.id !== x.id; }) }; }); }, 2800);
  }
  function remplir(txt, p) {
    var c = String(p.contact || '').trim(), pre = /^(m\.|mme|mlle|dr|me|pr)\b/i.test(c) ? c : c.split(/\s+/)[0];
    var moi = (USER && USER.name) || ((etat().companyInfo || {}).expediteur) || '';
    return String(txt || '').replace(/\{\{\s*prenom\s*\}\}/gi, pre || '').replace(/\{\{\s*entreprise\s*\}\}/gi, p.entreprise || '').replace(/\{\{\s*moi\s*\}\}/gi, moi)
      .replace(/Bonjour ,/g, 'Bonjour,');
  }
  // Applique une action ; renvoie un message d'erreur, ou '' quand c'est fait.
  function executer(nomAssistant, m, a) {
    var r = window.__bsStore; if (!r || !r.set) return 'Le CRM n’est pas prêt.';
    var p = prospectDe(m, a), par = ' (' + nomAssistant + ')';
    if ((a.type === 'relance' || a.type === 'statut' || a.type === 'note' || a.type === 'email') && !p) return 'Prospect introuvable.';
    if (a.type === 'tache') {
      var tache = { id: uid(), title: a.titre || 'Tâche', prospectId: p ? p.id : null, due: a.date || jour(), heure: a.heure || '', priorite: '', notes: 'Proposée par ' + nomAssistant + '.', done: false, createdAt: jour() };
      r.set(function (s) { return { tasks: [tache].concat(s.tasks || []) }; });
      if (p) evenement(p.id, 'task', 'Tâche : ' + tache.title + par);
    } else if (a.type === 'relance') {
      if (!a.date) return 'Date de relance manquante.';
      r.set(function (s) { return { prospects: (s.prospects || []).map(function (x) { return x.id === p.id ? Object.assign({}, x, { prochaineRelance: a.date, prochaineRelanceHeure: a.heure || '' }) : x; }) }; });
      evenement(p.id, 'relance', 'Relance planifiée le ' + dateCourte(a.date, a.heure) + par);
    } else if (a.type === 'statut') {
      if (!STATUT_LABEL[a.statut]) return 'Statut inconnu.';
      r.set(function (s) { return { prospects: (s.prospects || []).map(function (x) { return x.id === p.id ? Object.assign({}, x, { statut: a.statut }, a.statut === 'client_signe' && !x.signedAt ? { signedAt: jour() } : {}) : x; }) }; });
      evenement(p.id, 'status', 'Statut : ' + STATUT_LABEL[a.statut] + par);
    } else if (a.type === 'note') {
      evenement(p.id, 'note', a.texte + par);
    } else if (a.type === 'email') {
      if (!window.bsMail || !window.bsMail.composer) return 'La rubrique Mail n’est pas disponible.';
      window.bsMail.composer({ a: p.email || '', sujet: remplir(a.objet, p), texte: remplir(a.texte, p), prospectId: p.id });
      return '';
    } else if (a.type === 'modele') {
      if (!window.bsMarketing || !window.bsMarketing.majListe) return 'La rubrique Modèles n’est pas disponible.';
      var mo = { id: 'mdl-ia-' + uid(), type: CANAL_LABEL[a.canal] ? a.canal : 'email', titre: a.titre || 'Modèle', sujet: a.objet || '', texte: a.texte, creeLe: new Date().toISOString(), modifieLe: new Date().toISOString() };
      window.bsMarketing.majListe('modeles', function (l) { return [mo].concat(l); });
    }
    return '';
  }
  function appliquer(idAssistant, mi, ai) {
    var m = messages(idAssistant)[mi], a = m && m.actions && m.actions[ai], as = assistant(idAssistant);
    if (!a || (a.fait && a.type !== 'email')) return;
    var err = executer(as ? nomCourt(as) : 'Assistant IA', m, a);
    if (err) { toast(err, 'error'); return; }
    a.fait = true; garder(); prevenir();
    if (a.type !== 'email') toast(decrire(m, a).t.split(' :')[0] + ' : fait');
  }
  function toutAppliquer(idAssistant, mi) {
    var m = messages(idAssistant)[mi]; if (!m || !m.actions) return;
    var n = 0, as = assistant(idAssistant);
    m.actions.forEach(function (a) { if (a.fait || a.type === 'email' || decrire(m, a).manque) return; if (!executer(as ? nomCourt(as) : 'Assistant IA', m, a)) { a.fait = true; n++; } });
    garder(); prevenir();
    toast(n + ' action' + (n > 1 ? 's' : '') + ' appliquée' + (n > 1 ? 's' : ''));
  }
  function actionsHtml(m, mi) {
    if (!m.actions || !m.actions.length) return '';
    var restant = m.actions.filter(function (a) { return !a.fait && a.type !== 'email' && !decrire(m, a).manque; }).length;
    return '<div class="bsas-actions">' + m.actions.map(function (a, ai) {
      var d = decrire(m, a);
      return '<div class="bsas-action' + (a.fait ? ' fait' : '') + '"><span class="bsas-action-ic">' + ic(d.i, 15) + '</span><div class="bsas-action-t"><b>' + esc(d.t) + '</b>' + (d.d ? '<small>' + esc(d.d) + '</small>' : '') + '</div>' +
        (a.fait && !d.mail ? '<span class="bsas-ok">' + ic('check', 14) + 'Fait</span>'
          : '<button type="button" data-appliquer="' + mi + ':' + ai + '"' + (d.manque ? ' disabled title="Il manque une information"' : '') + '>' + (d.mail ? 'Ouvrir dans Mail' : 'Appliquer') + '</button>') + '</div>';
    }).join('') + (restant > 1 ? '<button type="button" class="bsas-tout" data-tout-appliquer="' + mi + '">Tout appliquer (' + restant + ')</button>' : '') + '</div>';
  }

  // Texte de Claude → HTML simple : gras, listes, paragraphes.
  function md(t) {
    var out = [], liste = null;
    String(t || '').split('\n').forEach(function (ligne) {
      var l = esc(ligne).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|\s)\*([^*\s][^*]*)\*/g, '$1<i>$2</i>');
      var m = /^\s*(?:[-•*]|(\d+)[.)])\s+(.*)$/.exec(l);
      if (m) {
        var type = m[1] ? 'ol' : 'ul';
        if (!liste || liste.type !== type) { if (liste) out.push('</' + liste.type + '>'); liste = { type: type }; out.push('<' + type + '>'); }
        out.push('<li>' + m[2] + '</li>');
        return;
      }
      if (liste) { out.push('</' + liste.type + '>'); liste = null; }
      if (l.trim()) out.push('<p>' + l.replace(/^#+\s*/, '') + '</p>');
    });
    if (liste) out.push('</' + liste.type + '>');
    return out.join('');
  }

  // ---------------------------------------------------------------- carte « Assistant IA » (page Aujourd'hui)
  // Ce que l'assistant de l'équipe propose, chaque ligne mène à la bonne rubrique.
  var AIDES = [
    { t: 'Trouver des prospects qualifiés', page: 'leads', i: 'users' },
    { t: 'Rédiger des messages personnalisés', page: 'modeles', i: 'pencil' },
    { t: 'Lancer des campagnes d’emailing', page: 'campagnes', i: 'megaphone' },
    { t: 'Suivre vos réponses et rendez-vous', page: 'agenda', i: 'calendar' },
    { t: 'Enchaîner vos appels du jour', act: 'session', i: 'phone' },
  ];
  function nomCourt(a) { return a.id === 'membre' ? (prenom() || 'Blackstart') + ' 2.0' : a.nom; }

  // Une teinte par assistant ; celui de toute l'équipe porte le violet de la marque.
  function ton(a) { return 'tone-' + ({ blue: 'violet', violet: 'indigo' }[a.couleur] || a.couleur); }
  function pastille(a, taille) { return '<span class="bsas-pastille ' + ton(a) + '">' + ic(a.id === 'membre' ? 'bot' : a.icone, taille || 18) + '</span>'; }

  function panneau(el, o) {
    o = o || {};
    if (el.__bsas) { el.__bsas.dessiner(); return el.__bsas; }
    var ui = { menu: false, comps: false, methode: -1, amorce: null };
    // Une compétence : lancée tout de suite, ou le champ pré-rempli quand elle a besoin d'un détail (« amorce »).
    function lancer(c) {
      var a = choisi(); if (!a || !c) return;
      ui.comps = false;
      if (!c.amorce) { ui.amorce = null; envoyer(a.id, c.consigne, c); return; }
      ui.amorce = c; dessiner();
      var champ = el.querySelector('.bsas-champ');
      if (champ) { champ.value = c.amorce; champ.focus(); try { champ.setSelectionRange(champ.value.length, champ.value.length); } catch (e) { /* facultatif */ } }
    }
    function choisi() {
      var l = S.liste || [];
      return assistant(S.choisi) || assistant(o.defaut || 'membre') || l[0] || null;
    }
    function dessiner() {
      if (!el.isConnected && el.__bsasVu) return false;
      el.__bsasVu = true;
      var a = choisi(), l = S.liste || [];
      if (a && ui.pour !== a.id) { ui.pour = a.id; ui.comps = false; ui.methode = -1; ui.amorce = null; }
      function seul(texte) { el.innerHTML = '<section class="card bsas-card"><div class="bsas-tete"><span class="bsas-pastille tone-violet">' + ic('bot', 20) + '</span><div class="bsas-t"><b>Assistant IA</b><span>' + texte + '</span></div></div></section>'; return true; }
      if (!S.liste) return seul(BlackStartLoader.mini('Chargement…'));
      if (!a) return seul(esc(S.err || (CONF ? 'Aucun assistant IA n’est ouvert à votre compte : demandez l’accès à un administrateur.' : 'L’assistant IA fonctionne avec la version en ligne du CRM.')));
      var msgs = messages(a.id), occupe = !!S.envoi[a.id], membre = a.id === 'membre', grand = !!o.detaille;
      var intro = msgs.length ? '' : grand
        ? '<div class="bsas-bulle bsas-intro">' + pastille(a, 26) + '<h3>' + esc(nomCourt(a)) + '</h3><p>' + esc(a.description) + '</p></div>'
        : '<div class="bsas-bulle bsas-intro">' + (membre ? '<p>Bonjour ! Je peux vous aider à :</p><ul class="bsas-aides">' + AIDES.map(function (x, i) { return '<li><button type="button" data-aide="' + i + '">' + ic(x.i, 15) + '<span>' + esc(x.t) + '</span>' + ic('arrow-right', 14) + '</button></li>'; }).join('') + '</ul>' : '<p>' + esc(a.description) + '</p>') + '</div>';
      var conv = msgs.map(function (m, mi) {
        return '<div class="bsas-bulle ' + (m.de === 'moi' ? 'moi' : 'ia') + (m.info ? ' info' : '') + '">' + (m.comp ? '<span class="bsas-tag">' + ic('zap', 12) + esc(m.comp.titre) + '</span>' : '') +
          (m.de === 'moi' ? '<p>' + esc(m.texte).replace(/\n/g, '<br>') + '</p>' : md(m.texte) + actionsHtml(m, mi)) + '</div>';
      }).join('');
      var comps = a.competences || [], voirComps = comps.length && (!msgs.length || ui.comps);
      var missions = !voirComps ? '' : grand
        ? '<div class="bsas-comp-l"><h4>' + comps.length + ' compétences</h4>' + comps.map(function (c, i) {
          return '<div class="bsas-comp-r' + (ui.methode === i ? ' ouvert' : '') + '"><button type="button" class="bsas-comp-go" data-comp="' + i + '"><b>' + esc(c.titre) + '</b><small>' + esc(c.resume) + '</small></button>' +
            '<button type="button" class="lien bsas-comp-m" data-methode="' + i + '" aria-expanded="' + (ui.methode === i) + '">' + (ui.methode === i ? 'Masquer la méthode' : 'Voir la méthode') + '</button>' + (ui.methode === i ? '<p>' + esc(c.methode) + '</p>' : '') + '</div>';
        }).join('') + '</div>'
        : '<div class="bsas-missions">' + comps.map(function (c, i) { return '<button type="button" class="chip" data-comp="' + i + '" title="' + esc(c.resume) + '">' + esc(c.titre) + '</button>'; }).join('') + '</div>';
      var sugg = (!msgs.length || o.toujoursSuggestions) && !membre && a.suggestions && a.suggestions.length
        ? '<div class="bsas-sugg">' + a.suggestions.map(function (s, i) { return '<button type="button" class="chip" data-sugg="' + i + '">' + esc(s) + '</button>'; }).join('') + '</div>' : '';
      if (o.sansMenu) l = [a];
      var menu = ui.menu ? '<div class="menu bsas-menu" role="menu">' + l.map(function (x) {
        return '<button type="button" role="menuitem" data-choisir="' + esc(x.id) + '" class="' + (x.id === a.id ? 'on' : '') + '">' + pastille(x, 15) + '<span><b>' + esc(nomCourt(x)) + '</b><small>' + esc(x.titre) + '</small></span>' + (x.id === a.id ? ic('check', 15) : '') + '</button>';
      }).join('') + (o.lienPage !== false ? '<a href="#/assistants" class="bsas-menu-tout">Toute l’équipe IA' + ic('arrow-right', 14) + '</a>' : '') + '</div>' : '';
      var garde = el.querySelector('.bsas-champ'), brouillon = garde ? garde.value : '', focus = garde && document.activeElement === garde;
      var acces = grand && a.acces && USER && USER.role === 'admin' ? '<button type="button" class="btn btn-secondary btn-sm" data-acces="' + esc(a.id) + '" title="' + esc(compteAcces(a)) + '">' + ic('users', 14) + '<span>Gérer l’accès</span></button>' : '';
      el.innerHTML = '<section class="card bsas-card ' + ton(a) + (grand ? ' grand' : '') + '" aria-label="' + esc(nomCourt(a)) + '">' +
        '<div class="bsas-tete">' + pastille(a, 20) + '<div class="bsas-t"><b>' + esc(nomCourt(a)) + '</b><span>' + (membre && !grand ? 'Votre assistant IA' : esc(a.titre)) + '</span></div>' + acces +
        (l.length > 1 ? '<button type="button" class="btn btn-secondary btn-sm bsas-choix" data-act="menu" aria-haspopup="menu" aria-expanded="' + ui.menu + '"><span>Changer</span>' + ic('chev-down', 14) + '</button>' : '') + menu + '</div>' +
        '<div class="bsas-fil">' + intro + conv + (occupe ? '<div class="bsas-bulle ia bsas-ecrit">' + BlackStartLoader.mini({ texte: 'Réflexion en cours…', taille: 24 }) + '</div>' : '') + (grand ? missions + sugg : '') + '</div>' + (grand ? '' : missions + sugg) +
        '<form class="bsas-form" autocomplete="off"><input class="bsas-champ" placeholder="Posez votre question…" maxlength="2000" aria-label="Votre question à ' + esc(nomCourt(a)) + '"><button type="submit" class="btn btn-primary btn-icon-only" aria-label="Envoyer"' + (occupe ? ' disabled' : '') + '>' + ic('ia-send', 17) + '</button></form>' +
        (msgs.length ? '<div class="bsas-pied">' + (comps.length ? '<button type="button" data-act="comps" aria-expanded="' + !!ui.comps + '">' + (ui.comps ? 'Masquer les compétences' : 'Compétences') + '</button>' : '') +
          '<button type="button" data-act="effacer">Nouvelle conversation</button></div>' : '') + '</section>';
      var champ = el.querySelector('.bsas-champ');
      if (champ) { champ.value = brouillon; if (focus) champ.focus(); }
      var fil = el.querySelector('.bsas-fil'); if (fil && msgs.length) fil.scrollTop = fil.scrollHeight;
      return true;
    }
    el.addEventListener('click', function (ev) {
      var t = ev.target.closest('button,a'); if (!t || !el.contains(t)) return;
      var a = choisi(); if (!a) return;
      if (t.dataset.act === 'menu') { ui.menu = !ui.menu; dessiner(); return; }
      if (t.dataset.choisir) { S.choisi = t.dataset.choisir; ui.menu = false; try { localStorage.setItem('bs-assistants-choisi', S.choisi); } catch (e) { /* facultatif */ } dessiner(); return; }
      if (t.classList.contains('bsas-menu-tout')) { ui.menu = false; return; }
      if (t.dataset.act === 'effacer') { ui.comps = false; ui.amorce = null; effacer(a.id); return; }
      if (t.dataset.act === 'comps') { ui.comps = !ui.comps; dessiner(); return; }
      if (t.dataset.comp != null) { lancer((a.competences || [])[+t.dataset.comp]); return; }
      if (t.dataset.methode != null) { ui.methode = ui.methode === +t.dataset.methode ? -1 : +t.dataset.methode; dessiner(); return; }
      if (t.dataset.sugg != null) { envoyer(a.id, a.suggestions[+t.dataset.sugg]); return; }
      if (t.dataset.appliquer) { var x = t.dataset.appliquer.split(':'); appliquer(a.id, +x[0], +x[1]); return; }
      if (t.dataset.acces) { ouvrirAcces(t.dataset.acces); return; }
      if (t.dataset.toutAppliquer != null) { toutAppliquer(a.id, +t.dataset.toutAppliquer); return; }
      if (t.dataset.aide != null) {
        var x = AIDES[+t.dataset.aide];
        if (x.act === 'session' && o.session) o.session(); else if (x.page) location.hash = '#/' + x.page;
      }
    });
    el.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var a = choisi(), champ = el.querySelector('.bsas-champ'); if (!a || !champ) return;
      var v = champ.value.trim(), c = ui.amorce, debut = c ? c.amorce.trim() : '';
      ui.amorce = null; champ.value = '';
      if (c && v === debut) { envoyer(a.id, c.consigne, c); return; }
      envoyer(a.id, v, c && v.indexOf(debut) === 0 ? c : null);
    });
    document.addEventListener('pointerdown', function (ev) { if (ui.menu && !el.contains(ev.target)) { ui.menu = false; dessiner(); } });
    var api_ = { dessiner: dessiner, lancer: lancer };
    el.__bsas = api_;
    abonnes.push(dessiner);
    dessiner(); charger();
    return api_;
  }

  // ---------------------------------------------------------------- page « Assistants IA »
  // À gauche, l'équipe IA ; à droite, la conversation avec l'assistant choisi. L'administrateur règle qui a accès à chacun.
  var P = { racine: null, acces: null, membres: null, err: '', enreg: false };
  function compteAcces(a) {
    if (!a.acces) return '';
    if (a.acces.tous) return 'Toute l’équipe';
    var n = a.acces.membres.length;
    return n ? 'Administrateurs + ' + n + ' membre' + (n > 1 ? 's' : '') : 'Administrateurs seulement';
  }
  function dessinerPage() {
    var el = P.racine; if (!el || !el.isConnected) return false;
    var l = S.liste, estAdmin = USER && USER.role === 'admin';
    var cur = assistant(S.choisi) || (l && l[0]) || null;
    var cartes = !l ? BlackStartLoader.zone('Chargement des assistants…') : !l.length
      ? '<p class="bsasp-vide">' + esc(S.err || (CONF ? 'Aucun assistant IA n’est ouvert à votre compte : demandez l’accès à un administrateur.' : 'Les assistants IA fonctionnent avec la version en ligne du CRM.')) + '</p>'
      : l.map(function (a) {
        var on = cur && cur.id === a.id, n = messages(a.id).length;
        return '<button type="button" class="bsasp-carte' + (on ? ' on' : '') + '" data-ouvrir-ia="' + esc(a.id) + '" aria-pressed="' + !!on + '">' + pastille(a, 19) +
          '<span class="bsasp-c-t"><b>' + esc(nomCourt(a)) + '</b><small>' + esc(a.titre) + '</small></span>' +
          (n ? '<span class="bsasp-c-n" title="Conversation en cours">' + ic('message-square', 14) + '</span>' : '') + '</button>';
      }).join('');
    var bandeau = S.ia === false && CONF ? '<div class="callout tone-violet bsasp-bandeau">' + ic('info', 16) + '<span>' + (estAdmin ? 'Pour que les assistants répondent, collez une fois votre clé IA dans Simulations IA.' : 'Les assistants répondront dès qu’un administrateur aura branché l’IA.') + '</span>' +
      (estAdmin ? '<a class="lien" href="#/entrainement"><span>Ouvrir Simulations IA</span>' + ic('arrow-right', 14) + '</a>' : '') + '</div>' : '';
    var garde = el.querySelector('[data-z=chat]');
    if (!garde) {
      el.innerHTML = '<div class="bsasp"><header class="page-head"><div class="page-head-text">' + window.bsCoquille.pageIcone() + '<h1 class="page-title">Assistants IA</h1><p class="page-sub">Une équipe de spécialistes à vos côtés : ils proposent, vous décidez de ce qui s’applique</p></div></header>' +
        '<div data-z="bandeau"></div><div class="bsasp-corps"><nav class="card bsasp-grille" data-z="cartes" aria-label="Assistants"></nav><div class="bsasp-chat" data-z="chat"></div></div><div data-z="modal"></div></div>';
      garde = el.querySelector('[data-z=chat]');
    }
    el.querySelector('[data-z=bandeau]').innerHTML = bandeau;
    el.querySelector('[data-z=cartes]').innerHTML = cartes;
    if (cur) panneau(garde, { sansMenu: true, lienPage: false, detaille: true });
    el.querySelector('[data-z=modal]').innerHTML = modalAcces();
    return true;
  }
  function modalAcces() {
    if (!P.acces) return '';
    var a = assistant(P.acces); if (!a || !a.acces) return '';
    var membres = P.membres;
    var corps = !membres ? BlackStartLoader.zone('Chargement de l’équipe…')
      : '<label class="bsasp-tous"><input type="checkbox" data-tous' + (P.brouillon.tous ? ' checked' : '') + '><span><b>Toute l’équipe</b><small>Chaque membre, y compris les futurs, a accès à cet assistant.</small></span></label>' +
        '<div class="bsasp-liste' + (P.brouillon.tous ? ' gris' : '') + '">' + membres.map(function (u) {
          var adm = u.role === 'admin', on = adm || P.brouillon.tous || P.brouillon.membres.indexOf(u.id) >= 0;
          return '<label class="bsasp-m"><input type="checkbox" data-membre="' + esc(u.id) + '"' + (on ? ' checked' : '') + (adm || P.brouillon.tous ? ' disabled' : '') + '><span><b>' + esc(u.name) + '</b><small>' + esc(adm ? 'Administrateur : toujours accès' : (u.poste || 'Membre')) + '</small></span></label>';
        }).join('') + '</div>';
    return '<div class="bsasp-fond" data-fermer-acces><form class="bsasp-modal" role="dialog" aria-modal="true" aria-label="Accès à ' + esc(nomCourt(a)) + '">' +
      '<h2>' + pastille(a, 17) + '<span>Accès à ' + esc(nomCourt(a)) + '</span></h2><p>Choisissez qui peut utiliser cet assistant. Les administrateurs ont toujours accès à toute l’équipe IA.</p>' +
      (P.err ? '<div class="bsasp-err">' + esc(P.err) + '</div>' : '') + corps +
      '<div class="bsasp-pied"><button type="button" class="btn btn-secondary btn-md" data-fermer-acces>Annuler</button><button type="submit" class="btn btn-primary btn-md"' + (P.enreg || !membres ? ' disabled' : '') + '>Enregistrer</button></div></form></div>';
  }
  function ouvrirAcces(id) {
    var a = assistant(id); if (!a || !a.acces) return;
    P.acces = id; P.err = ''; P.brouillon = { tous: a.acces.tous, membres: a.acces.membres.slice() };
    dessinerPage();
    fetch('/api/users', { credentials: 'same-origin', headers: { 'X-Requested-With': 'blackstart' } }).then(function (r) { return r.json(); })
      .then(function (b) { P.membres = (b.users || []).slice().sort(function (x, y) { return (x.role === 'admin' ? 0 : 1) - (y.role === 'admin' ? 0 : 1) || String(x.name).localeCompare(String(y.name), 'fr'); }); dessinerPage(); })
      .catch(function () { P.err = 'Impossible de charger l’équipe : réessayez.'; dessinerPage(); });
  }
  function monter(el) {
    if (!el) return;
    if (el === P.racine && el.__bsasp) return;
    P.racine = el; el.__bsasp = true; el.classList.add('bsasp-root');
    el.addEventListener('click', function (ev) {
      var t = ev.target;
      if (t.closest('[data-z=chat]')) return;
      var b = t.closest('button,a,[data-ouvrir-ia],[data-fermer-acces],input,label');
      if (!b) return;
      if (b.hasAttribute('data-fermer-acces') && (b.tagName === 'BUTTON' || t === b)) { P.acces = null; dessinerPage(); return; }
      if (b.dataset.acces) { ouvrirAcces(b.dataset.acces); return; }
      if (b.dataset.ouvrirIa) { S.choisi = b.dataset.ouvrirIa; try { localStorage.setItem('bs-assistants-choisi', S.choisi); } catch (e) { /* facultatif */ } dessinerPage(); var c = el.querySelector('.bsas-champ'); if (c && window.innerWidth > 900) c.focus(); }
    });
    el.addEventListener('change', function (ev) {
      var t = ev.target; if (!P.brouillon) return;
      if (t.hasAttribute('data-tous')) { P.brouillon.tous = t.checked; dessinerPage(); }
      else if (t.dataset.membre) {
        var i = P.brouillon.membres.indexOf(t.dataset.membre);
        if (t.checked && i < 0) P.brouillon.membres.push(t.dataset.membre); else if (!t.checked && i >= 0) P.brouillon.membres.splice(i, 1);
      }
    });
    el.addEventListener('submit', function (ev) {
      if (!ev.target.classList.contains('bsasp-modal')) return;
      ev.preventDefault();
      var id = P.acces; P.enreg = true; dessinerPage();
      api('PUT', '/assistants/' + encodeURIComponent(id) + '/acces', P.brouillon).then(function (b) {
        var a = assistant(id); if (a) a.acces = b.acces;
        P.enreg = false; P.acces = null; dessinerPage(); toast('Accès enregistré');
      }).catch(function (e) { P.enreg = false; P.err = e.message; dessinerPage(); });
    });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && P.acces && P.racine && P.racine.isConnected) { P.acces = null; dessinerPage(); } });
    abonnes.push(dessinerPage);
    // La page relit la liste : une clé Claude collée entre-temps dans Simulations IA est prise en compte.
    dessinerPage(); charger(true);
  }

  window.bsAssistants = { monter: monter, appliquer: appliquer, charger: charger, liste: function () { return S.liste; }, ia: function () { return S.ia; }, contexte: contexte, envoyer: envoyer, panneau: panneau, md: md, etat: function () { return S; } };
})();
