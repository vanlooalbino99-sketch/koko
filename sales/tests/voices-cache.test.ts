import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { listVoices } from '../lib/voice/catalog.ts';

async function waitFor(ok: () => boolean | Promise<boolean>) {
  for (let i = 0; i < 200; i++) {
    if (await ok()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail('délai dépassé');
}

const voice = (name: string) => ({
  voice_id: `voix-${name.toLowerCase()}-0001`,
  name,
  category: 'professional',
  labels: { gender: 'female', accent: 'parisian', language: 'fr' },
});

test('liste des voix de plus de 10 minutes : servie tout de suite, relue en arrière-plan une seule fois', async () => {
  let calls = 0;
  const pending: Array<() => void> = [];
  const server = createServer((_req, res) => {
    calls++;
    const send = () =>
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ voices: [voice(calls === 1 ? 'Camille' : 'Hugo')] }));
    // La relecture reste en attente : ElevenLabs lent (jusqu'à 8 s au démarrage du serveur gratuit).
    if (calls === 1) send();
    else pending.push(send);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  process.env.ELEVENLABS_API_KEY = 'cle-de-test';
  process.env.ELEVENLABS_API_BASE = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    assert.deepEqual((await listVoices()).map((v) => v.name), ['Camille']);
    const store = globalThis as { __bsVoices?: { at: number } };
    store.__bsVoices!.at -= 11 * 60 * 1000;
    // Liste périmée, ElevenLabs ne répond pas encore : la liste connue est servie sans attendre.
    const [a, b] = await Promise.all([listVoices(), listVoices()]);
    assert.deepEqual(a.map((v) => v.name), ['Camille']);
    assert.deepEqual(b.map((v) => v.name), ['Camille']);
    await waitFor(() => pending.length > 0);
    assert.equal(calls, 2, 'une seule relecture à la fois');
    pending[0]();
    // Relecture terminée : la nouvelle liste est servie, sans autre appel à ElevenLabs.
    await waitFor(async () => (await listVoices())[0]?.name === 'Hugo');
    assert.equal(calls, 2);
  } finally {
    delete process.env.ELEVENLABS_API_KEY;
    delete process.env.ELEVENLABS_API_BASE;
    server.close();
  }
});
