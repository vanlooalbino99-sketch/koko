import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { patchReplay, reactDomBundles } from '../scripts/patch-react-dom.ts';

// Le cas « élément HTML » de replaySuspendedUnitOfWork tel que le livre le React 19.2 canary de Next 15.5.
const BUGGY = `var hydrationParentFiber = null, nextHydratableInstance = null, isHydrating = !1;
function popToNextHostParent(fiber) {}
function replaySuspendedUnitOfWork(unitOfWork) {
  var next = unitOfWork;
  var current = next.alternate;
  switch (next.tag) {
    case 5:
      resetHooksOnUnwind(next);
    default:
      unwindInterruptedWork(current, next),
        (next = workInProgress = resetWorkInProgress(next, entangledRenderLanes)),
        (next = beginWork(current, next, entangledRenderLanes));
  }
}
function throwAndUnwindWorkLoop(root, unitOfWork, thrownValue, suspendedReason) {}`;

test('hydratation : un élément rejoué repart de son propre nœud (correctif de React 19.3), une seule fois', () => {
  const once = patchReplay(BUGGY);
  assert.equal(once.status, 'patched');
  assert.match(once.source, /case 5:\s*resetHooksOnUnwind\(next\);\s*next === hydrationParentFiber &&/);
  assert.match(once.source, /popToNextHostParent\(next\),\s*5 === next\.tag &&\s*null != next\.stateNode &&\s*\(nextHydratableInstance = next\.stateNode\)\)/);
  assert.match(once.source, /: \(popToNextHostParent\(next\), \(isHydrating = !0\)\)\);\s*default:/);
  // Le reste du fichier ne bouge pas.
  assert.ok(once.source.endsWith('function throwAndUnwindWorkLoop(root, unitOfWork, thrownValue, suspendedReason) {}'));
  assert.deepEqual(patchReplay(once.source), { source: once.source, status: 'already' });
  assert.equal(patchReplay('function autreChose() {}').status, 'absent');
  // Une autre version de React, sans les fonctions d'hydratation attendues : rien n'est modifié.
  const autreReact = BUGGY.replace('function popToNextHostParent(fiber) {}', '');
  assert.deepEqual(patchReplay(autreReact), { source: autreReact, status: 'absent' });
});

test('hydratation : le React de l\'App Router installé porte le correctif (sinon erreur #418 aléatoire au chargement)', () => {
  const bundles = reactDomBundles().filter((file) => /[/\\]react-dom[/\\]cjs[/\\]react-dom-client\.(production|development)\.js$/.test(file));
  assert.equal(bundles.length, 2, 'les deux builds du client React de Next');
  for (const file of bundles) {
    assert.equal(patchReplay(readFileSync(file, 'utf8')).status, 'already', join('next', file.split('/next/')[1] ?? file));
  }
});
