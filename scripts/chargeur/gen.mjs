// Écrit la géométrie et la cadence du chargement BlackStart dans app/core/chargeur.js et app/styles/chargeur.css
// (entre les repères « généré »). À relancer après un changement de geometrie.mjs : npm run chargeur
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cadences, dessin, duree, volet } from './geometrie.mjs';

const ICI = dirname(fileURLToPath(import.meta.url)), APP = join(ICI, '..', '..', 'app');
const mot = JSON.parse(readFileSync(join(ICI, 'mot.json'), 'utf8'));
const lettres = mot.lettres.filter((l) => l.d);
const donnees = { ...dessin, mot: lettres.slice(0, 10).map((l) => l.d).join(''), ai: lettres.slice(10).map((l) => l.d).join(''), largeurMot: mot.largeur, xAi: lettres[10].x };

function remplace(fichier, contenu) {
  const chemin = join(APP, fichier), texte = readFileSync(chemin, 'utf8');
  const neuf = texte.replace(/(\/\* généré : début[^*]*\*\/)[\s\S]*?(\/\* généré : fin \*\/)/, (_, a, b) => `${a}\n${contenu}\n${b}`);
  if (!neuf.includes(contenu)) throw new Error(`Repères « généré » absents de ${fichier}.`);
  writeFileSync(chemin, neuf);
}
remplace('core/chargeur.js', `  var G = ${JSON.stringify(donnees)};`);
remplace('styles/chargeur.css', [
  `.bscl{--bscl-trace:${duree.trace}ms;--bscl-vol:${duree.fleche}ms}`,
  `.bscl-incline{transform:rotate(${volet.angle}deg)}`,
  `.bscl-fen{left:${volet.gauche}px;top:${volet.haut}px;width:${volet.largeur}px;height:${volet.hauteur}px}`,
  `.bscl-droit{left:${-volet.gauche}px;top:${-volet.haut}px;transform:rotate(${-volet.angle}deg)}`,
  ...cadences,
].join('\n'));
console.log('✔ chargement BlackStart régénéré');
