// Stockage durable des enregistrements d'appels dans Supabase Storage (seau privé, lu seulement par le serveur).
// Sans SUPABASE_URL ni SUPABASE_SERVICE_ROLE_KEY, rien n'est copié : l'audio reste relayé depuis le fournisseur de voix.

export type RecordingStore = {
  put(path: string, body: Uint8Array, contentType: string): Promise<void>;
  get(path: string): Promise<Response | null>;
};

export const DEFAULT_BUCKET = 'call-recordings';
// Un appel dure au plus 15 minutes : environ 15 Mo en MP3, marge comprise.
const MAX_BYTES = 50 * 1024 * 1024;

type Fetch = typeof fetch;

export function supabaseStore(options: { url: string; key: string; bucket?: string; fetch?: Fetch }): RecordingStore {
  const base = options.url.replace(/\/+$/, '');
  const bucket = options.bucket ?? DEFAULT_BUCKET;
  const doFetch = options.fetch ?? fetch;
  // Même en-têtes que le client officiel : la clé secrète (ancienne service_role ou nouvelle sb_secret_) dans les deux.
  const headers = { apikey: options.key, authorization: `Bearer ${options.key}` };
  const objectUrl = (path: string) => `${base}/storage/v1/object/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`;

  async function createBucket() {
    const res = await doFetch(`${base}/storage/v1/bucket`, {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ id: bucket, name: bucket, public: false, file_size_limit: MAX_BYTES }),
      signal: AbortSignal.timeout(15_000),
    });
    // 409 / « already exists » : créé entre-temps par une autre requête.
    if (!res.ok && res.status !== 409 && !/already exists/i.test(await res.text().catch(() => ''))) {
      throw new Error(`Supabase Storage : création du seau impossible (${res.status})`);
    }
  }

  async function upload(path: string, body: Uint8Array, contentType: string) {
    return doFetch(objectUrl(path), {
      method: 'POST',
      headers: { ...headers, 'content-type': contentType, 'x-upsert': 'true', 'cache-control': 'max-age=31536000' },
      body: body as BodyInit,
      signal: AbortSignal.timeout(60_000),
    });
  }

  return {
    async put(path, body, contentType) {
      if (body.byteLength > MAX_BYTES) throw new Error('enregistrement trop volumineux');
      let res = await upload(path, body, contentType);
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        // Premier enregistrement : le seau privé n'existe pas encore, on le crée puis on réessaie une fois.
        if (!/bucket not found/i.test(text)) throw new Error(`Supabase Storage : envoi refusé (${res.status})`);
        await createBucket();
        res = await upload(path, body, contentType);
        if (!res.ok) throw new Error(`Supabase Storage : envoi refusé (${res.status})`);
      }
    },
    async get(path) {
      const res = await doFetch(objectUrl(path), { headers, signal: AbortSignal.timeout(30_000) });
      return res.ok && res.body ? res : null;
    },
  };
}

export function recordingStoreFromEnv(env: NodeJS.ProcessEnv = process.env): RecordingStore | null {
  const url = env.SUPABASE_URL?.trim();
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return supabaseStore({ url, key, bucket: env.RECORDINGS_BUCKET?.trim() || DEFAULT_BUCKET });
}

export function recordingPath(organizationId: string, simulationId: string) {
  return `${organizationId}/${simulationId}.mp3`;
}
