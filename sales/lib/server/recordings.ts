import 'server-only';
import { after } from 'next/server';
import { archivePendingRecordings, elevenLabsAudio } from '@/lib/recordings/service';
import { recordingStoreFromEnv } from '@/lib/recordings/storage';
import { isDemo } from '@/lib/server/context';
import type { Db } from '@/lib/db/client';

// Copie, après la réponse HTTP, l'audio des derniers appels terminés du vendeur dans notre stockage.
// Sans effet si le stockage n'est pas configuré ou dans l'espace de démo. Ne jamais lancer getDb() dans after().
export async function scheduleRecordingArchive(db: Db, userId: string) {
  const store = recordingStoreFromEnv();
  const audio = elevenLabsAudio();
  if (!store || !audio || (await isDemo())) return;
  after(async () => {
    try {
      await archivePendingRecordings(db, store, audio, { userId, limit: 3 });
    } catch (error) {
      console.error('[recording] rattrapage impossible', error instanceof Error ? error.message : error);
    }
  });
}
