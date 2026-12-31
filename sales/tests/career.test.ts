import assert from 'node:assert/strict';
import { test } from 'node:test';
import { careerOf, levelState, CAREER_XP, type ScoredCall } from '../lib/analysis/career.ts';

const day = (i: number) => new Date(Date.UTC(2026, 11, 1 + i));
const calls = (scores: number[], start = 0): ScoredCall[] => scores.map((score, i) => ({ id: `s${start + i}`, score, at: day(start + i) }));

test('progression : aucun appel noté, niveau Débutant sans rien inventer', () => {
  const c = careerOf([]);
  assert.equal(c.level, 'beginner');
  assert.equal(c.rank, 1);
  assert.equal(c.xp, 0);
  assert.equal(c.recentAverage, null);
  assert.equal(c.next, 'intermediate');
  assert.equal(c.xpToNext, CAREER_XP.intermediate);
  assert.equal(c.progress, 0);
  assert.equal(c.averageMet, false);
  assert.ok(Object.values(c.achievements).every((a) => a === null));
});

test('progression : l’XP est la somme des scores, la moyenne des 5 derniers appels débloque le niveau', () => {
  // 4 appels à 60 : 240 XP, pas encore les 250 demandés.
  let c = careerOf(calls([60, 60, 60, 60]));
  assert.equal(c.level, 'beginner');
  assert.equal(c.xpToNext, 10);
  assert.equal(c.progress, 96);
  assert.equal(c.averageMet, true);
  // Le 5e appel passe les 250 XP avec 60 de moyenne : Intermédiaire, débloqué sur cet appel.
  c = careerOf(calls([60, 60, 60, 60, 60]));
  assert.equal(c.level, 'intermediate');
  assert.equal(c.reached.intermediate?.simulationId, 's4');
  assert.equal(c.next, 'pro');
  // Beaucoup d'XP mais une moyenne faible : on reste Débutant.
  c = careerOf(calls(Array(30).fill(40)));
  assert.equal(c.level, 'beginner');
  assert.equal(c.xp, 1200);
  assert.equal(c.xpToNext, 0);
  assert.equal(c.averageMet, false);
});

test('progression : un niveau atteint reste acquis, l’ordre des appels compte, Expert au sommet', () => {
  // 15 appels à 90 : 1350 XP, moyenne 90 → Pro (Expert demande 3000 XP).
  const pro = careerOf(calls(Array(15).fill(90)));
  assert.equal(pro.level, 'pro');
  assert.equal(levelState('beginner', pro), 'completed');
  assert.equal(levelState('pro', pro), 'current');
  assert.equal(levelState('expert', pro), 'available');
  // La moyenne retombe ensuite : Pro reste acquis.
  const after = careerOf([...calls(Array(15).fill(90)), ...calls([30, 30, 30, 30, 30], 15)]);
  assert.equal(after.level, 'pro');
  assert.equal(after.recentAverage, 30);
  // 34 appels à 90 : 3060 XP → Expert, plus de niveau suivant.
  const top = careerOf(calls(Array(34).fill(90)));
  assert.equal(top.level, 'expert');
  assert.equal(top.rank, 4);
  assert.equal(top.next, null);
  assert.equal(top.progress, 100);
  // Les appels arrivent dans n'importe quel ordre : ils sont rejoués par date.
  assert.equal(careerOf([...calls(Array(34).fill(90))].reverse()).reached.expert?.simulationId, top.reached.expert?.simulationId);
  const locked = careerOf([]);
  assert.equal(levelState('expert', locked), 'locked');
});

test('progression : succès débloqués sur les vrais appels', () => {
  const c = careerOf(calls([50, 72, 75, 88, 40, 60, 60, 60, 60, 60]));
  assert.equal(c.achievements.firstCall?.simulationId, 's0');
  assert.equal(c.achievements.score70?.simulationId, 's1');
  assert.equal(c.achievements.streak70?.simulationId, 's3');
  assert.equal(c.achievements.score85?.simulationId, 's3');
  assert.equal(c.achievements.tenCalls?.simulationId, 's9');
  assert.equal(c.achievements.fiftyCalls, null);
});
