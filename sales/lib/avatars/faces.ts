// Visages réalistes des prospects : 540 portraits photo de 160 × 160 px (public/faces/v1/<id>.webp),
// découpés dans la mosaïque de scripts/faces/source.webp agrandie quatre fois avec retouche des visages, sans les
// cases à anneaux ou étiquettes incrustés. Chaque visage porte son genre, sa tranche d'âge et son teint (filtres de
// l'éditeur et visage plausible pour le poste) ; scripts/faces/faces.json garde la case d'origine de chacun.
// Les numéros suivent un ordre où deux visages proches du même genre ne se ressemblent pas : les premiers
// attribués sont aussi les plus différents les uns des autres (voir assign.ts).

export const FACE_GENDERS = ['female', 'male'] as const;
export type FaceGender = (typeof FACE_GENDERS)[number];
export const FACE_AGES = ['young', 'adult', 'senior'] as const;
export type FaceAge = (typeof FACE_AGES)[number];
export const FACE_SKINS = ['light', 'medium', 'deep'] as const;
export type FaceSkin = (typeof FACE_SKINS)[number];

export type Face = { id: number; gender: FaceGender; age: FaceAge; skin: FaceSkin };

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

const FACES: readonly Face[] = DATA.split(' ').map((code, i) => ({
  id: i + 1,
  gender: GENDER[code[0] as keyof typeof GENDER],
  age: AGE[code[1] as keyof typeof AGE],
  skin: SKIN[code[2] as keyof typeof SKIN],
}));

export const FACE_COUNT = FACES.length;

// Version des fichiers dans l'adresse : de nouvelles photos iront dans un autre dossier, sans servir les anciennes
// gardées en cache par les navigateurs.
export const FACE_VERSION = 'v1';

export function faceUrl(id: number): string {
  return `/faces/${FACE_VERSION}/${id}.webp`;
}

export function allFaces(): readonly Face[] {
  return FACES;
}

export function isFaceId(id: unknown): id is number {
  return typeof id === 'number' && Number.isInteger(id) && id >= 1 && id <= FACE_COUNT;
}

export function getFace(id: number): Face {
  return FACES[(isFaceId(id) ? id : 1) - 1]!;
}

export type FaceFilter = { gender?: FaceGender; age?: FaceAge; skin?: FaceSkin };

export function findFaces(filter: FaceFilter = {}): Face[] {
  return FACES.filter(
    (f) => (!filter.gender || f.gender === filter.gender) && (!filter.age || f.age === filter.age) && (!filter.skin || f.skin === filter.skin),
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
