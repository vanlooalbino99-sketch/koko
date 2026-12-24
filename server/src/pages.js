// Page de connexion (et de création du premier compte administrateur), au style du CRM.
// Styles : app/styles/connexion.css. Comportement : app/core/connexion.js.
// Pendant que la personne tape son mot de passe, le navigateur demande déjà les scripts du CRM. Une fois connectée, le
// chargement animé s'ouvre ici et continue dans le CRM, sans page blanche ni coupure (app/core/chargeur.js).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chargeur } from './ouverture.js';
import { adressesPolices, feuille, scripts } from '../../scripts/build.mjs';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'app');
const lire = (p) => readFileSync(join(APP, p));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Capture du CRM montrée à côté du formulaire (npm run apercu), gardée par le navigateur tant qu'elle ne change pas.
const apercu = (langue) => { const f = `apercu/connexion-${langue}.webp`; return `/${f}?v=${createHash('sha256').update(lire(f)).digest('hex').slice(0, 10)}`; };

// Icônes Phosphor (MIT), les mêmes que dans le CRM.
const ICONES = {
  oeil: 'M247.31,124.76c-.35-.79-8.82-19.58-27.65-38.41C194.57,61.26,162.88,48,128,48S61.43,61.26,36.34,86.35C17.51,105.18,9,124,8.69,124.76a8,8,0,0,0,0,6.5c.35.79,8.82,19.57,27.65,38.4C61.43,194.74,93.12,208,128,208s66.57-13.26,91.66-38.34c18.83-18.83,27.3-37.61,27.65-38.4A8,8,0,0,0,247.31,124.76ZM128,192c-30.78,0-57.67-11.19-79.93-33.25A133.47,133.47,0,0,1,25,128,133.33,133.33,0,0,1,48.07,97.25C70.33,75.19,97.22,64,128,64s57.67,11.19,79.93,33.25A133.46,133.46,0,0,1,231.05,128C223.84,141.46,192.43,192,128,192Zm0-112a48,48,0,1,0,48,48A48.05,48.05,0,0,0,128,80Zm0,80a32,32,0,1,1,32-32A32,32,0,0,1,128,160Z',
  masque: 'M53.92,34.62A8,8,0,1,0,42.08,45.38L61.32,66.55C25,88.84,9.38,123.2,8.69,124.76a8,8,0,0,0,0,6.5c.35.79,8.82,19.57,27.65,38.4C61.43,194.74,93.12,208,128,208a127.11,127.11,0,0,0,52.07-10.83l22,24.21a8,8,0,1,0,11.84-10.76Zm47.33,75.84,41.67,45.85a32,32,0,0,1-41.67-45.85ZM128,192c-30.78,0-57.67-11.19-79.93-33.25A133.16,133.16,0,0,1,25,128c4.69-8.79,19.66-33.39,47.35-49.38l18,19.75a48,48,0,0,0,63.66,70l14.73,16.2A112,112,0,0,1,128,192Zm6-95.43a8,8,0,0,1,3-15.72,48.16,48.16,0,0,1,38.77,42.64,8,8,0,0,1-7.22,8.71,6.39,6.39,0,0,1-.75,0,8,8,0,0,1-8-7.26A32.09,32.09,0,0,0,134,96.57Zm113.28,34.69c-.42.94-10.55,23.37-33.36,43.8a8,8,0,1,1-10.67-11.92A132.77,132.77,0,0,0,231.05,128a133.15,133.15,0,0,0-23.12-30.77C185.67,75.19,158.78,64,128,64a118.37,118.37,0,0,0-19.36,1.57A8,8,0,1,1,106,49.79,134,134,0,0,1,128,48c34.88,0,66.57,13.26,91.66,38.35,18.83,18.83,27.3,37.62,27.65,38.41A8,8,0,0,1,247.31,131.26Z',
  soleil: 'M120,40V16a8,8,0,0,1,16,0V40a8,8,0,0,1-16,0Zm72,88a64,64,0,1,1-64-64A64.07,64.07,0,0,1,192,128Zm-16,0a48,48,0,1,0-48,48A48.05,48.05,0,0,0,176,128ZM58.34,69.66A8,8,0,0,0,69.66,58.34l-16-16A8,8,0,0,0,42.34,53.66Zm0,116.68-16,16a8,8,0,0,0,11.32,11.32l16-16a8,8,0,0,0-11.32-11.32ZM192,72a8,8,0,0,0,5.66-2.34l16-16a8,8,0,0,0-11.32-11.32l-16,16A8,8,0,0,0,192,72Zm5.66,114.34a8,8,0,0,0-11.32,11.32l16,16a8,8,0,0,0,11.32-11.32ZM48,128a8,8,0,0,0-8-8H16a8,8,0,0,0,0,16H40A8,8,0,0,0,48,128Zm80,80a8,8,0,0,0-8,8v24a8,8,0,0,0,16,0V216A8,8,0,0,0,128,208Zm112-88H216a8,8,0,0,0,0,16h24a8,8,0,0,0,0-16Z',
  lune: 'M233.54,142.23a8,8,0,0,0-8-2,88.08,88.08,0,0,1-109.8-109.8,8,8,0,0,0-10-10,104.84,104.84,0,0,0-52.91,37A104,104,0,0,0,136,224a103.09,103.09,0,0,0,62.52-20.88,104.84,104.84,0,0,0,37-52.91A8,8,0,0,0,233.54,142.23ZM188.9,190.34A88,88,0,0,1,65.66,67.11a89,89,0,0,1,31.4-26A106,106,0,0,0,96,56,104.11,104.11,0,0,0,200,160a106,106,0,0,0,14.92-1.06A89,89,0,0,1,188.9,190.34Z',
  alerte: 'M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216Zm-8-80V80a8,8,0,0,1,16,0v56a8,8,0,0,1-16,0Zm20,36a12,12,0,1,1-12-12A12,12,0,0,1,140,172Z',
};
const icone = (nom, classe = '') => `<svg viewBox="0 0 256 256" width="19" height="19" fill="currentColor" aria-hidden="true"${classe && ` class="${classe}"`}><path d="${ICONES[nom]}"/></svg>`;
// Le « B » de la marque, comme dans le menu du CRM (modules/bs-coquille.js).
const marque = (id, couleurs) => `<span class="cx-marque" translate="no"><svg viewBox="0 -36 32 37" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${couleurs.map((c, i) => `<stop offset="${[0.08, 0.6, 1][i]}" stop-color="${c}"/>`).join('')}</linearGradient></defs><path fill="url(#${id})" d="M2.25 0H17.84C25.59 0 29.98 -4.08 29.98 -9.87C29.98 -14.81 26.62 -18 22.27 -18.28V-18.33C26.2 -19.2 28.76 -22.03 28.76 -26.06C28.76 -31.29 24.54 -34.92 16.78 -34.92H2.25ZM10.48 -6.47V-14.6H16.5C19.52 -14.6 21.38 -13.01 21.38 -10.48C21.38 -7.97 19.5 -6.47 16.45 -6.47ZM10.48 -20.74V-28.45H15.98C18.68 -28.45 20.34 -26.95 20.34 -24.61C20.34 -22.24 18.68 -20.74 15.98 -20.74Z"/></svg><span><b>BlackStart</b><small>AI CRM</small></span></span>`;
const champ = (nom, libelle, attributs, apres = '') => `<div class="cx-champ"><label for="${nom}">${libelle}</label><div class="cx-saisie"><input id="${nom}" name="${nom}" ${attributs}>${apres}</div></div>`;

export function loginPage({ needsSetup, retour = '/', classique = false }) {
  const animation = chargeur();
  const titre = needsSetup ? 'Créez le compte administrateur' : 'Connexion';
  const visible = `<button type="button" class="cx-rond cx-oeil" aria-pressed="false" title="Afficher le mot de passe" aria-label="Afficher le mot de passe">${icone('oeil')}${icone('masque')}</button>`;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>${esc(titre)} — Blackstart AI CRM</title>
<meta name="robots" content="noindex">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%236C4EF1'/%3E%3Ctext x='32' y='44' font-family='Arial,sans-serif' font-size='34' font-weight='900' fill='white' text-anchor='middle'%3EB%3C/text%3E%3C/svg%3E">
${adressesPolices().map((a) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="${a}">`).join('\n')}
${scripts({ classique }).map((s) => `<link rel="prefetch" as="script" href="${s.adresse}">`).join('\n')}
<script>${animation.theme}</script>
<style>${feuille('styles/jetons.css')}
${lire('styles/connexion.css')}
${animation.style}</style>
</head>
<body>
<div class="cx">
  <section class="cx-vitrine">
    ${marque('b1', ['#8E8BFF', '#B79BFF', '#F0A5E4'])}
    <h2>Toute votre prospection, au même endroit.</h2>
    <p>Appels, rendez-vous, devis et relances, partagés en direct avec votre équipe.</p>
    <div class="cx-apercu" data-fr="${apercu('fr')}" data-en="${apercu('en')}"><span class="cx-exemple">Aperçu du CRM avec des données d’exemple</span></div>
  </section>
  <div class="cx-cote">
    <div class="cx-haut">
      ${marque('b2', ['#4A4CFF', '#8B50F2', '#CF5BC4'])}
      <div class="cx-langues" role="group" aria-label="Langue" translate="no"><button type="button" lang="fr" title="Français">FR</button><button type="button" lang="en" title="English">EN</button></div>
      <button type="button" class="cx-rond cx-mode" title="Mode clair ou sombre" aria-label="Mode clair ou sombre">${icone('soleil', 'cx-soleil')}${icone('lune', 'cx-lune')}</button>
    </div>
    <main>
      <h1>${esc(titre)}</h1>
      <p class="cx-sous">${needsSetup ? 'Ce premier compte gère l’équipe, les réglages et les sauvegardes.' : 'Retrouvez vos prospects, vos devis et vos relances.'}</p>
      <form id="f" novalidate data-adresse="${needsSetup ? '/api/auth/setup' : '/api/auth/login'}" data-retour="${esc(retour)}">
        ${needsSetup ? champ('name', 'Nom', 'type="text" autocomplete="name" required maxlength="80" autofocus placeholder="Prénom Nom"') : ''}
        ${champ('email', 'E-mail', `type="email" autocomplete="${needsSetup ? 'email' : 'username'}" required${needsSetup ? '' : ' autofocus'} placeholder="vous@entreprise.fr"`)}
        ${champ('password', 'Mot de passe', `type="password" autocomplete="${needsSetup ? 'new-password" minlength="8' : 'current-password'}" required aria-describedby="aide"`, visible)}
        <p class="cx-aide" id="aide">${needsSetup ? '8 caractères au moins' : ''}</p>
        <div class="cx-erreur" role="alert">${icone('alerte')}<span></span></div>
        <button type="submit" class="cx-envoi">${needsSetup ? 'Créer le compte et ouvrir le CRM' : 'Se connecter'}</button>
      </form>
      <p class="cx-note">${needsSetup ? 'Vous inviterez ensuite votre équipe dans Réglages › Équipe et compte.' : 'Pas encore de compte ? Demandez-le à l’administrateur de votre équipe.'}</p>
    </main>
    <p class="cx-bas"><span translate="no">Blackstart AI</span> · <span>CRM de prospection</span></p>
  </div>
</div>
<script>${animation.script}</script>
<script>${lire('core/connexion.js')}</script>
</body>
</html>`;
}

// Retour après connexion : seulement un chemin de ce site (jamais une autre adresse).
export function safeReturn(v) {
  const s = String(v || '/');
  return s.startsWith('/') && !s.startsWith('//') && !s.startsWith('/\\') ? s : '/';
}
