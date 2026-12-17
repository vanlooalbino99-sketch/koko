// Identité de la société éditrice, reprise dans les pages légales (Legal Notice, Terms, Privacy, Cookies).
// Un champ à null s'affiche sur le site comme un champ à compléter, surligné, au lieu d'une valeur inventée.
// Remplir ces valeurs avec les informations exactes de la LLC (statuts déposés auprès de l'État).

export type CompanyField = 'legalName' | 'tradeName' | 'state' | 'fileNumber' | 'address' | 'email' | 'publisher' | 'euRepresentative';

export const COMPANY: Record<CompanyField, string | null> = {
  // Nom exact de la société tel qu'il figure sur les statuts, par exemple « Blackstart AI, LLC ».
  legalName: null,
  // Nom commercial affiché sur le site.
  tradeName: 'Blackstart AI',
  // État américain de constitution de la LLC, par exemple « Wyoming ».
  state: null,
  // Numéro d'enregistrement auprès du Secretary of State.
  fileNumber: null,
  // Adresse postale du siège (principal office), sur une ligne.
  address: null,
  // Adresse e-mail de contact pour les questions juridiques et les demandes sur les données personnelles.
  email: null,
  // Personne responsable de la publication (nom et fonction, par exemple « Jane Doe, Managing Member »).
  publisher: null,
  // Représentant dans l'Union européenne (article 27 du RGPD), si la société en désigne un.
  euRepresentative: null,
};

// Libellés anglais des champs à compléter, affichés à la place d'une valeur manquante.
export const FIELD_LABELS: Record<CompanyField, string> = {
  legalName: 'company legal name',
  tradeName: 'trade name',
  state: 'State of formation',
  fileNumber: 'state file number',
  address: 'registered business address',
  email: 'contact email',
  publisher: 'name and title of the person responsible for publication',
  euRepresentative: 'EU representative name and address, or remove this paragraph',
};

// Mention affichée dans le texte anglais à la place d'une valeur manquante.
export const TODO_LABEL = 'To complete';

export const LEGAL_UPDATED = '2026-12-16';

export function missingFields(): CompanyField[] {
  return (Object.keys(COMPANY) as CompanyField[]).filter((key) => !COMPANY[key]);
}
