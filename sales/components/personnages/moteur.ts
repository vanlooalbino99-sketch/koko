// Moteur des personnages BlackStart, chargé à la demande (import() dans les composants de ce dossier) : il n'alourdit
// pas les pages qui n'en montrent pas.
//
// bs-personnages.js et bs-scenes.js sont des copies exactes des modules du CRM (app/modules/, branche
// claude/crm-refonte-premium, déposés le 2026-12-23 dans /mnt/project-files/personnages-blackstart/). Ne pas les modifier
// ici : s'il manque une position ou une scène, la demander au CRM et recopier les deux fichiers, pour que les deux produits
// gardent le même personnage. Ils s'installent sur window (bsPersonnages, puis bsScenes) ; l'ordre des imports compte.
import './bs-personnages.js';
import './bs-scenes.js';

export type NomScene =
  | 'passe'
  | 'course'
  | 'simulation'
  | 'fiches'
  | 'loupe'
  | 'calendrier'
  | 'appel'
  | 'signature'
  | 'megaphone'
  | 'robot'
  | 'equipe'
  | 'graphique'
  | 'trophee';

export type Geste =
  | 'montre'
  | 'parle'
  | 'telephone'
  | 'pouce'
  | 'pose'
  | 'tient'
  | 'lance'
  | 'attrape'
  | 'court'
  | 'tire'
  | 'gagne'
  | 'cherche'
  | 'signe'
  | 'crie';

// Une suite de gestes d'une même personne : [instant en secondes, geste].
export type Suite = [number, Geste][];

export type Allure = {
  cheveux?: 'boucles' | 'court' | 'carre' | 'chignon';
  miroir?: boolean;
  taille?: number;
  x?: number;
  y?: number;
  parle?: boolean;
  sansBulle?: boolean;
  sansBalle?: boolean;
};

export type Scenes = {
  vue(nom: NomScene): [number, number, number, number];
  dessine(nom: NomScene, t?: number): string;
  joue(suite: Suite, t: number, o?: Allure): string;
  peint(cible: SVGSVGElement, code: string): void;
  vit(cible: SVGSVGElement, quoi: NomScene | Suite, o?: { duree?: number; depart?: number; joue?: Allure; calme?: boolean }): () => void;
};

// Une image de la passe : part (chemin parcouru, 0 à 1), lance (bras armé, 0 à 1), gagne (fête, 0 à 1), largeur (de la scène).
export type ImagePasse = { part: number; lance?: number; gagne?: number; tour?: number; largeur?: number; pas?: number; ombre?: string; panneau?: string };

export type Personnages = {
  passe(e: ImagePasse): string;
  jouerPasse(svg: SVGSVGElement, o: { part: number; pas?: number; depuis?: number; calme?: boolean; ombre?: string; panneau?: string }): () => void;
};

const racine = globalThis as unknown as { bsScenes?: Scenes; bsPersonnages?: Personnages };

export function scenes(): Scenes {
  if (!racine.bsScenes) throw new Error('bs-scenes.js non chargé');
  return racine.bsScenes;
}

export function personnages(): Personnages {
  if (!racine.bsPersonnages) throw new Error('bs-personnages.js non chargé');
  return racine.bsPersonnages;
}
