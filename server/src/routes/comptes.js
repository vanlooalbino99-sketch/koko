// /api/comptes-saas : rubrique « Comptes SaaS » (menu › Analyse). Les comptes créés par les prospects sur le SaaS
// (blackstart-sales) : liste, suspension, réactivation. Le serveur du CRM appelle la route /api/admin/accounts du
// SaaS avec la même clé que les visites (SAAS_ANALYTICS_KEY ici, ANALYTICS_API_KEY côté SaaS), jamais envoyée au
// navigateur. Rien n'est copié dans la base du CRM.
//   GET  /etat                       le lien est-il configuré ?
//   GET  /liste?q=&status=&offset=   comptes (status : all, active, suspended)
//   POST /:id/suspendre { motif? }   administrateurs du CRM seulement
//   POST /:id/reactiver              administrateurs du CRM seulement
// Un compte suspendu ne peut plus se connecter au SaaS et ses sessions ouvertes sont coupées tout de suite.
import { Router } from 'express';

const PARAMS = ['q', 'status', 'offset', 'limit'];
// Le SaaS (offre gratuite de l'hébergeur) s'endort après 15 minutes : son réveil prend jusqu'à une minute.
const DELAI_MS = 65_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function comptesRoutes({ saasUrl, saasKey, fetchImpl = globalThis.fetch } = {}) {
  const r = Router();
  const base = saasUrl ? String(saasUrl).replace(/\/+$/, '') : null;
  const pret = Boolean(base && saasKey && saasKey.length >= 24);

  async function saas(res, path, init = {}) {
    if (!pret) return res.status(503).json({ error: 'Lien avec le SaaS non configuré (SAAS_URL et SAAS_ANALYTICS_KEY).', code: 'config' });
    try {
      const out = await fetchImpl(base + path, {
        ...init,
        headers: { authorization: `Bearer ${saasKey}`, accept: 'application/json', ...(init.body ? { 'content-type': 'application/json' } : {}) },
        signal: AbortSignal.timeout(DELAI_MS),
      });
      let body;
      try { body = JSON.parse(await out.text()); } catch { body = null; }
      if (out.status === 404 && !(body && body.code)) {
        // Ancienne version du SaaS, sans la route des comptes (page 404 HTML).
        return res.status(502).json({ error: 'Le SaaS ne connaît pas encore la gestion des comptes : mettez-le à jour.', code: 'version' });
      }
      if (!body || typeof body !== 'object') {
        return res.status(502).json({ error: 'Le SaaS a répondu sans données (il est peut-être en cours de démarrage) : réessayez dans un instant.', code: 'reveil' });
      }
      if (out.status === 401 || out.status === 503) {
        return res.status(502).json({ error: 'Le SaaS refuse la clé : SAAS_ANALYTICS_KEY (CRM) doit être identique à ANALYTICS_API_KEY (SaaS).', code: 'cle' });
      }
      res.set('cache-control', 'no-store').status(out.status).json(body);
    } catch (e) {
      const lent = e && (e.name === 'TimeoutError' || e.name === 'AbortError');
      res.status(504).json({ error: lent ? 'Le SaaS ne répond pas (il se réveille peut-être) : réessayez dans un instant.' : 'SaaS injoignable : réessayez dans un instant.', code: 'reveil' });
    }
  }

  function admin(req, res, next) {
    if (req.user && req.user.role === 'admin') return next();
    res.status(403).json({ error: 'Seul un administrateur du CRM peut suspendre ou réactiver un compte.', code: 'admin' });
  }

  r.get('/etat', (req, res) => {
    res.json({ configure: pret, saas: base, admin: Boolean(req.user && req.user.role === 'admin'), raison: !base ? 'SAAS_URL manquante.' : !saasKey ? 'SAAS_ANALYTICS_KEY manquante.' : saasKey.length < 24 ? 'SAAS_ANALYTICS_KEY trop courte (24 caractères au moins).' : null });
  });

  r.get('/liste', (req, res) => {
    const qs = new URLSearchParams();
    for (const k of PARAMS) {
      const v = req.query[k];
      if (typeof v === 'string' && v.length <= 120) qs.set(k, v);
    }
    return saas(res, `/api/admin/accounts?${qs}`);
  });

  r.post('/:id/suspendre', admin, (req, res) => {
    if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Compte introuvable.' });
    const motif = typeof req.body?.motif === 'string' ? req.body.motif.trim().slice(0, 300) : '';
    return saas(res, `/api/admin/accounts/${req.params.id}`, { method: 'POST', body: JSON.stringify({ action: 'suspend', reason: motif || undefined, by: String(req.user.name || req.user.email).slice(0, 120) }) });
  });

  r.post('/:id/reactiver', admin, (req, res) => {
    if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Compte introuvable.' });
    return saas(res, `/api/admin/accounts/${req.params.id}`, { method: 'POST', body: JSON.stringify({ action: 'reactivate', by: String(req.user.name || req.user.email).slice(0, 120) }) });
  });

  return r;
}
