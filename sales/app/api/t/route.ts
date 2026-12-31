import { headers } from 'next/headers';
import { purgeOldVisits, recordSignal, SignalSchema } from '@/lib/analytics/collect';
import { trackedUserId } from '@/lib/analytics/consent';
import { datacenterOf, locateIp } from '@/lib/analytics/geo';
import { isBot } from '@/lib/analytics/ua';
import { getDb as getMainDb } from '@/lib/db/client';
import { getDictionary } from '@/lib/i18n';
import { log } from '@/lib/log';
import { getAuth, clientIp } from '@/lib/server/context';
import { allow } from '@/lib/server/limits';

export const dynamic = 'force-dynamic';

const NO_CONTENT = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });

// Suivi des visites (traceur components/analytics/visit-tracker.tsx). Toujours une réponse vide : le visiteur ne
// voit jamais d'erreur, et un refus (robot, autre site, limite) n'est pas signalé.
export async function POST(req: Request) {
  try {
    const h = await headers();
    const host = (h.get('x-forwarded-host') ?? h.get('host') ?? '').split(',')[0].trim().toLowerCase() || null;
    // Seulement depuis les pages du site lui-même.
    const origin = h.get('origin');
    if (origin) {
      try {
        if (!host || new URL(origin).host.toLowerCase() !== host) return NO_CONTENT();
      } catch {
        return NO_CONTENT();
      }
    }
    const ua = h.get('user-agent') ?? '';
    if (isBot(ua) && process.env.ANALYTICS_TRACK_HEADLESS !== '1') return NO_CONTENT();
    const ip = await clientIp();
    // Robots de Meta (aperçu des liens Facebook, vérification des publicités) et navigateurs loués chez un hébergeur :
    // ils ont l'air de vrais navigateurs, seul leur réseau les trahit. Ce ne sont pas des visiteurs.
    if (datacenterOf(ip) && process.env.ANALYTICS_TRACK_DATACENTERS !== '1') return NO_CONTENT();
    if (!(await allow('track', `ip:${ip}`))) return NO_CONTENT();
    const text = await req.text().catch(() => '');
    if (!text || text.length > 6000) return NO_CONTENT();
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return NO_CONTENT();
    }
    const parsed = SignalSchema.safeParse(body);
    if (!parsed.success) return NO_CONTENT();
    const auth = await getAuth();
    const db = await getMainDb();
    const geo = parsed.data.e === 'view' ? locateIp(ip, h.get('cf-ipcountry')) : { country: null, region: null, city: null, lat: null, lon: null };
    await recordSignal(db, parsed.data, {
      // Un compte connecté n'est relié à ses visites que s'il l'a accepté dans l'application (question posée une fois,
      // retirable dans la politique de cookies). Sans cet accord, il compte comme un visiteur anonyme.
      userId: trackedUserId(auth),
      demo: Boolean(auth?.demo),
      userAgent: ua,
      geo,
      host,
      appName: getDictionary('fr').common.appName,
    });
    if (Math.random() < 0.002) await purgeOldVisits(db);
  } catch (error) {
    log('warn', 'visit_signal_failed', { error: error as Error });
  }
  return NO_CONTENT();
}
