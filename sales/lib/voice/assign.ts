import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { prospectVoices } from '../db/schema.ts';
import type { Locale } from '../domain.ts';
import { guessGender } from './gender.ts';
import { isLibraryVoice } from './library.ts';
import { isRefusedVoice } from './refused.ts';
import { prospectPlace } from './place.ts';
import { prospectCandidates, prospectKey, rankFor, type VoiceContent, type VoiceDefaults } from './voices.ts';

// Voix propre au prospect, enregistrée en base : la première fois, la voix du compte la moins utilisée par les
// autres prospects (départage propre au prospect) ; ensuite, toujours la même. Si la voix enregistrée a disparu
// du compte ou ne convient plus (une voix anglaise pour un prospect français, une voix de Paris pour un prospect de
// Dakar), une nouvelle est attribuée. Rend les réglages complétés de cette voix.
// Liste du compte indisponible (voices.partial) : une voix du compte déjà attribuée ne peut pas être vérifiée, elle
// est gardée telle quelle, sans rien réécrire, sauf si ElevenLabs vient de la refuser ; une voix de la bibliothèque,
// connue d'avance, est vérifiée.
export async function withProspectVoice(db: Db, voices: VoiceDefaults, language: Locale, content: VoiceContent): Promise<VoiceDefaults> {
  if (content.voiceId) return voices;
  const candidates = prospectCandidates(voices.pool ?? [], language, content.prospect, guessGender(content.prospect.name), prospectPlace(content));
  if (candidates.length === 0 && !voices.partial) return voices;
  const key = prospectKey(language, content.prospect);
  const ids = new Set(candidates.map((v) => v.id));
  try {
    const [row] = await db.select().from(prospectVoices).where(eq(prospectVoices.prospectKey, key)).limit(1);
    if (row && ids.has(row.voiceId)) return { ...voices, assigned: row.voiceId };
    if (row && voices.partial && !isLibraryVoice(row.voiceId) && !isRefusedVoice(row.voiceId)) return { ...voices, assigned: row.voiceId };
    if (candidates.length === 0) return voices;
    const used = await db
      .select({ voiceId: prospectVoices.voiceId, n: sql<number>`count(*)::int` })
      .from(prospectVoices)
      .where(inArray(prospectVoices.voiceId, [...ids]))
      .groupBy(prospectVoices.voiceId);
    const count = new Map(used.map((u) => [u.voiceId, Number(u.n)]));
    const ranked = rankFor(candidates, key);
    const best = ranked.reduce((a, b) => ((count.get(b.id) ?? 0) < (count.get(a.id) ?? 0) ? b : a));
    // Deux premiers appels simultanés : le premier enregistré gagne, l'autre relit sa voix.
    if (row) {
      // Voix retirée du compte (ou plus du bon genre) : on la remplace.
      await db.update(prospectVoices).set({ voiceId: best.id }).where(and(eq(prospectVoices.prospectKey, key), eq(prospectVoices.voiceId, row.voiceId)));
    } else {
      await db.insert(prospectVoices).values({ prospectKey: key, voiceId: best.id }).onConflictDoNothing();
    }
    const [saved] = await db.select().from(prospectVoices).where(eq(prospectVoices.prospectKey, key)).limit(1);
    return { ...voices, assigned: saved && ids.has(saved.voiceId) ? saved.voiceId : best.id };
  } catch (error) {
    console.error('[voice] attribution de la voix du prospect impossible', error instanceof Error ? error.message : error);
    const first = rankFor(candidates, key)[0];
    return first ? { ...voices, assigned: first.id } : voices;
  }
}
