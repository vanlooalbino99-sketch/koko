// Catalogue de 2000 visages de prospects, tous différents, calculés à partir de leur numéro (1 à 2000) : rien n'est
// stocké, le même numéro donne toujours le même visage, sur le serveur comme dans le navigateur. Une moitié de
// femmes, une moitié d'hommes, trois âges, huit teintes de peau ; coiffure, barbe, lunettes et regard varient.

export const AVATAR_COUNT = 2000;

export const AVATAR_GENDERS = ['female', 'male'] as const;
export type AvatarGender = (typeof AVATAR_GENDERS)[number];
export const AVATAR_AGES = ['young', 'adult', 'senior'] as const;
export type AvatarAge = (typeof AVATAR_AGES)[number];

export const FEMALE_HAIR = ['long', 'wavy', 'bob', 'bun', 'ponytail', 'pixie', 'curly', 'afro', 'braids', 'shoulder'] as const;
export const MALE_HAIR = ['crop', 'side_part', 'buzz', 'curly_top', 'quiff', 'bald', 'receding', 'afro_short', 'man_bun', 'wavy_medium'] as const;
export type HairStyle = (typeof FEMALE_HAIR)[number] | (typeof MALE_HAIR)[number];
export const BEARDS = ['none', 'stubble', 'short', 'full', 'mustache', 'goatee'] as const;
export type Beard = (typeof BEARDS)[number];

export type Avatar = {
  id: number;
  gender: AvatarGender;
  age: AvatarAge;
  // Teinte de peau, de la plus claire (0) à la plus foncée (7).
  skin: number;
  // Forme du visage : 0 ovale, 1 rond, 2 long, 3 carré.
  face: number;
  hair: HairStyle;
  hairColor: number;
  eyes: number;
  // Sourcils : 0 fins, 1 moyens, 2 épais.
  brows: number;
  beard: Beard;
  // 0 sans, 1 rondes, 2 rectangulaires, 3 fines en métal.
  glasses: number;
  // 0 sans, 1 puces, 2 créoles.
  earrings: number;
  // Fond du portrait (8 teintes douces).
  background: number;
  // Variante de couleur de la tenue.
  tint: number;
};

// Couleurs de cheveux : 0 noir, 1 brun foncé, 2 châtain, 3 auburn, 4 blond foncé, 5 blond, 6 gris, 7 blanc.
const HAIR_BY_SKIN: number[][] = [
  [1, 2, 2, 3, 4, 4, 5, 5, 0],
  [0, 1, 2, 2, 3, 4, 4, 5],
  [0, 1, 1, 2, 2, 3, 4],
  [0, 0, 1, 1, 2, 2, 3],
  [0, 0, 0, 1, 1, 2],
  [0, 0, 0, 1, 1],
  [0, 0, 0, 0, 1],
  [0, 0, 0, 0, 1],
];

// Générateur pseudo-aléatoire déterministe (mulberry32).
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function weighted<T>(r: () => number, items: readonly (readonly [T, number])[]): T {
  const total = items.reduce((n, [, w]) => n + w, 0);
  let x = r() * total;
  for (const [item, w] of items) {
    x -= w;
    if (x < 0) return item;
  }
  return items[items.length - 1][0];
}

function draw(id: number, salt: number): Avatar {
  const r = rng(id * 2654435761 + salt * 97 + 12345);
  const gender: AvatarGender = id % 2 === 0 ? 'female' : 'male';
  const age = weighted(r, [
    ['young', 32],
    ['adult', 43],
    ['senior', 25],
  ] as const);
  const skin = Math.floor(r() * 8);
  const face = Math.floor(r() * 4);
  const dark = skin >= 5;

  let hair: HairStyle;
  if (gender === 'female') {
    hair = weighted(r, [
      ['long', 14],
      ['wavy', 12],
      ['bob', 12],
      ['bun', age === 'senior' ? 14 : 9],
      ['ponytail', age === 'senior' ? 3 : 9],
      ['pixie', age === 'senior' ? 14 : 6],
      ['curly', dark ? 12 : 6],
      ['afro', dark ? 14 : 1],
      ['braids', dark ? 12 : 1],
      ['shoulder', 12],
    ] as const);
  } else {
    hair = weighted(r, [
      ['crop', 14],
      ['side_part', age === 'young' ? 8 : 13],
      ['buzz', 10],
      ['curly_top', dark ? 10 : 5],
      ['quiff', age === 'young' ? 12 : 4],
      ['bald', age === 'senior' ? 16 : age === 'adult' ? 6 : 1],
      ['receding', age === 'senior' ? 16 : age === 'adult' ? 8 : 1],
      ['afro_short', dark ? 14 : 1],
      ['man_bun', age === 'young' ? 6 : 1],
      ['wavy_medium', age === 'senior' ? 3 : 7],
    ] as const);
  }

  const palette = HAIR_BY_SKIN[skin];
  let hairColor = palette[Math.floor(r() * palette.length)];
  if (age === 'senior') hairColor = r() < 0.75 ? (r() < 0.55 ? 6 : 7) : hairColor;
  else if (age === 'adult' && r() < 0.12) hairColor = 6;

  // Yeux : clairs surtout pour les peaux claires.
  const eyes = skin <= 2 ? Math.floor(r() * 6) : skin <= 4 ? Math.floor(r() * 3) : r() < 0.85 ? 1 : 0;

  const beard: Beard =
    gender === 'female'
      ? 'none'
      : weighted(r, [
          ['none', age === 'young' ? 46 : 36],
          ['stubble', 22],
          ['short', 16],
          ['full', age === 'young' ? 5 : 10],
          ['mustache', age === 'senior' ? 9 : 3],
          ['goatee', 6],
        ] as const);

  const glasses = weighted(r, [
    [0, age === 'senior' ? 50 : 72],
    [1, 9],
    [2, 11],
    [3, age === 'senior' ? 14 : 6],
  ] as const);
  const earrings = gender === 'female' ? weighted(r, [[0, 50], [1, 32], [2, 18]] as const) : 0;

  return {
    id,
    gender,
    age,
    skin,
    face,
    hair,
    hairColor,
    eyes,
    brows: Math.floor(r() * 3),
    beard,
    glasses,
    earrings,
    background: Math.floor(r() * 8),
    tint: Math.floor(r() * 4),
  };
}

// Deux visages identiques au trait près seraient le même prospect : on retire au sort le doublon.
const signature = (a: Avatar) => [a.gender, a.age, a.skin, a.face, a.hair, a.hairColor, a.eyes, a.brows, a.beard, a.glasses, a.earrings].join('.');

let catalog: Avatar[] | null = null;

export function allAvatars(): Avatar[] {
  if (catalog) return catalog;
  const seen = new Set<string>();
  const list: Avatar[] = [];
  for (let id = 1; id <= AVATAR_COUNT; id++) {
    let a = draw(id, 0);
    for (let salt = 1; seen.has(signature(a)); salt++) a = draw(id, salt);
    seen.add(signature(a));
    list.push(a);
  }
  catalog = list;
  return list;
}

export function isAvatarId(id: unknown): id is number {
  return typeof id === 'number' && Number.isInteger(id) && id >= 1 && id <= AVATAR_COUNT;
}

export function getAvatar(id: number): Avatar {
  return allAvatars()[(isAvatarId(id) ? id : 1) - 1];
}

export type AvatarFilter = { gender?: AvatarGender; age?: AvatarAge; skin?: 'light' | 'medium' | 'deep' };

const SKIN_GROUP = { light: [0, 1, 2], medium: [3, 4], deep: [5, 6, 7] } as const;

export function findAvatars(filter: AvatarFilter = {}): Avatar[] {
  return allAvatars().filter(
    (a) =>
      (!filter.gender || a.gender === filter.gender) &&
      (!filter.age || a.age === filter.age) &&
      (!filter.skin || (SKIN_GROUP[filter.skin] as readonly number[]).includes(a.skin)),
  );
}

// Empreinte stable d'un texte (FNV-1a), pour choisir le même visage au même prospect partout.
export function hashKey(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// Visage attribué automatiquement : du même genre que la voix et d'un âge plausible pour le poste quand on le devine.
export function autoAvatarId(key: string, gender: AvatarGender, ages: readonly AvatarAge[] | null = null): number {
  const pool = findAvatars({ gender }).filter((a) => !ages || ages.includes(a.age));
  return pool[hashKey(key) % pool.length].id;
}
