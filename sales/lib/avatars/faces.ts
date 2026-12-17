// Visages réalistes des prospects : 540 portraits photo de 160 × 160 px (public/faces/v1/<id>.webp),
// découpés dans la mosaïque de scripts/faces/source.webp agrandie quatre fois avec retouche des visages, sans les
// cases à anneaux ou étiquettes incrustés. Chaque visage porte son genre, sa tranche d'âge et son teint (filtres de
// l'éditeur et visage plausible pour le poste) ; scripts/faces/faces.json garde la case d'origine de chacun.
// Les numéros suivent un ordre où deux visages proches du même genre ne se ressemblent pas : les premiers
// attribués sont aussi les plus différents les uns des autres (voir assign.ts).
//
// Depuis le 2026-12-15, 64 photos HD des personas passent avant eux (numéros 1001 à 1064, plus bas).
import { PERSONAS, type Persona } from './personas.ts';

export const FACE_GENDERS = ['female', 'male'] as const;
export type FaceGender = (typeof FACE_GENDERS)[number];
export const FACE_AGES = ['young', 'adult', 'senior'] as const;
export type FaceAge = (typeof FACE_AGES)[number];
export const FACE_SKINS = ['light', 'medium', 'deep'] as const;
export type FaceSkin = (typeof FACE_SKINS)[number];

// persona : photo HD d'un persona (voir personas.ts) ; null pour les 540 visages de la mosaïque.
export type Face = { id: number; gender: FaceGender; age: FaceAge; skin: FaceSkin; persona: Persona | null };

// Un visage par code de trois lettres, dans l'ordre des numéros : genre (f, m), âge (y jeune, a adulte, s senior),
// teint (l clair, m mat, d foncé).
const DATA = [
  'mam fal myl mal mal mal fal mad mal mal mal fal fal mal mam fyl fal fyl fam mal',
  'fal mym mal msl fal mal msl fyl fal mam fyl mad fal msl fal fal fal mal myl mal',
  'fal mal fad mam msl msl mam fam mal mal myl mad fal mal fad fal fal mal myl mal',
  'fal mal fad mal mal myl mal myl myl mal myl mal mal mad fal fam fyl mal fsl mal',
  'mal mal mal msl mad msl mal mal msl mal mad msl mal mad mal mad msl mal mal mym',
  'mal fal mal mal mal mal mal mal fyl fyl msl mam mal fal msl mal myl mad mam mal',
  'mal mal mal mal fym fyl mal fsl mam mal mal msl myl mal msl mal mal mal fal fam',
  'msl fsl mal mal fal fal fal fal fal fal fal fyl fad fsl fyl fyl fal fal fal fal',
  'fal fal fyl myl mal mad mal msl mal mal myl mal mal fad fal mal mal myl myl mal',
  'mal mal mal mal mam msd mal mal mal mam mal mal mal fyl mal mal mal mal fal fal',
  'fal fyl fad fal fyl fyl fal fam mal mal mal mam mal mam mad mal mal fyl mal mal',
  'mal myl fal mal mal mal myl fyl fyl fal fal fal fal fal mam msl mal fad fyl fal',
  'mal mam mad mal mal mal mal mal mal mam fal fyl fyl mal mal mal mam mal mal mal',
  'fyl msl mal mal mal mal mal mal mal mal mal fal mam mal mal mal mal fal mal mal',
  'fal fyl fyl fal fal fad fal fyl fal mam mal mal mal fal fyl fal fal fyl fyl fyl',
  'fad fad mal mal fal mal mal mal mal mal mal mal mal mal mal mal fal fyl fal mal',
  'mal mal mal mal fal mal mal mal mal mal mal fal fal fal fal fyl mal mal mal mal',
  'mal mal mal fal mal mal myl mal mal mal myl mal myl mal mam mal myl mal fyl mal',
  'mal mal mal mal mal fal myl mal mal mal mal mal mal mal mal mam mal mal mal mal',
  'mal fal fad fad fyl fal mal fal fyl fal fal mal fam fal fad fyl mal mal mal mal',
  'mal mal mal fal fal mal fyl fal fal mal mal fal mal mal mal mal mal myl mal mam',
  'mal mal mal mal myl mal mal myl mal mal mal mal mal mal mal mal mal mal mal mal',
  'mal mal mal mal mal mal mal mal fal mal fal fyl mal fad mal fal fal fal fal fal',
  'fal mal mal mal mal mal mam fal mal fal fal mam mal mal mal mal mal mal mal mal',
  'mal mal mal mal mal mal fal mal mal mal mal mal mal fal mal mal mal mal mal mal',
  'mal mal mal fal mal mal mal mal mal mal mal mal mal mal fyl mal mal fal mal fal',
  'mal mal mal mal mal myl mal mal mal mal mal mal mal mal mal mal fal mal mal mal',
].join(' ');

const GENDER = { f: 'female', m: 'male' } as const;
const AGE = { y: 'young', a: 'adult', s: 'senior' } as const;
const SKIN = { l: 'light', m: 'medium', d: 'deep' } as const;

const decode = (code: string) => ({
  gender: GENDER[code[0] as keyof typeof GENDER],
  age: AGE[code[1] as keyof typeof AGE],
  skin: SKIN[code[2] as keyof typeof SKIN],
});

const MOSAIC: readonly Face[] = DATA.split(' ').map((code, i) => ({ id: i + 1, ...decode(code), persona: null }));

// Photos HD des personas : 16 par persona, découpées dans 4 planches 4K générées le 2026-12-15 sur le modèle des
// photos d'exemple d'albino (scripts/faces/crop-hd.py, cases et cadrages dans scripts/faces/hd1.json). Même code
// de trois lettres que plus haut, dans l'ordre des cases. Les premières de chaque persona sont celles des exemples :
// 1001 The Friendly Buyer, 1017 The Skeptic, 1033 The Busy CEO, 1049 The Negotiator.
export const HD_FIRST_ID = 1001;
const HD_DATA: Record<Persona, string> = {
  friendly: 'mal fyd mam fsl myd fam msl fal mad fyl mam fad mal msd mym fsm',
  skeptic: 'mal fad mam fsl mad fyl msl myd fam mal fad msm fyl mym msd fal',
  busy: 'msl fad mam fal msd fym mal mal fsm myl fad mam fyl mad myd fsl',
  negotiator: 'fal mad fam msl mam fad myl fal msm fyd mad fsl mam msd mym fal',
};
const PER_PERSONA = 16;
const HD: readonly Face[] = PERSONAS.flatMap((persona, p) =>
  HD_DATA[persona].split(' ').map((code, i) => ({ id: HD_FIRST_ID + p * PER_PERSONA + i, ...decode(code), persona })),
);

// Photos HD d'abord : ce sont elles que l'éditeur montre en premier.
const FACES: readonly Face[] = [...HD, ...MOSAIC];
const BY_ID = new Map(FACES.map((f) => [f.id, f]));

export const FACE_COUNT = FACES.length;

// Version des fichiers dans l'adresse : de nouvelles photos iront dans un autre dossier, sans servir les anciennes
// gardées en cache par les navigateurs. Photos HD : 480 px dans hd1, 160 px dans hd1-160 pour les petites tailles.
export const FACE_VERSION = 'v1';
export const HD_VERSION = 'hd1';

export function faceUrl(id: number): string {
  return BY_ID.get(id)?.persona ? `/faces/${HD_VERSION}/${id}.webp` : `/faces/${FACE_VERSION}/${id}.webp`;
}

// Tailles disponibles pour srcset (photos HD seulement) : le navigateur prend la plus petite qui reste nette.
export function faceSrcSet(id: number): string | undefined {
  return BY_ID.get(id)?.persona ? `/faces/${HD_VERSION}-160/${id}.webp 160w, /faces/${HD_VERSION}/${id}.webp 480w` : undefined;
}

export function allFaces(): readonly Face[] {
  return FACES;
}

export function isFaceId(id: unknown): id is number {
  return typeof id === 'number' && BY_ID.has(id);
}

export function getFace(id: number): Face {
  return BY_ID.get(id) ?? MOSAIC[0]!;
}

// persona : photos HD de ce persona ; 'mosaic' : les 540 visages de la mosaïque.
export type FaceFilter = { gender?: FaceGender; age?: FaceAge; skin?: FaceSkin; persona?: Persona | 'mosaic' };

export function findFaces(filter: FaceFilter = {}): Face[] {
  return FACES.filter(
    (f) =>
      (!filter.gender || f.gender === filter.gender) &&
      (!filter.age || f.age === filter.age) &&
      (!filter.skin || f.skin === filter.skin) &&
      (!filter.persona || f.persona === (filter.persona === 'mosaic' ? null : filter.persona)),
  );
}

// Empreinte stable d'un texte (FNV-1a) : le même prospect tombe toujours sur le même départage.
export function hashKey(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
