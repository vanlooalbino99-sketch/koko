import { and, desc, eq, sql } from 'drizzle-orm';
import type { AuthContext } from '../auth/service.ts';
import type { Db } from '../db/client.ts';
import { scenarioVersions, scenarios, simulationAnalyses, simulations, type TranscriptTurn } from '../db/schema.ts';
import { isOneOf, LOCALES, type Locale } from '../domain.ts';
import type { Tone } from '../voice/emotion.ts';
import { prospectKey, type ProspectProfile } from '../voice/voices.ts';

// Mémoire du prospect : ce qu'une vraie personne retient des appels précédents du même vendeur. Le prospect est
// reconnu par sa clé (langue, nom, société), la même que pour sa voix et son visage : deux scénarios qui mettent en
// scène la même personne partagent ses souvenirs. Seuls les appels terminés de ce vendeur, dans cet espace, comptent ;
// un exercice ciblé (rejouer un moment) n'est pas un nouvel appel, et « repartir de zéro » efface les plus anciens.
// Les souvenirs s'estompent comme chez une personne : un appel d'hier est net, un appel d'il y a trois mois flou.

// Appels gardés en mémoire, du plus récent au plus ancien.
export const MAX_RECALLED_CALLS = 3;
// Au-delà, l'appel est oublié.
const FORGET_AFTER_DAYS = 365;
// Appels récents du vendeur parcourus pour retrouver ceux passés à ce prospect.
const SCANNED_CALLS = 60;
// Taille maximale du texte transmis à la voix (quelques centaines de mots).
const MAX_MEMORY_CHARS = 3600;

const DAY = 86_400_000;

export type Outcome = 'next_step_won' | 'postponed' | 'lost' | 'unclear';

export type RecalledCall = {
  simulationId: string;
  at: Date;
  durationSeconds: number;
  // Qui a mis fin à l'appel : agent = le prospect a raccroché, user = le vendeur, error/timeout = coupure.
  endReason: string | null;
  outcome: Outcome | null;
  // Ce que le prospect retient, écrit par l'analyse de l'appel (à la première personne, dans la langue de l'appel).
  note: string | null;
  transcript: TranscriptTurn[];
};

export type ProspectRecall = {
  calls: RecalledCall[];
  // Texte transmis au prospect vocal à l'ouverture de l'appel (variable de sa consigne).
  text: string;
};

const sellerSpoke = (t: TranscriptTurn[]) => t.some((turn) => turn.role === 'seller' && turn.text.split(/\s+/).filter(Boolean).length >= 3);

function readAnalysis(result: unknown): { outcome: Outcome | null; note: string | null } {
  const r = (result ?? {}) as { outcome?: unknown; prospectMemory?: unknown };
  const outcome = isOneOf(['next_step_won', 'postponed', 'lost', 'unclear'] as const, r.outcome) ? r.outcome : null;
  const note = typeof r.prospectMemory === 'string' && r.prospectMemory.trim() ? r.prospectMemory.trim().slice(0, 900) : null;
  return { outcome, note };
}

// Appels terminés de ce vendeur avec ce prospect, du plus récent au plus ancien.
export async function recalledCalls(
  db: Db,
  auth: AuthContext,
  language: Locale,
  prospect: ProspectProfile,
  opts: { now?: Date; limit?: number } = {},
): Promise<RecalledCall[]> {
  const now = opts.now ?? new Date();
  const key = prospectKey(language, prospect);
  const rows = await db
    .select({
      id: simulations.id,
      createdAt: simulations.createdAt,
      endedAt: simulations.endedAt,
      durationSeconds: simulations.durationSeconds,
      endReason: simulations.endReason,
      transcript: simulations.transcript,
      drill: simulations.drill,
      freshStart: simulations.freshStart,
      language: scenarios.language,
      name: sql<string>`${scenarioVersions.content} -> 'prospect' ->> 'name'`,
      company: sql<string>`coalesce(${scenarioVersions.content} -> 'prospect' ->> 'company', '')`,
      analysisStatus: simulationAnalyses.status,
      analysis: simulationAnalyses.result,
    })
    .from(simulations)
    .innerJoin(scenarioVersions, eq(scenarioVersions.id, simulations.scenarioVersionId))
    .innerJoin(scenarios, eq(scenarios.id, scenarioVersions.scenarioId))
    .leftJoin(simulationAnalyses, eq(simulationAnalyses.simulationId, simulations.id))
    .where(and(eq(simulations.userId, auth.user.id), eq(simulations.organizationId, auth.organization.id), eq(simulations.status, 'completed')))
    .orderBy(desc(simulations.createdAt))
    .limit(SCANNED_CALLS);
  const calls: RecalledCall[] = [];
  for (const r of rows) {
    if (!isOneOf(LOCALES, r.language) || prospectKey(r.language, { name: r.name ?? '', company: r.company }) !== key) continue;
    if (r.drill?.kind === 'moment') continue;
    const { outcome, note } = r.analysisStatus === 'completed' ? readAnalysis(r.analysis) : { outcome: null, note: null };
    const call: RecalledCall = {
      simulationId: r.id,
      at: r.endedAt ?? r.createdAt,
      durationSeconds: r.durationSeconds ?? 0,
      endReason: r.endReason,
      outcome,
      note,
      transcript: r.transcript ?? [],
    };
    if (sellerSpoke(call.transcript) && now.getTime() - call.at.getTime() <= FORGET_AFTER_DAYS * DAY) calls.push(call);
    // Appel où le vendeur est reparti de zéro : rien de plus ancien n'est retenu.
    if (r.freshStart) break;
  }
  return calls.slice(0, opts.limit ?? MAX_RECALLED_CALLS);
}

// « il y a 3 jours », dit comme une personne s'en souvient : de moins en moins précis avec le temps.
export function whenLabel(at: Date, now: Date): string {
  const minutes = Math.max(0, (now.getTime() - at.getTime()) / 60_000);
  if (minutes < 15) return 'a few minutes ago';
  if (minutes < 120) return 'earlier today, about an hour ago';
  const days = minutes / 1440;
  if (days < 1) return 'earlier today';
  if (days < 2) return 'yesterday';
  if (days < 6) return `${Math.round(days)} days ago`;
  if (days < 13) return 'last week';
  if (days < 25) return `about ${Math.round(days / 7)} weeks ago`;
  if (days < 45) return 'about a month ago';
  if (days < 300) return `about ${Math.round(days / 30)} months ago`;
  return 'almost a year ago';
}

const durationLabel = (s: number) => (s < 60 ? 'under a minute' : s < 150 ? 'about two minutes' : `about ${Math.round(s / 60)} minutes`);

// Netteté du souvenir : le temps l'efface, un appel très court marque peu, une colère marque davantage.
export function vividness(call: RecalledCall, now: Date): 'clear' | 'gist' | 'vague' {
  const days = (now.getTime() - call.at.getTime()) / DAY;
  const tones = new Set(call.transcript.flatMap((t) => (t.role === 'prospect' ? (t.tones ?? []) : [])));
  const intense = tones.has('shouts') || tones.has('angry') || call.endReason === 'agent';
  let level = days < 4 ? 0 : days < 30 ? 1 : 2;
  if (call.durationSeconds < 45) level += 1;
  if (intense) level -= 1;
  return level <= 0 ? 'clear' : level === 1 ? 'gist' : 'vague';
}

const VIVIDNESS: Record<ReturnType<typeof vividness>, string> = {
  clear: 'You remember this call clearly.',
  gist: 'You remember the gist of it and how you felt, not every detail.',
  vague: 'You only vaguely remember it: a call from that company, roughly what it was about, and the impression it left.',
};

function feelings(call: RecalledCall): string | null {
  const tones = new Set<Tone>(call.transcript.flatMap((t) => (t.role === 'prospect' ? (t.tones ?? []) : [])));
  if (tones.has('shouts') || tones.has('angry')) return 'At some point the seller really annoyed you and you got angry.';
  if (tones.has('laughs')) return 'You had a laugh with them at some point.';
  if (tones.has('sighs') || tones.has('rushed')) return 'You remember being impatient during that call.';
  return null;
}

function ending(call: RecalledCall): string {
  const hungUp = call.endReason === 'agent';
  const angry = call.transcript.some((t) => t.role === 'prospect' && (t.tones ?? []).some((x) => x === 'shouts' || x === 'angry'));
  const how =
    call.endReason === 'error' || call.endReason === 'timeout'
      ? 'the line dropped before the end'
      : hungUp
        ? angry
          ? 'you hung up on them, angry'
          : 'you ended the call'
        : 'the seller ended the call';
  const result =
    call.outcome === 'next_step_won'
      ? ' You had agreed to a concrete next step with them.'
      : call.outcome === 'postponed'
        ? ' You had left it vague, maybe a later follow-up.'
        : call.outcome === 'lost'
          ? ' You had turned them down.'
          : '';
  return `How it ended: ${how}.${result}`;
}

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const said = (t: TranscriptTurn) => `${t.role === 'seller' ? 'SELLER' : 'YOU'}: "${cut(t.text, 220)}"`;

// Sans note de l'analyse (rapport jamais ouvert, analyse indisponible) : la présentation du vendeur et les
// dernières répliques, mot pour mot.
function excerpt(call: RecalledCall): string {
  const intro = call.transcript.find((t) => t.role === 'seller');
  const tail = call.transcript.slice(-3).filter((t) => t !== intro);
  return [intro && `How the seller introduced themselves: ${said(intro)}`, tail.length ? `The last words exchanged: ${tail.map(said).join(' / ')}` : null]
    .filter(Boolean)
    .join('\n');
}

// Texte des souvenirs, du plus récent au plus ancien. resumed : l'appel coupé que le vendeur reprend maintenant,
// rendu presque mot pour mot (la coupure date de quelques minutes).
export function memoryText(calls: RecalledCall[], now: Date, resumed?: string | null): string {
  if (calls.length === 0) return '';
  const blocks = calls.map((call, i) => {
    const head = `Call ${i + 1}: ${whenLabel(call.at, now)}, ${durationLabel(call.durationSeconds)}.`;
    if (call.simulationId === resumed) {
      const tail = call.transcript.slice(-14).map(said).join('\n');
      return `${head} This is the call that just dropped: you are picking up again now and you remember everything that was said.\n${tail}`;
    }
    const lines = [head, VIVIDNESS[vividness(call, now)]];
    lines.push(call.note ? `What stayed with you: "${call.note}"` : excerpt(call));
    const feel = feelings(call);
    if (feel) lines.push(feel);
    lines.push(ending(call));
    return lines.join('\n');
  });
  const count = calls.length === 1 ? 'once' : `${calls.length} times`;
  const text = `You have already spoken with this seller ${count}. Most recent first.\n\n${blocks.join('\n\n')}`;
  return cut(text, MAX_MEMORY_CHARS);
}

export async function recallProspect(
  db: Db,
  auth: AuthContext,
  language: Locale,
  prospect: ProspectProfile,
  opts: { now?: Date; resumed?: string | null } = {},
): Promise<ProspectRecall | null> {
  const now = opts.now ?? new Date();
  const calls = await recalledCalls(db, auth, language, prospect, { now });
  if (calls.length === 0) return null;
  return { calls, text: memoryText(calls, now, opts.resumed) };
}
