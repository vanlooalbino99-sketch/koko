import type { Locale } from '../domain.ts';
import { guessGender } from '../voice/gender.ts';
import { prospectPlace } from '../voice/place.ts';
import { prospectKey } from '../voice/prospect-key.ts';
import { findFaces, hashKey, isFaceId, type Face, type FaceAge, type FaceGender, type FaceSkin } from './faces.ts';
import { legacyAvatarGender } from './legacy.ts';
import { agesForRole, DEFAULT_GENDER } from './situation.ts';

export type FaceProspect = {
  name: string;
  role: string;
  company?: string;
  // Ce que le vendeur sait de lui : avec sa société, dit où il vit et travaille (voir prospectPlace).
  publicProfile?: string;
  // Visage choisi dans le scénario ; sans lui, le visage propre au prospect (voir assign.ts).
  faceId?: number;
  // Ancien visage dessiné choisi avant les photos : n'en reste que le genre.
  avatarId?: number;
};

// Ce qu'il faut pour donner un visage à un prospect : sa clé (la même que sa voix et sa mémoire des appels), le
// visage choisi dans le scénario s'il y en a un, son genre, les âges plausibles pour son poste, le teint de là où
// il vit quand on le sait, et qui le voit (organisation du scénario ; null : catalogue public, vu de tous).
export type FaceRequest = {
  key: string;
  chosen: number | null;
  gender: FaceGender;
  ages: readonly FaceAge[] | null;
  skins: readonly FaceSkin[] | null;
  scope: string | null;
};

type FaceNeeds = Pick<FaceRequest, 'gender' | 'ages' | 'skins'>;

// context : contexte de l'appel, lu seulement si la société et le profil ne disent pas où vit le prospect.
// scope : organisation du scénario (null pour le catalogue public).
export function faceRequest(language: Locale, prospect: FaceProspect, context = '', scope: string | null = null): FaceRequest {
  return {
    key: prospectKey(language, prospect),
    chosen: isFaceId(prospect.faceId) ? prospect.faceId : null,
    gender: legacyAvatarGender(prospect.avatarId) ?? guessGender(prospect.name) ?? DEFAULT_GENDER,
    ages: agesForRole(prospect.role),
    // Un prospect de Douala, Dakar ou Lagos (le même lieu que celui de l'accent de sa voix) a la peau foncée ;
    // ailleurs, tous les teints.
    skins: prospectPlace({ context, prospect }) ? ['deep'] : null,
    scope,
  };
}

// Réserves de visages possibles, de la plus juste à la plus large, toujours du genre de sa voix : d'abord l'âge
// plausible pour son poste, puis tous les âges. Un prospect qui vit en Afrique garde toujours la peau foncée. Les
// autres prennent d'abord les teints clairs et moyens : les visages à peau foncée, plus rares, restent aux prospects
// qui en ont besoin tant qu'il en reste d'autres.
export function faceTiers(request: FaceNeeds): Face[][] {
  const byGender = findFaces({ gender: request.gender });
  const age = (f: Face) => !request.ages || request.ages.includes(f.age);
  const skin = request.skins ? (f: Face) => request.skins!.includes(f.skin) : (f: Face) => f.skin !== 'deep';
  const tiers = [byGender.filter((f) => age(f) && skin(f)), byGender.filter(skin)];
  if (!request.skins) tiers.push(byGender.filter(age), byGender);
  const found = tiers.filter((t) => t.length > 0);
  return found.length > 0 ? found : [byGender];
}

// Visages les plus justes pour ce prospect, dans l'ordre des numéros (deux numéros voisins du même genre ne se
// ressemblent pas, voir faces.ts).
export function facePool(request: FaceNeeds): Face[] {
  return faceTiers(request)[0]!;
}

// Visage sans passer par la base (base injoignable) : celui du scénario, sinon un visage possible tiré de la clé,
// toujours le même pour le même prospect.
export function fallbackFaceId(request: FaceRequest): number {
  if (request.chosen) return request.chosen;
  const pool = facePool(request);
  return pool[hashKey(request.key) % pool.length]!.id;
}
