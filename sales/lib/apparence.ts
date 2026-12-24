// Apparence du SaaS au choix (Réglages, demande d'albino du 2026-12-24) : le visuel actuel (verre, dégradés violets),
// ou la version bleue à plat de ses images de référence (/mnt/project-files/saas-ancienne-version/references/). Seul
// le rendu change : mêmes sections, mêmes textes, mêmes fonctions. Choix gardé sur l'appareil (cookie), comme la
// version du CRM ; il vaut aussi pour l'accueil sur cet appareil.
export const APPARENCES = ['actuelle', 'bleue'] as const;
export type Apparence = (typeof APPARENCES)[number];
export const APPARENCE_COOKIE = 'bs_apparence';

export function lireApparence(valeur: string | undefined): Apparence {
  return valeur === 'bleue' ? 'bleue' : 'actuelle';
}

// Version bleue : du violet au rose (teintes 222° à 342°), la couleur passe au bleu puis au cyan (218° à 192°) à
// luminosité et saturation égales ; un rose ou un pêche très clair devient un cyan clair. Le vert, le rouge, l'orange,
// les gris et l'encre ne bougent pas. Fonction autonome (pas de variable extérieure) : components/apparence/teinte.ts
// la recopie telle quelle dans le script de tête.
export function teinte(r: number, g: number, b: number): [number, number, number] | null {
  const R = r / 255;
  const G = g / 255;
  const B = b / 255;
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  const d = max - min;
  if (d < 0.1) return null;
  let s = d / (1 - Math.abs(2 * l - 1));
  let h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  let n: number;
  if (h >= 222 && h <= 342) n = 218 - ((h - 222) * 26) / 120;
  else if ((h > 342 || h < 45) && l > 0.7 && s > 0.6) n = 195;
  else return null;
  s = Math.min(1, s);
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((n / 60) % 2) - 1));
  const m = l - c / 2;
  return [Math.round(m * 255), Math.round((x + m) * 255), Math.round((c + m) * 255)];
}

// Pour les canevas (onde du tableau de bord, anneau de l'appel), dessinés dans le navigateur seulement.
export function teinteCanevas(rgb: readonly number[]): [number, number, number] {
  if (typeof document === 'undefined' || document.documentElement.dataset.apparence !== 'bleue') return [rgb[0], rgb[1], rgb[2]];
  return teinte(rgb[0], rgb[1], rgb[2]) ?? [rgb[0], rgb[1], rgb[2]];
}
