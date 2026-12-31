import type { Personality } from '../domain.ts';

// Les 4 personas des prospects, d'après les photos d'exemple d'albino (2026-12-15) : chacun a ses photos HD
// (voir faces.ts), dont l'expression dit comment le prospect se comporte au téléphone.
export const PERSONAS = ['friendly', 'skeptic', 'busy', 'negotiator'] as const;
export type Persona = (typeof PERSONAS)[number];

// Persona de chaque personnalité, visible sur la fiche du prospect : l'indécis reste aimable, le client fidèle à
// un concurrent doute, l'analytique et le sensible au prix gardent un visage fermé de négociateur.
const BY_PERSONALITY: Record<Personality, Persona> = {
  friendly: 'friendly',
  undecided: 'friendly',
  skeptical: 'skeptic',
  loyal_to_competitor: 'skeptic',
  busy: 'busy',
  price_sensitive: 'negotiator',
  analytical: 'negotiator',
};

export function personaOf(personality: unknown): Persona | null {
  return typeof personality === 'string' && Object.hasOwn(BY_PERSONALITY, personality) ? BY_PERSONALITY[personality as Personality] : null;
}

// Photos à prendre, dans l'ordre, quand celles du persona sont toutes déjà vues par l'équipe : un visage sérieux
// plutôt qu'un grand sourire, et personne au téléphone pour un prospect qui n'est pas pressé.
export const PERSONA_ORDER: Record<Persona, readonly Persona[]> = {
  friendly: ['friendly', 'negotiator'],
  skeptic: ['skeptic', 'negotiator'],
  negotiator: ['negotiator', 'skeptic'],
  busy: ['busy', 'negotiator', 'skeptic'],
};

// Prospect sans personnalité lisible (ancienne version abîmée) : les visages les plus neutres d'abord.
export const NEUTRAL_ORDER: readonly Persona[] = ['negotiator', 'friendly', 'skeptic'];
