// Icônes « à plat » de la version bleue (Réglages > Apparence, demande d'albino du 2026-12-24) : les mêmes tracés que
// les icônes de verre (bibliothèque lucide), au trait avec un fond léger (16 %) dans les formes fermées, comme sur ses
// images de référence (/mnt/project-files/saas-ancienne-version/references/). Les fichiers sont noirs : ils servent de
// masque, et la couleur vient de la page (components/verre/tons.ts et app/bs-apparence.css).
//
//   node scripts/icones/a-plat.mjs   →   public/icones/v1/<nom>.svg (un fichier par nom de components/verre/icon.tsx)
//
// Changer v1 si on modifie un fichier existant (cache long des fichiers publics).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { icons } from 'lucide-react';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const source = readFileSync(join(racine, 'components/verre/icon.tsx'), 'utf8');
const union = source.slice(source.indexOf('export type VerreName'), source.indexOf(';', source.indexOf('export type VerreName')));
const noms = [...union.matchAll(/'([a-z-]+)'/g)].map((m) => m[1]);

// Un tracé est fermé s'il finit par Z ou revient à moins d'une demi-unité de son départ (sans compter les points).
function ferme(d) {
  let p = 0;
  const blanc = () => {
    while (p < d.length && /[\s,]/.test(d[p])) p++;
  };
  const nombre = () => {
    blanc();
    const m = /^[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/.exec(d.slice(p));
    if (!m) return NaN;
    p += m[0].length;
    return parseFloat(m[0]);
  };
  // Les drapeaux d'un arc tiennent sur un chiffre et peuvent être collés : « a1.5 1.5 0 00-2.4 1 ».
  const drapeau = () => {
    blanc();
    const c = d[p++];
    return c === '0' || c === '1' ? +c : NaN;
  };
  const TAILLE = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2 };
  let x = 0, y = 0, x0 = 0, y0 = 0, cmd = '', segments = 0, zz = false;
  for (;;) {
    blanc();
    if (p >= d.length) break;
    if (/[a-zA-Z]/.test(d[p])) cmd = d[p++];
    const C = cmd.toUpperCase(), rel = cmd !== C;
    if (C === 'Z') {
      x = x0;
      y = y0;
      zz = true;
      continue;
    }
    const v = C === 'A' ? [nombre(), nombre(), nombre(), drapeau(), drapeau(), nombre(), nombre()] : Array.from({ length: TAILLE[C] ?? 0 }, nombre);
    if (!v.length || v.some(Number.isNaN)) break;
    if (C === 'H') x = rel ? x + v[0] : v[0];
    else if (C === 'V') y = rel ? y + v[0] : v[0];
    else {
      const [ex, ey] = v.slice(-2);
      x = rel ? x + ex : ex;
      y = rel ? y + ey : ey;
    }
    if (C === 'M') {
      x0 = x;
      y0 = y;
      cmd = rel ? 'l' : 'L';
    } else segments++;
  }
  return zz || (segments > 1 && Math.hypot(x - x0, y - y0) < 0.5);
}

const pascal = (nom) => nom.split('-').map((m) => m[0].toUpperCase() + m.slice(1)).join('');
const dossier = join(racine, 'public/icones/v1');
mkdirSync(dossier, { recursive: true });
const manquantes = [];
for (const nom of noms) {
  const Icone = icons[pascal(nom)];
  if (!Icone) {
    manquantes.push(nom);
    continue;
  }
  const couleur = '#000';
  let svg = renderToStaticMarkup(createElement(Icone, { size: 24, color: couleur, strokeWidth: 1.9 }));
  // Fond teinté dans les formes fermées : rectangles, cercles, ellipses, polygones et tracés qui reviennent à leur départ.
  svg = svg.replace(/<(rect|circle|ellipse|polygon|path)\b([^>]*?)(\/?)>/g, (tout, balise, attributs, seul) => {
    if (/\sfill="/.test(attributs)) return `<${balise}${attributs.replace(/currentColor/g, couleur)}${seul}>`;
    const d = attributs.match(/\sd="([^"]*)"/)?.[1];
    if (balise === 'path' && !(d && ferme(d))) return tout;
    return `<${balise}${attributs} fill="${couleur}" fill-opacity="0.16"${seul}>`;
  });
  svg = svg.replace(/\sclass="[^"]*"/, '');
  writeFileSync(join(dossier, `${nom}.svg`), svg + '\n');
}
if (manquantes.length) {
  console.error('Icônes introuvables dans lucide-react :', manquantes.join(', '));
  process.exit(1);
}
console.log(`${noms.length} icônes écrites dans public/icones/v1`);
