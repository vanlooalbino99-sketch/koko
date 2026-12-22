// Niveaux atteints à chaque évaluation d'appel : Débutant, Intermédiaire, Expert, Pro.
// Ils se lisent sur le score global de l'appel (et sur chaque compétence). Les seuils rejoignent ceux du rapport :
// une compétence « point fort » est notée 70 ou plus (Expert), une compétence « à améliorer » sous 50 (Débutant).
export const LEVELS = ['beginner', 'intermediate', 'expert', 'pro'] as const;
export type Level = (typeof LEVELS)[number];

// Score minimal de chaque niveau, du plus bas au plus haut.
export const LEVEL_MIN: Record<Level, number> = { beginner: 0, intermediate: 50, expert: 70, pro: 85 };

export function levelOf(score: number): Level {
  const s = Number.isFinite(score) ? score : 0;
  for (let i = LEVELS.length - 1; i > 0; i--) if (s >= LEVEL_MIN[LEVELS[i]]) return LEVELS[i];
  return 'beginner';
}

export function levelMax(level: Level): number {
  const i = LEVELS.indexOf(level);
  return i === LEVELS.length - 1 ? 100 : LEVEL_MIN[LEVELS[i + 1]] - 1;
}

export type LevelProgress = {
  level: Level;
  // Rang du niveau, de 1 (Débutant) à 4 (Pro).
  rank: number;
  // Niveau suivant et points qui manquent pour l'atteindre (null au niveau Pro).
  next: Level | null;
  pointsToNext: number | null;
  // Avancement dans le niveau actuel, de 0 à 100 (100 au sommet du niveau Pro).
  progress: number;
};

export function levelProgress(score: number): LevelProgress {
  const s = Math.max(0, Math.min(100, Math.round(Number.isFinite(score) ? score : 0)));
  const level = levelOf(s);
  const i = LEVELS.indexOf(level);
  const next = i < LEVELS.length - 1 ? LEVELS[i + 1] : null;
  const min = LEVEL_MIN[level];
  const top = next ? LEVEL_MIN[next] : 100;
  return {
    level,
    rank: i + 1,
    next,
    pointsToNext: next ? LEVEL_MIN[next] - s : null,
    progress: next ? Math.round(((s - min) / (top - min)) * 100) : 100,
  };
}

// Couleurs de chaque niveau : fond pastel et texte foncé lisibles sur blanc, teinte pleine pour les graphiques.
// Teintes vérifiées pour les daltoniens (deutan, protan) dans l'ordre des niveaux ; le nom du niveau les accompagne toujours.
export const LEVEL_COLORS: Record<Level, string> = { beginner: '#f28a4e', intermediate: '#2f9bf0', expert: '#4a35ff', pro: '#d63fc6' };
export const LEVEL_TONE: Record<Level, string> = {
  beginner: 'border-[#f6d3bd] bg-[#fdf1e7] text-[#a8481a]',
  intermediate: 'border-[#c9e2fb] bg-[#ecf6ff] text-[#1560ad]',
  expert: 'border-[#d3cdfd] bg-[#efedff] text-[#3d2bd6]',
  pro: 'border-[#f3c6e8] bg-[#fcebf7] text-[#a3268a]',
};
