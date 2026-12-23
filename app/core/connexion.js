/* Page de connexion : langue, mode clair ou sombre, mot de passe visible, envoi. Le CRM s'ouvre ensuite sur son chargement
   animé, commencé ici (core/chargeur.js). La page vient de server/src/pages.js. */
(function () {
  'use strict';
  var racine = document.documentElement, f = document.getElementById('f'), erreur = document.querySelector('.cx-erreur span'), envoi = f.querySelector('.cx-envoi');
  function garder(cle, valeur) { try { localStorage.setItem(cle, valeur); } catch (e) { /* stockage bloqué */ } }

  /* ---- Langue : la même que dans le CRM, gardée dans ce navigateur ---- */
  var ANGLAIS = {
    'Créez le compte administrateur': 'Create the administrator account', 'Connexion': 'Log in',
    'Ce premier compte gère l’équipe, les réglages et les sauvegardes.': 'This first account manages the team, the settings and the backups.',
    'Retrouvez vos prospects, vos devis et vos relances.': 'Pick up your prospects, quotes and follow-ups where you left them.',
    'Nom': 'Name', 'E-mail': 'Email', 'Mot de passe': 'Password', 'Prénom Nom': 'First Last', 'vous@entreprise.fr': 'you@company.com',
    '8 caractères au moins': 'At least 8 characters', 'Afficher le mot de passe': 'Show password', 'Masquer le mot de passe': 'Hide password', 'Verrouillage des majuscules activé': 'Caps Lock is on',
    'Créer le compte et ouvrir le CRM': 'Create the account and open the CRM', 'Se connecter': 'Log in',
    'Vous inviterez ensuite votre équipe dans Réglages › Équipe et compte.': 'You can then invite your team in Settings › Team & account.',
    'Pas encore de compte ? Demandez-le à l’administrateur de votre équipe.': 'No account yet? Ask your team administrator.',
    'Toute votre prospection, au même endroit.': 'All your prospecting, in one place.',
    'Appels, rendez-vous, devis et relances, partagés en direct avec votre équipe.': 'Calls, meetings, quotes and follow-ups, shared live with your team.',
    'Aperçu du CRM avec des données d’exemple': 'A look at the CRM, with sample data',
    'CRM de prospection': 'Prospecting CRM', 'Mode clair ou sombre': 'Light or dark mode', 'Langue': 'Language',
    'Indiquez votre nom.': 'Enter your name.', 'Indiquez votre e-mail.': 'Enter your email.', 'Indiquez votre mot de passe.': 'Enter your password.',
    'Connexion impossible.': 'Cannot log in.', 'Serveur injoignable : vérifiez votre connexion internet.': 'Server unreachable: check your internet connection.',
    'E-mail ou mot de passe incorrect.': 'Incorrect email or password.', 'Trop d’essais : réessayez dans un quart d’heure.': 'Too many attempts: try again in a quarter of an hour.',
    'Le compte administrateur existe déjà : connectez-vous.': 'The administrator account already exists: log in.',
    'Nom requis (80 caractères au plus).': 'Name required (80 characters at most).', 'Adresse e-mail invalide.': 'Invalid email address.', 'Mot de passe : 8 caractères au moins.': 'Password: at least 8 characters.'
  };
  var en = false; try { en = localStorage.getItem('bs-langue') === 'en'; } catch (e) { /* stockage bloqué */ }
  function t(s) { return (en && ANGLAIS[s]) || s; }
  if (en) {
    var textes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), n;
    while ((n = textes.nextNode())) n.data = n.data.replace(/\S[\s\S]*\S|\S/, t);
    document.querySelectorAll('[placeholder], [title], [aria-label]').forEach(function (x) {
      ['placeholder', 'title', 'aria-label'].forEach(function (a) { if (x.hasAttribute(a)) x.setAttribute(a, t(x.getAttribute(a))); });
    });
    document.title = document.title.replace(/^(.*)( — .*)$/, function (_, debut, fin) { return t(debut) + fin; });
  }
  racine.lang = en ? 'en' : 'fr';
  document.querySelectorAll('.cx-langues button').forEach(function (b) {
    b.setAttribute('aria-pressed', String(b.lang === racine.lang));
    b.addEventListener('click', function () { if (b.lang !== racine.lang) { garder('bs-langue', b.lang); location.reload(); } });
  });

  /* ---- Mode clair ou sombre : le réglage du CRM (Réglages › Apparence) ---- */
  document.querySelector('.cx-mode').addEventListener('click', function () {
    var c = {}, sombre = racine.getAttribute('data-scheme') !== 'dark';
    try { c = JSON.parse(localStorage.getItem('blackstart-ui-v4')) || {}; } catch (e) { /* réglages illisibles */ }
    c.scheme = sombre ? 'dark' : 'light'; garder('blackstart-ui-v4', JSON.stringify(c));
    racine.setAttribute('data-scheme', c.scheme);
  });

  /* ---- Vitrine : l'image d'ambiance de l'équipe si elle existe, sinon le CRM lui-même ---- */
  var vitrine = document.querySelector('.cx-vitrine'), photo = new Image();
  photo.onload = function () { vitrine.style.backgroundImage = 'url("/ambiance/connexion")'; document.body.classList.add('photo'); };
  photo.onerror = function () {
    var a = document.querySelector('.cx-apercu'), img;
    if (!matchMedia('(min-width: 980px)').matches) return;
    img = new Image(); img.alt = ''; img.width = 1440; img.height = 900;
    img.onload = function () { a.appendChild(img); };
    img.src = a.getAttribute('data-' + racine.lang);
  };
  photo.src = '/ambiance/connexion';

  /* ---- Mot de passe ---- */
  var mdp = f.elements.password, oeil = document.querySelector('.cx-oeil'), aide = document.getElementById('aide'), conseil = aide.textContent;
  oeil.addEventListener('click', function () {
    var visible = mdp.type === 'password', nom = t(visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
    mdp.type = visible ? 'text' : 'password'; oeil.setAttribute('aria-pressed', String(visible)); oeil.title = nom; oeil.setAttribute('aria-label', nom); mdp.focus();
  });
  mdp.addEventListener('keyup', function (e) { aide.textContent = e.getModifierState && e.getModifierState('CapsLock') ? t('Verrouillage des majuscules activé') : conseil; });

  /* ---- Envoi ---- */
  function refuser(message, champ) {
    erreur.textContent = message.split(/(?<=\.) /).map(t).join(' '); // le serveur peut signaler plusieurs champs à la fois
    [].forEach.call(f.elements, function (x) { if (x.name) x.setAttribute('aria-invalid', String(!champ ? x.type !== 'text' : x === champ)); });
    if (champ) champ.focus();
  }
  f.addEventListener('input', function (e) { e.target.removeAttribute('aria-invalid'); });
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var donnees = {}, vide = null, nom = envoi.textContent;
    [].forEach.call(f.elements, function (x) { if (x.name) { donnees[x.name] = x.value; x.removeAttribute('aria-invalid'); if (!vide && !x.value.trim()) vide = x; } });
    if (vide) { refuser({ name: 'Indiquez votre nom.', email: 'Indiquez votre e-mail.', password: 'Indiquez votre mot de passe.' }[vide.name], vide); return; }
    erreur.textContent = ''; envoi.disabled = true; envoi.innerHTML = BlackStartLoader.mini(BlackStartLoader.mot('connexion'));
    function rendre() { envoi.disabled = false; envoi.textContent = nom; }
    fetch(f.getAttribute('data-adresse'), {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'blackstart' }, body: JSON.stringify(donnees)
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, message: b.error }; }); }).then(function (r) {
      if (r.ok) { BlackStartLoader.plein(BlackStartLoader.mot('connexion')); location.replace(f.getAttribute('data-retour')); return; }
      rendre(); refuser(r.message || 'Connexion impossible.');
    }, function () { rendre(); erreur.textContent = t('Serveur injoignable : vérifiez votre connexion internet.'); });
  });
  BlackStartLoader.garder();
})();
