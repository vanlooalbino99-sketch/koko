// Images d'ambiance partagées par l'équipe (Réglages › Ambiance) : réglages, envoi, suppression, lecture.
// Les images sont gardées dans la base (ambiance_fichiers), avec le reste des données : un hébergement sans disque efface ses
// fichiers à chaque redémarrage. Celles que les versions d'avant rangeaient dans DATA_DIR/ambiance/ y sont reprises au démarrage.
// Lecture pour tout membre connecté ; modification réservée aux administrateurs.
import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { getSetting, setSetting } from '../store.js';
import { requireAdmin } from '../auth.js';

const MAX_IMAGES = 60;
const MAX_BYTES = 12 * 1024 * 1024;
const ILLISIBLE = 'Image illisible (JPG, PNG ou WebP, 12 Mo au plus).';
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAGIC = { 'image/jpeg': [0xff, 0xd8, 0xff], 'image/png': [0x89, 0x50, 0x4e, 0x47], 'image/webp': [0x52, 0x49, 0x46, 0x46] };

function decodeImage(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUrl || ''));
  if (!m) return null;
  const mime = m[1], data = Buffer.from(m[2], 'base64');
  if (!data.length || data.length > MAX_BYTES) return null;
  if (!MAGIC[mime].every((b, i) => data[i] === b)) return null;
  return { mime, data };
}

export function ambianceStore({ db, dataDir }) {
  // absente : la fiche existe, mais l'image a disparu avec le disque du serveur (avant qu'elles soient gardées en base).
  const meta = (r) => ({ id: r.id, nom: r.nom, largeur: r.largeur, hauteur: r.hauteur, couleur: r.couleur, created: r.created, ...(!r.fichiers && { absente: true }) });
  const list = async () => (await db.all(`SELECT i.*, (SELECT COUNT(*) FROM ambiance_fichiers f WHERE f.image_id = i.id) AS fichiers
                                          FROM ambiance_images i ORDER BY i.created`)).map(meta);
  const config = () => getSetting(db, 'ambiance', {});
  // Image en pleine taille ou en miniature : { mime, data }.
  const file = (id, mini) => db.get('SELECT mime, data FROM ambiance_fichiers WHERE image_id = ? AND mini = ?', id, mini ? 1 : 0);
  // Range l'image et sa miniature (à appeler dans une transaction).
  async function ranger(id, full, mini) {
    for (const [n, f] of [full, mini].entries()) await db.run('INSERT INTO ambiance_fichiers (image_id, mini, mime, data) VALUES (?, ?, ?, ?)', id, n, f.mime, f.data);
  }
  // Fichiers des versions d'avant : repris dans la base au démarrage, laissés sur le disque, effacés avec leur image.
  function ancien(id, mini) {
    for (const [mime, ext] of Object.entries(TYPES)) {
      const p = join(dataDir, 'ambiance', id + (mini ? '.mini.' : '.') + ext);
      if (existsSync(p)) return { p, mime };
    }
    return null;
  }
  async function reprendre() {
    const lire = (f) => f && { mime: f.mime, data: readFileSync(f.p) };
    for (const { id } of (await list()).filter((i) => i.absente)) {
      try {
        const full = lire(ancien(id, false)), mini = lire(ancien(id, true));
        if (full && mini) await db.tx(() => ranger(id, full, mini));
      } catch (e) { console.error(`Image d'ambiance ${id} non reprise : ${e.message}`); } // une image ne doit pas empêcher le CRM de démarrer
    }
  }
  function effacerAnciens(id) { for (const mini of [false, true]) { const f = ancien(id, mini); if (f) unlinkSync(f.p); } }
  return { list, config, file, ranger, reprendre, effacerAnciens };
}

export function ambianceApi({ db, store }) {
  const r = Router();

  r.get('/', async (req, res) => res.json({ config: await store.config(), images: await store.list(), canEdit: req.user.role === 'admin' }));

  r.put('/config', requireAdmin, async (req, res) => {
    const cfg = req.body;
    if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return res.status(400).json({ error: 'Réglages invalides.' });
    if (JSON.stringify(cfg).length > 64 * 1024) return res.status(413).json({ error: 'Réglages trop volumineux.' });
    await setSetting(db, 'ambiance', cfg);
    res.json({ config: cfg });
  });

  r.post('/images', requireAdmin, async (req, res) => {
    const b = req.body || {};
    if ((await store.list()).length >= MAX_IMAGES) return res.status(400).json({ error: `Maximum ${MAX_IMAGES} images.` });
    const full = decodeImage(b.image), mini = decodeImage(b.mini);
    if (!full || !mini) return res.status(400).json({ error: ILLISIBLE });
    const id = randomUUID();
    const row = {
      id, nom: String(b.nom || 'Image').slice(0, 80),
      largeur: Number(b.largeur) || null, hauteur: Number(b.hauteur) || null,
      couleur: /^#[0-9a-f]{6}$/i.test(b.couleur || '') ? b.couleur : null, created: new Date().toISOString(),
    };
    await db.tx(async () => {
      await db.run('INSERT INTO ambiance_images (id, nom, largeur, hauteur, couleur, created, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
        row.id, row.nom, row.largeur, row.hauteur, row.couleur, row.created, req.user.id);
      await store.ranger(id, full, mini);
    });
    res.status(201).json(row);
  });

  // Image disparue avec le disque du serveur : le navigateur d'un administrateur la renvoie (app/modules/bs-ambiance.js, recuperer).
  // Jamais par-dessus une image présente.
  r.put('/images/:id/fichier', requireAdmin, async (req, res) => {
    const full = decodeImage(req.body?.image), mini = decodeImage(req.body?.mini);
    if (!full || !mini) return res.status(400).json({ error: ILLISIBLE });
    const etat = await db.tx(async () => {
      const image = (await store.list()).find((i) => i.id === req.params.id);
      if (image?.absente) await store.ranger(image.id, full, mini);
      return image ? (image.absente ? 204 : 409) : 404;
    });
    if (etat === 204) return res.status(204).end();
    res.status(etat).json({ error: etat === 404 ? 'Image introuvable.' : 'Cette image est déjà sur le serveur.' });
  });

  r.delete('/images/:id', requireAdmin, async (req, res) => {
    const info = await db.run('DELETE FROM ambiance_images WHERE id = ?', req.params.id);
    if (!info.changes) return res.status(404).json({ error: 'Image introuvable.' });
    store.effacerAnciens(req.params.id);
    res.status(204).end();
  });

  return r;
}

// Fichiers image : /ambiance/images/:id (membres connectés) et /ambiance/connexion (fond de la page de connexion).
export function ambianceFiles({ store }) {
  const r = Router();
  r.get('/images/:id', async (req, res) => {
    if (!req.user) return res.status(401).end();
    const f = await store.file(req.params.id, req.query.taille === 'mini');
    if (!f) return res.status(404).end();
    res.set('Cache-Control', 'private, max-age=31536000, immutable').type(f.mime).send(Buffer.from(f.data));
  });
  // Visible sans compte : seulement si l'administrateur l'a permis (Réglages › Ambiance › Page de connexion).
  r.get('/connexion', async (_req, res) => {
    const cfg = await store.config(), imgs = (await store.list()).filter((i) => !i.absente);
    if (cfg.connexion === false || !imgs.length) return res.status(404).end();
    const f = await store.file(imgs.some((i) => i.id === cfg.vedette) ? cfg.vedette : imgs[imgs.length - 1].id, false);
    if (!f) return res.status(404).end();
    res.set('Cache-Control', 'no-cache').type(f.mime).send(Buffer.from(f.data));
  });
  return r;
}
