import { eq } from 'drizzle-orm';
import { audit } from '../audit.ts';
import type { Db } from '../db/client.ts';
import { siteVisitors, users } from '../db/schema.ts';

// Accord du client pour que ses visites soient reliées à son compte (onglet « Visiteurs en direct » du CRM).
// La question est posée une fois dans l'application ; la réponse se change dans la politique de cookies.
// Sans accord, le compte n'est compté que dans les statistiques anonymes (lib/analytics/collect.ts).

// Compte auquel relier un signal du traceur : seulement avec son accord, jamais pendant la démo. Sinon null, et la
// visite compte comme celle d'un visiteur anonyme.
export function trackedUserId(auth: { demo?: boolean; user: { id: string; visitConsent: boolean | null } } | null): string | null {
  return auth && !auth.demo && auth.user.visitConsent === true ? auth.user.id : null;
}
export async function setVisitConsent(
  db: Db,
  input: { userId: string; organizationId: string | null; accept: boolean; now?: Date },
): Promise<void> {
  const now = input.now ?? new Date();
  await db.transaction(async (tx) => {
    await tx.update(users).set({ visitConsent: input.accept, visitConsentAt: now, updatedAt: now }).where(eq(users.id, input.userId));
    // Refus ou retrait : l'historique déjà relié au compte est effacé (ses pages vues partent avec, en cascade).
    if (!input.accept) await tx.delete(siteVisitors).where(eq(siteVisitors.userId, input.userId));
    // Trace de la réponse, pour pouvoir démontrer l'accord (RGPD, article 7).
    await audit(tx, {
      action: 'user.visit_consent',
      organizationId: input.organizationId,
      actorUserId: input.userId,
      targetType: 'user',
      targetId: input.userId,
      metadata: { accepted: input.accept },
    });
  });
}
