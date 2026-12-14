// /api/visiteurs : rubrique « Visiteurs » (menu › Analyse). Le CRM lit les visites du SaaS (blackstart-sales) par sa
// route /api/analytics, avec la clé partagée SAAS_ANALYTICS_KEY (ANALYTICS_API_KEY côté SaaS), jamais envoyée au
// navigateur. Rien n'est copié dans la base du CRM : chaque écran demande les chiffres du moment au SaaS.
//   GET /etat                 le lien est-il configuré ?
//   GET /live                 visiteurs en ce moment
//   GET /overview?days=&tz=   chiffres de la période
//   GET /people?q=&kind=&offset=
//   GET /person?key=
import { Router } from 'express';

const VUES = {
  live: [],
  overview: ['days', 'tz'],
  people: ['q', 'kind', 'offset', 'limit'],
  person: ['key'],
};
// Le SaaS (offre gratuite de l'hébergeur) s'endort après 15 minutes : son réveil prend jusqu'à une minute.
const DELAI_MS = 65_000;
// Plusieurs onglets ouverts sur la rubrique : une seule demande au SaaS par vue et par paramètres toutes les 4 s.
const CACHE_MS = 4000;

export function visiteursRoutes({ saasUrl, saasKey, fetchImpl = globalThis.fetch, now = () => Date.now() } = {}) {
  const r = Router();
  const base = saasUrl ? String(saasUrl).replace(/\/+$/, '') : null;
  const pret = Boolean(base && saasKey && saasKey.length >= 24);
  const cache = new Map();

  r.get('/etat', (_req, res) => {
    res.json({ configure: pret, saas: base, raison: !base ? 'SAAS_URL manquante.' : !saasKey ? 'SAAS_ANALYTICS_KEY manquante.' : saasKey.length < 24 ? 'SAAS_ANALYTICS_KEY trop courte (24 caractères au moins).' : null });
  });

  r.get('/:vue', async (req, res) => {
    const vue = req.params.vue;
    if (!Object.hasOwn(VUES, vue)) return res.status(404).json({ error: 'Adresse inconnue.' });
    if (!pret) return res.status(503).json({ error: 'Lien avec le SaaS non configuré (SAAS_URL et SAAS_ANALYTICS_KEY).', code: 'config' });
    const qs = new URLSearchParams({ view: vue });
    for (const k of VUES[vue]) {
      const v = req.query[k];
      if (typeof v === 'string' && v.length <= 120) qs.set(k, v);
    }
    const url = `${base}/api/analytics?${qs}`;
    const hit = cache.get(url);
    if (hit && now() - hit.at < CACHE_MS) return res.set('cache-control', 'no-store').status(hit.status).json(hit.body);
    try {
      const out = await fetchImpl(url, { headers: { authorization: `Bearer ${saasKey}`, accept: 'application/json' }, signal: AbortSignal.timeout(DELAI_MS) });
      const text = await out.text();
      let body;
      try { body = JSON.parse(text); } catch { body = null; }
      if (!body || typeof body !== 'object') {
        return res.status(502).json({ error: 'Le SaaS a répondu sans données (il est peut-être en cours de démarrage) : réessayez dans un instant.', code: 'reveil' });
      }
      if (out.status === 401 || out.status === 503) {
        return res.status(502).json({ error: 'Le SaaS refuse la clé : SAAS_ANALYTICS_KEY (CRM) doit être identique à ANALYTICS_API_KEY (SaaS).', code: 'cle' });
      }
      cache.set(url, { at: now(), status: out.status, body });
      if (cache.size > 200) cache.delete(cache.keys().next().value);
      res.set('cache-control', 'no-store').status(out.status).json(body);
    } catch (e) {
      const lent = e && (e.name === 'TimeoutError' || e.name === 'AbortError');
      res.status(504).json({ error: lent ? 'Le SaaS ne répond pas (il se réveille peut-être) : nouvel essai automatique.' : 'SaaS injoignable : nouvel essai automatique.', code: 'reveil' });
    }
  });
  return r;
}
