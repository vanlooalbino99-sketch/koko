// Réglage « mesure des visites » côté navigateur, partagé par le traceur (components/analytics/visit-tracker.tsx) et
// le bouton de la politique de cookies (components/legal/visit-measurement-toggle.tsx). À n'appeler que dans le
// navigateur.

export const VISITOR_KEY = 'bs_vid';
export const SESSION_KEY = 'bs_sid';
// « off » : la personne a coupé la mesure des visites pour ce navigateur (connectée ou non).
export const OFF_KEY = 'bs_vm';
export const MEASUREMENT_EVENT = 'bs-measurement';

export function measurementOff(): boolean {
  try {
    return localStorage.getItem(OFF_KEY) === 'off';
  } catch {
    return false;
  }
}

// Coupée : plus aucun signal, et l'identifiant du navigateur est effacé. Rallumée : un nouvel identifiant sera tiré.
export function setMeasurement(on: boolean) {
  try {
    if (on) {
      localStorage.removeItem(OFF_KEY);
    } else {
      localStorage.setItem(OFF_KEY, 'off');
      localStorage.removeItem(VISITOR_KEY);
      sessionStorage.removeItem(SESSION_KEY);
    }
  } catch {}
  window.dispatchEvent(new Event(MEASUREMENT_EVENT));
}

// Global Privacy Control ou Do Not Track : un visiteur anonyme n'est pas compté, et rien n'est gardé dans son navigateur.
export function browserAsksNotToTrack(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.globalPrivacyControl === true || navigator.doNotTrack === '1';
}
