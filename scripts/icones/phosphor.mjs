// Fabrique app/modules/bs-icones-ui.js : les icônes de l'interface, d'une seule famille (Phosphor, licence MIT).
//   npm pack @phosphor-icons/core && tar xf phosphor-icons-core-*.tgz
//   node scripts/icones/phosphor.mjs <dossier>/package/assets
// Chaque icône garde deux tracés : le contour, et la forme de fond (« ton ») que seul le style « Deux tons » montre.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MENU, NOMS } from './table.mjs';

const assets = process.argv[2];
if (!assets || !fs.existsSync(path.join(assets, 'duotone'))) {
  console.error('Usage : node scripts/icones/phosphor.mjs <dossier assets de @phosphor-icons/core>');
  process.exit(1);
}
const sortie = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../app/modules/bs-icones-ui.js');
const manquantes = [];
const traces = {};
for (const nom of [...new Set([...Object.values(MENU), ...Object.values(NOMS)])].sort()) {
  const duo = path.join(assets, 'duotone', `${nom}-duotone.svg`), regulier = path.join(assets, 'regular', `${nom}.svg`);
  if (!fs.existsSync(duo) || !fs.existsSync(regulier)) { manquantes.push(nom); continue; }
  const d = [...fs.readFileSync(duo, 'utf8').matchAll(/<path d="([^"]+)"( opacity="0\.2")?/g)];
  const ton = d.filter((m) => m[2]).map((m) => m[1]).join('');
  const contour = [...fs.readFileSync(regulier, 'utf8').matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]).join('');
  // Flèches et chevrons : la version deux tons les ferme en triangle. Ils restent ouverts dans les deux styles.
  traces[nom] = ton && !/^(arrow-|arrows-|caret-)/.test(nom) ? [contour, ton] : [contour];
}
if (manquantes.length) { console.error('Icônes absentes de Phosphor :', manquantes.join(', ')); process.exit(1); }

const ligne = (o) => Object.entries(o).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n');
fs.writeFileSync(sortie, `/* Blackstart CRM : icônes de l'interface, une seule famille au trait (Phosphor), avec leur fond pour le style deux tons.
 * Généré par scripts/icones/phosphor.mjs à partir de scripts/icones/table.mjs : ne pas modifier à la main.
 *
 * Phosphor Icons, licence MIT, Copyright (c) 2023 Phosphor Icons (https://github.com/phosphor-icons/core).
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 * documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
 * rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
 * persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and
 * this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS
 * PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.
 */
window.bsIconesUi = {
  // Rubrique du menu -> icône.
  menu: {
${ligne(MENU)}
  },
  // Nom utilisé dans le CRM -> icône.
  noms: {
${ligne(NOMS)}
  },
  // Icône -> [contour, fond deux tons], dans une grille de 256.
  traces: {
${ligne(traces)}
  },
};
`);
console.log(`${Object.keys(traces).length} icônes, ${Object.keys(NOMS).length} noms, ${Math.round(fs.statSync(sortie).size / 1024)} Ko`);
