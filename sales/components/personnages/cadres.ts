import type { NomScene } from './moteur';

// Cadrage (viewBox) de chaque scène, recopié de bs-scenes.js (SCENES[nom].vue) : la place de la scène est réservée dès
// le rendu du serveur, avant que le moteur soit chargé, et rien ne saute quand le dessin arrive. Une seule retouche :
// simulation commence à x = -130 au lieu de 0, pour garder dans le cadre l'ombre portée du téléphone (elle va jusqu'à
// x = -122 et débordait sur le texte de la pub quand la scène remplit sa largeur, sur tablette).
export const CADRES: Record<NomScene, [number, number, number, number]> = {
  passe: [-26, -756, 1010, 800],
  course: [0, -730, 960, 772],
  simulation: [-130, -752, 1090, 800],
  fiches: [0, -740, 960, 782],
  loupe: [0, -740, 960, 782],
  calendrier: [0, -760, 960, 802],
  appel: [0, -760, 960, 802],
  signature: [0, -760, 960, 802],
  megaphone: [0, -760, 960, 802],
  robot: [0, -760, 960, 802],
  equipe: [0, -780, 960, 822],
  graphique: [-34, -780, 1030, 822],
  trophee: [0, -880, 1000, 922],
};

// Une personne seule qui enchaîne des gestes : pieds en y = 0, environ 520 unités de haut (LISEZ-MOI du CRM).
export const CADRE_GESTE: [number, number, number, number] = [-330, -790, 660, 830];
