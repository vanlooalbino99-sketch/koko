import { teinteCanevas } from '@/lib/apparence';
import { verreRgb } from '@/lib/verre';

// Verre dessiné au pixel pour les canevas qui suivent la voix (anneau et piste de l'appel) : le filtre SVG des
// graphiques est trop lourd à recalculer à chaque image. Une capsule est calculée une fois par couleur et par
// orientation, puis étirée : ses deux bouts gardent leur forme, seul le milieu s'allonge.

export type Capsule = { image: HTMLCanvasElement; cap: number; mid: number; width: number };

const MID = 2;
// Lumière du haut à gauche, la même que celle des graphiques (components/verre/defs.tsx).
const LIGHT = normalize([-0.5, -0.72, 0.6]);

type Vec = [number, number, number];

function normalize([x, y, z]: Vec): Vec {
  const n = Math.hypot(x, y, z);
  return [x / n, y / n, z / n];
}

function step(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// width : largeur en pixels de l'écran ; angle : rotation de la barre, pour que le reflet reste du côté de la lumière.
export function glassCapsule(width: number, rgb: readonly [number, number, number], angle = 0): Capsule {
  const w = Math.max(3, Math.round(width));
  const r = w / 2;
  const h = w + MID;
  const image = document.createElement('canvas');
  image.width = w;
  image.height = h;
  const ctx = image.getContext('2d')!;
  const out = ctx.createImageData(w, h);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const light: Vec = [cos * LIGHT[0] + sin * LIGHT[1], -sin * LIGHT[0] + cos * LIGHT[1], LIGHT[2]];
  const half = normalize([light[0], light[1], light[2] + 1]);
  const back = normalize([-light[0] * 0.9, -light[1] * 0.9, light[2] + 0.5]);
  for (let y = 0; y < h; y++) {
    const py = y + 0.5;
    const dy = py < r ? (py - r) / r : py > r + MID ? (py - r - MID) / r : 0;
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5 - r) / r;
      const d = Math.hypot(dx, dy);
      const alpha = 1 - step(1 - 1.5 / w, 1 + 0.5 / w, d);
      if (alpha <= 0) continue;
      const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, d) ** 2));
      // La lumière traverse le verre et se concentre du côté opposé ; le bord, vu en biais, est plus profond. Une
      // couleur profonde est une couleur élevée à une puissance : la pêche tire vers l'orange, jamais vers le brun.
      const through = Math.max(0, -(dx * light[0] + dy * light[1]));
      const rim = step(0.62, 1, d);
      const depth = 0.86 + 1.15 * rim - 0.42 * through * (1 - rim);
      const glow = 0.1 + 0.42 * through * (1 - rim);
      const shine = 0.96 * step(0.93, 0.985, dx * half[0] + dy * half[1] + nz * half[2]);
      const kick = 0.3 * step(0.93, 0.995, dx * back[0] + dy * back[1] + nz * back[2]);
      const white = Math.min(1, glow + shine + kick);
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const base = 255 * (rgb[c] / 255) ** depth * (1 - 0.06 * rim);
        out.data[i + c] = base + (255 - base) * white;
      }
      out.data[i + 3] = 255 * alpha;
    }
  }
  ctx.putImageData(out, 0, 0);
  return { image, cap: r, mid: MID, width: w };
}

// Barre verticale posée sur (x, y) et haute de `length` pixels, bouts arrondis intacts.
export function drawCapsule(ctx: CanvasRenderingContext2D, capsule: Capsule, x: number, y: number, length: number, width = capsule.width) {
  const { image, mid } = capsule;
  const top = Math.floor(capsule.width / 2);
  const bottom = image.height - top - mid;
  const k = width / capsule.width;
  const body = Math.max(0, length - (top + bottom) * k);
  ctx.drawImage(image, 0, 0, capsule.width, top, x, y, width, top * k);
  if (body > 0) ctx.drawImage(image, 0, top, capsule.width, mid, x, y + top * k, width, body);
  ctx.drawImage(image, 0, top + mid, capsule.width, bottom, x, y + top * k + body, width, bottom * k);
}

// Dégradé aller-retour autour d'un anneau : il se referme sans couture, bleu en bas à gauche, pêche en haut à droite.
export function ringRgb(t: number) {
  return teinteCanevas(verreRgb(Math.abs(((t + 0.62) % 1) * 2 - 1)));
}
