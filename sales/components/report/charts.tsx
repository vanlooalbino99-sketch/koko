// Graphiques du rapport de session (clair, couleurs Blackstart), dessinés en SVG à partir des vraies données de l'appel.

import { Bille } from '@/components/verre/bille';
import { VerreCadre } from '@/components/verre/defs';
import { LEVEL_COLORS, type Level } from '@/lib/analysis/levels';

const VIOLET = '#5b2dff';

// Anneau du score global : un gros tube de verre qui se referme avec la note.
export function ScoreDial({ score, size = 232 }: { score: number; size?: number }) {
  const r = 60;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 150 150" width={size} height={size} aria-hidden="true" className="overflow-visible">
      <circle cx="75" cy="75" r={r} fill="none" stroke="#ecebf6" strokeWidth="17" />
      <g className="bs-verre">
        <circle
          cx="75"
          cy="75"
          r={r}
          fill="none"
          stroke="url(#verre-marque-biais)"
          strokeWidth="17"
          strokeLinecap="round"
          strokeDasharray={`${(score / 100) * c} ${c}`}
          transform="rotate(-90 75 75)"
        />
      </g>
    </svg>
  );
}

// Radar des compétences : votre score, et la moyenne des autres appels du scénario en pointillés.
export function SkillRadarLight({
  axes,
  label,
  tips,
}: {
  axes: { label: string; score: number; average?: number }[];
  label: string;
  // Une bulle par axe, sur le point du score.
  tips?: string[];
}) {
  const W = 460;
  const H = 340;
  const cx = W / 2;
  const cy = H / 2 + 4;
  const R = 112;
  const n = axes.length;
  const angle = (i: number) => -Math.PI / 2 + (i / n) * 2 * Math.PI;
  const point = (i: number, v: number) => [cx + Math.cos(angle(i)) * R * (v / 100), cy + Math.sin(angle(i)) * R * (v / 100)] as const;
  const polygon = (values: number[]) => values.map((v, i) => point(i, v).map((p) => p.toFixed(1)).join(',')).join(' ');
  const showAverage = n > 0 && axes.every((a) => typeof a.average === 'number');
  return (
    <div className="@container">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-auto w-full overflow-visible">
        <defs>
          <linearGradient id="radar-verre" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#2457ff" stopOpacity="0.34" />
            <stop offset="0.5" stopColor="#a030ff" stopOpacity="0.24" />
            <stop offset="1" stopColor="#ff86b0" stopOpacity="0.4" />
          </linearGradient>
        </defs>
        {[20, 40, 60, 80, 100].map((lvl) => (
          <polygon key={lvl} points={polygon(axes.map(() => lvl))} fill={lvl === 100 ? '#fbfbfe' : 'none'} stroke="#e6e5f0" strokeWidth="1" />
        ))}
        {axes.map((_, i) => {
          const [x, y] = point(i, 100);
          return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="#efeff5" />;
        })}
        {[20, 40, 60, 80, 100].map((lvl) => (
          <text key={lvl} x={cx + 3} y={cy - (R * lvl) / 100 + 3} className="[font-size:11px] @[380px]:[font-size:9px]" fill="#5d5d72">
            {lvl}
          </text>
        ))}
        {showAverage && (
          <polygon points={polygon(axes.map((a) => a.average!))} fill="none" stroke="#77778a" strokeWidth="1.5" strokeDasharray="4 3" />
        )}
        <polygon points={polygon(axes.map((a) => a.score))} fill="url(#radar-verre)" />
        <polygon points={polygon(axes.map((a) => a.score))} fill="none" stroke="url(#verre-marque-biais)" strokeWidth="6.5" strokeLinejoin="round" className="bs-verre-fin" />
        {axes.map((a, i) => {
          const [x, y] = point(i, a.score);
          return <Bille key={i} cx={x} cy={y} r={6} color={VIOLET} />;
        })}
        {tips &&
          axes.map((a, i) => {
            const [x, y] = point(i, a.score);
            return <circle key={`t${i}`} cx={x} cy={y} r="12" fill="transparent" className="bs-tip-hit" data-tip={tips[i]} />;
          })}
        {axes.map((a, i) => {
          const cos = Math.cos(angle(i));
          const sin = Math.sin(angle(i));
          const x = cx + cos * (R + 16);
          const y = cy + sin * (R + 16) + (sin > 0.3 ? 8 : sin < -0.3 ? -2 : 3);
          return (
            <text key={a.label} x={x} y={y} className="[font-size:16px] @[380px]:[font-size:12px]" fontWeight="500" fill="#23233a" textAnchor={cos > 0.12 ? 'start' : cos < -0.12 ? 'end' : 'middle'}>
              {a.label}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

// Score des dernières sessions notées, la session affichée mise en avant.
export function ScoreOverTime({
  points,
  label,
  tips,
}: {
  points: { label: string; score: number; current: boolean }[];
  label: string;
  tips?: string[];
}) {
  const W = 380;
  const H = 200;
  const pad = { l: 30, r: 26, t: 26, b: 26 };
  const x = (i: number) => pad.l + (i / Math.max(points.length - 1, 1)) * (W - pad.l - pad.r);
  const y = (s: number) => pad.t + (1 - s / 100) * (H - pad.t - pad.b);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.score).toFixed(1)}`).join(' ');
  const area = `${line} L${x(points.length - 1).toFixed(1)} ${y(0)} L${x(0).toFixed(1)} ${y(0)} Z`;
  const current = points.findIndex((p) => p.current);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-auto w-full">
      <defs>
        <linearGradient id="sot-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8a3bff" stopOpacity="0.26" />
          <stop offset="1" stopColor="#8a3bff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="sot-line" gradientUnits="userSpaceOnUse" x1={pad.l} y1="0" x2={W - pad.r} y2="0">
          <stop offset="0" stopColor="#2457ff" />
          <stop offset="0.45" stopColor="#a030ff" />
          <stop offset="0.8" stopColor="#f547f0" />
          <stop offset="1" stopColor="#ff86b0" />
        </linearGradient>
      </defs>
      {[0, 25, 50, 75, 100].map((tick) => (
        <g key={tick}>
          <line x1={pad.l} x2={W - pad.r} y1={y(tick)} y2={y(tick)} stroke="#ececf3" />
          <text x={pad.l - 8} y={y(tick) + 3} textAnchor="end" fontSize="10" fill="#5d5d72">
            {tick}
          </text>
        </g>
      ))}
      <path d={area} fill="url(#sot-fill)" />
      <g className="bs-verre-fin">
        <VerreCadre width={W} height={H} />
        <path d={line} fill="none" stroke="url(#sot-line)" strokeWidth="6.5" strokeLinejoin="round" strokeLinecap="round" />
      </g>
      {points.map((p, i) => (
        <g key={i}>
          {p.current && <Bille cx={x(i)} cy={y(p.score)} r={7.5} color="#e23bd2" />}
          <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fontWeight={p.current ? 700 : 400} fill={p.current ? '#17172b' : '#4a4a5e'}>
            {p.label}
          </text>
        </g>
      ))}
      {current >= 0 && (
        <text x={x(current)} y={y(points[current].score) - 14} textAnchor="middle" fontSize="15" fontWeight="700" fill="#17172b">
          {points[current].score}
        </text>
      )}
      {tips &&
        points.map((p, i) => {
          const left = i === 0 ? pad.l - 10 : (x(i - 1) + x(i)) / 2;
          const right = i === points.length - 1 ? W - pad.r + 10 : (x(i) + x(i + 1)) / 2;
          return <rect key={`t${i}`} x={left} y={pad.t - 8} width={right - left} height={H - pad.t - pad.b + 8} className="bs-tip-col bs-tip-col-light" data-tip={tips[i]} />;
        })}
    </svg>
  );
}

// Anneau de répartition des compétences par niveau (Débutant, Intermédiaire, Expert, Pro).
export function TierDonut({
  segments,
  total,
  caption,
  labels,
}: {
  segments: { key: Level; count: number }[];
  total: number;
  caption: string;
  // Nom de chaque palier dans sa bulle ; sans eux, pas de bulle.
  labels?: Record<Level, string>;
}) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const shares = segments.filter((s) => s.count > 0);
  let offset = 0;
  return (
    <svg viewBox="0 0 140 140" className="h-auto w-full max-w-[190px] overflow-visible" aria-hidden="true">
      <circle cx="70" cy="70" r={r} fill="none" stroke="#ecebf6" strokeWidth="21" />
      {/* Chaque part est une perle de verre : son propre filtre garde un bord net avec sa voisine. */}
      {shares.map((s) => {
        const len = (s.count / total) * c;
        const el = (
          <g key={s.key} className="bs-verre">
            <circle
              cx="70"
              cy="70"
              r={r}
              fill="none"
              stroke={LEVEL_COLORS[s.key]}
              strokeWidth="21"
              strokeDasharray={`${Math.max(0, len - (shares.length > 1 ? 4 : 0))} ${c}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 70 70)"
              className={labels ? 'bs-tip-hit' : undefined}
              data-tip={labels ? `${labels[s.key]}\n${s.count} · ${Math.round((s.count / total) * 100)} %` : undefined}
            />
          </g>
        );
        offset += len;
        return el;
      })}
      <text x="70" y="75" textAnchor="middle" fontSize="32" fontWeight="700" letterSpacing="-1.4" fill="#17172b" className="font-display">
        {total}
      </text>
      <text x="70" y="90" textAnchor="middle" fontSize="10" fill="#4a4a5e">
        {caption}
      </text>
    </svg>
  );
}
