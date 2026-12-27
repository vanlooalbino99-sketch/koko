// Génère app/modules/bs-carte-geo.js : fond de carte vectoriel de la « Carte clients » et de « Visiteurs en direct ».
// Pays du monde (Natural Earth 1:50m, plus fin autour de l'Europe et de l'Afrique) et départements français (101).
// Outil ponctuel, hors build. Dépendances à installer temporairement, dans un autre dossier :
//   npm i --no-save --prefix <dossier> world-atlas@2 topojson-simplify@3 datamaps@0.5
//   node scripts/gen-carte-geo.mjs <dossier>
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const require = createRequire(resolve(process.argv[2] || '.', 'index.js'));
const topo = require('topojson-simplify');

// Arc → chaîne compacte : 1/q de degré, en différences, séparées par des virgules. Il garde au moins ses deux bouts, et
// continue au-delà de 180° s'il passe l'antiméridien (Russie).
function enc(r, q) {
  let px = 0, py = 0; const out = [];
  r.forEach(([x, y]) => {
    const ix = Math.round(x * q), iy = Math.round(y * q);
    if (out.length && ix === px && iy === py) return;
    out.push(out.length ? ix - px - 360 * q * Math.round((ix - px) / 360 / q) : ix, iy - py); px = ix; py = iy;
  });
  if (out.length === 2) out.push(0, 0);
  return out.join(',');
}
// Une forme : son nom, puis ses anneaux, faits de numéros d'arcs.
const formes = (objet) => objet.geometries.filter((g) => g.type).map((g) => [g.properties.name].concat(g.type === 'Polygon' ? g.arcs : g.arcs.flat()));

// Pays : on simplifie les arcs, pas les pays. Deux voisins partagent leur frontière au point près : aucun vide entre eux.
// Un arc : un tronçon de côte ou de frontière ; un pays : des anneaux faits de numéros d'arcs (~n : arc n à l'envers).
const FIN = [[-26, 34, 46, 72, 8], [-26, 26, 46, 34, 4], [-26, -36, 60, 26, 2]]; // lon min, lat min, lon max, lat max, finesse
const finesse = ([x, y]) => (FIN.find((z) => x >= z[0] && y >= z[1] && x <= z[2] && y <= z[3]) || [0, 0, 0, 0, 1])[4];
const SEUIL = 1.6e-6, ILE = 4e-6; // stéradians : détail le plus petit gardé, île la plus petite gardée
let monde = require('world-atlas/countries-50m.json');
monde = topo.simplify(topo.presimplify(monde, (t) => topo.sphericalTriangleArea(t) * finesse(t[1])), SEUIL);
monde = topo.filter(monde, topo.filterAttachedWeight(monde, ILE, topo.sphericalRingArea));

// Départements, de la même façon : TopoJSON de datamaps (Natural Earth, admin 1), extrait du fichier distribué. Ses points
// suivent une grille d'un kilomètre : on retire les marches d'escalier. En degrés carrés.
const src = readFileSync(require.resolve('datamaps/dist/datamaps.fra.js'), 'utf8');
const start = src.indexOf('fraTopo = ') + 'fraTopo = '.length;
let depth = 0, end = start;
for (; end < src.length; end++) { if (src[end] === '{') depth++; else if (src[end] === '}' && --depth === 0) break; }
let fra = topo.simplify(topo.presimplify(JSON.parse(src.slice(start, end + 1))), 1e-4);
fra = topo.filter(fra, topo.filterWeight(fra, 1.2e-3));

const data = {
  echelle: 100, arcs: monde.arcs.map((a) => enc(a, 100)), pays: formes(monde.objects.countries),
  echelleDep: 400, arcsDep: fra.arcs.map((a) => enc(a, 400)), dep: formes(fra.objects.fra),
};
const js = '/* Blackstart CRM : fond de carte de la « Carte clients » et de « Visiteurs en direct » (généré par scripts/gen-carte-geo.mjs, ne pas modifier).\n' +
  ' * Pays : Natural Earth 1:50m. Départements : Natural Earth admin 1, via datamaps. Domaine public.\n' +
  ' * arcs : « x,y,dx,dy,… » en 1/échelle de degré, coordonnées cumulées ; pays : [nom, anneau…], anneau = numéros d\'arcs (~n : arc n à\n' +
  ' * l\'envers) ; arcsDep, echelleDep et dep : les mêmes, pour les départements. */\n' +
  'window.bsCarteGeo = ' + JSON.stringify(data) + ';\n';
writeFileSync(new URL('../app/modules/bs-carte-geo.js', import.meta.url), js);
console.log('pays', data.pays.length, 'départements', data.dep.length, 'arcs', data.arcs.length, '+', data.arcsDep.length, Math.round(js.length / 1024) + ' Ko');
