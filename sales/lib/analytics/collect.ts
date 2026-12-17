import { randomBytes } from 'node:crypto';
import { and, desc, eq, isNull, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../db/client.ts';
import { sitePageviews, siteVisitors } from '../db/schema.ts';
import type { Geo } from './geo.ts';
import { cleanPath, cleanTitle, parseUserAgent, sourceOf } from './ua.ts';

// Signaux envoyés par le traceur du site (components/analytics/visit-tracker.tsx) :
// - view  : une page s'affiche (première page d'une visite ou navigation) ;
// - ping  : le visiteur est toujours là (toutes les 25 secondes, onglet visible) ;
// - leave : l'onglet est caché ou fermé.
export const SignalSchema = z.object({
  e: z.enum(['view', 'ping', 'leave']),
  v: z.string().regex(/^[A-Za-z0-9_-]{16,40}$/),
  s: z.string().regex(/^[A-Za-z0-9_-]{8,40}$/),
  p: z.string().max(2000),
  t: z.string().max(300).optional(),
  r: z.string().max(2000).optional(),
  us: z.string().max(100).optional(),
  uc: z.string().max(100).optional(),
  l: z.string().max(35).optional(),
  // Première page affichée depuis l'ouverture de l'onglet : seule celle-ci dit d'où vient le visiteur (r, us, uc).
  f: z.boolean().optional(),
  // Le navigateur demande à ne pas être suivi (Global Privacy Control ou Do Not Track).
  g: z.boolean().optional(),
});
export type Signal = z.infer<typeof SignalSchema>;

export type SignalContext = {
  userId: string | null;
  demo: boolean;
  userAgent: string;
  geo: Geo;
  host: string | null;
  appName: string;
  now?: Date;
};

// Présence : un visiteur est « en ce moment » s'il a donné signe de vie dans les 70 dernières secondes.
export const LIVE_SECONDS = 70;
// Une visite se termine après 30 minutes sans activité.
const SESSION_GAP_MS = 30 * 60_000;
// Durée de conservation : 13 mois, comme pour une mesure d'audience exemptée de consentement.
export const RETENTION_DAYS = 395;

// Deux sortes de visiteurs, jamais reliées entre elles (conditions de la CNIL pour une mesure d'audience sans
// consentement : pas de recoupement avec le fichier clients) :
// - anonyme : l'identifiant aléatoire du navigateur (v) et sa visite (s), pour les statistiques seulement ;
// - compte connecté qui l'a accepté (question posée une fois dans l'application, lib/analytics/consent.ts ; la route
//   de collecte ne donne userId qu'avec cet accord) : reconnu par sa session (cookie de connexion), rangé sous le
//   compte et le type d'appareil ; l'identifiant de mesure d'audience du navigateur n'y est pas utilisé, et les pages
//   vues avant la connexion restent anonymes. Sans accord, un compte connecté est un visiteur anonyme comme un autre.
export function accountVisitorId(userId: string, userAgent: string): string {
  const ua = parseUserAgent(userAgent);
  return ['u', userId, ua.device, ua.browser ?? '-', ua.os ?? '-'].join(':').replace(/\s+/g, '-').slice(0, 120);
}

export async function recordSignal(db: Db, signal: Signal, ctx: SignalContext): Promise<'recorded' | 'ignored'> {
  // Refus de suivi (Global Privacy Control, Do Not Track) : respecté pour les visiteurs anonymes. Un compte qui a
  // accepté d'être suivi dans l'application reste suivi (son choix, propre à ce service, prime sur le signal général,
  // comme l'annonce la politique de confidentialité) ; l'interrupteur de la politique de cookies coupe tout.
  if (signal.g && !ctx.userId) return 'ignored';
  const now = ctx.now ?? new Date();
  const path = cleanPath(signal.p);
  const title = cleanTitle(signal.t, ctx.appName);
  const account = ctx.userId ? accountVisitorId(ctx.userId, ctx.userAgent) : null;
  const id = account ?? signal.v;

  if (signal.e !== 'view') {
    const [visitor] = await db
      .select({ session: siteVisitors.currentSession })
      .from(siteVisitors)
      .where(eq(siteVisitors.id, id))
      .limit(1);
    if (!visitor) return 'ignored';
    await db
      .update(siteVisitors)
      .set({ lastSeenAt: now, away: signal.e === 'leave' })
      .where(eq(siteVisitors.id, id));
    // Temps passé sur la dernière page de la visite.
    const session = account ? visitor.session : signal.s;
    if (!session) return 'recorded';
    const [last] = await db
      .select({ id: sitePageviews.id, createdAt: sitePageviews.createdAt })
      .from(sitePageviews)
      .where(and(eq(sitePageviews.visitorId, id), eq(sitePageviews.sessionId, session)))
      .orderBy(desc(sitePageviews.createdAt))
      .limit(1);
    if (last) {
      const seconds = Math.max(0, Math.min(6 * 3600, Math.round((now.getTime() - last.createdAt.getTime()) / 1000)));
      await db.update(sitePageviews).set({ durationS: seconds }).where(eq(sitePageviews.id, last.id));
    }
    return 'recorded';
  }

  const ua = parseUserAgent(ctx.userAgent);
  const [existing] = await db
    .select({ session: siteVisitors.currentSession, lastSeenAt: siteVisitors.lastSeenAt })
    .from(siteVisitors)
    .where(eq(siteVisitors.id, id))
    .limit(1);
  const expired = !existing || !existing.session || now.getTime() - existing.lastSeenAt.getTime() > SESSION_GAP_MS;
  // Compte : une visite = des pages sans pause de plus de 30 minutes. Anonyme : la visite de l'onglet (s).
  const newSession = account ? expired : expired || existing!.session !== signal.s;
  const sessionId = account ? (newSession ? `c${randomBytes(12).toString('base64url')}` : existing!.session!) : signal.s;
  // La provenance n'a de sens que pour la première page d'une visite, ouverte depuis l'extérieur.
  const entry = newSession && signal.f === true;
  const source = entry ? sourceOf(signal.r, signal.us, ctx.host) : null;
  const campaign = entry && signal.uc ? signal.uc.trim().slice(0, 100) || null : null;
  const geo = ctx.geo;
  const located = geo.country || geo.city ? { country: geo.country, region: geo.region, city: geo.city, lat: geo.lat, lon: geo.lon } : {};
  const language = signal.l && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(signal.l) ? signal.l : null;

  await db.transaction(async (tx) => {
    // Le même navigateur était peut-être compté comme visiteur anonyme juste avant la connexion : il quitte la liste
    // « en ce moment » (rien n'est gardé qui relie les deux).
    if (account) {
      await tx
        .update(siteVisitors)
        .set({ away: true })
        .where(and(eq(siteVisitors.id, signal.v), isNull(siteVisitors.userId), eq(siteVisitors.away, false)));
    }
    if (!existing) {
      await tx.insert(siteVisitors).values({
        id,
        userId: ctx.userId,
        firstSeenAt: now,
        lastSeenAt: now,
        currentPath: path,
        currentTitle: title,
        currentSession: sessionId,
        sessionStartedAt: now,
        ...located,
        device: ua.device,
        browser: ua.browser,
        os: ua.os,
        language,
        firstSource: source,
        firstPath: path,
        sessions: 1,
        pageviews: 1,
        demo: ctx.demo,
      }).onConflictDoNothing();
    } else {
      await tx
        .update(siteVisitors)
        .set({
          lastSeenAt: now,
          away: false,
          currentPath: path,
          currentTitle: title,
          ...(newSession ? { currentSession: sessionId, sessionStartedAt: now, sessions: sql`${siteVisitors.sessions} + 1` } : {}),
          pageviews: sql`${siteVisitors.pageviews} + 1`,
          ...located,
          device: ua.device,
          browser: ua.browser,
          os: ua.os,
          ...(language ? { language } : {}),
          demo: ctx.demo,
        })
        .where(eq(siteVisitors.id, id));
      // Fin de la page précédente de la visite : sa durée va jusqu'à cette nouvelle page.
      if (!newSession) {
        const [prev] = await tx
          .select({ id: sitePageviews.id, createdAt: sitePageviews.createdAt })
          .from(sitePageviews)
          .where(and(eq(sitePageviews.visitorId, id), eq(sitePageviews.sessionId, sessionId)))
          .orderBy(desc(sitePageviews.createdAt))
          .limit(1);
        if (prev) {
          const seconds = Math.max(0, Math.min(6 * 3600, Math.round((now.getTime() - prev.createdAt.getTime()) / 1000)));
          await tx.update(sitePageviews).set({ durationS: seconds }).where(eq(sitePageviews.id, prev.id));
        }
      }
    }
    await tx.insert(sitePageviews).values({
      visitorId: id,
      sessionId,
      userId: ctx.userId,
      path,
      title,
      source,
      campaign,
      country: geo.country,
      city: geo.city,
      createdAt: now,
    });
  });
  return 'recorded';
}

// Effacement des visites de plus de 13 mois (lancé de temps en temps par la route de collecte).
export async function purgeOldVisits(db: Db, now = new Date()) {
  const limit = new Date(now.getTime() - RETENTION_DAYS * 86_400_000);
  await db.delete(sitePageviews).where(lt(sitePageviews.createdAt, limit));
  await db.delete(siteVisitors).where(lt(siteVisitors.lastSeenAt, limit));
}
