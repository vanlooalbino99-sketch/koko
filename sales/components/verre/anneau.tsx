import { cn } from '@/lib/utils';
import { phrase, verreColor } from '@/lib/verre';

// La voix du prospect en anneau de verre : une couronne de capsules autour de son portrait, bleue d'un côté, pêche de
// l'autre. Version fixe (accueil, fiches) ; pendant l'appel, components/vox/voice-ring.tsx la fait suivre la voix.
export function VoixAnneau({
  size = 320,
  bars = 60,
  inner = 0.66,
  depart = 0.6,
  className,
}: {
  size?: number;
  bars?: number;
  // Rayon du cercle laissé libre pour le portrait, en part du rayon total.
  inner?: number;
  depart?: number;
  className?: string;
}) {
  const heights = phrase(bars, depart);
  const R = 100;
  const r0 = R * inner;
  const room = R - r0 - 4;
  const w = ((2 * Math.PI * r0) / bars) * 0.56;
  return (
    <svg viewBox="-104 -104 208 208" width={size} height={size} aria-hidden="true" className={cn('overflow-visible', className)}>
      <g filter="url(#verre-fin)">
        {heights.map((h, i) => {
          const a = (i / bars) * 360;
          // Le dégradé fait l'aller-retour : la couronne se referme sans couture.
          const t = Math.abs(((i / bars + 0.62) % 1) * 2 - 1);
          const len = Math.max(w, h * room);
          return <rect key={i} x={(-w / 2).toFixed(2)} y={(-r0 - len).toFixed(2)} width={w.toFixed(2)} height={len.toFixed(2)} rx={(w / 2).toFixed(2)} fill={verreColor(t)} transform={`rotate(${a.toFixed(2)})`} />;
        })}
      </g>
    </svg>
  );
}
