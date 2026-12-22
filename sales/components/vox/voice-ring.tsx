'use client';

import { useEffect, useRef } from 'react';
import type { Tone } from '@/lib/voice/emotion';
import { phrase } from '@/lib/verre';
import { drawCapsule, glassCapsule, ringRgb, type Capsule } from '@/lib/verre-canvas';
import { cn } from '@/lib/utils';

const BARS = 72;
// Rayons en part de la moitié du canevas : le portrait tient dans le premier, la voix la plus forte va jusqu'au second.
export const RING_INNER = 0.6;
const RING_OUTER = 0.985;
const REST = phrase(BARS, 0.6);

// Quand le prospect s'emporte, rit ou soupire, l'anneau prend la teinte de son humeur ; sinon, celles de la marque.
const MOOD: Partial<Record<Tone, readonly [number, number, number]>> = {
  laughs: [255, 170, 40],
  shouts: [232, 32, 72],
  angry: [232, 32, 72],
  rushed: [244, 104, 24],
  sighs: [120, 134, 160],
  doubt: [120, 134, 160],
};

// La voix en anneau de verre autour du portrait : 72 capsules qui s'allongent avec le son de celui qui parle. Au repos
// (avant l'appel, après, ou en mouvement réduit), l'anneau garde une forme fixe : rien ne bouge tout seul.
export function VoiceRing({
  active,
  tone,
  level,
  bins,
  className,
}: {
  active: boolean;
  tone?: Tone;
  // Niveau (0 à 1) et spectre du son, lus à chaque image sans re-rendu React.
  level?: () => number;
  bins?: () => Uint8Array | null;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const mood = tone && active ? MOOD[tone] : undefined;
    const heights = Float32Array.from(REST, (h) => (active ? 0.06 : h));
    let capsules: Capsule[] = [];
    let size = 0;
    let frame = 0;

    const draw = () => {
      const c = size / 2;
      const inner = c * RING_INNER;
      const room = c * (RING_OUTER - RING_INNER);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, size, size);
      for (let i = 0; i < BARS; i++) {
        const a = (i / BARS) * Math.PI * 2;
        const cap = capsules[i];
        const length = Math.max(cap.width, heights[i] * room);
        ctx.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), c, c);
        drawCapsule(ctx, cap, -cap.width / 2, -inner - length, length);
      }
    };

    const resize = () => {
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      const next = Math.round(el.clientWidth * dpr);
      if (next === 0 || next === size) return;
      size = next;
      el.width = size;
      el.height = size;
      const width = ((2 * Math.PI * (size / 2) * RING_INNER) / BARS) * 0.58;
      capsules = Array.from({ length: BARS }, (_, i) => {
        const rgb = ringRgb(i / BARS);
        const mixed = mood ? (rgb.map((v, k) => v * 0.28 + mood[k] * 0.72) as [number, number, number]) : rgb;
        return glassCapsule(width, mixed, (i / BARS) * Math.PI * 2);
      });
      draw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();

    if (active && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const tick = () => {
        const volume = Math.min(1, (level?.() ?? 0) * 2.4);
        const spectrum = bins?.();
        // La voix occupe surtout le bas du spectre : son premier tiers fait un demi-tour, l'autre moitié le reflète.
        const span = spectrum ? Math.max(12, Math.floor(spectrum.length / 3)) : 0;
        for (let i = 0; i < BARS; i++) {
          const k = Math.abs(((i / BARS + 0.5) % 1) * 2 - 1);
          const band = spectrum && span ? (spectrum[Math.floor(k * (span - 1))] ?? 0) / 255 : volume;
          const target = Math.min(1, 0.06 + volume * (0.3 + 0.7 * REST[i]) * 0.55 + band * volume * 0.75);
          heights[i] += (target - heights[i]) * (target > heights[i] ? 0.42 : 0.14);
        }
        if (size) draw();
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [active, tone, level, bins]);
  return <canvas ref={canvas} aria-hidden="true" className={cn('pointer-events-none block aspect-square', className)} />;
}
