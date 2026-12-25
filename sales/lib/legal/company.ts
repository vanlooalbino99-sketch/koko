// Identité de la société éditrice, reprise dans les pages légales (Legal Notice, Terms, Privacy, Cookies).
// Source : Articles of Organization et Certificate of Organization de la LLC (Nouveau-Mexique, 2 décembre 2026).
// Un champ à null s'affiche sur le site comme un champ à compléter, surligné, au lieu d'une valeur inventée ;
// s'il est facultatif (OPTIONAL_FIELDS), le paragraphe qui le cite est masqué.

export type CompanyField = 'legalName' | 'tradeName' | 'state' | 'entityId' | 'address' | 'email' | 'publisher' | 'euRepresentative';

export const COMPANY: Record<CompanyField, string | null> = {
  // Nom exact de la société tel qu'il figure sur les statuts.
  legalName: 'BLACKSTART AI LLC',
  // Nom commercial affiché sur le site.
  tradeName: 'Blackstart AI',
  // État américain de constitution de la LLC.
  state: 'New Mexico',
  // Entity ID attribué par le Secretary of State (le « File # » des statuts est seulement le numéro du dépôt).
  entityId: '0008147625',
  // Adresse postale du siège (principal place of business), sur une ligne.
  address: '8206 Louisiana Blvd NE, Ste A #11575, Albuquerque, NM 87113, United States',
  // Adresse e-mail de contact pour les questions juridiques et les demandes sur les données personnelles.
  email: 'vanlooalbino99@gmail.com',
  // Personne responsable de la publication (nom et fonction).
  publisher: 'Albino Baby Vanloo, Member',
  // Représentant dans l'Union européenne (article 27 du RGPD), si la société en désigne un.
  euRepresentative: null,
};

// Champs facultatifs : à null, le paragraphe qui les cite est masqué au lieu d'être signalé à compléter.
export const OPTIONAL_FIELDS: ReadonlySet<string> = new Set<CompanyField>(['euRepresentative']);

// Libellés anglais des champs à compléter, affichés à la place d'une valeur manquante.
export const FIELD_LABELS: Record<CompanyField, string> = {
  legalName: 'company legal name',
  tradeName: 'trade name',
  state: 'State of formation',
  entityId: 'Secretary of State entity ID',
  address: 'registered business address',
  email: 'contact email',
  publisher: 'name and title of the person responsible for publication',
  euRepresentative: 'EU representative name and address',
};

// Mention affichée dans le texte anglais à la place d'une valeur manquante.
export const TODO_LABEL = 'To complete';

export const LEGAL_UPDATED = '2026-12-22';

export function missingFields(): CompanyField[] {
  return (Object.keys(COMPANY) as CompanyField[]).filter((key) => !COMPANY[key]);
}
