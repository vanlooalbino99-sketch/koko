import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireApparence, teinte } from '../lib/apparence.ts';

const teinteDe = (hex: string) => {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(1 + i, 3 + i), 16));
  return teinte(r, g, b);
};
const hue = ([r, g, b]: number[]) => {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};

test('apparence : seule la valeur « bleue » choisit la version bleue', () => {
  assert.equal(lireApparence('bleue'), 'bleue');
  assert.equal(lireApparence(undefined), 'actuelle');
  assert.equal(lireApparence('violette'), 'actuelle');
});

test('teinte : violet et rose passent au bleu et au cyan ; gris, encre, vert, rouge et orange ne bougent pas', () => {
  for (const violet of ['#7138e8', '#5b3df0', '#d64dbb', '#a030ff']) {
    const t = teinteDe(violet);
    assert.ok(t, `${violet} est recoloré`);
    const h = hue(t);
    assert.ok(h >= 190 && h <= 218, `${violet} devient bleu ou cyan (${Math.round(h)}°)`);
  }
  for (const garde of ['#17172b', '#4a4a5e', '#f8f8fc', '#1fa774', '#d9465f', '#e48a1f', '#0468ff', '#111729']) {
    assert.equal(teinteDe(garde), null, `${garde} reste tel quel`);
  }
});

test('teinte : appliquée deux fois, elle ne change plus rien (le script de la page peut repasser)', () => {
  for (const c of ['#7138e8', '#d64dbb', '#3457f5', '#ffd6ec']) {
    const une = teinteDe(c);
    if (!une) continue;
    assert.equal(teinte(...une), null, `${c} : pas de deuxième changement`);
  }
});
