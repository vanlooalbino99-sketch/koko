'use client';

import { useEffect, useRef } from 'react';

// Vague de particules de la carte « Minutes d'entraînement » : deux rubans de points violet → bleu → cyan qui se
// croisent, dont la hauteur suit la série du serveur. Version claire : les rubans se forment en une seconde à
// l'ouverture, puis restent immobiles (pas d'animation en boucle). Sans données, ils restent bas et calmes.

const COUNT = 2600;
const ENTRANCE_MS = 1100;

function resample(values: number[], n: number) {
  if (values.length === 0) return Array.from({ length: n }, () => 0);
  if (values.length === 1) return Array.from({ length: n }, () => values[0]);
  return Array.from({ length: n }, (_, i) => {
    const x = (i / (n - 1)) * (values.length - 1);
    const i0 = Math.floor(x);
    const i1 = Math.min(values.length - 1, i0 + 1);
    return values[i0] + (values[i1] - values[i0]) * (x - i0);
  });
}

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

// Couleurs lisibles sur fond blanc : violet Blackstart, bleu Blackstart, cyan soutenu.
const STOPS = [
  [106, 71, 230],
  [52, 87, 245],
  [14, 165, 205],
];

function colorAt(u: number) {
  return u < 0.5 ? mix(STOPS[0], STOPS[1], u * 2) : mix(STOPS[1], STOPS[2], (u - 0.5) * 2);
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

// tips : une bulle par tranche de la période, de gauche à droite (colonnes invisibles posées sur la vague).
export function ParticleWave({ values, label, tips }: { values: number[]; label: string; tips?: string[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const key = values.join(',');

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const series = key ? key.split(',').map(Number) : [];
    const max = Math.max(...series, 0);
    const level = resample(series.map((v) => (max ? v / max : 0)), 64);
    // Lissage : moyenne glissante sur treize points, pour une vague douce.
    const smooth = level.map((_, i) => {
      const w = level.slice(Math.max(0, i - 6), i + 7);
      return w.reduce((a, b) => a + b, 0) / w.length;
    });
    const hasData = max > 0;
    // Particules fixes : position le long de la vague, écart au centre du ruban, ruban, taille et opacité propres.
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const gauss = () => (rand() + rand() + rand() - 1.5) / 1.5;
    const parts = Array.from({ length: COUNT }, () => ({
      u: rand(),
      off: gauss(),
      strand: rand() < 0.5 ? 0 : 1,
      size: 1.1 + rand() * 0.9,
      depth: 0.55 + rand() * 0.45,
      delay: rand() * 0.35,
    }));

    let width = 0;
    let height = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = el.clientWidth;
      height = el.clientHeight;
      el.width = Math.round(width * dpr);
      el.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    // progress : 0 = points posés en ligne au bas de la carte, 1 = vague formée (état final, immobile).
    const draw = (progress: number) => {
      ctx.clearRect(0, 0, width, height);
      const amp = height * (hasData ? 0.17 : 0.06);
      for (const p of parts) {
        const local = easeOut(Math.min(1, Math.max(0, (progress - p.delay) / (1 - p.delay))));
        const lvl = smooth[Math.min(63, Math.floor(p.u * 64))];
        // Deux rubans déphasés qui se croisent.
        const phase = p.strand ? 2.1 : 0;
        const base = height * (0.64 - 0.34 * lvl);
        const yc = base + amp * Math.sin(Math.PI * 2 * (p.u * 1.35) + phase);
        const target = yc + p.off * height * 0.11;
        const y = height * 0.86 + (target - height * 0.86) * local;
        const x = p.u * width;
        const [r, g, b] = colorAt(p.u);
        const alpha = Math.max(0, 1 - Math.abs(p.off) * 0.6) * p.depth * (0.25 + 0.75 * local);
        ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
        ctx.fillRect(x, y, p.size, p.size);
      }
    };

    resize();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let done = reduce;
    if (reduce) draw(1);
    else {
      const start = performance.now();
      const step = (time: number) => {
        const progress = Math.min(1, (time - start) / ENTRANCE_MS);
        draw(progress);
        if (progress < 1) frame = requestAnimationFrame(step);
        else done = true;
      };
      frame = requestAnimationFrame(step);
    }
    // Changement de taille : la vague est redessinée dans son état final, sans rejouer l'entrée.
    const ro = new ResizeObserver(() => {
      resize();
      if (done) draw(1);
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, [key]);

  return (
    <div className="relative">
      <canvas ref={canvas} role="img" aria-label={label} className="block h-[96px] w-full" />
      {tips && tips.length > 0 && (
        <div className="absolute inset-0 flex">
          {tips.map((tip, i) => (
            <span key={i} data-tip={tip} className="h-full flex-1 transition-colors hover:bg-[rgb(106_71_230/0.06)]" />
          ))}
        </div>
      )}
    </div>
  );
}
