'use client';

import { useEffect, useRef } from 'react';
import { faceSrcSet, faceUrl } from '@/lib/avatars/faces';
import type { Tone } from '@/lib/voice/emotion';
import { cn } from '@/lib/utils';

// Teinte du halo quand le prospect parle, d'après le ton de sa dernière réplique : chaude quand il rit, rouge quand
// il s'emporte, grise quand il soupire ou doute ; la couleur de la marque sinon.
const TONE_RGB: Partial<Record<Tone, string>> = {
  laughs: '245 158 11',
  shouts: '225 29 72',
  angry: '225 29 72',
  rushed: '234 88 12',
  sighs: '100 116 139',
  doubt: '100 116 139',
};
const BRAND_RGB = '113 56 232';

// Photo du prospect pendant l'appel : un halo s'élargit autour de lui au rythme de sa voix. Rien ne bouge hors de
// l'appel ni au repos ; avec moins d'animations demandé, un halo fixe montre seulement qu'il parle.
export function LiveFace({
  face,
  active,
  speaking,
  tone,
  level,
  className,
  style,
}: {
  face: number;
  active: boolean;
  speaking: boolean;
  tone?: Tone;
  // Volume de la voix du prospect (0 à 1), lu à chaque image sans re-rendu React.
  level?: () => number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const ring = useRef<HTMLSpanElement>(null);
  const talking = useRef(speaking);
  useEffect(() => {
    talking.current = speaking;
  });

  useEffect(() => {
    const el = ring.current;
    if (!el || !active || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let open = 0;
    let frame = 0;
    const tick = () => {
      // Halo lissé : il suit la voix sans trembler et retombe doucement entre deux phrases.
      const target = talking.current && level ? Math.min(1, Math.max(0, (level() - 0.02) * 3.2)) : 0;
      open += (target - open) * (target > open ? 0.5 : 0.16);
      el.style.setProperty('--speak', open.toFixed(3));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      el.style.setProperty('--speak', '0');
    };
  }, [active, level]);

  return (
    <div aria-hidden="true" className={cn('rounded-full', className)} style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={faceUrl(face)}
        srcSet={faceSrcSet(face)}
        sizes="220px"
        alt=""
        width={168}
        height={168}
        decoding="async"
        className="size-full rounded-full bg-bs-soft object-cover"
      />
      <span
        ref={ring}
        data-speaking={active && speaking ? '' : undefined}
        style={{ '--ring': tone ? (TONE_RGB[tone] ?? BRAND_RGB) : BRAND_RGB } as React.CSSProperties}
        className="live-face-ring pointer-events-none absolute inset-0 rounded-full"
      />
    </div>
  );
}
