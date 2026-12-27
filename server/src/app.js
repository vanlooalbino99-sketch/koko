// Application Express : API, page de connexion et CRM (le même fichier HTML que la version autonome,
// assemblé depuis app/, avec la configuration du serveur injectée en tête).
import express from 'express';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore } from './store.js';
import { localIdentity, supabaseIdentity } from './identity.js';
import { attachUser, csrfGuard, parseCookies, requireUser, requireAdmin, loginLimiter } from './auth.js';
import { authRoutes } from './routes/auth.js';
import { usersRoutes } from './routes/users.js';
import { dataRoutes } from './routes/data.js';
import { ambianceStore, ambianceApi, ambianceFiles } from './routes/ambiance.js';
import { formationRoutes } from './routes/formation.js';
import { voixRoutes } from './routes/voix.js';
import { voixSimulationRoutes } from './routes/voix-simulation.js';
import { siteRoutes } from './routes/site.js';
import { chatRoutes, chatHub } from './routes/chat.js';
import { photosRoutes } from './routes/photos.js';
import { sonsRoutes } from './routes/sons.js';
import { enregistrementsRoutes } from './routes/enregistrements.js';
import { mailRoutes } from './routes/mail.js';
import { integrationsRoutes } from './routes/integrations.js';
import { iaRoutes } from './routes/ia.js';
import { equipeRoutes } from './routes/equipe.js';
import { paiementsRoutes } from './routes/paiements.js';
import { visiteursRoutes } from './routes/visiteurs.js';
import { comptesRoutes } from './routes/comptes.js';
import { loginPage, safeReturn } from './pages.js';
import { ouvertureRoutes } from './ouverture.js';
import { VERSIONS, adressesPolices, assemble, scripts } from '../../scripts/build.mjs';
import { osmRoutes } from './osm.js';
import { devisesRoutes } from './routes/devises.js';
import { contactsRoutes } from './contacts.js';
import { requireAcces, peut } from './acces.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const VERSION = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;

// Base : PostgreSQL (Supabase) si databaseUrl est donné, sinon SQLite dans dataDir.
// Mots de passe : Supabase Auth si supabase = { url, serviceKey } est donné, sinon vérifiés par le serveur.
export async function createApp({ dataDir, databaseUrl = null, supabase = null, dev = false, secureCookies = false, trustProxy = false, siteApiKey = null, siteTimeZone, googleMapsKey = null, contacts = {}, devises = {}, mail = {}, integrations = {}, ia = {}, paiements = {}, voix = {}, visiteurs = {} } = {}) {
  const db = await openStore({ dataDir, databaseUrl });
  const identity = supabase ? supabaseIdentity(supabase) : localIdentity();
  const app = express();
  const limiter = loginLimiter();
  const store = ambianceStore({ db, dataDir });
  await store.reprendre();
  const hub = chatHub();
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', trustProxy);

  app.use((_req, res, next) => {
    // X-Blackstart : une réponse sans cet en-tête vient de l'hébergeur (serveur en veille), pas du CRM (app/core/sw.js).
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'SAMEORIGIN', 'X-Blackstart': VERSION });
    next();
  });
  app.get('/healthz', (_req, res) => res.set('Cache-Control', 'no-store').json({ ok: true, version: VERSION }));
  app.use(ouvertureRoutes({ dev }));
  // Voix off de la formation (fichiers MP3 nommés par l'empreinte du texte : jamais modifiés, cache long).
  app.use('/voix', express.static(join(ROOT, 'app', 'voix'), { immutable: true, maxAge: '30d', fallthrough: false, index: false }));
  // Scripts et polices du CRM, versionnés par leur contenu (scripts/build.mjs) : gardés un an par le navigateur, relus seulement
  // quand ils changent. Une adresse qui ne porte pas l'empreinte du fichier servi (mise en ligne en cours) n'est pas
  // gardée. Un script chargé hors de la page n'apprend rien : les données passent par /api.
  const adresses = new Set(dev ? [] : ['', ...VERSIONS].flatMap((version) => scripts({ version })).map((s) => s.adresse).concat(adressesPolices()));
  const versionnes = {
    fallthrough: false, index: false, cacheControl: false,
    setHeaders: (res) => res.set('Cache-Control', adresses.has(res.req.originalUrl) ? 'public, max-age=31536000, immutable' : 'no-cache'),
  };
  for (const d of ['modules', 'core', 'formation', 'icones', 'polices']) app.use(`/app/${d}`, express.static(join(ROOT, 'app', d), versionnes));
  // Autres versions du CRM : leurs propres fichiers seulement (dont les captures de la Formation, version classique), le
  // reste vient de /app.
  app.use('/classique/formation/ecrans', express.static(join(ROOT, 'classique', 'formation', 'ecrans'), { maxAge: '7d', fallthrough: false, index: false }));
  for (const v of VERSIONS) for (const d of ['modules', 'core', 'formation']) app.use(`/${v}/${d}`, express.static(join(ROOT, v, d), versionnes));
  // Outils PDF du navigateur (devis et factures joints aux mails), servis par le CRM plutôt que par un CDN.
  const VENDOR = { 'jspdf.umd.min.js': 'jspdf/dist/jspdf.umd.min.js', 'html2canvas.min.js': 'html2canvas/dist/html2canvas.min.js' };
  app.get('/vendor/:f', (req, res) => {
    const f = VENDOR[req.params.f];
    if (!f) return res.status(404).end();
    res.set('Cache-Control', 'public, max-age=604800').sendFile(join(ROOT, 'node_modules', f));
  });
  // Capture du CRM montrée sur la page de connexion (npm run apercu), versionnée par ?v=.
  app.use('/apercu', express.static(join(ROOT, 'app', 'apercu'), { maxAge: '30d', fallthrough: false, index: false }));
  // Moteur en verre 3D et images de la refonte précédente.
  app.use('/verre', express.static(join(ROOT, 'app', 'verre'), { maxAge: '7d', fallthrough: false, index: false }));
  // Bibliothèque d'icônes deux tons de Réglages › Icônes du menu (chargée à la demande, versionnée par ?v=).
  app.use('/icones', express.static(join(ROOT, 'app', 'icones'), { maxAge: '30d', fallthrough: false, index: false }));
  // Captures de la vraie interface pour les tutos de la formation (régénérées par scripts/formation/ecrans.mjs).
  app.use('/formation', express.static(join(ROOT, 'app', 'formation'), { maxAge: '7d', fallthrough: false, index: false }));
  app.use(attachUser(db));

  // API
  // Passerelle du site internet : appelée de serveur à serveur avec une clé, donc hors cookies et hors garde CSRF.
  app.use('/api/site', express.json({ limit: '50kb' }), siteRoutes({ db, apiKey: siteApiKey, timeZone: siteTimeZone }));
  app.use('/api', csrfGuard);
  app.use('/api/auth', express.json({ limit: '100kb' }), authRoutes({ db, identity, limiter, secureCookies }));
  app.use('/api/users', requireAdmin, express.json({ limit: '100kb' }), usersRoutes({ db, identity, hub }));
  app.use('/api/data', requireUser, express.json({ limit: '25mb' }), dataRoutes({ db }));
  app.use('/api/ambiance', requireUser, express.json({ limit: '40mb' }), ambianceApi({ db, store }));
  app.use('/api/devises', requireUser, devisesRoutes(devises));
  app.use('/api/osm', requireAcces('leads'), express.json({ limit: '40kb' }), osmRoutes());
  app.use('/api/contacts', requireAcces('leads'), express.json({ limit: '40kb' }), contactsRoutes(contacts));
  app.use('/api/formation/voix', requireAcces('formations'), voixRoutes({ db, dataDir, ...voix }));
  app.use('/api/formation', requireAcces('formations'), express.json({ limit: '10kb' }), formationRoutes({ db }));
  app.use('/api/chat', requireUser, express.json({ limit: '600kb' }), chatRoutes({ db, hub }));
  app.use('/api/photos', requireUser, express.json({ limit: '700kb' }), photosRoutes({ db, hub }));
  app.use('/api/sons', requireUser, sonsRoutes({ db }));
  app.use('/api/enregistrements', requireUser, enregistrementsRoutes({ db }));
  app.use('/api/mail', requireAcces('mail'), mailRoutes({ db, dataDir, ...mail }));
  app.use('/api/integrations', requireAcces('entrainement'), integrationsRoutes(integrations));
  app.use('/api/ia/voix', requireUser, voixSimulationRoutes({ db, dataDir, ...voix }));
  app.use('/api/ia', requireUser, iaRoutes({ db, dataDir, ...ia }));
  app.use('/api/equipe', requireUser, express.json({ limit: '20kb' }), equipeRoutes({ db }));
  app.use('/api/paiements', requireAcces('payments'), paiementsRoutes({ db, dataDir, ...paiements }));
  app.use('/api/visiteurs', requireAcces('visiteurs'), visiteursRoutes(visiteurs));
  app.use('/api/comptes-saas', requireAcces('comptes'), express.json({ limit: '5kb' }), comptesRoutes(visiteurs));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Adresse inconnue.' }));
  app.use('/ambiance', ambianceFiles({ store }));

  // Pages. Trois versions au choix (Réglages › Apparence, app/modules/bs-version.js) : l'actuelle, la violette, la classique.
  const versionDe = (req) => VERSIONS.find((v) => v === parseCookies(req.headers.cookie).bs_version) || '';
  app.get('/connexion', async (req, res) => {
    if (req.user) return res.redirect(safeReturn(req.query.retour));
    const needsSetup = (await db.get('SELECT COUNT(*) AS n FROM users')).n === 0;
    res.set('Cache-Control', 'no-store').type('html').send(loginPage({ needsSetup, retour: safeReturn(req.query.retour), version: versionDe(req) }));
  });

  // Le CRM : assemblé une fois au démarrage (à chaque requête en développement, pour voir ses modifications).
  const fabriquer = (version) => assemble({ separe: true, version });
  const pages = dev ? null : new Map(['', ...VERSIONS].map((v) => [v, fabriquer(v)]));
  app.get('/', (req, res) => {
    if (!req.user) return res.redirect('/connexion');
    const page = pages ? pages.get(versionDe(req)) : fabriquer(versionDe(req));
    const conf = JSON.stringify({ user: req.user, version: VERSION, ...(googleMapsKey && peut(req.user, 'carte') ? { carte: { google: googleMapsKey } } : {}) }).replace(/</g, '\\u003c');
    res.set('Cache-Control', 'no-store').type('html')
      .send(page.replace('<head>', `<head>\n<script id="bs-serveur-conf">window.BS_SERVER=${conf};</script>`));
  });

  app.use((req, res) => (req.accepts('html') ? res.redirect('/') : res.status(404).end()));
  // Erreurs : message lisible en JSON (corps trop gros, JSON illisible…).
  app.use((err, _req, res, _next) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status === 413 ? 'Envoi trop volumineux.' : status === 400 ? 'Requête illisible.' : 'Erreur du serveur.' });
  });

  return { app, db, hub, identity };
}
