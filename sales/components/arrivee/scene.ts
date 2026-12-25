import { G } from './geometrie';

// Dessin du chargement BlackStart (courbe de croissance, flèche, nom), même balisage que BlackStartLoader du CRM
// (app/core/chargeur.js) pour que app/bs-chargeur.css s'applique tel quel. Chaînes fixes : aucune donnée utilisateur.

const AXE = ' gradientUnits="userSpaceOnUse" x1="34" y1="262" x2="352" y2="52">';

function arret(couleur: string, position: number, opacite?: number) {
  return `<stop offset="${position}" style="stop-color:var(--bscl-${couleur})"${opacite == null ? '' : ` stop-opacity="${opacite}"`}/>`;
}

function point(p: readonly number[], retard: number, taille?: number, opacite?: number) {
  const dim = taille ? `width:${taille}px;height:${taille}px;margin:${-taille / 2}px 0 0 ${-taille / 2}px;` : '';
  return `<i class="bscl-point" style="left:${p[0]}px;top:${p[1]}px;animation-delay:${retard}s;${dim}${opacite ? `opacity:${opacite}` : ''}"></i>`;
}

function volet(dedans: string, classe = '') {
  return `<div class="bscl-fen${classe}"><div class="bscl-contre">${dedans}</div></div>`;
}

function scene(id: string) {
  const defs =
    '<defs>' +
    `<linearGradient id="${id}t"${AXE}${arret('c1', 0)}${arret('c2', 0.18)}${arret('c3', 0.47)}${arret('c4', 0.75)}${arret('c5', 1)}</linearGradient>` +
    `<linearGradient id="${id}c"${AXE}${arret('lueur', 0.1, 0)}${arret('lueur', 0.45, 0.9)}${arret('lueur2', 0.8, 0.9)}${arret('lueur2', 0.97, 0)}</linearGradient>` +
    `<linearGradient id="${id}a"${AXE}<stop stop-color="#fff" stop-opacity=".12"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity=".72"/></linearGradient>` +
    `<filter id="${id}o" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="9"/></filter>` +
    `<filter id="${id}f"><feGaussianBlur stdDeviation="1.1"/></filter></defs>`;
  const courbe =
    `<svg class="bscl-droit" viewBox="0 0 400 300">${defs}` +
    `<path d="${G.trait}" fill="url(#${id}t)" style="opacity:var(--bscl-ombre)" filter="url(#${id}o)" transform="translate(2 17)"/>` +
    `<path d="${G.trait}" fill="url(#${id}t)"/>` +
    `<path d="${G.coeur}" fill="url(#${id}c)" filter="url(#${id}f)"/>` +
    `<path d="${G.arete}" fill="url(#${id}a)"/></svg>`;
  const h = G.haute;
  const b = G.basse;
  const voisines =
    '<svg class="bscl-droit" viewBox="0 0 400 300" fill="none" stroke-width="1.8" stroke-linecap="round"><defs>' +
    `<linearGradient id="${id}h" gradientUnits="userSpaceOnUse" x1="${h.debut[0]}" y1="${h.debut[1]}" x2="${h.fin[0]}" y2="${h.fin[1]}">${arret('c3', 0, 0)}${arret('c3', 0.5, 0.45)}${arret('c5', 1)}</linearGradient>` +
    `<linearGradient id="${id}b" gradientUnits="userSpaceOnUse" x1="${b.debut[0]}" y1="${b.debut[1]}" x2="${b.fin[0]}" y2="${b.fin[1]}">${arret('c3', 0, 0)}${arret('c5', 1, 0.75)}</linearGradient></defs>` +
    `<path d="${h.d}" stroke="url(#${id}h)"/><path d="${b.d}" stroke="url(#${id}b)"/></svg>`;
  const lumiere =
    `<svg class="bscl-droit" viewBox="0 0 400 300"><defs><linearGradient id="${id}l"${AXE}<stop offset=".05" stop-color="#7FA8FF"/><stop offset=".5" stop-color="#CFE0FF"/><stop offset="1" stop-color="#D6FFFB"/></linearGradient>` +
    `<filter id="${id}g" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="4"/></filter></defs>` +
    `<path d="${G.trait}" fill="url(#${id}t)" filter="url(#${id}g)" opacity=".8"/><path d="${G.coeur}" fill="url(#${id}l)" filter="url(#${id}f)"/></svg>`;
  return (
    '<i class="bscl-halo"></i><i class="bscl-sol"></i>' +
    G.barres.map((r) => `<i class="bscl-barre" style="left:${r.x}px;top:${r.y}px;height:${r.h}px;animation-delay:${r.d}s"></i>`).join('') +
    `<div class="bscl-incline">${volet(voisines, ' bscl-tardif')}${volet(courbe)}</div>` +
    `<div class="bscl-incline bscl-eclat">${volet(lumiere)}</div>` +
    point(h.debut, 0.5, 4, 0.5) +
    point(h.fin, 1.12) +
    point(b.fin, 1.24, 6.4, 0.7) +
    `<div class="bscl-fleche"><svg viewBox="-24 -32 80 64"><defs><linearGradient id="${id}p" gradientUnits="userSpaceOnUse" x1="-8" y1="-20" x2="24" y2="22">${arret('f1', 0)}${arret('f2', 0.55)}${arret('f3', 1)}</linearGradient></defs><path d="${G.fleche}" fill="url(#${id}p)"/></svg>` +
    `<svg class="bscl-fleche-nuit" viewBox="-24 -32 80 64"><path d="${G.fleche}" style="fill:var(--bscl-c2)"/></svg><svg class="bscl-fleche-bleu" viewBox="-24 -32 80 64"><path d="${G.fleche}" style="fill:var(--bscl-c3)"/></svg>` +
    `<svg viewBox="-24 -32 80 64"><path d="${G.eclatFleche}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.5" stroke-linecap="round"/></svg></div>`
  );
}

function nom(id: string) {
  const l = G.largeurMot;
  const x = G.xAi - 4;
  return (
    `<div class="bscl-nom"><svg viewBox="0 -36 ${x} 37"><path d="${G.mot}" style="fill:var(--bscl-encre)"/></svg>` +
    `<svg viewBox="${x} -36 ${l - x + 1} 37"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${G.xAi}" y1="0" x2="${l - 1}" y2="0">${arret('c3', 0)}${arret('c5', 1)}</linearGradient></defs><path d="${G.ai}" fill="url(#${id})"/></svg></div>`
  );
}

// Le chargement complet (dessin et nom), sans jauge : l'arrivée ne prétend pas suivre une progression.
export function chargementComplet(id = 'bsa') {
  return `<div class="bscl"><div class="bscl-corps"><div class="bscl-cadre" aria-hidden="true"><div class="bscl-scene">${scene(id)}</div></div>${nom(id + 'n')}</div></div>`;
}
