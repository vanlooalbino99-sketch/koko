// Taux de change du jour, pour 1 euro (GET /api/devises/taux), lus par app/modules/bs-devise.js.
// Banque centrale européenne pour les grandes devises ; un relevé public quotidien pour celles qu'elle ne suit pas
// (dirham, dinar, shilling, naira…) ; le franc CFA est fixe. Aucune donnée du CRM ne part avec la demande.
import { Router } from 'express';

const BCE = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
const AUTRES = 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/eur.json';
const HORS_BCE = ['MAD', 'DZD', 'TND', 'KES', 'NGN', 'AED'];
const JOUR = 24 * 3600 * 1000, REESSAI = 10 * 60 * 1000;

export function devisesRoutes({ fetch: demander = fetch, maintenant = Date.now } = {}) {
  const r = Router();
  let garde = null, prochain = 0, enCours = null;

  const lire = async (url) => {
    const rep = await demander(url, { signal: AbortSignal.timeout(8000) });
    if (!rep.ok) throw new Error(`${rep.status} ${url}`);
    return rep;
  };
  async function relever() {
    const [bce, autres] = await Promise.allSettled([lire(BCE).then((x) => x.text()), lire(AUTRES).then((x) => x.json())]);
    if (bce.status === 'rejected') throw bce.reason;
    const valeurs = { EUR: 1, XOF: 655.957, XAF: 655.957 };
    for (const [, code, taux] of bce.value.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) if (+taux > 0) valeurs[code] = +taux;
    const date = /time=['"](\d{4}-\d\d-\d\d)['"]/.exec(bce.value)?.[1];
    if (!date || !valeurs.USD) throw new Error('Taux de la Banque centrale européenne illisibles.');
    // Sans le second relevé, le navigateur garde pour ces devises les taux de sa propre liste.
    if (autres.status === 'fulfilled') for (const c of HORS_BCE) { const x = +autres.value?.eur?.[c.toLowerCase()]; if (x > 0) valeurs[c] = x; }
    return { date, valeurs };
  }

  r.get('/taux', async (_req, res) => {
    if (maintenant() >= prochain) {
      enCours ||= relever().then((x) => { garde = x; prochain = maintenant() + JOUR; }, (e) => { prochain = maintenant() + REESSAI; console.error('Devises :', e.message); }).finally(() => { enCours = null; });
      await enCours;
    }
    res.set('Cache-Control', 'private, max-age=3600').json(garde || {});
  });
  return r;
}
