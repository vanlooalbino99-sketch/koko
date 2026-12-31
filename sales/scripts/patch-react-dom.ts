// Lancé après « npm install » : reprend dans le React embarqué par Next 15.5 (19.2 canary, celui de l'App Router)
// un correctif de React 19.3. Pendant l'hydratation, quand un élément HTML attend un morceau différé de la réponse
// serveur (enfant « $L »), React le rejoue sans remettre son curseur d'hydratation en place : l'élément se rattache
// à son propre premier enfant, la page lève l'erreur #418 et React la refait entièrement côté client.
// React 19.3 replace le curseur sur l'élément avant de le rejouer ; on ajoute exactement ces lignes.
// Ne bloque jamais l'installation ; tests/react-dom-patch.test.ts vérifie que le correctif est bien en place.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const COMPILED = join(import.meta.dirname, '..', 'node_modules', 'next', 'dist', 'compiled');
// Le cas « élément HTML » de replaySuspendedUnitOfWork, sans le retour du curseur d'hydratation.
const BUGGY = /(case 5:\s*resetHooksOnUnwind\((\w+)\);)(\s*default:)/;
// Ce que les lignes ajoutées utilisent : sans l'une d'elles (autre version de React), on ne touche à rien.
const HELPERS = ['function popToNextHostParent(', 'hydrationParentFiber = null', 'nextHydratableInstance = null', 'isHydrating = !1'];

export function patchReplay(source: string): { source: string; status: 'patched' | 'already' | 'absent' } {
  const start = source.indexOf('function replaySuspendedUnitOfWork(');
  if (start === -1) return { source, status: 'absent' };
  const end = source.indexOf('function throwAndUnwindWorkLoop(', start);
  const body = source.slice(start, end === -1 ? start + 4000 : end);
  if (/case 5:[\s\S]*?nextHydratableInstance = \w+\.stateNode[\s\S]*?default:/.test(body)) return { source, status: 'already' };
  const match = BUGGY.exec(body);
  if (!match || !HELPERS.every((helper) => source.includes(helper))) return { source, status: 'absent' };
  const f = match[2];
  const fix =
    `${match[1]}\n      ${f} === hydrationParentFiber &&\n        (isHydrating\n          ? (popToNextHostParent(${f}),\n` +
    `            5 === ${f}.tag &&\n              null != ${f}.stateNode &&\n              (nextHydratableInstance = ${f}.stateNode))\n` +
    `          : (popToNextHostParent(${f}), (isHydrating = !0)));${match[3]}`;
  return { source: source.slice(0, start) + body.replace(BUGGY, fix) + source.slice(start + body.length), status: 'patched' };
}

export function reactDomBundles(compiled = COMPILED): string[] {
  const files: string[] = [];
  for (const pkg of ['react-dom', 'react-dom-experimental']) {
    const dir = join(compiled, pkg, 'cjs');
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) if (/^react-dom-(client|profiling|unstable_testing)\..*\.js$/.test(name)) files.push(join(dir, name));
  }
  return files;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const counts = { patched: 0, already: 0, absent: 0 };
    for (const file of reactDomBundles()) {
      const { source, status } = patchReplay(readFileSync(file, 'utf8'));
      if (status === 'patched') writeFileSync(file, source);
      counts[status]++;
    }
    console.log(`[react-dom] reprise du correctif d'hydratation de React 19.3 : ${counts.patched} corrigé(s), ${counts.already} déjà à jour, ${counts.absent} sans le code visé.`);
  } catch (error) {
    console.warn(`[react-dom] correctif d'hydratation non appliqué : ${(error as Error).message}`);
  }
}
