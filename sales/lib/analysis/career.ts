import { LEVELS, type Level } from './levels.ts';

// Progression d'un commercial dans AI Closer Pro : Débutant → Intermédiaire → Pro → Expert.
//
// Tout vient des appels notés (simulations.overall_score), rien n'est inventé ni stocké à part :
// - XP : chaque appel noté rapporte son score en points (un appel noté 72 rapporte 72 XP).
// - Un niveau se débloque quand deux conditions sont réunies : assez d'XP (régularité de l'entraînement) et une
//   moyenne suffisante sur les 5 derniers appels notés (qualité actuelle). Les seuils de moyenne sont ceux des
//   niveaux de chaque appel (lib/analysis/levels.ts) : 50 Intermédiaire, 70 Pro, 85 Expert.
// - Un niveau atteint reste acquis, même si une série d'appels fait ensuite baisser la moyenne.
// Le calcul rejoue l'historique dans l'ordre : on sait donc sur quel appel chaque niveau a été débloqué.

export const CAREER_XP: Record<Level, number> = { beginner: 0, intermediate: 250, pro: 1200, expert: 3000 };
export const CAREER_AVERAGE: Record<Level, number> = { beginner: 0, intermediate: 50, pro: 70, expert: 85 };
// Nombre d'appels notés pris pour la moyenne « actuelle ».
export const RECENT_CALLS = 5;

export type ScoredCall = { id: string; score: number; at: Date };

export const ACHIEVEMENTS = ['firstCall', 'tenCalls', 'score70', 'score85', 'streak70', 'fiftyCalls'] as const;
export type Achievement = (typeof ACHIEVEMENTS)[number];

export type Career = {
  level: Level;
  // 1 (Débutant) à 4 (Expert).
  rank: number;
  xp: number;
  scoredCalls: number;
  // Moyenne des RECENT_CALLS derniers appels notés (null avant le premier).
  recentAverage: number | null;
  next: Level | null;
  // XP qui manquent pour le niveau suivant (0 si l'XP est déjà là et que seule la moyenne manque).
  xpToNext: number | null;
  // Avancement en XP vers le niveau suivant, de 0 à 100 (100 au niveau Expert).
  progress: number;
  // La moyenne demandée pour le niveau suivant est-elle déjà atteinte ?
  averageMet: boolean | null;
  // Appel et date où chaque niveau a été débloqué (Débutant : null, c'est le départ).
  reached: Record<Level, { simulationId: string; at: Date } | null>;
  achievements: Record<Achievement, { simulationId: string; at: Date } | null>;
};

function average(values: number[]) {
  return values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
}

function clampScore(score: number) {
  return Math.max(0, Math.min(100, Math.round(Number.isFinite(score) ? score : 0)));
}

export function careerOf(callsIn: ScoredCall[]): Career {
  const calls = [...callsIn].sort((a, b) => a.at.getTime() - b.at.getTime() || a.id.localeCompare(b.id));
  const reached = { beginner: null, intermediate: null, pro: null, expert: null } as Career['reached'];
  const achievements = Object.fromEntries(ACHIEVEMENTS.map((a) => [a, null])) as Career['achievements'];
  let rank = 1;
  let xp = 0;
  let streak = 0;
  const scores: number[] = [];
  calls.forEach((call, i) => {
    const score = clampScore(call.score);
    scores.push(score);
    xp += score;
    streak = score >= 70 ? streak + 1 : 0;
    const mark = { simulationId: call.id, at: call.at };
    const got = (a: Achievement, when: boolean) => {
      if (when && !achievements[a]) achievements[a] = mark;
    };
    got('firstCall', i === 0);
    got('tenCalls', i + 1 >= 10);
    got('fiftyCalls', i + 1 >= 50);
    got('score70', score >= 70);
    got('score85', score >= 85);
    got('streak70', streak >= 3);
    const recent = average(scores.slice(-RECENT_CALLS)) ?? 0;
    // Plusieurs niveaux d'un coup sont possibles (rare) : chacun garde l'appel qui l'a débloqué.
    while (rank < LEVELS.length) {
      const next = LEVELS[rank];
      if (xp < CAREER_XP[next] || recent < CAREER_AVERAGE[next]) break;
      reached[next] = mark;
      rank++;
    }
  });
  const level = LEVELS[rank - 1];
  const next = rank < LEVELS.length ? LEVELS[rank] : null;
  const recentAverage = average(scores.slice(-RECENT_CALLS));
  const from = CAREER_XP[level];
  const to = next ? CAREER_XP[next] : from;
  return {
    level,
    rank,
    xp,
    scoredCalls: calls.length,
    recentAverage,
    next,
    xpToNext: next ? Math.max(0, to - xp) : null,
    progress: next ? Math.max(0, Math.min(100, Math.floor(((xp - from) / (to - from)) * 100))) : 100,
    averageMet: next ? (recentAverage ?? 0) >= CAREER_AVERAGE[next] : null,
    reached,
    achievements,
  };
}

// État d'un niveau dans la frise : franchi, actuel, prochain à débloquer, ou verrouillé plus loin.
export type LevelState = 'completed' | 'current' | 'available' | 'locked';
export function levelState(level: Level, career: Pick<Career, 'rank'>): LevelState {
  const i = LEVELS.indexOf(level) + 1;
  return i < career.rank ? 'completed' : i === career.rank ? 'current' : i === career.rank + 1 ? 'available' : 'locked';
}
