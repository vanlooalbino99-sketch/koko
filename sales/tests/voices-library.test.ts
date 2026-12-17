import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import type { Db } from '../lib/db/client.ts';
import type { Locale } from '../lib/domain.ts';
import { CATALOG } from '../lib/scenarios/catalog.ts';
import { withProspectVoice } from '../lib/voice/assign.ts';
import { voiceName, type Voice } from '../lib/voice/catalog.ts';
import { guessGender } from '../lib/voice/gender.ts';
import { closeLibrary, isLibraryVoice, LIBRARY_VOICES, libraryVoiceName, libraryVoices } from '../lib/voice/library.ts';
import { prospectPlace, voicePlace } from '../lib/voice/place.ts';
import { prospectCandidates, prospectVoiceId, resolvedVoices } from '../lib/voice/voices.ts';
import { testDb } from './helpers.ts';

// La bibliothèque n'entre dans le choix des voix que sur demande (ElevenLabs refuse une voix absente du compte) :
// ces tests la demandent pour vérifier le choix par pays.
process.env.ELEVENLABS_LIBRARY_VOICES = 'on';

let db: Db;
let close: () => Promise<void>;
before(async () => ({ db, close } = await testDb()));
after(() => close());

// Compte ElevenLabs comme celui du propriétaire : 4 voix françaises ajoutées, sa voix clonée, les voix toutes
// faites (anglaises, américaines ou britanniques).
const own = (id: string, name: string, gender: string, age: string, accent: string, extra: Partial<Voice> = {}): Voice => ({
  id,
  name,
  previewUrl: null,
  hint: '',
  gender,
  age,
  accent,
  category: 'premade',
  variant: null,
  place: voicePlace(accent),
  ...extra,
});
const fr = { category: 'professional', variant: 'france' as const };
const ACCOUNT: Voice[] = [
  own('oStUDZmx6a0qIeCwkj1E', 'Albino IA', 'male', 'young', 'fr-standard', { category: 'cloned', variant: 'france' }),
  own('i21CEl4V2LyRfaESBSjO', 'Clémence', 'female', 'young', 'standard', fr),
  own('j1qkMM79X5JLC4ZM86vA', 'Hugo', 'male', 'middle_aged', 'standard', fr),
  own('2AGrjHJgmTgUqzy68M9W', 'Nicolas Petit', 'male', 'middle_aged', 'standard', fr),
  own('hWyyG713a4fPgzZWdbu5', 'Victor', 'male', 'middle_aged', 'standard', fr),
  ...['Alice', 'Aria', 'Charlotte', 'Jessica', 'Laura', 'Lily', 'Matilda', 'Sarah'].map((n, i) =>
    own(`premadeF${n.padEnd(8, '0')}`, n, 'female', i % 2 ? 'young' : 'middle_aged', i % 3 ? 'american' : 'british'),
  ),
  ...['Bill', 'Brian', 'Callum', 'Charlie', 'Chris', 'Daniel', 'Eric', 'George', 'Liam', 'Roger', 'Will'].map((n, i) =>
    own(`premadeM${n.padEnd(8, '0')}`, n, 'male', i % 3 ? 'middle_aged' : 'young', i % 2 ? 'american' : 'british'),
  ),
];
const POOL = [...ACCOUNT, ...libraryVoices(ACCOUNT)];
const byId = new Map(POOL.map((v) => [v.id, v]));

test('lieu du prospect : société et profil public, puis le contexte ; accents et apostrophes ignorés', () => {
  const p = (publicProfile: string, context = '') => prospectPlace({ context, prospect: { company: 'Acme', publicProfile } });
  assert.equal(p('Entreprise familiale de transport entre le port de Dakar, Thiès et Touba.'), 'africa');
  assert.equal(p("Agence d'événementiel à Abidjan (Cocody)"), 'africa');
  assert.equal(p('Société basée en Côte d’Ivoire'), 'africa');
  assert.equal(p("Hôtel d'affaires à Douala (Bonanjo)"), 'africa');
  assert.equal(p('Corporate events agency in Lagos (Victoria Island)'), 'ng');
  assert.equal(p('Haulage between the port of Mombasa, Nairobi and Kisumu'), 'ke');
  assert.equal(p('Business hotel in Accra (Osu)'), 'gh');
  assert.equal(p('Marque de vêtements en wax fabriqués à Paris'), null);
  assert.equal(p('Clothing brand in kente and wax prints made in London'), null);
  assert.equal(p('PME de Lyon', 'Il garde le cap malgré un fournisseur à Dakar'), 'africa', 'le contexte compte si le profil ne dit rien');
  assert.equal(p('Cabinet installé à Nairobi', 'Un client à Dakar'), 'ke', 'le profil passe avant le contexte');
  assert.equal(voicePlace('fr-african'), 'africa');
  assert.equal(voicePlace('en-nigerian'), 'ng');
  assert.equal(voicePlace('en-african-american'), null);
  assert.equal(voicePlace('american'), null);
});

test('bibliothèque : voix natives connues, sans doublon avec le compte, coupée sur demande, refus écarté', () => {
  assert.ok(LIBRARY_VOICES.length >= 20);
  assert.equal(new Set(LIBRARY_VOICES.map((v) => v.id)).size, LIBRARY_VOICES.length, 'identifiants uniques');
  for (const v of LIBRARY_VOICES) {
    assert.match(v.id, /^[A-Za-z0-9_-]{8,64}$/);
    assert.ok(v.gender === 'female' || v.gender === 'male', v.name);
    assert.notEqual(v.category, 'cloned');
  }
  const camille = LIBRARY_VOICES.find((v) => v.name.startsWith('Camille'))!;
  assert.equal(libraryVoices([{ ...camille, library: false }]).some((v) => v.id === camille.id), false, 'la voix du compte passe avant');
  process.env.ELEVENLABS_LIBRARY_VOICES = 'off';
  assert.deepEqual(libraryVoices(), []);
  delete process.env.ELEVENLABS_LIBRARY_VOICES;
  assert.deepEqual(libraryVoices(), [], 'coupée sans demande : ElevenLabs refuse une voix absente du compte');
  process.env.ELEVENLABS_LIBRARY_VOICES = 'on';
  assert.ok(libraryVoices().length > 0);
  assert.ok(isLibraryVoice(camille.id));
  assert.equal(isLibraryVoice('voixInconnue1'), false);
  assert.equal(libraryVoiceName(camille.id), 'Camille - Radiant and Persuasive');
});

test('voix de chaque prospect du catalogue : langue, pays, genre, jamais la voix clonée', () => {
  for (const entry of CATALOG) {
    const language = entry.meta.language as Locale;
    const { prospect } = entry.content;
    const gender = guessGender(prospect.name);
    const place = prospectPlace(entry.content);
    const list = prospectCandidates(POOL, language, prospect, gender, place);
    assert.ok(list.length > 0, `${entry.slug} : au moins une voix`);
    for (const v of list) {
      const where = `${entry.slug} (${prospect.name}) → ${v.name}`;
      assert.equal(v.gender, gender ?? 'male', where);
      assert.notEqual(v.category, 'cloned', where);
      // Français : une voix qui parle français nativement ; anglais : jamais une voix française.
      if (language === 'fr') assert.equal(v.variant, 'france', where);
      else assert.ok(!v.variant, where);
      // Accent du pays : Afrique pour Dakar, Abidjan, Douala ; Nigeria, Kenya, Ghana pour Lagos, Nairobi, Accra.
      if (place && language === 'en') assert.equal(v.place, place, where);
      else if (place) assert.ok(v.place, where);
      else assert.equal(v.place ?? null, null, where);
    }
  }
  const slugPlace = (slug: string) => prospectPlace(CATALOG.find((e) => e.slug === slug)!.content);
  assert.equal(slugPlace('cold-call-fleet-dakar-fr'), 'africa');
  assert.equal(slugPlace('closing-coaching-abidjan-fr'), 'africa');
  assert.equal(slugPlace('negotiation-solar-maintenance-hotel-fr'), 'africa');
  assert.equal(slugPlace('closing-coaching-abidjan-en'), 'ng');
  assert.equal(slugPlace('cold-call-fleet-dakar-en'), 'ke');
  assert.equal(slugPlace('negotiation-solar-maintenance-hotel-en'), 'gh');
  assert.equal(slugPlace('objections-freelance-online-store-fr'), null, 'Léa Mbemba-Martin travaille à Paris');
});

test('voix attribuées : une voix différente pour chacun des 26 prospects du catalogue', async () => {
  const voices = { pool: POOL };
  const seen = new Map<string, string>();
  for (const entry of CATALOG) {
    const language = entry.meta.language as Locale;
    const id = prospectVoiceId(await withProspectVoice(db, voices, language, entry.content), language, entry.content)!;
    assert.ok(byId.has(id), `${entry.slug} : voix connue`);
    assert.equal(seen.get(id), undefined, `${entry.slug} et ${seen.get(id)} ont la même voix (${byId.get(id)!.name})`);
    seen.set(id, entry.slug);
  }
  assert.equal(seen.size, CATALOG.length);
  // Les voix françaises ajoutées au compte servent aussi.
  assert.ok(['i21CEl4V2LyRfaESBSjO', 'j1qkMM79X5JLC4ZM86vA', '2AGrjHJgmTgUqzy68M9W', 'hWyyG713a4fPgzZWdbu5'].some((id) => seen.has(id)));
});

test('voix anglaise déjà attribuée à un prospect français : remplacée par une voix française au prochain appel', async () => {
  const entry = CATALOG.find((e) => e.slug === 'objections-website-redesign-fr')!;
  const content = { ...entry.content, prospect: { ...entry.content.prospect, name: 'Claire Durand-Test' } };
  const englishOnly = { pool: ACCOUNT.filter((v) => !v.variant) };
  const before = prospectVoiceId(await withProspectVoice(db, englishOnly, 'fr', content), 'fr', content)!;
  assert.equal(byId.get(before)!.variant, null, 'sans voix française, une voix anglaise');
  const after = prospectVoiceId(await withProspectVoice(db, { pool: POOL }, 'fr', content), 'fr', content)!;
  assert.equal(byId.get(after)!.variant, 'france');
  assert.equal(prospectVoiceId(await withProspectVoice(db, { pool: POOL }, 'fr', content), 'fr', content), after, 'puis gardée');
});

test('liste du compte indisponible : marquée partielle, avec la bibliothèque seule, jusqu’à la réponse d’ElevenLabs', async () => {
  let up = false;
  const server = createServer((_req, res) => {
    if (!up) return void res.writeHead(503).end();
    const clemence = { voice_id: 'i21CEl4V2LyRfaESBSjO', name: 'Clémence', category: 'professional', labels: { gender: 'female', accent: 'standard', language: 'fr', age: 'young' } };
    // Lina : ajoutée au compte, mais son auteur a activé la modération en direct (ElevenLabs l'interdit aux agents).
    const lina = { ...clemence, voice_id: 'nIrAvmS0cICU7mF3itpD', name: 'Lina', sharing: { status: 'copied', live_moderation_enabled: true } };
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ voices: [clemence, lina] }));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  process.env.ELEVENLABS_API_KEY = 'cle-de-test';
  process.env.ELEVENLABS_API_BASE = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const down = await resolvedVoices();
    assert.equal(down.partial, true);
    assert.ok(down.pool!.length > 0 && down.pool!.every((v) => v.library), 'seulement la bibliothèque');
    up = true;
    const ok = await resolvedVoices();
    assert.equal(ok.partial, undefined);
    assert.equal(ok.pool!.find((v) => v.id === 'i21CEl4V2LyRfaESBSjO')?.variant, 'france');
    assert.equal(ok.pool!.some((v) => v.id === 'nIrAvmS0cICU7mF3itpD'), false, 'voix interdite aux agents : jamais proposée');
  } finally {
    delete process.env.ELEVENLABS_API_KEY;
    delete process.env.ELEVENLABS_API_BASE;
    server.close();
  }
});

test('liste du compte indisponible : un anglophone sans lieu garde la voix par défaut, jamais l’accent d’un autre pays', () => {
  const entry = CATALOG.find((e) => e.meta.language === 'en' && !prospectPlace(e.content))!;
  const content = { ...entry.content, voiceId: undefined };
  const libraryOnly = libraryVoices();
  assert.deepEqual(prospectCandidates(libraryOnly, 'en', content.prospect, guessGender(content.prospect.name), null), []);
  assert.equal(prospectVoiceId({ pool: libraryOnly, partial: true, en: 'voixParDefautEn' }, 'en', content), 'voixParDefautEn');
});

test('liste du compte indisponible : la voix du compte déjà attribuée reste, celle de la bibliothèque est vérifiée', async () => {
  const entry = CATALOG.find((e) => e.slug === 'objections-website-redesign-fr')!;
  const base = { ...entry.content, voiceId: undefined, context: 'Appel de suivi.' };
  const clemence = 'i21CEl4V2LyRfaESBSjO';
  const partial = { pool: libraryVoices(), partial: true };
  const voiceOf = async (voices: typeof partial | { pool: Voice[] }, content: typeof base) =>
    prospectVoiceId(await withProspectVoice(db, voices, 'fr', content), 'fr', content)!;

  // Voix du compte attribuée quand ElevenLabs répondait : gardée sans la liste, et rien n'est réécrit. (Poste sans
  // âge de voix préféré : Clémence, jeune, reste candidate une fois la liste revenue.)
  const sophie = { ...base, prospect: { ...base.prospect, name: 'Sophie Garnier-Test', role: 'Responsable communication', publicProfile: 'Agence installée à Lyon' } };
  assert.equal(await voiceOf({ pool: ACCOUNT }, sophie), clemence);
  assert.equal(await voiceOf(partial, sophie), clemence, 'gardée sans la liste du compte');
  assert.equal(await voiceOf({ pool: POOL }, sophie), clemence, 'toujours la même une fois la liste revenue');

  // Voix de la bibliothèque qui ne convient plus (la société a quitté Dakar pour Paris) : remplacée même sans la liste.
  const aminata = { ...base, prospect: { ...base.prospect, name: 'Aminata Sow-Test', publicProfile: 'Agence installée à Dakar' } };
  assert.equal(byId.get(await voiceOf({ pool: POOL }, aminata))!.place, 'africa');
  const moved = byId.get(await voiceOf(partial, { ...aminata, prospect: { ...aminata.prospect, publicProfile: 'Agence installée à Paris' } }))!;
  assert.equal(moved.place ?? null, null);
  assert.equal(moved.variant, 'france');
});

test('nom de la voix : celle du compte, sinon celle de la bibliothèque', async () => {
  const camille = LIBRARY_VOICES.find((v) => v.name.startsWith('Camille'))!;
  assert.equal(await voiceName(camille.id), 'Camille - Radiant and Persuasive');
  assert.equal(await voiceName('voixInconnue1'), null);
  closeLibrary();
  assert.deepEqual(libraryVoices(), [], 'une voix refusée par ElevenLabs coupe toute la bibliothèque');
  assert.equal(libraryVoiceName(camille.id), 'Camille - Radiant and Persuasive', 'le nom reste connu');
});
