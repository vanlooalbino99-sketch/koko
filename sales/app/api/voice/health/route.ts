import { getDb } from '@/lib/server/db';
import { getAuth } from '@/lib/server/context';
import { allow, tooMany } from '@/lib/server/limits';
import { getSimulation } from '@/lib/simulations/service';
import { log } from '@/lib/log';
import { healthProblem, healthReportSchema } from '@/lib/voice/health-report';

export const dynamic = 'force-dynamic';

// Bilan technique d'un appel vocal envoyé par le navigateur (micro, son, réseau) : écrit dans le journal du serveur
// (événement voice_call_health) pour comprendre un appel raté sans rien demander au vendeur. Rien n'est enregistré
// en base.
export async function POST(req: Request) {
  const auth = await getAuth();
  if (!auth) return new Response(null, { status: 401 });
  if (auth.demo) return new Response(null, { status: 204 });
  if (!(await allow('voiceHealth', auth.user.id))) return tooMany('voiceHealth');
  const text = await req.text().catch(() => '');
  if (!text || text.length > 4000) return new Response(null, { status: 400 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  const parsed = healthReportSchema.safeParse(body);
  if (!parsed.success) return new Response(null, { status: 400 });
  const report = parsed.data;
  // Bilan d'un appel : seulement pour un appel de cette personne, relié à la conversation ElevenLabs.
  let conversation: string | null = null;
  if (report.simulationId) {
    const sim = await getSimulation(await getDb(), auth, report.simulationId);
    if (!sim) return new Response(null, { status: 404 });
    conversation = sim.providerConversationId;
  }
  const problem = healthProblem(report);
  log(problem ? 'warn' : 'info', 'voice_call_health', { problem: problem ?? 'aucun', conversation, ...report });
  return new Response(null, { status: 204 });
}
