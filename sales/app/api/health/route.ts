import { sql } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { geoipReady } from '@/lib/analytics/geo';
import { log } from '@/lib/log';

export const dynamic = 'force-dynamic';

const configured = (name: string) => Boolean(process.env[name]?.trim());

// Vérifie que l'application répond et que la base est joignable (sonde de l'hébergeur). Indique aussi quels
// services sont branchés (vrai ou faux seulement : aucune valeur de clé n'est renvoyée).
export async function GET() {
  try {
    const db = await getDb();
    const started = performance.now();
    await db.execute(sql`select 1`);
    return Response.json({
      ok: true,
      dbMs: Math.round(performance.now() - started),
      uptimeS: Math.round(process.uptime()),
      commit: process.env.RENDER_GIT_COMMIT?.slice(0, 7) ?? null,
      voice: configured('ELEVENLABS_API_KEY'),
      analysis: configured('ANTHROPIC_API_KEY'),
      billing: configured('STRIPE_SECRET_KEY') && configured('STRIPE_WEBHOOK_SECRET'),
      // Suivi des visites : clé de lecture du CRM et base de localisation des villes (IPv4, IPv6).
      visits: { crmKey: configured('ANALYTICS_API_KEY'), geoip: geoipReady() },
    }, { headers: { 'cache-control': 'no-store' } });
  } catch (error) {
    log('error', 'health_failed', { error: error as Error });
    return Response.json({ ok: false }, { status: 503, headers: { 'cache-control': 'no-store' } });
  }
}
