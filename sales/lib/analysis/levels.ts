// Niveaux atteints à chaque évaluation d'appel : Débutant, Intermédiaire, Pro, Expert (le sommet, couronne d'or).
// Ordre fixé par albino le 2026-12-23 avec les quatre images officielles (public/niveaux) : Pro avant Expert.
// Ils se lisent sur le score global de l'appel (et sur chaque compétence). Les seuils rejoignent ceux du rapport :
// une compétence « point fort » est notée 70 ou plus (Pro), une compétence « à améliorer » sous 50 (Débutant).
export const LEVELS = ['beginner', 'intermediate', 'pro', 'expert'] as const;
export type Level = (typeof LEVELS)[number];

// Score minimal de chaque niveau, du plus bas au plus haut.
export const LEVEL_MIN: Record<Level, number> = { beginner: 0, intermediate: 50, pro: 70, expert: 85 };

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
  // Rang du niveau, de 1 (Débutant) à 4 (Expert).
  rank: number;
  // Niveau suivant et points qui manquent pour l'atteindre (null au niveau Expert).
  next: Level | null;
  pointsToNext: number | null;
  // Avancement dans le niveau actuel, de 0 à 100 (100 au sommet du niveau Expert).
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

// Couleurs de chaque niveau, tirées des quatre images : bleu doux argenté, bleu électrique, violet royal, or.
// Fond pastel et texte foncé lisibles sur blanc ; teinte pleine pour les graphiques. Le nom du niveau (et son image)
// accompagne toujours la couleur : elle n'est jamais seule à porter le sens.
export const LEVEL_COLORS: Record<Level, string> = { beginner: '#7f9be0', intermediate: '#2563eb', pro: '#6d3fd6', expert: '#c08a1e' };
export const LEVEL_TONE: Record<Level, string> = {
  beginner: 'border-[#d6e0f6] bg-[#f1f5fd] text-[#34488a]',
  intermediate: 'border-[#c8d8fb] bg-[#ebf1ff] text-[#1846b8]',
  pro: 'border-[#dacdfa] bg-[#f3eeff] text-[#4e2aa8]',
  expert: 'border-[#ecd9a8] bg-[#fdf6e4] text-[#7d5508]',
};

// Images officielles des niveaux (fournies par albino, détourées et recadrées pour un poids visuel égal).
// Changer v1 si une image est remplacée : elles sont mises en cache longtemps.
export const LEVEL_IMAGE_SIZES = [96, 192, 384] as const;
export function levelImage(level: Level, size: (typeof LEVEL_IMAGE_SIZES)[number] = 192) {
  return `/niveaux/v1/${level}-${size}.webp`;
}

// Dégradé de chaque niveau (barres de progression, halo derrière l'image), dans les teintes des images :
// bleu doux → violet clair, bleu électrique → violet, violet royal → bleu métal, or → or clair.
export const LEVEL_GRADIENT: Record<Level, [string, string]> = {
  beginner: ['#8aa6ea', '#b9a8f0'],
  intermediate: ['#2563eb', '#7c4dff'],
  pro: ['#4a2bbd', '#5d7cf0'],
  expert: ['#a8740f', '#e8c35e'],
};
