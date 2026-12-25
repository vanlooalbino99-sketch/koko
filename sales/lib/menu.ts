// Menu de gauche replié ou déplié (bouton de la barre du haut, demande d'albino du 2026-12-25 : « pour prendre de la
// place », au même endroit que dans le CRM). Choix gardé sur l'appareil dans un cookie, lu par le serveur pour que la
// page arrive déjà dans le bon état.
export const MENU_COOKIE = 'bs_menu';

export function lireMenuReplie(valeur: string | undefined): boolean {
  return valeur === 'replie';
}
