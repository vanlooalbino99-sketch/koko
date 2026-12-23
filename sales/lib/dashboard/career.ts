import { and, asc, eq, inArray, isNotNull } from 'drizzle-orm';
import type { AuthContext } from '../auth/service.ts';
import type { Db } from '../db/client.ts';
import { simulations } from '../db/schema.ts';
import { careerOf, type Career } from '../analysis/career.ts';

// Progression (niveau, XP, succès) de la personne connectée dans son organisation active, d'après ses appels notés.
export async function getCareer(db: Db, auth: AuthContext): Promise<Career> {
  const rows = await db
    .select({ id: simulations.id, score: simulations.overallScore, at: simulations.createdAt })
    .from(simulations)
    .where(and(eq(simulations.organizationId, auth.organization.id), eq(simulations.userId, auth.user.id), isNotNull(simulations.overallScore)))
    .orderBy(asc(simulations.createdAt));
  return careerOf(rows.map((r) => ({ id: r.id, score: r.score ?? 0, at: r.at })));
}

// Niveau de chaque membre (classement d'équipe) : tout l'historique noté dans l'organisation, pas seulement la période.
export async function memberCareers(db: Db, organizationId: string, userIds: string[]): Promise<Map<string, Career>> {
  if (userIds.length === 0) return new Map();
  const rows = await db
    .select({ userId: simulations.userId, id: simulations.id, score: simulations.overallScore, at: simulations.createdAt })
    .from(simulations)
    .where(and(eq(simulations.organizationId, organizationId), inArray(simulations.userId, userIds), isNotNull(simulations.overallScore)));
  const byUser = new Map<string, { id: string; score: number; at: Date }[]>();
  for (const r of rows) byUser.set(r.userId, [...(byUser.get(r.userId) ?? []), { id: r.id, score: r.score ?? 0, at: r.at }]);
  return new Map(userIds.map((id) => [id, careerOf(byUser.get(id) ?? [])]));
}
