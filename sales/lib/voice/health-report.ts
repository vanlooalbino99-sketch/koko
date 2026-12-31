// Bilan technique d'un appel vocal (ou du test du micro qui le précède), envoyé par le navigateur et écrit dans le
// journal du serveur. Il sert à savoir, sans rien demander au vendeur, pourquoi un appel s'est mal passé : micro
// muet, son perdu sur le réseau, son du prospect bloqué par le navigateur. Aucune donnée personnelle : ni nom du
// micro, ni adresse, ni texte de l'appel.
import { z } from 'zod';

const QUALITIES = ['excellent', 'good', 'poor', 'lost', 'unknown'] as const;

export const healthReportSchema = z
  .object({
    stage: z.enum(['check', 'call']),
    simulationId: z.uuid().nullish(),
    platform: z.enum(['android', 'ios', 'mac', 'windows', 'linux', 'chromeos', 'other']),
    browser: z.enum(['edge', 'opera', 'samsung', 'firefox', 'chrome', 'safari', 'other']),
    mic: z.enum(['default', 'bluetooth', 'headset', 'builtin', 'virtual', 'other', 'unknown']),
    check: z
      .object({
        verdict: z.enum(['ok', 'silent', 'muted', 'ended', 'unknown', 'denied']),
        ms: z.number().int().min(0).max(120_000),
        peakDb: z.number().int().min(-140).max(0),
        // Le vendeur a appelé malgré un micro jugé muet.
        forced: z.boolean().optional(),
      })
      .nullish(),
    call: z
      .object({
        seconds: z.number().min(0).max(7200),
        deadSeconds: z.number().min(0).max(7200),
        maxPeakDb: z.number().int().min(-140).max(0),
        worstQuality: z.enum(QUALITIES),
        alerts: z.array(z.enum(['dead_mic', 'poor_network', 'audio_blocked'])).max(3),
        sellerLines: z.number().int().min(0).max(5000),
        prospectLines: z.number().int().min(0).max(5000),
        firstSellerAt: z.number().min(0).max(7200).nullable(),
        // Changements de micro pendant l'appel.
        switches: z.number().int().min(0).max(100),
      })
      .nullish(),
    net: z
      .object({
        candidate: z.enum(['host', 'srflx', 'prflx', 'relay']).nullable(),
        protocol: z.enum(['udp', 'tcp', 'tls']).nullable(),
        packetsSent: z.number().int().min(0).nullable(),
        // Peut être négatif d'après la norme RTCP (paquets dupliqués).
        packetsLost: z.number().int().nullable(),
        rttMs: z.number().int().min(0).max(60_000).nullable(),
      })
      .nullish(),
  })
  .strict();

export type HealthReport = z.infer<typeof healthReportSchema>;

// Ce qui s'est mal passé, en clair, pour le journal ; null quand tout va bien.
export function healthProblem(r: HealthReport): string | null {
  const issues: string[] = [];
  if (r.check && r.check.verdict !== 'ok' && r.check.verdict !== 'unknown') {
    issues.push(r.check.verdict === 'denied' ? 'micro refusé par le navigateur' : `micro muet avant l'appel (${r.check.verdict})`);
  }
  if (r.check?.forced) issues.push("appel lancé malgré le micro muet");
  const call = r.call;
  if (call) {
    if (call.alerts.includes('dead_mic') || call.deadSeconds >= 5) issues.push(`micro muet pendant l'appel (${call.deadSeconds} s)`);
    if (call.alerts.includes('poor_network') || call.worstQuality === 'poor' || call.worstQuality === 'lost') issues.push('connexion faible');
    if (call.alerts.includes('audio_blocked')) issues.push('son du prospect bloqué par le navigateur');
    if (call.sellerLines === 0 && call.seconds >= 10) issues.push("le prospect n'a jamais entendu le vendeur");
  }
  const net = r.net;
  if (net?.packetsSent === 0 && (call?.seconds ?? 0) >= 5) issues.push("aucun son n'est parti du navigateur");
  if (net && net.packetsSent && net.packetsLost && net.packetsLost / (net.packetsSent + net.packetsLost) >= 0.05) issues.push('son perdu sur le réseau');
  return issues.length ? issues.join(', ') : null;
}
