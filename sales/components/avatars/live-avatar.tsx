'use client';

import { useEffect, useMemo, useRef } from 'react';
import type { Avatar } from '@/lib/avatars/catalog';
import { renderAvatar, type Mood, type Outfit } from '@/lib/avatars/render';
import { cn } from '@/lib/utils';

// Visage du prospect pendant l'appel : la bouche s'ouvre avec sa voix et les paupières clignent de temps en temps.
// Rien ne bouge hors de l'appel, ni quand l'utilisateur demande moins d'animations ; l'humeur change avec le ton
// de ses répliques (voir toneMood).
export function LiveAvatar({
  avatar,
  outfit,
  mood,
  active,
  speaking,
  level,
  className,
}: {
  avatar: Avatar;
  outfit: Outfit;
  mood: Mood;
  active: boolean;
  speaking: boolean;
  // Volume de la voix du prospect (0 à 1), lu à chaque image sans re-rendu React.
  level?: () => number;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const talking = useRef(speaking);
  useEffect(() => {
    talking.current = speaking;
  });
  const svg = useMemo(() => renderAvatar(avatar, { outfit, mood, live: true, prefix: 'live' }), [avatar, outfit, mood]);

  useEffect(() => {
    const root = box.current;
    if (!root || !active || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const mouth = root.querySelector<SVGGElement>('[data-talk]');
    const lids = root.querySelector<SVGGElement>('[data-lids]');
    let open = 0;
    let frame = 0;
    let nextBlink = performance.now() + 1800 + Math.random() * 2500;
    let blinkUntil = 0;
    const tick = (now: number) => {
      // Ouverture lissée : la bouche suit la voix sans trembler.
      const target = talking.current && level ? Math.min(1, Math.max(0, (level() - 0.02) * 3.2)) : 0;
      open += (target - open) * (target > open ? 0.55 : 0.3);
      if (mouth) mouth.style.transform = `scaleY(${open.toFixed(3)})`;
      if (now >= nextBlink) {
        blinkUntil = now + 120;
        nextBlink = now + 2600 + Math.random() * 3800;
      }
      if (lids) lids.style.transform = `scaleY(${now < blinkUntil ? 1 : 0})`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      if (mouth) mouth.style.transform = 'scaleY(0)';
      if (lids) lids.style.transform = 'scaleY(0)';
    };
  }, [svg, active, level]);

  return <div ref={box} aria-hidden="true" className={cn('overflow-hidden rounded-full', className)} dangerouslySetInnerHTML={{ __html: svg }} />;
}
