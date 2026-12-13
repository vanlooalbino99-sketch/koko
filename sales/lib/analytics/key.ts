import { createHash, timingSafeEqual } from 'node:crypto';

// Clé partagée avec le serveur du CRM (variable ANALYTICS_API_KEY ici, SAAS_ANALYTICS_KEY côté CRM), envoyée en
// « Authorization: Bearer … ». Jamais exposée au navigateur. Sans clé (ou clé trop courte), la lecture est fermée.
export const MIN_KEY_LENGTH = 24;

const sha = (s: string) => createHash('sha256').update(s).digest();

export function analyticsKeyStatus(key = process.env.ANALYTICS_API_KEY): 'ok' | 'missing' | 'short' {
  if (!key) return 'missing';
  return key.length < MIN_KEY_LENGTH ? 'short' : 'ok';
}

export function checkAnalyticsKey(authorization: string | null, key = process.env.ANALYTICS_API_KEY): boolean {
  if (analyticsKeyStatus(key) !== 'ok') return false;
  const m = /^Bearer (.+)$/.exec(authorization ?? '');
  return Boolean(m && timingSafeEqual(sha(m[1]), sha(key!)));
}
