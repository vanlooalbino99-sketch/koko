import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { eq } from 'drizzle-orm';
import { simulations } from '../lib/db/schema.ts';
import type { Db } from '../lib/db/client.ts';
import { listScenarios, getPlayableVersion } from '../lib/scenarios/service.ts';
import { archivePendingRecordings, archiveRecording, MAX_RECORDING_ATTEMPTS, type AudioSource } from '../lib/recordings/service.ts';
import { recordingStoreFromEnv, supabaseStore, type RecordingStore } from '../lib/recordings/storage.ts';
import { newUser, testDb } from './helpers.ts';

let db: Db;
let close: () => Promise<void>;
before(async () => ({ db, close } = await testDb()));
after(() => close());

class MemoryStore implements RecordingStore {
  files = new Map<string, Uint8Array>();
  async put(path: string, body: Uint8Array) {
    this.files.set(path, body);
  }
  async get(path: string) {
    const body = this.files.get(path);
    return body ? new Response(body as BodyInit, { headers: { 'content-type': 'audio/mpeg' } }) : null;
  }
}

let n = 0;
async function completedCall(name: string, overrides: Partial<typeof simulations.$inferInsert> = {}) {
  const { auth } = await newUser(db, name);
  const [scenario] = await listScenarios(db, auth, { scope: 'catalog', language: 'fr' });
  const version = (await getPlayableVersion(db, auth, scenario.id))!;
  const [sim] = await db
    .insert(simulations)
    .values({
      organizationId: auth.organization.id,
      userId: auth.user.id,
      scenarioVersionId: version.versionId,
      status: 'completed',
      providerConversationId: `conv_rec_${++n}_${process.pid}`,
      ...overrides,
    })
    .returning();
  return { auth, sim };
}

const mp3 = new Uint8Array([0x49, 0x44, 0x33, 1, 2, 3]);

test('enregistrement : copié une fois chez nous, puis servi depuis notre stockage', async () => {
  const store = new MemoryStore();
  let calls = 0;
  const audio: AudioSource = async () => (calls++, { body: mp3, contentType: 'audio/mpeg' });
  const { sim } = await completedCall('Rec');
  const path = await archiveRecording(db, store, audio, sim.id);
  assert.equal(path, `${sim.organizationId}/${sim.id}.mp3`, 'rangé par organisation');
  assert.deepEqual(store.files.get(path!), mp3);
  const [row] = await db.select().from(simulations).where(eq(simulations.id, sim.id));
  assert.equal(row.recordingPath, path);
  assert.equal(await archiveRecording(db, store, audio, sim.id), null, 'jamais copié deux fois');
  assert.equal(calls, 1);
});

test('enregistrement : audio pas encore prêt, nouvel essai espacé, abandon après plusieurs essais', async () => {
  const store = new MemoryStore();
  const audio: AudioSource = async () => null;
  const { sim } = await completedCall('Attente');
  const t0 = new Date('2026-12-16T10:00:00Z');
  assert.equal(await archiveRecording(db, store, audio, sim.id, t0), null);
  assert.equal(await archiveRecording(db, store, audio, sim.id, new Date(t0.getTime() + 30_000)), null);
  let [row] = await db.select().from(simulations).where(eq(simulations.id, sim.id));
  assert.equal(row.recordingAttempts, 1, 'un essai trop rapproché n\'est pas compté');
  for (let i = 1; i < MAX_RECORDING_ATTEMPTS + 2; i++) await archiveRecording(db, store, audio, sim.id, new Date(t0.getTime() + i * 3 * 60_000));
  [row] = await db.select().from(simulations).where(eq(simulations.id, sim.id));
  assert.equal(row.recordingAttempts, MAX_RECORDING_ATTEMPTS, 'on s\'arrête après le nombre d\'essais prévu');
  assert.equal(row.recordingPath, null);
});

test('enregistrement : rattrapage des appels terminés du vendeur seulement, appels échoués ignorés', async () => {
  const store = new MemoryStore();
  const audio: AudioSource = async () => ({ body: mp3, contentType: 'audio/mpeg' });
  const mine = await completedCall('Moi');
  const failed = await completedCall('Echec', { status: 'failed' });
  const other = await completedCall('Autre');
  assert.equal(await archivePendingRecordings(db, store, audio, { userId: mine.auth.user.id }), 1);
  assert.equal(await archivePendingRecordings(db, store, audio, { userId: failed.auth.user.id }), 0);
  const [o] = await db.select().from(simulations).where(eq(simulations.id, other.sim.id));
  assert.equal(o.recordingPath, null, 'un autre vendeur n\'est pas touché');
});

test('Supabase Storage : seau privé créé au premier envoi, clé jamais dans l\'URL', async () => {
  const requests: { url: string; method: string; headers: Record<string, string>; body?: string }[] = [];
  let bucket = false;
  const fake: typeof fetch = async (input, init) => {
    const url = String(input);
    const headers = Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>));
    requests.push({ url, method: init?.method ?? 'GET', headers, body: typeof init?.body === 'string' ? init.body : undefined });
    if (url.endsWith('/storage/v1/bucket')) return ((bucket = true), new Response('{}', { status: 200 }));
    if (!bucket) return new Response(JSON.stringify({ statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' }), { status: 400 });
    return new Response('{}', { status: 200 });
  };
  const store = supabaseStore({ url: 'https://proj.supabase.co/', key: 'sb_secret_x', fetch: fake });
  await store.put('org/sim.mp3', mp3, 'audio/mpeg');
  assert.deepEqual(requests.map((r) => `${r.method} ${r.url}`), [
    'POST https://proj.supabase.co/storage/v1/object/call-recordings/org/sim.mp3',
    'POST https://proj.supabase.co/storage/v1/bucket',
    'POST https://proj.supabase.co/storage/v1/object/call-recordings/org/sim.mp3',
  ]);
  assert.equal(JSON.parse(requests[1].body!).public, false, 'seau privé');
  assert.equal(requests[0].headers.apikey, 'sb_secret_x');
  assert.ok(requests.every((r) => !r.url.includes('sb_secret')));
  assert.equal(recordingStoreFromEnv({} as NodeJS.ProcessEnv), null, 'sans clé : pas de copie');
});
