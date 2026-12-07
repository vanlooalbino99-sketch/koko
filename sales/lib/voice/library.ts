import type { Voice } from './catalog.ts';
import type { Place } from './place.ts';

// Voix natives choisies dans la bibliothèque ElevenLabs (Voice Library) pour les prospects : France, Afrique
// francophone, Nigeria, Ghana, Kenya.
// ElevenLabs n'accepte pour un agent que les voix AJOUTÉES AU COMPTE (My Voices) : une voix de la bibliothèque qui n'y
// est pas est refusée (« voice_not_found », vu en production le 7 décembre 2026 sur toutes les voix essayées). La
// bibliothèque n'entre donc dans le choix des voix que sur demande (ELEVENLABS_LIBRARY_VOICES=on), et le premier refus
// la coupe jusqu'au prochain démarrage (closeLibrary). Une voix ajoutée au compte garde le même identifiant : elle est
// alors choisie comme les autres voix du compte, avec l'accent de son pays (étiquettes d'ElevenLabs).
// Cette liste sert aussi à donner un nom aux voix, et de liste de voix à ajouter au compte.
type Entry = { id: string; name: string; gender: 'female' | 'male'; age: 'young' | 'middle_aged' | null; accent: string; place?: Place };

// Français de France : voix au timbre naturel, faites pour la conversation plutôt que pour la publicité.
const FRENCH: Entry[] = [
  { id: 'hDH6b8TXNUAEmwSgWIz5', name: 'Camille - Radiant and Persuasive', gender: 'female', age: 'middle_aged', accent: 'fr-standard' },
  { id: 'qaBJ6hBx6hjpiLFDX16U', name: 'Aurélie - Lively and Natural', gender: 'female', age: 'middle_aged', accent: 'fr-standard' },
  { id: 'F8x6XjxKvssqR6OCDaUc', name: 'Céline - Breezy and Candid', gender: 'female', age: 'middle_aged', accent: 'fr-standard' },
  { id: 'vJIkU9VKgBTSARRTRRcn', name: 'Nathalie - Husky and Relaxed', gender: 'female', age: 'middle_aged', accent: 'fr-standard' },
  { id: 'b9MUGtGAP6nQ8OvTjnzf', name: 'Corinne - Grounded and Candid', gender: 'female', age: 'middle_aged', accent: 'fr-standard' },
  { id: 'wfDtV888aGZ8ogLCfmeT', name: 'Léa - Bubbly and Fresh', gender: 'female', age: 'young', accent: 'fr-standard' },
  { id: 'r77acJhQ7tAysM3mQTBA', name: 'Paula M - Warm & Conversational', gender: 'female', age: 'young', accent: 'fr-parisian' },
  { id: 'Om0Rk6FnvoV02akbMPq4', name: 'Benoît - Gravelly and Assured', gender: 'male', age: 'middle_aged', accent: 'fr-standard' },
  { id: 'gO1r4MmLnceuxMZ8USun', name: 'Olivier - Smooth and Commanding', gender: 'male', age: 'middle_aged', accent: 'fr-standard' },
  { id: 'W5YbvenIj5qEjoTRhcts', name: 'Thibault - Easygoing and Bright', gender: 'male', age: 'middle_aged', accent: 'fr-standard' },
  { id: '5iqSFfrXyOVzS8uFpMB7', name: 'Julien - Punchy and Lively', gender: 'male', age: 'middle_aged', accent: 'fr-standard' },
  { id: 'QuQObG8pZ7vgmU2F2RSB', name: 'Philippe - Calm and Refined', gender: 'male', age: 'middle_aged', accent: 'fr-standard' },
  { id: 'IcwCKufwWtWEBFbnNWbF', name: 'Romain - Authentic, French, Expressive', gender: 'male', age: 'young', accent: 'fr-standard' },
  // Français d'Afrique de l'Ouest et centrale (Dakar, Abidjan, Douala…).
  { id: 'Vza9yt3uSx3RXnRx6YfI', name: 'Fatou - Radiant and Gentle', gender: 'female', age: null, accent: 'fr-african', place: 'africa' },
  { id: '2mKBTbY0l488i1XZBHuM', name: 'Sandra Madie - Calm Warm Narrator', gender: 'female', age: 'young', accent: 'fr-african', place: 'africa' },
  { id: 'lBiAdXAiTt41tPooboYR', name: 'Thibaut', gender: 'male', age: 'middle_aged', accent: 'fr-african', place: 'africa' },
  { id: 'A7zEkeWGohmgSvEAQHDG', name: 'Ash - Warm French Narrator', gender: 'male', age: 'middle_aged', accent: 'fr-african', place: 'africa' },
  { id: 'j0x5aBWfr9KRRExq1lTf', name: 'Jean Maurice', gender: 'male', age: null, accent: 'fr-african', place: 'africa' },
];

// Anglais d'Afrique : les voix toutes faites du compte (américaines, britanniques) servent pour les autres anglophones.
const ENGLISH: Entry[] = [
  { id: 'reGkImJki7uJOve2F4A0', name: 'Ifeoma Odumodu - Clear Calm Conversational', gender: 'female', age: null, accent: 'en-nigerian', place: 'ng' },
  { id: 'd1KWwYqv9dirTwU7JEaC', name: 'Chinasa - Engaging Nigerian Educator', gender: 'female', age: 'middle_aged', accent: 'en-nigerian', place: 'ng' },
  { id: 'ideEOMYLgcyF9rr94ycz', name: 'Obinna - Clear, Conversational Nigerian', gender: 'male', age: 'middle_aged', accent: 'en-nigerian', place: 'ng' },
  { id: 'NwBN5lRnglDs8TBVmser', name: 'Uyi - Articulate, Smooth and Clear', gender: 'male', age: 'middle_aged', accent: 'en-nigerian', place: 'ng' },
  { id: 'dInDfi2rwzYkrgMV18kn', name: 'Richard - Calm Ghanaian Professional', gender: 'male', age: 'middle_aged', accent: 'en-ghanaian', place: 'gh' },
  { id: 'NWCYzEZIRjKG9C8z4tSK', name: 'Leonard', gender: 'male', age: 'middle_aged', accent: 'en-ghanaian', place: 'gh' },
  { id: 'sR34GJdHBDjDlecWZUFt', name: 'Nhyira', gender: 'female', age: 'young', accent: 'en-ghanaian', place: 'gh' },
  { id: 'f9aL8jTNAvSfAy338u1R', name: 'Derrick M', gender: 'male', age: 'middle_aged', accent: 'en-kenyan', place: 'ke' },
  { id: 'uLfPT2jUO3X81OwnftBP', name: 'Keith - Warm East African Narrator', gender: 'male', age: null, accent: 'en-kenyan', place: 'ke' },
  { id: 'hrMENUPSbAbVQk6jkV5k', name: 'Maryanne - Soulful, calm and empowering', gender: 'female', age: 'middle_aged', accent: 'en-kenyan', place: 'ke' },
];

const toVoice = (e: Entry, french: boolean): Voice => ({
  id: e.id,
  name: e.name,
  previewUrl: null,
  hint: [e.gender, e.accent, e.age].filter(Boolean).join(', '),
  gender: e.gender,
  accent: e.accent,
  age: e.age,
  category: 'library',
  // Voix de langue française (de France ou d'Afrique) : jamais québécoise, et jamais proposée à un anglophone.
  variant: french ? 'france' : null,
  place: e.place ?? null,
  library: true,
});

export const LIBRARY_VOICES: readonly Voice[] = [...FRENCH.map((e) => toVoice(e, true)), ...ENGLISH.map((e) => toVoice(e, false))];

const closed = globalThis as typeof globalThis & { __bsLibraryClosed?: boolean };

export const isLibraryVoice = (id: string | null | undefined) => Boolean(id && LIBRARY_VOICES.some((v) => v.id === id));

// ElevenLabs a refusé une voix de la bibliothèque : les autres le seront aussi, plus aucune n'est proposée.
export function closeLibrary() {
  closed.__bsLibraryClosed = true;
}

export const libraryClosed = () => Boolean(closed.__bsLibraryClosed);

const ON = /^(1|on|true|oui|yes)$/i;

// Voix de la bibliothèque proposées aux prospects (seulement avec ELEVENLABS_LIBRARY_VOICES=on, tant qu'ElevenLabs
// ne les refuse pas), hors voix déjà présentes dans le compte.
export function libraryVoices(account: readonly Voice[] = []): Voice[] {
  if (!ON.test(process.env.ELEVENLABS_LIBRARY_VOICES?.trim() ?? '') || closed.__bsLibraryClosed) return [];
  const own = new Set(account.map((v) => v.id));
  return LIBRARY_VOICES.filter((v) => !own.has(v.id));
}

export function libraryVoiceName(id: string): string | null {
  return LIBRARY_VOICES.find((v) => v.id === id)?.name ?? null;
}
