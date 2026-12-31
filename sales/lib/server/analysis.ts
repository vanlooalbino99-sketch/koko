import 'server-only';
import { after } from 'next/server';
import { analyzerFromEnv } from '@/lib/analysis/claude';
import { analyzeSimulation, getAnalysis, isUnavailable } from '@/lib/analysis/service';
import { platformUsage } from '@/lib/billing/credits';
import { isDemo } from '@/lib/server/context';
import { getDb } from '@/lib/server/db';

const RETRYABLE_AFTER_MS = 5 * 60 * 1000;
// Claude n'a pas répondu au dernier essai : on attend un peu avant de lui redemander (la page du rapport
// interroge le serveur toutes les 3 secondes).
const UNAVAILABLE_RETRY_MS = 2 * 60 * 1000;

// Lance l'analyse d'un appel terminé après la réponse HTTP (elle prend plusieurs dizaines de secondes).
// Sans effet si elle est déjà faite, en cours, si la clé Claude n'est pas configurée ou si le plafond
// quotidien d'analyses de la plateforme est atteint (elle reprendra le lendemain, à la visite suivante).
// Si Claude n'a pas répondu au dernier essai (crédit épuisé, service saturé), elle repart deux minutes plus tard.
export async function scheduleAnalysis(simulationId: string) {
  if (!analyzerFromEnv() || (await isDemo())) return;
  const db = await getDb();
  const existing = await getAnalysis(db, simulationId);
  const due =
    !existing ||
    (existing.status === 'failed' &&
      existing.attempts < 3 &&
      (!isUnavailable(existing) || Date.now() - existing.updatedAt.getTime() > UNAVAILABLE_RETRY_MS)) ||
    (existing.status === 'running' && Date.now() - existing.updatedAt.getTime() > RETRYABLE_AFTER_MS);
  if (!due || (await platformUsage(db)).analysisSaturated) return;
  // La base de la requête sert aussi après la réponse : dans after(), relire les cookies (getDb le fait pour l'espace
  // de démo) est interdit quand l'appel vient du rendu d'une page, et l'analyse échouait sans bruit.
  after(async () => {
    const analyzer = analyzerFromEnv();
    if (analyzer) await analyzeSimulation(db, analyzer, simulationId);
  });
}
