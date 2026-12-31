import { z } from 'zod';
import { setVisitConsent } from '@/lib/analytics/consent';
import { getDb } from '@/lib/db/client';
import { requestHosts, sameOrigin } from '@/lib/forms';
import { getAuth } from '@/lib/server/context';
import { allow, tooMany } from '@/lib/server/limits';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'cache-control': 'no-store' };
const Body = z.object({ accept: z.boolean() });

// Accord pour le suivi des visites relié au compte. GET : l'état, pour l'interrupteur de la politique de cookies.
// consent vaut null tant que la question n'a pas été posée (ou hors connexion, et pendant la démo).
export async function GET() {
  const auth = await getAuth();
  const signedIn = Boolean(auth && !auth.demo);
  return Response.json({ signedIn, consent: signedIn ? auth!.user.visitConsent : null }, { headers: NO_STORE });
}

// POST { accept } : réponse à la question de l'application ou à l'interrupteur. Corps JSON obligatoire : un autre
// site ne peut pas l'envoyer sans autorisation préalable du navigateur (CORS).
export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get('origin'), requestHosts(req.headers))) return new Response(null, { status: 403, headers: NO_STORE });
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
    return new Response(null, { status: 415, headers: NO_STORE });
  }
  const auth = await getAuth();
  if (!auth || auth.demo) return new Response(null, { status: 401, headers: NO_STORE });
  if (!(await allow('visitConsent', `user:${auth.user.id}`))) return tooMany('visitConsent');
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400, headers: NO_STORE });
  await setVisitConsent(await getDb(), { userId: auth.user.id, organizationId: auth.organization.id, accept: parsed.data.accept });
  return Response.json({ signedIn: true, consent: parsed.data.accept }, { headers: NO_STORE });
}
