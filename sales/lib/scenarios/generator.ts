import { and, count, eq, gte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { audit } from '../audit.ts';
import type { AuthContext } from '../auth/service.ts';
import { orgLimits } from '../billing/credits.ts';
import { platformLimits } from '../billing/plans.ts';
import type { Db } from '../db/client.ts';
import { scenarios } from '../db/schema.ts';
import { CALL_DIRECTIONS, DIFFICULTIES, FAMILIES, LOCALES, type Locale } from '../domain.ts';
import { drawFrame, familiesFor, type GenerationRequest, type Rng } from './frames.ts';
import {
  directionsOf,
  generatedHistory,
  insertGenerated,
  writeOne,
  writerFromEnv,
  type ProfileForScenarios,
  type ScenarioWriter,
} from './personalized.ts';

// Bouton « Générer » : un scénario de plus, écrit à la demande par Claude, toujours nouveau. Demande du propriétaire
// (9 décembre 2026) : « un bouton générer, qui génèrera en fonction des objectifs, produits, entreprises, situation
// etc., et générant des scénarios toujours nouveaux », « en mode aléatoire ». Tout ce que la personne ne choisit pas
// est tiré au sort ; le tirage et Claude s'écartent de ce qui a déjà été écrit pour elle.

const DAY = 86_400_000;

// Ce que la personne peut demander. « random » (ou rien) : tiré au sort.
export const GeneratorRequestSchema = z.object({
  // « auto » : la langue de l'interface (bouton en un clic).
  language: z.enum(['auto', ...LOCALES] as const).catch('auto'),
  direction: z.enum(['random', ...CALL_DIRECTIONS] as const).catch('random'),
  difficulty: z.enum(['random', ...DIFFICULTIES] as const).catch('random'),
  family: z.enum(['random', ...FAMILIES] as const).catch('random'),
  offer: z.string().trim().max(200),
  customer: z.string().trim().max(200),
  situation: z.string().trim().max(600),
});
export type GeneratorInput = z.infer<typeof GeneratorRequestSchema>;

export function toRequest(input: GeneratorInput): GenerationRequest {
  return {
    ...(input.language !== 'auto' ? { language: input.language } : {}),
    ...(input.direction !== 'random' ? { direction: input.direction } : {}),
    ...(input.difficulty !== 'random' ? { difficulty: input.difficulty } : {}),
    // Pas d'appel à froid quand c'est le client qui appelle : le type d'appel est alors tiré au sort.
    ...(input.family !== 'random' && (input.direction === 'random' || familiesFor(input.direction).includes(input.family)) ? { family: input.family } : {}),
    ...(input.offer ? { offer: input.offer } : {}),
    ...(input.customer ? { customer: input.customer } : {}),
    ...(input.situation ? { situation: input.situation } : {}),
  };
}

// La limite du jour est atteinte (personne ou plateforme).
export class GenerationLimitError extends Error {
  readonly limit: number;
  readonly scope: 'user' | 'platform';
  constructor(limit: number, scope: 'user' | 'platform') {
    super('generation_limit');
    this.limit = limit;
    this.scope = scope;
  }
}

// Une génération est déjà en cours pour cette personne (double clic, deuxième onglet).
export class GenerationBusyError extends Error {
  constructor() {
    super('generation_busy');
  }
}

// Générations en cours, par personne, sur cette instance. Nom propre à ce registre : d'autres modules gardent leurs
// propres ensembles sur globalThis.
const registry = globalThis as typeof globalThis & { __bsScenarioGenerationsInFlight?: Set<string> };
const inFlight = (registry.__bsScenarioGenerationsInFlight ??= new Set<string>());

export type Quota = { used: number; limit: number; remaining: number };

async function usedSince(db: Db | Parameters<Parameters<Db['transaction']>[0]>[0], since: Date, userId?: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(scenarios)
    .where(and(eq(scenarios.generatedVia, 'generator'), gte(scenarios.createdAt, since), ...(userId ? [eq(scenarios.generatedFor, userId)] : [])));
  return row?.n ?? 0;
}

// Générations de la personne sur les dernières 24 heures (les scénarios retirés comptent aussi).
export async function generationQuota(db: Db, auth: AuthContext, now = new Date()): Promise<Quota> {
  const { limits } = await orgLimits(db, auth.organization);
  const used = await usedSince(db, new Date(now.getTime() - DAY), auth.user.id);
  return { used, limit: limits.dailyGenerations, remaining: Math.max(0, limits.dailyGenerations - used) };
}

export type GeneratedScenario = { id: string; writer: 'claude' | 'template' };

export async function generateScenario(
  db: Db,
  auth: AuthContext,
  profile: ProfileForScenarios,
  input: GeneratorInput,
  locale: Locale,
  opts: { writer?: ScenarioWriter | null; rng?: Rng; now?: Date } = {},
): Promise<GeneratedScenario> {
  const now = opts.now ?? new Date();
  const rng = opts.rng ?? Math.random;
  const quota = await generationQuota(db, auth, now);
  if (quota.remaining <= 0) throw new GenerationLimitError(quota.limit, 'user');
  const platform = platformLimits().dailyGenerations;
  if ((await usedSince(db, new Date(now.getTime() - DAY))) >= platform) throw new GenerationLimitError(platform, 'platform');
  if (inFlight.has(auth.user.id)) throw new GenerationBusyError();
  inFlight.add(auth.user.id);
  try {
    const request = toRequest(input);
    const history = await generatedHistory(db, auth);
    const frame = drawFrame(rng, {
      choice: { direction: request.direction, difficulty: request.difficulty, family: request.family },
      directions: directionsOf(profile.callDirection),
      experience: profile.experience,
      goals: profile.goals,
      history: history.frames,
    });
    const one = await writeOne(profile, frame, request.language ?? locale, opts.writer === undefined ? writerFromEnv() : opts.writer, { rng, history, request });
    const id = await db.transaction(async (tx) => {
      // Verrou par personne : deux instances ne dépassent pas la limite du jour ensemble.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${auth.user.id}, 7))`);
      if ((await usedSince(tx, new Date(now.getTime() - DAY), auth.user.id)) >= quota.limit) throw new GenerationLimitError(quota.limit, 'user');
      const created = await insertGenerated(tx, auth, one, 'generator', request);
      await audit(tx, {
        action: 'scenario.generated',
        organizationId: auth.organization.id,
        actorUserId: auth.user.id,
        targetType: 'scenario',
        targetId: created,
        metadata: {
          writer: one.writer,
          direction: one.slot.direction,
          difficulty: one.slot.difficulty,
          family: one.slot.family,
          twist: one.slot.twist ?? null,
          steered: Object.keys(request).length > 0,
        },
      });
      return created;
    });
    return { id, writer: one.writer };
  } finally {
    inFlight.delete(auth.user.id);
  }
}

// Retirer un scénario écrit pour soi (bouton « Générer » ou inscription) : archivé, l'historique reste. Seule la
// personne pour qui il a été écrit peut le retirer, quel que soit son rôle dans l'équipe.
export async function archivePersonalScenario(db: Db, auth: AuthContext, id: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
  const updated = await db
    .update(scenarios)
    .set({ status: 'archived', updatedAt: new Date() })
    .where(
      and(
        eq(scenarios.id, id),
        eq(scenarios.generatedFor, auth.user.id),
        eq(scenarios.organizationId, auth.organization.id),
        eq(scenarios.status, 'active'),
      ),
    )
    .returning({ id: scenarios.id });
  if (!updated.length) return false;
  await audit(db, {
    action: 'scenario.archived',
    organizationId: auth.organization.id,
    actorUserId: auth.user.id,
    targetType: 'scenario',
    targetId: id,
  });
  return true;
}
