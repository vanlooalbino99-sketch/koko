import { z } from 'zod';
import {
  CALL_DIRECTIONS,
  CHANNELS,
  DECISION_POWERS,
  DIFFICULTIES,
  FAMILIES,
  LOCALES,
  MANNERS,
  MAX_TRAITS,
  PERSONALITIES,
  SKILLS,
  TRAITS,
} from '../domain.ts';
import { isFaceId } from '../avatars/faces.ts';
import { LEGACY_AVATAR_COUNT } from '../avatars/legacy.ts';

const line = (max: number) => z.string().trim().min(1).max(max);
const list = (max: number, min = 0) => z.array(line(300)).min(min).max(max);

// Contenu figé d'une version de scénario : c'est ce que le prospect IA recevra à l'étape 2.
export const ScenarioContentSchema = z.object({
  objective: line(600),
  context: z.string().trim().max(1500),
  offer: z.object({
    name: line(120),
    description: z.string().trim().max(800),
    price: z.string().trim().max(120),
  }),
  prospect: z.object({
    name: line(80),
    role: line(120),
    company: line(120),
    companySize: z.string().trim().max(80),
    personality: z.enum(PERSONALITIES),
    decisionPower: z.enum(DECISION_POWERS),
    // Langage (du poli à l'insultant) et comportements humains : facultatifs, les anciennes versions n'en ont pas.
    manners: z.enum(MANNERS).optional(),
    traits: z.array(z.enum(TRAITS)).max(MAX_TRAITS, 'traits_too_many').optional(),
    // Ce que le vendeur sait avant l'appel (visible par l'apprenant).
    publicProfile: z.string().trim().max(800),
    // Visage photo choisi parmi ceux du catalogue (photos HD des personas ou mosaïque) ; sans lui, le visage propre
    // au prospect, attribué d'après son prénom, son poste et sa personnalité.
    faceId: z.number().int().refine(isFaceId).optional(),
    // Ancien visage dessiné (avant les photos) : lu dans les anciennes versions pour garder le genre choisi.
    avatarId: z.number().int().min(1).max(LEGACY_AVATAR_COUNT).optional(),
  }),
  // Voix ElevenLabs du prospect ; sans elle, la voix par défaut de la langue du scénario.
  voiceId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{8,64}$/)
    .optional(),
  need: line(800),
  budget: line(300),
  // Appel entrant : pourquoi le client appelle, avec ses mots à lui. L'apprenant (le conseiller) le découvre au
  // téléphone, comme dans la vraie vie : jamais affiché avant l'appel.
  callReason: z.string().trim().min(1).max(600).optional(),
  objections: list(10, 1),
  constraints: list(10),
  // Révélé seulement si le vendeur pose les bonnes questions : jamais affiché à l'apprenant.
  hiddenFacts: list(10),
  successCriteria: list(10, 1),
  endConditions: list(10),
  // Pondération de chaque compétence dans le score global (0 = non évaluée).
  skillWeights: z
    .partialRecord(z.enum(SKILLS), z.number().int().min(0).max(5))
    .refine((weights) => Object.values(weights).some((w) => (w ?? 0) > 0), 'skill_weights_empty'),
});
export type ScenarioContent = z.infer<typeof ScenarioContentSchema>;

export const ScenarioMetaSchema = z.object({
  title: line(120),
  summary: line(400),
  industry: line(80),
  family: z.enum(FAMILIES),
  difficulty: z.enum(DIFFICULTIES),
  language: z.enum(LOCALES),
  channel: z.enum(CHANNELS),
  // Absent = appel sortant (tous les scénarios écrits avant le 8 décembre 2026).
  direction: z.enum(CALL_DIRECTIONS).optional(),
  estimatedMinutes: z.number().int().min(2).max(30),
});
export type ScenarioMeta = z.infer<typeof ScenarioMetaSchema>;

export const ScenarioInputSchema = z.object({ meta: ScenarioMetaSchema, content: ScenarioContentSchema });
export type ScenarioInput = z.infer<typeof ScenarioInputSchema>;

// Le formulaire envoie les listes sous forme de texte, une entrée par ligne.
export function splitLines(value: FormDataEntryValue | null): string[] {
  if (typeof value !== 'string') return [];
  return value
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

// Version vue par l'apprenant : les informations cachées et les conditions de fin restent côté serveur.
// Les comportements du prospect (bavard, bluffe…) font partie de la surprise : l'apprenant ne les voit pas. Son
// langage reste visible, pour que personne ne soit insulté sans avoir été prévenu.
// La raison d'un appel entrant non plus : le conseiller la découvre quand le client parle.
export function publicContent(content: ScenarioContent): Omit<ScenarioContent, 'hiddenFacts' | 'endConditions'> {
  const rest: Partial<ScenarioContent> = { ...content };
  delete rest.hiddenFacts;
  delete rest.endConditions;
  delete rest.callReason;
  const prospect = { ...content.prospect };
  delete prospect.traits;
  rest.prospect = prospect;
  return rest as Omit<ScenarioContent, 'hiddenFacts' | 'endConditions'>;
}
