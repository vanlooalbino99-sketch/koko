// Couleurs du verre soufflé le long du dégradé de marque (0 = bleu, 1 = pêche), pour teinter une barre selon sa place
// dans une onde, un anneau ou un classement. Mêmes repères que components/verre/defs.tsx.
const STOPS: [number, [number, number, number]][] = [
  [0, [36, 87, 255]],
  [0.22, [74, 53, 255]],
  [0.46, [160, 48, 255]],
  [0.68, [245, 71, 240]],
  [0.86, [255, 134, 176]],
  [1, [255, 190, 134]],
];

export function verreRgb(t: number): [number, number, number] {
  const x = Math.min(1, Math.max(0, t));
  for (let i = 1; i < STOPS.length; i++) {
    const [b, cb] = STOPS[i];
    if (x > b) continue;
    const [a, ca] = STOPS[i - 1];
    const k = (x - a) / (b - a);
    return [0, 1, 2].map((c) => Math.round(ca[c] + (cb[c] - ca[c]) * k)) as [number, number, number];
  }
  return STOPS[STOPS.length - 1][1];
}

export function verreColor(t: number) {
  return `rgb(${verreRgb(t).join(' ')})`;
}

// Enveloppe d'une phrase dite à voix haute, entre 0 et 1 : des mots (bosses) et des silences, toujours la même pour un
// même départ. Sert aux ondes dessinées (anneau du prospect, vignettes), jamais à représenter une vraie mesure.
export function phrase(n: number, depart = 0): number[] {
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    const mots = 0.5 + 0.5 * Math.sin(t * 3 + depart) * Math.cos(t * 2 - depart * 0.7);
    const syllabes = 0.62 + 0.38 * Math.abs(Math.sin(i * 1.93 + depart * 2.1));
    return Math.min(1, 0.12 + 0.88 * mots ** 1.35 * syllabes);
  });
}
