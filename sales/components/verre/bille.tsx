// Bille de verre posée sur un point d'un graphique SVG : liseré blanc, corps coloré, contre-jour et reflet. Les deux
// dégradés de lumière sont partagés par toute la page (components/verre/defs.tsx).
export function Bille({ cx, cy, r = 6, color }: { cx: number; cy: number; r?: number; color: string }) {
  return (
    <g>
      <circle cx={cx} cy={cy + r * 0.55} r={r * 1.05} fill={color} opacity="0.22" />
      <circle cx={cx} cy={cy} r={r + 1.6} fill="#fff" />
      <circle cx={cx} cy={cy} r={r} fill={color} />
      <circle cx={cx} cy={cy} r={r} fill="url(#bille-fond)" />
      <circle cx={cx} cy={cy} r={r} fill="url(#bille-reflet)" />
    </g>
  );
}
