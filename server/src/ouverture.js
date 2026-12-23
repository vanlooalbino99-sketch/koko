// Écran d'ouverture du CRM et service worker qui le garde dans le navigateur (app/core/ouverture.js et sw.js).
//   GET /ouverture   le chargement animé, sans donnée ni compte
//   GET /sw.js       le service worker, renouvelé quand l'écran change
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'app');
const lire = (p) => readFileSync(join(APP, p), 'utf8');

/** Ce qu'il faut à une page hors du CRM pour montrer le chargement animé. */
export function chargeur() {
  return { theme: lire('core/pre-theme.js'), style: lire('styles/chargeur.css'), script: lire('core/chargeur.js') };
}

function ecran() {
  const c = chargeur();
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>Blackstart AI — CRM</title>
<meta name="robots" content="noindex">
<script>${c.theme}</script>
<style>html, body { margin: 0; height: 100%; }
${c.style}</style>
</head>
<body>
<script>${c.script}</script>
<script>${lire('core/ouverture.js')}</script>
</body>
</html>`;
}

export function ouvertureRoutes({ dev = false } = {}) {
  const r = Router();
  const fabriquer = () => {
    const page = ecran();
    return { page, sw: lire('core/sw.js').replace("'blackstart-ouverture-EMPREINTE'", `'blackstart-ouverture-${createHash('sha256').update(page).digest('hex').slice(0, 12)}'`) };
  };
  const pret = dev ? null : fabriquer();
  r.get('/ouverture', (_req, res) => res.set('Cache-Control', 'no-cache').type('html').send((pret || fabriquer()).page));
  r.get('/sw.js', (_req, res) => res.set('Cache-Control', 'no-cache').type('text/javascript').send((pret || fabriquer()).sw));
  return r;
}
