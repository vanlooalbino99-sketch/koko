import { inArray, isNull, or, sql } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { prospectFaces } from '../db/schema.ts';
import type { Locale } from '../domain.ts';
import { getFace, hashKey, isFaceId } from './faces.ts';
import { faceRequest, faceTiers, fallbackFaceId, type FaceProspect, type FaceRequest } from './prospect.ts';
import { storedFaceRequest } from './stored.ts';

// Parmi les visages libres les plus différents des précédents, combien se partagent le départage propre au
// prospect : deux premières apparitions simultanées tombent rarement sur le même visage.
const SPREAD = 3;

// Nombre de prospects qui ont déjà chaque visage : sur toute la plateforme, au catalogue public et dans chaque
// organisation des prospects à servir.
type Usage = { all: Map<number, number>; catalog: Map<number, number>; byOrg: Map<string, Map<number, number>> };

const count = (uses: Map<number, number> | undefined, faceId: number) => uses?.get(faceId) ?? 0;

function addUse(uses: Map<number, number>, faceId: number) {
  uses.set(faceId, count(uses, faceId) + 1);
}

// Prospects qui ont ce visage parmi ceux que voient les mêmes personnes : le catalogue public et l'organisation du
// scénario. Un prospect du catalogue est vu de tous : toute la plateforme compte.
function seenWith(usage: Usage, scope: string | null, faceId: number): number {
  return scope ? count(usage.catalog, faceId) + count(usage.byOrg.get(scope), faceId) : count(usage.all, faceId);
}

// Visage d'un nouveau prospect. D'abord un visage que personne ne voit déjà chez les mêmes personnes, puis le plus
// juste (âge du poste, teint du lieu, voir faceTiers), puis le moins utilisé sur toute la plateforme, enfin dans
// l'ordre des numéros (deux numéros voisins du même genre ne se ressemblent pas, voir faces.ts).
function pickFace(request: FaceRequest, usage: Usage): number {
  const tierOf = new Map<number, number>();
  faceTiers(request).forEach((tier, t) => tier.forEach((f) => tierOf.has(f.id) || tierOf.set(f.id, t)));
  const ranked = [...tierOf].map(([id, tier]) => ({ id, rank: [seenWith(usage, request.scope, id), tier, count(usage.all, id)] }));
  const before = (a: number[], b: number[]) => a[0]! - b[0]! || a[1]! - b[1]! || a[2]! - b[2]!;
  ranked.sort((a, b) => before(a.rank, b.rank) || a.id - b.id);
  const best = ranked.filter((r) => before(r.rank, ranked[0]!.rank) === 0).slice(0, SPREAD);
  return best[hashKey(request.key) % best.length]!.id;
}

async function loadUsage(db: Db, scopes: string[]): Promise<Usage> {
  const all = await db
    .select({ faceId: prospectFaces.faceId, n: sql<number>`count(*)::int` })
    .from(prospectFaces)
    .groupBy(prospectFaces.faceId);
  const usage: Usage = { all: new Map(all.map((c) => [c.faceId, Number(c.n)])), catalog: new Map(), byOrg: new Map() };
  if (scopes.length === 0) return usage;
  const scoped = await db
    .select({ faceId: prospectFaces.faceId, organizationId: prospectFaces.organizationId, n: sql<number>`count(*)::int` })
    .from(prospectFaces)
    .where(or(isNull(prospectFaces.organizationId), inArray(prospectFaces.organizationId, scopes)))
    .groupBy(prospectFaces.faceId, prospectFaces.organizationId);
  for (const c of scoped) {
    const uses = c.organizationId ? usage.byOrg.get(c.organizationId) ?? new Map<number, number>() : usage.catalog;
    if (c.organizationId) usage.byOrg.set(c.organizationId, uses);
    uses.set(c.faceId, Number(c.n));
  }
  return usage;
}

// Un visage enregistré convient s'il existe encore et qu'il est du genre du prospect.
const fits = (faceId: number | undefined, request: FaceRequest): faceId is number => isFaceId(faceId) && getFace(faceId).gender === request.gender;

// Visage de chaque prospect, dans l'ordre des demandes : celui choisi dans le scénario, sinon le sien, enregistré en
// base comme sa voix. À sa première apparition, un prospect reçoit un visage que les mêmes personnes ne voient pas
// déjà chez un autre prospect (voir pickFace) ; ensuite, toujours le même, d'une page à l'autre et d'un appel à
// l'autre. Une seule lecture pour toute une liste, une écriture pour ceux qui n'en ont pas encore. Base
// injoignable : un visage tiré de la clé, sans rien enregistrer.
export async function resolveFaceIds(db: Db, requests: FaceRequest[]): Promise<number[]> {
  const pending = new Map<string, FaceRequest>();
  for (const r of requests) if (!r.chosen && !pending.has(r.key)) pending.set(r.key, r);
  if (pending.size === 0) return requests.map(fallbackFaceId);
  try {
    const keys = [...pending.keys()];
    const rows = await db.select().from(prospectFaces).where(inArray(prospectFaces.prospectKey, keys));
    const saved = new Map(rows.map((r) => [r.prospectKey, r.faceId]));
    const missing = keys.filter((k) => !saved.has(k));
    if (missing.length > 0) {
      const scopes = [...new Set(missing.map((k) => pending.get(k)!.scope).filter((s): s is string => s !== null))];
      const usage = await loadUsage(db, scopes);
      const values = missing.map((key) => {
        const request = pending.get(key)!;
        const faceId = pickFace(request, usage);
        addUse(usage.all, faceId);
        if (!request.scope) addUse(usage.catalog, faceId);
        else {
          const uses = usage.byOrg.get(request.scope) ?? new Map<number, number>();
          usage.byOrg.set(request.scope, uses);
          addUse(uses, faceId);
        }
        return { prospectKey: key, faceId, organizationId: request.scope };
      });
      // Deux premières apparitions simultanées du même prospect : la première enregistrée gagne, l'autre la relit.
      await db.insert(prospectFaces).values(values).onConflictDoNothing();
      const again = await db.select().from(prospectFaces).where(inArray(prospectFaces.prospectKey, missing));
      for (const r of again) saved.set(r.prospectKey, r.faceId);
    }
    // Un visage enregistré qui ne va plus (genre changé avec le prénom) est remplacé pour l'affichage, sans réécrire
    // la base : un autre scénario du même prospect peut encore s'en servir.
    return requests.map((r) => {
      if (r.chosen) return r.chosen;
      const faceId = saved.get(r.key);
      return fits(faceId, r) ? faceId : fallbackFaceId(r);
    });
  } catch (error) {
    console.error('[faces] attribution du visage des prospects impossible', error instanceof Error ? error.message : error);
    return requests.map(fallbackFaceId);
  }
}

// scope : organisation du scénario (null pour le catalogue public).
export async function prospectFaceId(db: Db, language: Locale, prospect: FaceProspect, context?: string, scope: string | null = null): Promise<number> {
  const [faceId] = await resolveFaceIds(db, [faceRequest(language, prospect, context, scope)]);
  return faceId!;
}

// Visage d'un prospect lu dans le contenu JSON d'une version (fiche du scénario, rapport d'appel) ; null si le
// contenu est illisible.
export async function storedFaceId(db: Db, language: string, prospect: unknown, context?: unknown, scope: string | null = null): Promise<number | null> {
  const [faceId] = await storedFaceIds(db, [{ language, prospect, context, scope }]);
  return faceId ?? null;
}

// Pareil pour toute une liste (historique des appels), en une seule lecture ; l'ordre des lignes est gardé.
export async function storedFaceIds(
  db: Db,
  rows: { language: string; prospect: unknown; context?: unknown; scope: string | null }[],
): Promise<(number | null)[]> {
  const requests = rows.map((r) => storedFaceRequest(r.language, r.prospect, r.context, r.scope));
  const faces = await resolveFaceIds(
    db,
    requests.filter((r): r is FaceRequest => r !== null),
  );
  let next = 0;
  return requests.map((r) => (r ? (faces[next++] ?? null) : null));
}
