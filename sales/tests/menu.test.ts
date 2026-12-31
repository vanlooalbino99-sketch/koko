import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireMenuReplie, MENU_COOKIE } from '../lib/menu.ts';

test('menu replié : seul le cookie « replie » le replie, tout le reste le laisse déplié', () => {
  assert.equal(MENU_COOKIE, 'bs_menu');
  assert.equal(lireMenuReplie('replie'), true);
  for (const valeur of [undefined, '', 'deplie', 'REPLIE', 'replie ', '1']) assert.equal(lireMenuReplie(valeur), false, String(valeur));
});
