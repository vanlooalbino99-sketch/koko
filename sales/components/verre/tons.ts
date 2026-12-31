import type { VerreName } from '@/components/verre/icon';

// Couleur de chaque icône à plat de la version bleue, comme sur les images d'albino : sur l'accueil, une couleur par
// icône (le sens d'abord : réussite en vert, alerte en orange ou rouge, argent en or), dans l'application tout en
// bleu (app/bs-apparence.css). Les valeurs sont les noms des teintes de app/bs-apparence.css.
export type Ton = 'bleu' | 'ciel' | 'sarcelle' | 'vert' | 'violet' | 'orange' | 'or' | 'ardoise' | 'rouge';

const PAR_NOM: Partial<Record<VerreName, Ton>> = {
  'audio-lines': 'sarcelle', drama: 'violet', 'shield-check': 'vert', 'file-text': 'orange', 'graduation-cap': 'ciel',
  database: 'ardoise', trophy: 'or', award: 'or', crown: 'or', gem: 'violet', coins: 'or', wallet: 'or', receipt: 'ardoise',
  'credit-card': 'bleu', 'badge-check': 'vert', 'circle-check': 'vert', 'calendar-check': 'vert', 'trending-up': 'vert',
  sprout: 'vert', 'circle-alert': 'orange', 'triangle-alert': 'orange', 'circle-x': 'rouge', 'trending-down': 'rouge',
  lock: 'ardoise', 'key-round': 'ardoise', settings: 'ardoise', 'sliders-horizontal': 'ardoise', 'door-open': 'ardoise',
  phone: 'bleu', 'phone-call': 'bleu', 'phone-incoming': 'sarcelle', 'phone-outgoing': 'bleu', headset: 'bleu', headphones: 'bleu',
  mic: 'bleu', ear: 'sarcelle', 'message-circle': 'ciel', 'message-square-quote': 'ciel', 'message-circle-question-mark': 'ciel',
  mail: 'ciel', brain: 'violet', bot: 'violet', sparkles: 'violet', lightbulb: 'or', zap: 'orange', rocket: 'orange', flag: 'rouge',
  target: 'rouge', gauge: 'bleu', 'chart-line': 'bleu', 'chart-column': 'bleu', clock: 'ciel', timer: 'ciel', hourglass: 'orange',
  users: 'bleu', 'users-round': 'bleu', 'user-round': 'bleu', 'user-round-search': 'ciel', handshake: 'sarcelle',
  'heart-handshake': 'rouge', 'layout-dashboard': 'bleu', library: 'violet', 'package-open': 'orange', dumbbell: 'ardoise',
};
const ORDRE: Ton[] = ['bleu', 'sarcelle', 'violet', 'vert', 'ciel', 'orange', 'or'];

export function tonIcone(nom: VerreName): Ton {
  return PAR_NOM[nom] ?? ORDRE[[...nom].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % ORDRE.length];
}
