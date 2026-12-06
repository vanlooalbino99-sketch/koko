import type { Avatar } from './catalog.ts';

// Portrait d'un prospect en SVG : lumière douce, volumes, tenue du métier et expression de l'humeur. Le même code
// dessine l'image servie par /api/avatars et le visage animé de l'écran d'appel (bouche et paupières pilotées
// par la voix). Changer le dessin : incrémenter la version pour que les navigateurs rechargent les images.
export const AVATAR_RENDER_VERSION = 1;

export const MOODS = ['neutral', 'smile', 'laugh', 'skeptical', 'doubt', 'busy', 'annoyed', 'angry', 'tired'] as const;
export type Mood = (typeof MOODS)[number];
export const OUTFITS = ['suit', 'shirt', 'polo', 'sweater', 'tee', 'hoodie', 'workwear', 'coat', 'chef', 'blouse'] as const;
export type Outfit = (typeof OUTFITS)[number];

// Adresse de l'image servie par /api/avatars : elle change avec le dessin, les navigateurs la gardent en cache sinon.
export function avatarUrl(id: number, outfit: Outfit, mood: Mood): string {
  return `/api/avatars/${id}?outfit=${outfit}&mood=${mood}&v=${AVATAR_RENDER_VERSION}`;
}

type Skin = { light: string; base: string; shade: string; deep: string; lip: string; blush: string };
const SKINS: Skin[] = [
  { light: '#FFF0E6', base: '#F7DCCB', shade: '#EBC2AB', deep: '#C98F75', lip: '#D4867E', blush: '#F09A93' },
  { light: '#FBE5D3', base: '#F0CBAE', shade: '#E1AF90', deep: '#BF8564', lip: '#C9786C', blush: '#EC9283' },
  { light: '#F4D3B6', base: '#E5B892', shade: '#D49E77', deep: '#B07651', lip: '#BA6C5E', blush: '#E08A72' },
  { light: '#E8BF98', base: '#D6A27A', shade: '#C2885F', deep: '#9A6340', lip: '#A85E4D', blush: '#D27B60' },
  { light: '#D29E74', base: '#BE865D', shade: '#A87048', deep: '#7F4F2E', lip: '#92533F', blush: '#C06A4C' },
  { light: '#B4825C', base: '#9C6B47', shade: '#865735', deep: '#603A22', lip: '#744131', blush: '#A85A3E' },
  { light: '#91654A', base: '#7A5035', shade: '#663F27', deep: '#45281A', lip: '#5C3225', blush: '#8C4A33' },
  { light: '#714D38', base: '#5A3A27', shade: '#4A2E1E', deep: '#2F1C12', lip: '#46271C', blush: '#6E3A28' },
];
const HAIRS = [
  { base: '#1E1A1D', hi: '#4A4247', dark: '#0E0B0D' },
  { base: '#3A2820', hi: '#654636', dark: '#211611' },
  { base: '#5E412F', hi: '#8E6A50', dark: '#3A271B' },
  { base: '#7E4128', hi: '#B06A45', dark: '#4E2615' },
  { base: '#A9825A', hi: '#D2B183', dark: '#6F5233' },
  { base: '#D2B27C', hi: '#EFDDB2', dark: '#9C7C4C' },
  { base: '#8F8F96', hi: '#C4C4CA', dark: '#5E5E66' },
  { base: '#D3D3D8', hi: '#F4F4F6', dark: '#9C9CA4' },
];
const IRIS = ['#5B3A24', '#2E211A', '#7A6533', '#46775A', '#4C7DAE', '#6A7C8C'];
const BACKGROUNDS: [string, string][] = [
  ['#F1F3FF', '#D6DDFD'],
  ['#F6F0FF', '#E2D4FB'],
  ['#FEF1F7', '#F6D3E5'],
  ['#FFF4EB', '#F8D9C2'],
  ['#EEF9F3', '#CBE9DA'],
  ['#EDF6FC', '#C9E1F2'],
  ['#F8F4EC', '#E6DCC6'],
  ['#F3F4F8', '#D9DCE5'],
];
const OUTFIT_COLORS: Record<Outfit, string[]> = {
  suit: ['#1F2B46', '#2D3038', '#4B515E', '#3D3029'],
  shirt: ['#F4F6FA', '#D6E4F5', '#F2DCE2', '#DFE8DA'],
  polo: ['#1F3A6B', '#2E6B4F', '#A8363A', '#EEF0F3'],
  sweater: ['#8C909A', '#283655', '#6B2E3A', '#B08B5B'],
  tee: ['#F3F3F3', '#25272C', '#9A9DA5', '#5E6B4A'],
  hoodie: ['#8F939C', '#2A2D33', '#2B3A5C', '#7A2F3A'],
  workwear: ['#26375A', '#D9652A', '#6E6A4E', '#33363D'],
  coat: ['#FBFCFE', '#FBFCFE', '#FBFCFE', '#FBFCFE'],
  chef: ['#FCFCFB', '#FCFCFB', '#1F2024', '#FCFCFB'],
  blouse: ['#F4EEE3', '#EBC9CF', '#CFE0F2', '#2F6B5E'],
};
const TIES = ['#7A1F2B', '#1F3A6B', '#2F6B5E', '#5B2A6B'];

export type RenderOptions = {
  outfit: Outfit;
  mood: Mood;
  // Préfixe des identifiants internes (dégradés, filtres) quand plusieurs portraits sont dans la même page.
  prefix?: string;
  // Portrait animé de l'appel : bouche qui s'ouvre avec la voix et paupières qui clignent.
  live?: boolean;
  title?: string;
};

type Geo = { W: number; T: number; M: number; C: number; jaw: number; chin: number; E: number; Mo: number; n: number; mw: number };

function geometry(a: Avatar): Geo {
  const f = a.gender === 'female';
  const W = (f ? [37, 39, 35.5, 38] : [39, 41, 37.5, 40.5])[a.face];
  const T = a.face === 2 ? 36 : 39;
  const C = (f ? 134 : 137) + (a.face === 2 ? 4 : a.face === 1 ? -3 : 0);
  const E = f ? 92 : 93;
  return {
    W,
    T,
    M: 92,
    C,
    jaw: (f ? [0.8, 0.88, 0.76, 0.88] : [0.86, 0.92, 0.82, 0.97])[a.face],
    chin: (f ? [0.3, 0.36, 0.28, 0.4] : [0.36, 0.42, 0.33, 0.5])[a.face],
    E,
    Mo: E + 27,
    n: f ? 12.5 : 15,
    mw: f ? 8.6 : 9.4,
  };
}

const r1 = (v: number) => Math.round(v * 10) / 10;
// Gabarit de chemin : les nombres sont arrondis au dixième pour garder l'image légère.
function d(strings: TemplateStringsArray, ...values: number[]): string {
  return strings.reduce((out, s, i) => out + s + (i < values.length ? r1(values[i]) : ''), '');
}

function headPath(g: Geo): string {
  const { W, T, M, C, jaw, chin } = g;
  return d`M100 ${T}C${100 + W * 0.62} ${T} ${100 + W} ${T + 24} ${100 + W} ${M}C${100 + W} ${M + 20} ${100 + W * jaw} ${C - 16} ${100 + W * chin} ${C - 4}Q100 ${C + 3} ${100 - W * chin} ${C - 4}C${100 - W * jaw} ${C - 16} ${100 - W} ${M + 20} ${100 - W} ${M}C${100 - W} ${T + 24} ${100 - W * 0.62} ${T} 100 ${T}Z`;
}

// ─── Tenue ───────────────────────────────────────────────────────────────────

type Neckline = 'crew' | 'v' | 'deepv' | 'high';

function bodyPath(n: number, neck: Neckline): string {
  const l = 100 - n - 4;
  const rr = 100 + n + 4;
  const line =
    neck === 'crew' ? d`Q100 166 ${rr} 150` : neck === 'v' ? d`L100 172L${rr} 150` : neck === 'deepv' ? d`L100 184L${rr} 150` : d`Q100 156 ${rr} 150`;
  return d`M16 200C18 176 44 160 74 154C80 153 ${l - 2} 151 ${l} 150` + line + d`C${rr + 2} 151 120 153 126 154C156 160 182 176 184 200Z`;
}

function outfitLayer(a: Avatar, g: Geo, outfit: Outfit, p: string): string {
  const color = OUTFIT_COLORS[outfit][a.tint % 4];
  const n = g.n;
  const female = a.gender === 'female';
  const grad = (id: string, c: string) =>
    `<linearGradient id="${p}${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(c, '#ffffff', 0.14)}"/><stop offset="1" stop-color="${mix(c, '#000000', 0.16)}"/></linearGradient>`;
  const body = (neck: Neckline, fill: string) => `<path d="${bodyPath(n, neck)}" fill="${fill}"/>`;
  const shoulderShade = `<path d="M16 200C18 176 44 160 74 154C60 162 46 176 42 200Z" fill="#000" opacity=".1"/><path d="M184 200C182 176 156 160 126 154C140 162 154 176 158 200Z" fill="#000" opacity=".1"/>`;
  const collarPoints = (c: string, open = false) => {
    const tip = open ? 8 : 2;
    return `<path d="${d`M${100 - n - 3} 145L${100 - tip} ${open ? 165 : 158}L${100 - n + 2} ${open ? 168 : 163}L${100 - n - 8} 153Z`}" fill="${c}" stroke="${mix(c, '#000', 0.18)}" stroke-width=".6"/><path d="${d`M${100 + n + 3} 145L${100 + tip} ${open ? 165 : 158}L${100 + n - 2} ${open ? 168 : 163}L${100 + n + 8} 153Z`}" fill="${c}" stroke="${mix(c, '#000', 0.18)}" stroke-width=".6"/>`;
  };
  const buttons = (xs: number[], ys: number[], c: string) =>
    xs.flatMap((x) => ys.map((y) => `<circle cx="${x}" cy="${y}" r="1.4" fill="${c}" opacity=".9"/>`)).join('');

  switch (outfit) {
    case 'suit': {
      const shirt = a.tint % 2 ? '#DCE6F5' : '#F7F8FB';
      const tie = !female && a.tint !== 3 ? `<path d="M97 157.5L103 157.5L104.4 162.5L101.8 165L105.4 187L100 194L94.6 187L98.2 165L95.6 162.5Z" fill="${TIES[(a.id >> 2) % 4]}"/><path d="M97 157.5L103 157.5L102 161.5L98 161.5Z" fill="#000" opacity=".18"/>` : '';
      const inner = female ? body('crew', '#F4EEE3') : body('high', shirt);
      return `<defs>${grad('cloth', color)}</defs>${inner}${female ? '' : collarPoints(shirt)}${tie}<path d="${bodyPath(n, 'deepv')}" fill="url(#${p}cloth)"/><path d="${d`M${100 - n - 4} 150L100 184L96 189L80 165L${100 - n - 10} 152Z`}" fill="${mix(color, '#000', 0.22)}"/><path d="${d`M${100 + n + 4} 150L100 184L104 189L120 165L${100 + n + 10} 152Z`}" fill="${mix(color, '#000', 0.22)}"/><path d="M118 178L130 176" stroke="${mix(color, '#fff', 0.25)}" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>${shoulderShade}`;
    }
    case 'shirt':
      return `<defs>${grad('cloth', color)}</defs>${body('v', `url(#${p}cloth)`)}${collarPoints(color, true)}<path d="M100 172L100 200" stroke="${mix(color, '#000', 0.15)}" stroke-width=".8"/>${buttons([101.8], [180, 191], mix(color, '#000', 0.25))}${shoulderShade}`;
    case 'polo':
      return `<defs>${grad('cloth', color)}</defs>${body('v', `url(#${p}cloth)`)}<path d="M100 166L100 184" stroke="${mix(color, '#000', 0.2)}" stroke-width=".8"/>${collarPoints(mix(color, '#fff', 0.06), true)}${buttons([101.8], [172, 179], mix(color, '#fff', 0.55))}${shoulderShade}`;
    case 'sweater':
      return `<defs>${grad('cloth', color)}</defs>${female ? '' : body('high', '#EEF1F6')}${female ? '' : collarPoints('#EEF1F6')}${body('crew', `url(#${p}cloth)`)}<path d="${d`M${100 - n - 4} 150Q100 166 ${100 + n + 4} 150`}" fill="none" stroke="${mix(color, '#000', 0.2)}" stroke-width="3.2"/>${shoulderShade}`;
    case 'tee':
      return `<defs>${grad('cloth', color)}</defs>${body('crew', `url(#${p}cloth)`)}<path d="${d`M${100 - n - 4} 150Q100 166 ${100 + n + 4} 150`}" fill="none" stroke="${mix(color, '#000', 0.14)}" stroke-width="1.8"/>${shoulderShade}`;
    case 'hoodie':
      return `<defs>${grad('cloth', color)}</defs>${body('crew', `url(#${p}cloth)`)}<path d="${d`M${100 - n - 14} 152C${100 - n - 8} 166 ${100 + n + 8} 166 ${100 + n + 14} 152C${100 + n + 6} 160 ${100 - n - 6} 160 ${100 - n - 14} 152Z`}" fill="${mix(color, '#000', 0.2)}"/><path d="M93 161L91 186M107 161L109 186" stroke="${mix(color, '#fff', 0.6)}" stroke-width="1.5" stroke-linecap="round"/>${shoulderShade}`;
    case 'workwear': {
      const stripe = a.tint === 1 || a.tint === 0 ? `<path d="M30 186L170 186L171 192L29 192Z" fill="#D7DBE0" opacity=".9"/><path d="M30 188.6L170 188.6" stroke="#FFFFFF" stroke-width=".8" opacity=".8"/>` : '';
      return `<defs>${grad('cloth', color)}</defs>${body('high', `url(#${p}cloth)`)}<path d="${d`M${100 - n - 7} 146Q100 154 ${100 + n + 7} 146L${100 + n + 6} 157Q100 165 ${100 - n - 6} 157Z`}" fill="${mix(color, '#000', 0.22)}"/><path d="M100 161L100 200" stroke="${mix(color, '#000', 0.35)}" stroke-width="1.2"/><rect x="98.6" y="163" width="2.8" height="5" rx="1" fill="#C9CDD3"/><path d="M76 170L92 170L92 182L76 182Z" fill="${mix(color, '#000', 0.12)}"/><path d="M75 169L93 169L93 173L75 173Z" fill="${mix(color, '#000', 0.25)}"/>${stripe}${shoulderShade}`;
    }
    case 'coat': {
      const scrub = ['#BFD8EE', '#9FCBC4', '#C9D6F0', '#E6EEF8'][a.tint];
      return `${body('high', scrub)}<defs>${grad('cloth', color)}</defs><path d="${bodyPath(n, 'deepv')}" fill="url(#${p}cloth)" stroke="#DCE1EA" stroke-width=".6"/><path d="${d`M${100 - n - 4} 150L100 184L97 190L82 166L${100 - n - 10} 152Z`}" fill="#EEF1F6"/><path d="${d`M${100 + n + 4} 150L100 184L103 190L118 166L${100 + n + 10} 152Z`}" fill="#EEF1F6"/><path d="${d`M${100 - n - 6} 149C${100 - n - 9} 166 84 176 87 190`}" fill="none" stroke="#3C4048" stroke-width="2.2" stroke-linecap="round"/><path d="${d`M${100 + n + 6} 149C${100 + n + 9} 164 116 172 114 182`}" fill="none" stroke="#3C4048" stroke-width="2.2" stroke-linecap="round"/><circle cx="114" cy="185" r="3.8" fill="#AEB4BE" stroke="#6C727C" stroke-width="1"/><path d="M122 172L122 186" stroke="#3457F5" stroke-width="1.8" stroke-linecap="round"/><path d="M118 176L132 176" stroke="#DCE1EA" stroke-width="1"/>`;
    }
    case 'chef': {
      const knot = a.tint === 1 ? `<path d="${d`M${100 - n} 150Q100 160 ${100 + n} 150L${100 + n - 2} 156Q100 165 ${100 - n + 2} 156Z`}" fill="#C2353B"/>` : '';
      return `<defs>${grad('cloth', color)}</defs>${body('high', `url(#${p}cloth)`)}<path d="${d`M${100 - n - 6} 146Q100 153 ${100 + n + 6} 146L${100 + n + 5} 154Q100 161 ${100 - n - 5} 154Z`}" fill="${mix(color, '#000', 0.08)}"/>${knot}${buttons([90, 110], [170, 181, 192], color === '#1F2024' ? '#E8E8E8' : '#9097A3')}<path d="M100 158L114 200" stroke="${mix(color, '#000', 0.12)}" stroke-width=".9"/>${shoulderShade}`;
    }
    case 'blouse': {
      const necklace = a.tint % 2 === 0 ? `<path d="${d`M${100 - n + 1} 150Q100 168 ${100 + n - 1} 150`}" fill="none" stroke="#D2AE5A" stroke-width=".9"/><circle cx="100" cy="159.5" r="1.6" fill="#E3C371"/>` : '';
      return `<defs>${grad('cloth', color)}</defs>${body('v', `url(#${p}cloth)`)}<path d="${d`M${100 - n - 4} 150L100 172L${100 + n + 4} 150`}" fill="none" stroke="${mix(color, '#000', 0.12)}" stroke-width="1.6"/>${necklace}${shoulderShade}`;
    }
  }
}

// ─── Cheveux ─────────────────────────────────────────────────────────────────

// Calotte courte : du haut du crâne (top) à la ligne du front (H), descendant en pattes jusqu'à sideY.
function capPath(g: Geo, top: number, H: number, sideY: number, widen = 0): string {
  const { W, T } = g;
  const w = W + widen;
  return d`M${100 - w - 1.5} ${sideY}C${100 - w - 3.5} ${T + 20} ${100 - w * 0.62} ${top} 100 ${top}C${100 + w * 0.62} ${top} ${100 + w + 3.5} ${T + 20} ${100 + w + 1.5} ${sideY}L${100 + W - 3} ${sideY}C${100 + W - 4} ${H + 8} ${100 + W * 0.7} ${H + 1} ${100 + W * 0.42} ${H}C${100 + W * 0.15} ${H - 1.5} ${100 - W * 0.15} ${H - 1.5} ${100 - W * 0.42} ${H}C${100 - W * 0.7} ${H + 1} ${100 - W + 4} ${H + 8} ${100 - W + 3} ${sideY}Z`;
}

// Mèches longues qui encadrent le visage, raie en px, jusqu'à la hauteur bottom.
function curtainPath(g: Geo, top: number, px: number, bottom: number, fringe = 0): string {
  const { W, T, E } = g;
  return d`M${px} ${top}C${100 + W * 0.72} ${top} ${100 + W + 5} ${T + 18} ${100 + W + 4} ${E + 6}C${100 + W + 4} ${E + 26} ${100 + W + 7} ${bottom - 14} ${100 + W + 9} ${bottom}L${100 + W + 1} ${bottom - 6}C${100 + W - 2} ${bottom - 24} ${100 + W - 1} ${E + 8} ${100 + W - 3} ${E - 4}C${100 + W - 5} ${T + 26} ${100 + W * 0.5} ${T + 16 + fringe * 0.4} ${px} ${T + 14 + fringe}C${100 - W * 0.5} ${T + 16 + fringe * 0.4} ${100 - W + 5} ${T + 26} ${100 - W + 3} ${E - 4}C${100 - W + 1} ${E + 8} ${100 - W + 2} ${bottom - 24} ${100 - W - 1} ${bottom - 6}L${100 - W - 9} ${bottom}C${100 - W - 7} ${bottom - 14} ${100 - W - 4} ${E + 26} ${100 - W - 4} ${E + 6}C${100 - W - 5} ${T + 18} ${100 - W * 0.72} ${top} ${px} ${top}Z`;
}

function backHairPath(g: Geo, bottom: number, spread: number, top: number): string {
  const { W, T } = g;
  return d`M${100 - W - 4} ${T + 30}C${100 - W - spread} ${T + 70} ${100 - W - spread + 2} ${bottom - 18} ${100 - W - spread - 4} ${bottom}Q100 ${bottom + 8} ${100 + W + spread + 4} ${bottom}C${100 + W + spread - 2} ${bottom - 18} ${100 + W + spread} ${T + 70} ${100 + W + 4} ${T + 30}C${100 + W} ${top} ${100 - W} ${top} ${100 - W - 4} ${T + 30}Z`;
}

// Contour bosselé (boucles) le long du haut d'une calotte.
function curlsAlong(g: Geo, top: number, radius: number, count: number, spreadW: number, fill: string, shade: string): string {
  const out: string[] = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const ang = Math.PI * (1 - t);
    const x = 100 + Math.cos(ang) * (spreadW + 2);
    const y = g.T + 26 - Math.sin(ang) * (g.T + 26 - top);
    out.push(`<circle cx="${r1(x)}" cy="${r1(y)}" r="${radius}" fill="${fill}"/><path d="${d`M${x - radius * 0.6} ${y + radius * 0.2}q${radius * 0.6} ${-radius * 0.9} ${radius * 1.2} 0`}" fill="none" stroke="${shade}" stroke-width=".8" opacity=".55"/>`);
  }
  return out.join('');
}

type HairLayers = { back: string; front: string };

function hairLayers(a: Avatar, g: Geo, p: string): HairLayers {
  const h = HAIRS[a.hairColor];
  const { W, T, E, C } = g;
  const fill = `url(#${p}hair)`;
  const part = (x: number, y1: number, y2: number) => `<path d="${d`M${x} ${y1}Q${x - 0.6} ${(y1 + y2) / 2} ${x - 0.2} ${y2}`}" fill="none" stroke="${h.dark}" stroke-width="1.1" opacity=".55"/>`;
  const sheen = (x: number, y: number, w: number) => `<path d="${d`M${x - w} ${y + 6}Q${x} ${y - 3} ${x + w} ${y + 4}`}" fill="none" stroke="${h.hi}" stroke-width="3.2" stroke-linecap="round" opacity=".38"/>`;
  const strands = (paths: string[]) => paths.map((s) => `<path d="${s}" fill="none" stroke="${h.dark}" stroke-width=".7" opacity=".4"/>`).join('');
  const texture = `url(#${p}curl)`;

  switch (a.hair) {
    // Hommes
    case 'crop':
      return { back: '', front: `<path d="${capPath(g, T - 5, T + 15, E + 1)}" fill="${fill}"/>${sheen(96, T - 1, 14)}` };
    case 'buzz':
      return { back: '', front: `<path d="${capPath(g, T - 2, T + 16, E - 2)}" fill="${h.base}" opacity=".78"/><path d="${capPath(g, T - 2, T + 16, E - 2)}" fill="url(#${p}stubble)" opacity=".5"/>` };
    case 'side_part': {
      const px = 100 - W * 0.38;
      return {
        back: '',
        front: `<path d="${capPath(g, T - 9, T + 15, E + 1)}" fill="${fill}"/><path d="${d`M${px} ${T - 6}C${100 + W * 0.2} ${T - 10} ${100 + W * 0.85} ${T - 2} ${100 + W + 2} ${T + 22}C${100 + W * 0.6} ${T + 10} ${100 + W * 0.15} ${T + 9} ${px - 2} ${T + 15}Z`}" fill="${fill}"/>${part(px, T - 6, T + 14)}${sheen(108, T - 4, 13)}`,
      };
    }
    case 'quiff':
      return {
        back: '',
        front: `<path d="${capPath(g, T - 6, T + 14, E)}" fill="${fill}"/><path d="${d`M${100 - W * 0.55} ${T + 12}C${100 - W * 0.6} ${T - 14} ${100 + W * 0.2} ${T - 22} ${100 + W * 0.7} ${T - 6}C${100 + W * 0.45} ${T - 10} ${100 + W * 0.1} ${T - 8} ${100 - W * 0.1} ${T + 2}C${100 - W * 0.3} ${T + 6} ${100 - W * 0.45} ${T + 10} ${100 - W * 0.55} ${T + 12}Z`}" fill="${fill}"/>${strands([d`M${100 - W * 0.3} ${T + 4}C${100 - W * 0.2} ${T - 10} ${100 + W * 0.2} ${T - 15} ${100 + W * 0.5} ${T - 6}`])}${sheen(100, T - 9, 10)}`,
      };
    case 'curly_top':
      return {
        back: '',
        front: `<path d="${capPath(g, T - 7, T + 14, E)}" fill="${fill}"/>${curlsAlong(g, T - 9, 6, 10, W - 1, h.base, h.dark)}<path d="${capPath(g, T - 7, T + 14, E)}" fill="${texture}" opacity=".9"/>`,
      };
    case 'afro_short':
      return {
        back: '',
        front: `<path d="${capPath(g, T - 13, T + 13, E, 4)}" fill="${fill}"/><path d="${capPath(g, T - 13, T + 13, E, 4)}" fill="${texture}"/>${curlsAlong(g, T - 15, 4.2, 14, W + 3, h.base, h.dark)}`,
      };
    case 'bald':
      return {
        back: '',
        front: `<path d="${d`M${100 - W - 1.5} ${E + 1}C${100 - W - 3} ${E - 14} ${100 - W - 1} ${T + 28} ${100 - W + 5} ${T + 24}L${100 - W + 5} ${T + 34}C${100 - W + 3} ${E - 12} ${100 - W + 3} ${E - 4} ${100 - W + 3} ${E + 1}Z`}" fill="${fill}"/><path d="${d`M${100 + W + 1.5} ${E + 1}C${100 + W + 3} ${E - 14} ${100 + W + 1} ${T + 28} ${100 + W - 5} ${T + 24}L${100 + W - 5} ${T + 34}C${100 + W - 3} ${E - 12} ${100 + W - 3} ${E - 4} ${100 + W - 3} ${E + 1}Z`}" fill="${fill}"/><ellipse cx="90" cy="${T + 11}" rx="13" ry="7" fill="#fff" opacity=".22" transform="rotate(-18 90 ${T + 11})"/>`,
      };
    case 'receding': {
      const H = T + 16;
      const top = T - 3;
      const path = d`M${100 - W - 1.5} ${E + 1}C${100 - W - 3.5} ${T + 20} ${100 - W * 0.62} ${top} 100 ${top}C${100 + W * 0.62} ${top} ${100 + W + 3.5} ${T + 20} ${100 + W + 1.5} ${E + 1}L${100 + W - 3} ${E + 1}C${100 + W - 4} ${T + 24} ${100 + W * 0.72} ${T + 10} ${100 + W * 0.5} ${T + 8}C${100 + W * 0.3} ${T + 8} ${100 + W * 0.15} ${H} 100 ${H}C${100 - W * 0.15} ${H} ${100 - W * 0.3} ${T + 8} ${100 - W * 0.5} ${T + 8}C${100 - W * 0.72} ${T + 10} ${100 - W + 4} ${T + 24} ${100 - W + 3} ${E + 1}Z`;
      return { back: '', front: `<path d="${path}" fill="${fill}"/>${sheen(100, T, 8)}` };
    }
    case 'man_bun':
      return {
        back: `<circle cx="100" cy="${T - 8}" r="9" fill="${fill}"/><path d="${d`M92 ${T - 4}Q100 ${T - 1} 108 ${T - 4}`}" stroke="${h.dark}" stroke-width="1.6" fill="none"/>`,
        front: `<path d="${capPath(g, T - 4, T + 15, E + 3, 1)}" fill="${fill}"/>${strands([d`M${100 - W * 0.6} ${T + 8}Q100 ${T - 6} ${100 + W * 0.6} ${T + 8}`, d`M${100 - W * 0.3} ${T + 12}Q100 ${T - 2} ${100 + W * 0.3} ${T + 12}`])}`,
      };
    case 'wavy_medium':
      return {
        back: `<path d="${backHairPath(g, E + 22, 7, T - 12)}" fill="${h.dark}"/>`,
        front: `<path d="${curtainPath(g, T - 8, 100 - W * 0.3, E + 16, 4)}" fill="${fill}"/>${part(100 - W * 0.3, T - 6, T + 16)}${sheen(110, T - 3, 12)}`,
      };
    // Femmes
    case 'long':
    case 'wavy': {
      const px = a.id % 3 === 0 ? 100 : 100 - W * 0.3;
      const waves =
        a.hair === 'wavy'
          ? strands([
              d`M${100 - W - 2} ${E + 10}q-4 8 0 16t0 16`,
              d`M${100 + W + 2} ${E + 10}q4 8 0 16t0 16`,
              d`M${100 - W + 1} ${E + 4}q-3 9 1 18`,
              d`M${100 + W - 1} ${E + 4}q3 9 -1 18`,
            ])
          : strands([d`M${100 - W - 1} ${E + 2}C${100 - W - 2} ${E + 22} ${100 - W - 4} ${C} ${100 - W - 6} ${C + 18}`, d`M${100 + W + 1} ${E + 2}C${100 + W + 2} ${E + 22} ${100 + W + 4} ${C} ${100 + W + 6} ${C + 18}`]);
      return {
        back: `<path d="${backHairPath(g, 178, a.hair === 'wavy' ? 14 : 10, T - 12)}" fill="${h.dark}"/>`,
        front: `<path d="${curtainPath(g, T - 7, px, C + 20, px === 100 ? 0 : 5)}" fill="${fill}"/>${part(px, T - 5, T + 14)}${waves}${sheen(px === 100 ? 86 : 112, T - 2, 12)}`,
      };
    }
    case 'shoulder': {
      const px = 100 + W * 0.3;
      return {
        back: `<path d="${backHairPath(g, 160, 9, T - 12)}" fill="${h.dark}"/>`,
        front: `<path d="${curtainPath(g, T - 7, px, C + 8, 6)}" fill="${fill}"/>${part(px, T - 5, T + 14)}${sheen(88, T - 1, 12)}`,
      };
    }
    case 'bob':
      return {
        back: `<path d="${backHairPath(g, C + 4, 9, T - 12)}" fill="${h.dark}"/>`,
        front: `<path d="${curtainPath(g, T - 8, 100 - W * 0.25, C - 2, 9)}" fill="${fill}"/><path d="${d`M${100 - W - 7} ${C - 4}Q${100 - W + 2} ${C + 2} ${100 - W + 2} ${C - 8}M${100 + W + 7} ${C - 4}Q${100 + W - 2} ${C + 2} ${100 + W - 2} ${C - 8}`}" fill="none" stroke="${h.dark}" stroke-width="1" opacity=".5"/>${sheen(110, T - 3, 13)}`,
      };
    case 'bun':
      return {
        back: `<circle cx="100" cy="${T - 10}" r="12" fill="${fill}"/><path d="${d`M90 ${T - 13}Q100 ${T - 20} 110 ${T - 13}`}" stroke="${h.hi}" stroke-width="1.6" fill="none" opacity=".45"/>`,
        front: `<path d="${capPath(g, T - 4, T + 15, E - 2)}" fill="${fill}"/>${part(100, T - 3, T + 14)}${strands([d`M${100 - W * 0.8} ${T + 10}Q${100 - W * 0.4} ${T} 100 ${T - 3}`, d`M${100 + W * 0.8} ${T + 10}Q${100 + W * 0.4} ${T} 100 ${T - 3}`])}<path d="${d`M${100 - W + 2} ${T + 20}q-3 10 0 20`}" fill="none" stroke="${h.base}" stroke-width="1.4" opacity=".9"/>`,
      };
    case 'ponytail':
      return {
        back: `<path d="${d`M${100 + W - 8} ${T + 8}C${100 + W + 16} ${T + 10} ${100 + W + 20} ${E + 30} ${100 + W + 10} ${C + 24}C${100 + W + 6} ${E + 34} ${100 + W + 4} ${T + 30} ${100 + W - 10} ${T + 16}Z`}" fill="${h.dark}"/>`,
        front: `<path d="${capPath(g, T - 5, T + 15, E - 2)}" fill="${fill}"/>${strands([d`M${100 - W * 0.85} ${T + 12}Q${100 - W * 0.2} ${T - 2} ${100 + W * 0.7} ${T + 4}`, d`M${100 - W * 0.4} ${T + 13}Q${100 + W * 0.1} ${T + 2} ${100 + W * 0.75} ${T + 8}`])}${sheen(92, T - 1, 12)}`,
      };
    case 'pixie':
      return {
        back: '',
        front: `<path d="${capPath(g, T - 7, T + 16, E - 4, 1)}" fill="${fill}"/><path d="${d`M${100 - W * 0.6} ${T - 2}C${100 - W * 0.1} ${T - 6} ${100 + W * 0.7} ${T + 2} ${100 + W * 0.9} ${T + 24}C${100 + W * 0.55} ${T + 16} ${100 + W * 0.1} ${T + 15} ${100 - W * 0.55} ${T + 19}C${100 - W * 0.7} ${T + 12} ${100 - W * 0.75} ${T + 4} ${100 - W * 0.6} ${T - 2}Z`}" fill="${fill}"/>${sheen(104, T - 3, 12)}`,
      };
    case 'curly':
      return {
        back: `<path d="${backHairPath(g, 170, 18, T - 18)}" fill="${h.dark}"/><path d="${backHairPath(g, 170, 18, T - 18)}" fill="${texture}"/>`,
        front: `<path d="${curtainPath(g, T - 10, 100, C + 12, 2)}" fill="${fill}"/><path d="${curtainPath(g, T - 10, 100, C + 12, 2)}" fill="${texture}"/>${curlsAlong(g, T - 12, 5.5, 12, W + 4, h.base, h.dark)}`,
      };
    case 'afro':
      return {
        back: `<ellipse cx="100" cy="${T + 30}" rx="${W + 24}" ry="${W + 20}" fill="${h.base}"/><ellipse cx="100" cy="${T + 30}" rx="${W + 24}" ry="${W + 20}" fill="${texture}"/>`,
        front: `<path d="${capPath(g, T - 10, T + 14, E - 6, 3)}" fill="${fill}"/><path d="${capPath(g, T - 10, T + 14, E - 6, 3)}" fill="${texture}"/>`,
      };
    case 'braids': {
      const braid = (x: number) =>
        Array.from({ length: 9 }, (_, i) => `<ellipse cx="${r1(x)}" cy="${r1(E + i * 8)}" rx="3.2" ry="4.4" fill="${h.base}" stroke="${h.dark}" stroke-width=".8"/>`).join('');
      return {
        back: `<path d="${backHairPath(g, 182, 8, T - 10)}" fill="${h.dark}"/>${braid(100 - W - 6)}${braid(100 + W + 6)}`,
        front: `<path d="${capPath(g, T - 5, T + 14, E - 2, 1)}" fill="${fill}"/>${strands([d`M${100 - W * 0.5} ${T + 10}Q${100 - W * 0.2} ${T - 2} 100 ${T - 4}`, d`M${100 + W * 0.5} ${T + 10}Q${100 + W * 0.2} ${T - 2} 100 ${T - 4}`, d`M100 ${T - 4}L100 ${T + 13}`])}${braid(100 - W - 3)}${braid(100 + W + 3)}`,
      };
    }
  }
}

// ─── Visage ──────────────────────────────────────────────────────────────────

function brows(a: Avatar, g: Geo, mood: Mood, color: string): string {
  const { E } = g;
  const w = [1.7, 2.3, 3][a.brows] * (a.gender === 'female' ? 0.82 : 1);
  // Décalage vertical (côté nez, sommet, côté oreille) de chaque sourcil selon l'humeur.
  const shift: Record<Mood, [number, number, number, number, number, number]> = {
    neutral: [0, 0, 0, 0, 0, 0],
    smile: [-0.6, -0.8, -0.4, -0.6, -0.8, -0.4],
    laugh: [-1.4, -1.6, -0.8, -1.4, -1.6, -0.8],
    skeptical: [-2.4, -3.4, -2, 1.2, 0.8, 0.4],
    doubt: [-2.2, -1.2, 0.4, -0.8, -0.2, 0.2],
    busy: [1.2, 0.4, 0, 1.2, 0.4, 0],
    annoyed: [2.6, 0.8, -0.6, 2.6, 0.8, -0.6],
    angry: [4.2, 1.4, -1.6, 4.2, 1.4, -1.6],
    tired: [-1.8, -0.2, 1.4, -1.8, -0.2, 1.4],
  };
  const [li, lp, lo, ri, rp, ro] = shift[mood];
  const y = E - 10.5;
  const left = d`M${100 - 7.5} ${y + li}Q${100 - 16} ${y - 3 + lp} ${100 - 24} ${y + 0.8 + lo}`;
  const right = d`M${100 + 7.5} ${y + ri}Q${100 + 16} ${y - 3 + rp} ${100 + 24} ${y + 0.8 + ro}`;
  return `<path d="${left}" fill="none" stroke="${color}" stroke-width="${r1(w)}" stroke-linecap="round"/><path d="${right}" fill="none" stroke="${color}" stroke-width="${r1(w)}" stroke-linecap="round"/>`;
}

function eye(a: Avatar, g: Geo, x: number, mood: Mood, s: Skin, p: string, side: -1 | 1): string {
  const { E } = g;
  const f = a.gender === 'female';
  const rx = f ? 6.3 : 6;
  const lash = '#24191A';
  if (mood === 'laugh') {
    return `<path d="${d`M${x - 6} ${E + 1.2}Q${x} ${E - 4.4} ${x + 6} ${E + 1.2}`}" fill="none" stroke="${lash}" stroke-width="${f ? 2 : 1.6}" stroke-linecap="round"/>`;
  }
  const ry = mood === 'smile' ? 3 : mood === 'angry' || mood === 'annoyed' ? 3.2 : mood === 'skeptical' && side === 1 ? 3.1 : 3.9;
  const look = mood === 'doubt' ? 1.6 : mood === 'skeptical' ? 0.8 : 0;
  const lookY = mood === 'doubt' ? -0.8 : 0;
  const ix = x + look;
  const iy = E + 0.2 + lookY;
  const lid = mood === 'tired' ? 2.6 : mood === 'busy' ? 1 : 0;
  const angryTilt = mood === 'angry' ? 1.6 : mood === 'annoyed' ? 0.9 : 0;
  const inner = x - side * rx;
  const outer = x + side * rx;
  return [
    `<clipPath id="${p}eye${side}"><ellipse cx="${x}" cy="${E}" rx="${rx}" ry="${ry}"/></clipPath>`,
    `<ellipse cx="${x}" cy="${E}" rx="${rx}" ry="${ry}" fill="#FBFAF8"/>`,
    `<g clip-path="url(#${p}eye${side})"><circle cx="${r1(ix)}" cy="${r1(iy)}" r="3.2" fill="url(#${p}iris)"/><circle cx="${r1(ix)}" cy="${r1(iy)}" r="1.5" fill="#120E12"/><circle cx="${r1(ix + 1.1)}" cy="${r1(iy - 1.2)}" r=".95" fill="#fff"/><circle cx="${r1(ix - 1)}" cy="${r1(iy + 1)}" r=".45" fill="#fff" opacity=".7"/>`,
    `<rect x="${x - rx - 1}" y="${E - ry - 1}" width="${rx * 2 + 2}" height="${r1(ry * 0.55 + lid + 1)}" fill="${s.base}" opacity="${lid ? 1 : 0}"/>`,
    `<path d="${d`M${x - rx} ${E}Q${x} ${E - ry * 0.4} ${x + rx} ${E}`}" fill="none" stroke="#000" stroke-width="2.2" opacity=".08"/></g>`,
    // Paupière supérieure (ligne de cils), pli et paupière inférieure.
    `<path d="${d`M${inner - side * 0.4} ${E + 0.4 + angryTilt}Q${x} ${E - ry * 1.3 + lid} ${outer + side * 0.6} ${E - 0.2 - angryTilt * 0.3}`}" fill="none" stroke="${lash}" stroke-width="${f ? 1.9 : 1.4}" stroke-linecap="round"/>`,
    f ? `<path d="${d`M${outer} ${E - 0.6}l${side * 2} ${-1.6}`}" stroke="${lash}" stroke-width="1.2" stroke-linecap="round"/>` : '',
    `<path d="${d`M${x - rx + 0.8} ${E - ry - 1.6}Q${x} ${E - ry - 4.2 + lid * 0.4} ${x + rx - 0.8} ${E - ry - 1.4}`}" fill="none" stroke="${s.deep}" stroke-width=".8" opacity=".45"/>`,
    `<path d="${d`M${x - rx + 1} ${E + ry * 0.7}Q${x} ${E + ry + 1.4} ${x + rx - 1} ${E + ry * 0.7}`}" fill="none" stroke="${s.deep}" stroke-width=".7" opacity="${mood === 'tired' ? 0.55 : 0.22}"/>`,
  ].join('');
}

function mouth(a: Avatar, g: Geo, mood: Mood, s: Skin): string {
  const { Mo } = g;
  const mw = g.mw;
  const female = a.gender === 'female';
  const lip = female && a.tint === 2 ? '#B4505E' : s.lip;
  const lipLow = mix(lip, '#ffffff', 0.12);
  const line = mix(s.deep, '#000', 0.25);
  const closed = (curve: number, tilt = 0) =>
    `<path d="${d`M${100 - mw} ${Mo + tilt}Q${100 - mw / 2} ${Mo - 2.4 + curve * 0.3} 100 ${Mo - 1.3}Q${100 + mw / 2} ${Mo - 2.4 + curve * 0.3} ${100 + mw} ${Mo - tilt}Q100 ${Mo + curve + 0.6} ${100 - mw} ${Mo + tilt}Z`}" fill="${lip}"/><path d="${d`M${100 - mw + 1} ${Mo + tilt + 0.4}Q100 ${Mo + curve + 5.6} ${100 + mw - 1} ${Mo - tilt + 0.4}Q100 ${Mo + curve + 1.4} ${100 - mw + 1} ${Mo + tilt + 0.4}Z`}" fill="${lipLow}"/><path d="${d`M${100 - mw} ${Mo + tilt}Q100 ${Mo + curve + 1} ${100 + mw} ${Mo - tilt}`}" fill="none" stroke="${line}" stroke-width="1.1" stroke-linecap="round"/><ellipse cx="100" cy="${r1(Mo + curve * 0.5 + 3.2)}" rx="3" ry="1" fill="#fff" opacity=".22"/>`;
  switch (mood) {
    case 'neutral':
      return closed(0.4);
    case 'busy':
      return closed(-0.4);
    case 'annoyed':
      return `${closed(-1.6)}<path d="${d`M${100 - mw - 1} ${Mo + 1.5}l-1.2 1.6M${100 + mw + 1} ${Mo + 1.5}l1.2 1.6`}" stroke="${s.deep}" stroke-width=".8" opacity=".5" stroke-linecap="round"/>`;
    case 'skeptical':
      return `<path d="${d`M${100 - mw} ${Mo + 1}Q100 ${Mo + 1.4} ${100 + mw} ${Mo - 2.2}`}" fill="none" stroke="${lip}" stroke-width="3.4" stroke-linecap="round"/><path d="${d`M${100 - mw} ${Mo + 1}Q100 ${Mo + 1.4} ${100 + mw} ${Mo - 2.2}`}" fill="none" stroke="${line}" stroke-width="1.1" stroke-linecap="round"/><path d="${d`M${100 + mw + 1} ${Mo - 3}q1.4 -.4 2 -1.8`}" stroke="${s.deep}" stroke-width=".8" fill="none" opacity=".5"/>`;
    case 'doubt':
      return `<path d="${d`M95 ${Mo}Q101 ${Mo - 2.6} 107 ${Mo - 0.6}Q101 ${Mo + 4.2} 95 ${Mo}Z`}" fill="${lip}"/><path d="${d`M95 ${Mo}Q101 ${Mo + 0.6} 107 ${Mo - 0.6}`}" fill="none" stroke="${line}" stroke-width="1" stroke-linecap="round"/>`;
    case 'tired':
      return `<path d="${d`M95 ${Mo}Q100 ${Mo - 1.4} 105 ${Mo}Q100 ${Mo + 4} 95 ${Mo}Z`}" fill="#6B2A2E"/><path d="${d`M95 ${Mo}Q100 ${Mo - 1.4} 105 ${Mo}`}" fill="none" stroke="${lip}" stroke-width="1.6" stroke-linecap="round"/>`;
    case 'smile':
      return `<path d="${d`M${100 - mw - 1.5} ${Mo - 1.6}Q100 ${Mo + 0.4} ${100 + mw + 1.5} ${Mo - 1.6}Q100 ${Mo + 8.4} ${100 - mw - 1.5} ${Mo - 1.6}Z`}" fill="#5A1F23"/><path d="${d`M${100 - mw} ${Mo - 1}Q100 ${Mo + 0.8} ${100 + mw} ${Mo - 1}L${100 + mw - 1.6} ${Mo + 1.8}Q100 ${Mo + 3.2} ${100 - mw + 1.6} ${Mo + 1.8}Z`}" fill="#FAF8F2"/><path d="${d`M${100 - mw - 1.5} ${Mo - 1.6}Q${100 - mw / 2} ${Mo - 3.8} 100 ${Mo - 2.6}Q${100 + mw / 2} ${Mo - 3.8} ${100 + mw + 1.5} ${Mo - 1.6}Q100 ${Mo + 0.2} ${100 - mw - 1.5} ${Mo - 1.6}Z`}" fill="${lip}"/><path d="${d`M${100 - mw - 1.2} ${Mo - 1.2}Q100 ${Mo + 10.6} ${100 + mw + 1.2} ${Mo - 1.2}Q100 ${Mo + 8} ${100 - mw - 1.2} ${Mo - 1.2}Z`}" fill="${lipLow}"/><path d="${d`M${100 - mw - 3} ${Mo - 3}q-1.2 1.8 -.4 3.6M${100 + mw + 3} ${Mo - 3}q1.2 1.8 .4 3.6`}" fill="none" stroke="${s.deep}" stroke-width=".8" opacity=".45" stroke-linecap="round"/>`;
    case 'laugh':
      return `<path d="${d`M${100 - mw - 2.5} ${Mo - 2.4}Q100 ${Mo - 0.4} ${100 + mw + 2.5} ${Mo - 2.4}Q100 ${Mo + 13} ${100 - mw - 2.5} ${Mo - 2.4}Z`}" fill="#4E181C"/><path d="${d`M${100 - mw} ${Mo - 1.6}Q100 ${Mo + 0.2} ${100 + mw} ${Mo - 1.6}L${100 + mw - 1} ${Mo + 1.6}Q100 ${Mo + 3} ${100 - mw + 1} ${Mo + 1.6}Z`}" fill="#FAF8F2"/><ellipse cx="100" cy="${r1(Mo + 6.6)}" rx="5.4" ry="2.6" fill="#D9707A"/><path d="${d`M${100 - mw - 2.5} ${Mo - 2.4}Q${100 - mw / 2} ${Mo - 4.6} 100 ${Mo - 3.4}Q${100 + mw / 2} ${Mo - 4.6} ${100 + mw + 2.5} ${Mo - 2.4}Q100 ${Mo - 0.6} ${100 - mw - 2.5} ${Mo - 2.4}Z`}" fill="${lip}"/><path d="${d`M${100 - mw - 4} ${Mo - 4}q-1.6 2.4 -.6 5M${100 + mw + 4} ${Mo - 4}q1.6 2.4 .6 5`}" fill="none" stroke="${s.deep}" stroke-width=".9" opacity=".5" stroke-linecap="round"/>`;
    case 'angry':
      return `<path d="${d`M${100 - mw - 1} ${Mo + 1}Q100 ${Mo - 3.6} ${100 + mw + 1} ${Mo + 1}Q100 ${Mo + 6} ${100 - mw - 1} ${Mo + 1}Z`}" fill="#4E181C"/><path d="${d`M${100 - mw + 1} ${Mo - 0.2}Q100 ${Mo - 2.6} ${100 + mw - 1} ${Mo - 0.2}L${100 + mw - 1.4} ${Mo + 2.4}Q100 ${Mo + 1.4} ${100 - mw + 1.4} ${Mo + 2.4}Z`}" fill="#F4F1EA"/><path d="${d`M${100 - mw - 1} ${Mo + 1}Q100 ${Mo - 3.6} ${100 + mw + 1} ${Mo + 1}`}" fill="none" stroke="${lip}" stroke-width="1.8" stroke-linecap="round"/><path d="${d`M${100 - mw - 2} ${Mo + 2}l-1.6 2.4M${100 + mw + 2} ${Mo + 2}l1.6 2.4`}" stroke="${s.deep}" stroke-width=".9" opacity=".55" stroke-linecap="round"/>`;
  }
}

function beardLayer(a: Avatar, g: Geo, color: string, p: string): string {
  const { W, E, C, Mo } = g;
  if (a.beard === 'none') return '';
  const area = (low: number) =>
    d`M${100 - W + 1} ${E + 4}C${100 - W + 2} ${C - 18} ${100 - W * 0.62} ${C + low} 100 ${C + 2 + low}C${100 + W * 0.62} ${C + low} ${100 + W - 2} ${C - 18} ${100 + W - 1} ${E + 4}C${100 + W - 6} ${E + 16} ${100 + 16} ${E + 20} ${100 + 7} ${E + 21}L${100 - 7} ${E + 21}C${100 - 16} ${E + 20} ${100 - W + 6} ${E + 16} ${100 - W + 1} ${E + 4}Z` +
    d`M${100 - 10.5} ${Mo + 0.5}a10.5 5.6 0 1 0 21 0a10.5 5.6 0 1 0 -21 0Z`;
  const mustache = d`M${100 - 10.5} ${Mo - 1.6}C${100 - 7} ${Mo - 7.4} ${100 - 2} ${Mo - 6.6} 100 ${Mo - 4.8}C${100 + 2} ${Mo - 6.6} ${100 + 7} ${Mo - 7.4} ${100 + 10.5} ${Mo - 1.6}C${100 + 6} ${Mo - 3.6} ${100 + 3} ${Mo - 2.8} 100 ${Mo - 2.4}C${100 - 3} ${Mo - 2.8} ${100 - 6} ${Mo - 3.6} ${100 - 10.5} ${Mo - 1.6}Z`;
  const chin = d`M${100 - 8} ${Mo + 6}C${100 - 8} ${C - 2} ${100 - 5} ${C + 3} 100 ${C + 3}C${100 + 5} ${C + 3} ${100 + 8} ${C - 2} ${100 + 8} ${Mo + 6}C${100 + 4} ${Mo + 8} ${100 - 4} ${Mo + 8} ${100 - 8} ${Mo + 6}Z`;
  switch (a.beard) {
    case 'stubble':
      return `<path d="${area(0)}" fill="${color}" fill-rule="evenodd" opacity=".2"/><path d="${area(0)}" fill="url(#${p}stubble)" fill-rule="evenodd" opacity=".55"/>`;
    case 'short':
      return `<path d="${area(1)}" fill="${color}" fill-rule="evenodd" opacity=".78"/><path d="${mustache}" fill="${color}" opacity=".85"/>`;
    case 'full':
      return `<path d="${area(9)}" fill="${color}" fill-rule="evenodd"/><path d="${mustache}" fill="${color}"/><path d="${area(9)}" fill="url(#${p}stubble)" fill-rule="evenodd" opacity=".35"/>`;
    case 'mustache':
      return `<path d="${mustache}" fill="${color}"/>`;
    case 'goatee':
      return `<path d="${chin}" fill="${color}" opacity=".9"/><path d="${mustache}" fill="${color}" opacity=".9"/>`;
  }
}

function glassesLayer(a: Avatar, g: Geo): string {
  if (!a.glasses) return '';
  const { E, W } = g;
  const color = a.glasses === 3 ? '#B8955A' : a.tint >= 2 ? '#5A3A26' : '#1E1E24';
  const sw = a.glasses === 3 ? 1.1 : 2;
  const lens = (x: number) =>
    a.glasses === 1
      ? `<circle cx="${x}" cy="${E}" r="8.4" fill="#fff" fill-opacity=".08" stroke="${color}" stroke-width="${sw}"/>`
      : `<rect x="${x - 9}" y="${E - 6.4}" width="18" height="12.6" rx="${a.glasses === 2 ? 3.4 : 4.6}" fill="#fff" fill-opacity=".08" stroke="${color}" stroke-width="${sw}"/>`;
  const glint = (x: number) => `<path d="${d`M${x - 4} ${E - 2.6}l3 -2.6`}" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity=".55"/>`;
  return `${lens(84)}${lens(116)}<path d="${d`M${100 - 7.4} ${E - 1}Q100 ${E - 3.6} ${100 + 7.4} ${E - 1}`}" fill="none" stroke="${color}" stroke-width="${sw}"/><path d="${d`M${100 - 25} ${E - 1.6}L${100 - W} ${E - 3}M${100 + 25} ${E - 1.6}L${100 + W} ${E - 3}`}" stroke="${color}" stroke-width="${sw}"/>${glint(84)}${glint(116)}`;
}

function wrinkles(a: Avatar, g: Geo, s: Skin): string {
  const { E, T } = g;
  if (a.age === 'young') return '';
  const o = a.age === 'senior' ? 0.38 : 0.18;
  const lines = [
    d`M${100 - 9} ${E + 17}Q${100 - 13.5} ${E + 23} ${100 - 12.5} ${E + 31}`,
    d`M${100 + 9} ${E + 17}Q${100 + 13.5} ${E + 23} ${100 + 12.5} ${E + 31}`,
  ];
  if (a.age === 'senior') {
    lines.push(
      d`M${100 - 14} ${T + 19}Q100 ${T + 16.5} ${100 + 14} ${T + 19}`,
      d`M${100 - 11} ${T + 24}Q100 ${T + 22} ${100 + 11} ${T + 24}`,
      d`M${100 - 24} ${E - 0.6}l-3.2 -1.6M${100 - 24} ${E + 1.4}l-3.4 .4M${100 - 23.4} ${E + 3}l-2.8 1.8`,
      d`M${100 + 24} ${E - 0.6}l3.2 -1.6M${100 + 24} ${E + 1.4}l3.4 .4M${100 + 23.4} ${E + 3}l2.8 1.8`,
      d`M${100 - 21} ${E + 6.4}Q${100 - 16} ${E + 9} ${100 - 10} ${E + 6.6}M${100 + 21} ${E + 6.4}Q${100 + 16} ${E + 9} ${100 + 10} ${E + 6.6}`,
    );
  }
  return `<g fill="none" stroke="${s.deep}" stroke-width=".9" stroke-linecap="round" opacity="${o}">${lines.map((l) => `<path d="${l}"/>`).join('')}</g>`;
}

// Mélange de deux couleurs hexadécimales (t = part de la seconde).
export function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const c = [16, 8, 0].map((s) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export function renderAvatar(a: Avatar, opts: RenderOptions): string {
  const p = opts.prefix ?? `a${a.id}`;
  const g = geometry(a);
  const s = SKINS[a.skin];
  const h = HAIRS[a.hairColor];
  const [bg1, bg2] = BACKGROUNDS[a.background];
  const mood = opts.mood;
  const { W, E, C, Mo, n } = g;
  const head = headPath(g);
  const browColor = a.hairColor >= 6 ? '#77777F' : a.hairColor >= 4 ? mix(h.base, '#3A2A1E', 0.45) : h.dark;
  const beardColor = a.hairColor >= 6 ? mix(h.base, '#444', 0.2) : h.base;
  const hair = hairLayers(a, g, p);
  const flush = mood === 'angry' ? 0.3 : mood === 'smile' || mood === 'laugh' ? 0.24 : 0.13;
  const ear = (side: -1 | 1) => {
    const x = 100 + side * (W - 1);
    return `<ellipse cx="${x}" cy="${E + 4}" rx="6.6" ry="10" fill="${s.shade}"/><path d="${d`M${x + side * 1.6} ${E - 1}q${side * 2.6} 4 0 9`}" fill="none" stroke="${s.deep}" stroke-width="1.2" opacity=".5"/>`;
  };
  const earring = (side: -1 | 1) => {
    const x = 100 + side * (W - 0.5);
    if (a.earrings === 1) return `<circle cx="${x}" cy="${E + 13}" r="1.8" fill="#E2BE63"/><circle cx="${x - 0.5}" cy="${E + 12.5}" r=".6" fill="#fff" opacity=".8"/>`;
    if (a.earrings === 2) return `<circle cx="${x}" cy="${E + 17}" r="4" fill="none" stroke="#D9B456" stroke-width="1.3"/>`;
    return '';
  };
  const talk = opts.live
    ? `<g data-talk="" style="transform-box:fill-box;transform-origin:center top;transform:scaleY(0)"><path d="${d`M${100 - g.mw + 1} ${Mo - 0.6}Q100 ${Mo + 1} ${100 + g.mw - 1} ${Mo - 0.6}Q100 ${Mo + 9} ${100 - g.mw + 1} ${Mo - 0.6}Z`}" fill="#4E181C"/><path d="${d`M${100 - g.mw + 2} ${Mo - 0.2}Q100 ${Mo + 1.2} ${100 + g.mw - 2} ${Mo - 0.2}L${100 + g.mw - 2.6} ${Mo + 1.8}Q100 ${Mo + 2.8} ${100 - g.mw + 2.6} ${Mo + 1.8}Z`}" fill="#F7F4EE"/></g>`
    : '';
  const lids = opts.live
    ? `<g data-lids="" style="transform-box:fill-box;transform-origin:center top;transform:scaleY(0)"><ellipse cx="84" cy="${E}" rx="7" ry="4.6" fill="${s.base}"/><ellipse cx="116" cy="${E}" rx="7" ry="4.6" fill="${s.base}"/><path d="${d`M77.5 ${E + 3.6}Q84 ${E + 5} 90.5 ${E + 3.6}M109.5 ${E + 3.6}Q116 ${E + 5} 122.5 ${E + 3.6}`}" stroke="#24191A" stroke-width="1.5" fill="none" stroke-linecap="round"/></g>`
    : '';
  const title = opts.title ? `<title>${escapeXml(opts.title)}</title>` : '';

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" role="img"${opts.title ? '' : ' aria-hidden="true"'}>${title}`,
    '<defs>',
    `<radialGradient id="${p}bg" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></radialGradient>`,
    `<radialGradient id="${p}skin" cx="42%" cy="36%" r="70%"><stop offset="0" stop-color="${s.light}"/><stop offset=".55" stop-color="${s.base}"/><stop offset="1" stop-color="${s.shade}"/></radialGradient>`,
    `<linearGradient id="${p}neck" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.deep}"/><stop offset=".35" stop-color="${s.shade}"/><stop offset="1" stop-color="${s.base}"/></linearGradient>`,
    `<linearGradient id="${p}side" x1="0" y1="0" x2="1" y2="0"><stop offset=".55" stop-color="${s.deep}" stop-opacity="0"/><stop offset="1" stop-color="${s.deep}" stop-opacity=".38"/></linearGradient>`,
    `<linearGradient id="${p}hair" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${h.hi}"/><stop offset=".45" stop-color="${h.base}"/><stop offset="1" stop-color="${h.dark}"/></linearGradient>`,
    `<radialGradient id="${p}iris" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="${mix(IRIS[a.eyes], '#ffffff', 0.25)}"/><stop offset=".7" stop-color="${IRIS[a.eyes]}"/><stop offset="1" stop-color="${mix(IRIS[a.eyes], '#000', 0.45)}"/></radialGradient>`,
    `<pattern id="${p}curl" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="2.4" fill="none" stroke="${h.dark}" stroke-width=".9" opacity=".55"/><circle cx="0" cy="0" r="1.6" fill="${h.hi}" opacity=".25"/></pattern>`,
    `<pattern id="${p}stubble" width="2.4" height="2.4" patternUnits="userSpaceOnUse"><circle cx="1.2" cy="1.2" r=".45" fill="${h.dark}"/></pattern>`,
    `<filter id="${p}soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.2"/></filter>`,
    `<clipPath id="${p}clip"><circle cx="100" cy="100" r="100"/></clipPath>`,
    `<clipPath id="${p}head"><path d="${head}"/></clipPath>`,
    '</defs>',
    `<g clip-path="url(#${p}clip)">`,
    `<rect width="200" height="200" fill="url(#${p}bg)"/>`,
    `<ellipse cx="100" cy="196" rx="86" ry="20" fill="#1A1E3A" opacity=".08" filter="url(#${p}soft)"/>`,
    hair.back,
    // Cou et haut du buste (la tenue les recouvre en dessous de l'encolure).
    `<path d="${d`M${100 - n} ${E + 20}L${100 - n} 150C${100 - n - 6} 156 70 160 66 172L134 172C130 160 ${100 + n + 6} 156 ${100 + n} 150L${100 + n} ${E + 20}Z`}" fill="url(#${p}neck)"/>`,
    outfitLayer(a, g, opts.outfit, p),
    ear(-1),
    ear(1),
    `<path d="${head}" fill="url(#${p}skin)"/>`,
    `<g clip-path="url(#${p}head)"><rect x="40" y="20" width="130" height="140" fill="url(#${p}side)"/><ellipse cx="100" cy="${C + 8}" rx="30" ry="9" fill="${s.deep}" opacity=".25" filter="url(#${p}soft)"/></g>`,
    `<ellipse cx="${100 - 19}" cy="${E + 13}" rx="7.6" ry="4.6" fill="${mood === 'angry' ? '#E0605A' : s.blush}" opacity="${flush}" filter="url(#${p}soft)"/><ellipse cx="${100 + 19}" cy="${E + 13}" rx="7.6" ry="4.6" fill="${mood === 'angry' ? '#E0605A' : s.blush}" opacity="${flush}" filter="url(#${p}soft)"/>`,
    wrinkles(a, g, s),
    // Nez : arête, pointe éclairée et narines.
    `<path d="${d`M${101.4} ${E + 2}C${103} ${E + 8} ${104.4} ${E + 12} ${104.2} ${E + 15.4}`}" fill="none" stroke="${s.deep}" stroke-width="1.6" opacity=".22" stroke-linecap="round"/>`,
    `<ellipse cx="100.6" cy="${E + 14}" rx="2.4" ry="1.8" fill="${s.light}" opacity=".55"/>`,
    `<path d="${d`M95.4 ${E + 15.2}C95.6 ${E + 17.6} 98.2 ${E + 18.4} 100 ${E + 17.2}C101.8 ${E + 18.4} 104.4 ${E + 17.6} 104.6 ${E + 15.2}`}" fill="none" stroke="${s.deep}" stroke-width="1.15" opacity=".6" stroke-linecap="round"/>`,
    eye(a, g, 84, mood, s, p, -1),
    eye(a, g, 116, mood, s, p, 1),
    lids,
    brows(a, g, mood, browColor),
    beardLayer(a, g, beardColor, p),
    mouth(a, g, mood, s),
    talk,
    a.beard === 'mustache' || a.beard === 'short' || a.beard === 'full' || a.beard === 'goatee' ? beardMustacheOver(a, g, beardColor) : '',
    earring(-1),
    earring(1),
    // Ombre portée des cheveux sur le front, puis les cheveux.
    hair.front ? `<g clip-path="url(#${p}head)" opacity=".35" filter="url(#${p}soft)" transform="translate(0 2.6)">${hair.front.replace(/fill="[^"]+"/g, `fill="${s.deep}"`)}</g>` : '',
    hair.front,
    glassesLayer(a, g),
    '</g>',
    '</svg>',
  ].join('');
}

// La moustache passe devant la bouche animée.
function beardMustacheOver(a: Avatar, g: Geo, color: string): string {
  const { Mo } = g;
  if (a.beard === 'stubble' || a.beard === 'none') return '';
  return `<path d="${d`M${100 - 10.5} ${Mo - 1.6}C${100 - 7} ${Mo - 7.4} ${100 - 2} ${Mo - 6.6} 100 ${Mo - 4.8}C${100 + 2} ${Mo - 6.6} ${100 + 7} ${Mo - 7.4} ${100 + 10.5} ${Mo - 1.6}C${100 + 6} ${Mo - 3.6} ${100 + 3} ${Mo - 2.8} 100 ${Mo - 2.4}C${100 - 3} ${Mo - 2.8} ${100 - 6} ${Mo - 3.6} ${100 - 10.5} ${Mo - 1.6}Z`}" fill="${color}" opacity=".95"/>`;
}

function escapeXml(text: string): string {
  return text.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!);
}
