'use client';

import { Play, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

// Pub BlackStart (sans son) : rien n'est téléchargé avant que la vidéo approche de l'écran, elle se lance une seule
// fois quand on la voit, puis s'arrête sur sa carte de fin (jamais en boucle). Si l'utilisateur réduit les
// animations, elle attend qu'on appuie sur Lire. Fichiers : public/pub/v1 ; atelier de fabrication (vidéos d'albino,
// habillage en HTML, rendu image par image) dans le dossier du projet saas-apparition-video/atelier.
export function PubVideo({
  src,
  poster,
  label,
  play,
  replay,
  width,
  height,
  className,
}: {
  src: string;
  poster: string;
  label: string;
  play: string;
  replay: string;
  width: number;
  height: number;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [etat, setEtat] = useState<'attente' | 'lecture' | 'fin'>('attente');

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const calme = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lancee = false;
    const obs = new IntersectionObserver(
      (entrees) => {
        for (const e of entrees) {
          if (e.isIntersecting && !video.getAttribute('src')) video.setAttribute('src', src);
          if (e.intersectionRatio >= 0.55 && !lancee && !calme) {
            lancee = true;
            video.play().catch(() => setEtat('attente'));
          }
        }
      },
      { rootMargin: '200px 0px', threshold: [0, 0.55] },
    );
    obs.observe(video);
    return () => obs.disconnect();
  }, [src]);

  function lire() {
    const video = ref.current;
    if (!video) return;
    if (!video.getAttribute('src')) video.setAttribute('src', src);
    video.currentTime = 0;
    video.play().catch(() => undefined);
  }

  return (
    <div className={cn('relative overflow-hidden bg-[#fafafa]', className)} style={{ aspectRatio: `${width} / ${height}` }}>
      <video
        ref={ref}
        poster={poster}
        muted
        playsInline
        preload="none"
        aria-label={label}
        width={width}
        height={height}
        className="block size-full object-cover"
        onPlay={() => setEtat('lecture')}
        onEnded={() => setEtat('fin')}
      />
      {etat !== 'lecture' && (
        <button
          type="button"
          onClick={lire}
          className="absolute right-4 bottom-4 inline-flex h-9 items-center gap-2 rounded-lg bg-[#0b1c34] px-3.5 text-[13.5px] font-semibold text-white hover:bg-[#0468ff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0468ff]"
        >
          {etat === 'fin' ? <RotateCcw className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
          {etat === 'fin' ? replay : play}
        </button>
      )}
    </div>
  );
}
