import { useId } from 'react';
import { VerreCadre } from '@/components/verre/defs';
import { cn } from '@/lib/utils';

// Graphiques du tableau de bord et du cockpit, dessinés en SVG sur fond clair avec les couleurs Blackstart (skill
// blackstart-premium-saas), à partir des chiffres calculés par le serveur. La matière est du verre soufflé : les
// classes .bs-verre et .bs-verre-fin (filtres de components/verre/defs.tsx) donnent du relief aux traits et aux
// barres. Une seule entrée en fondu, puis des graphiques immobiles : aucune animation qui tourne en boucle. Les
// bulles passent par l'attribut data-tip (components/charts/chart-tips.tsx).

export const TONES = { violet: '#7a35ff', blue: '#2457ff', green: '#0f9f70', orange: '#0a9ee6', pink: '#e03fcf' } as const;
// Seconde teinte de chaque dégradé : le verre tire vers une couleur voisine en haut des barres et au bout des traits.
const TONES_2 = { violet: '#b04bff', blue: '#6a5bff', green: '#35c993', orange: '#5fd6ff', pink: '#ff86b0' } as const;
export type ChartTone = keyof typeof TONES;

const INK = '#17172b';
const INK_2 = '#4a4a5e';
const LINE = '#ececf3';
const TRACK = '#f0f0f6';

function scale(values: number[]) {
  const max = Math.max(...values, 0);
  return (v: number) => (max ? v / max : 0);
}

function smooth(points: [number, number][]) {
  if (points.length < 2) return '';
  let d = `M${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const cx = (x0 + x1) / 2;
    d += ` C${cx.toFixed(1)} ${y0.toFixed(1)} ${cx.toFixed(1)} ${y1.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  return d;
}

// Bulle d'une tranche dessinée : indices (inclus) des valeurs d'origine qu'elle regroupe, et la valeur dessinée.
export type RangeTip = (from: number, to: number, value: number) => string;

// Tranches d'origine de chaque case de buckets() (et de averages()), pour les bulles.
export function bucketRanges(length: number, n: number): [number, number][] {
  if (length <= n) return Array.from({ length }, (_, i) => [i, i]);
  return Array.from({ length: n }, (_, i) => {
    const from = Math.floor((i * length) / n);
    const to = Math.max(from + 1, Math.floor(((i + 1) * length) / n));
    return [from, to - 1];
  });
}

// Bille de verre : reflet en haut à gauche, couleur pleine, bord plus dense. Posée en fill sur un cercle.
function Bille({ id, tone, k = 1 }: { id: string; tone: string; k?: number }) {
  return (
    <radialGradient id={id} cx="0.36" cy="0.3" r="0.75">
      <stop offset="0" stopColor="#fff" stopOpacity={0.95 * k} />
      <stop offset="0.26" stopColor={tone} stopOpacity={0.82 * k} />
      <stop offset="0.72" stopColor={tone} stopOpacity={k} />
      <stop offset="1" stopColor={`color-mix(in srgb, ${tone} 76%, #1a0a66)`} stopOpacity={k} />
    </radialGradient>
  );
}

// Colonnes invisibles qui portent les bulles d'une série dessinée sur toute la largeur.
function TipColumns({ xs, width, height, tips }: { xs: number[]; width: number; height: number; tips: string[] }) {
  return (
    <g>
      {xs.map((x, i) => {
        const left = i === 0 ? 0 : (xs[i - 1] + x) / 2;
        const right = i === xs.length - 1 ? width : (x + xs[i + 1]) / 2;
        return <rect key={i} x={left} y={0} width={Math.max(0, right - left)} height={height} className="bs-tip-col" data-tip={tips[i]} />;
      })}
    </g>
  );
}

// Regroupe une série en n cases (somme), pour garder le même dessin quelle que soit la période.
export function buckets(values: number[], n: number) {
  if (!values.length) return Array.from({ length: n }, () => 0);
  // Moins de valeurs que de cases : on les garde telles quelles plutôt que d'en dupliquer.
  if (values.length <= n) return values;
  return Array.from({ length: n }, (_, i) => {
    const from = Math.floor((i * values.length) / n);
    const to = Math.max(from + 1, Math.floor(((i + 1) * values.length) / n));
    return values.slice(from, to).reduce((a, b) => a + b, 0);
  });
}

// Moyenne de chaque tranche quand une série est découpée en n tranches.
function averages(values: number[], n: number) {
  return Array.from({ length: n }, (_, i) => {
    const slice = values.slice(Math.floor((i * values.length) / n), Math.max(Math.floor((i * values.length) / n) + 1, Math.floor(((i + 1) * values.length) / n)));
    return slice.reduce((a, b) => a + b, 0) / slice.length;
  });
}

// Courbe lissée et aire en dégradé (couleur de la carte à 24 %, jusqu'à 0 en bas), sur toute la largeur.
function Area({ values, label, tone, tips }: { values: number[]; label: string; tone: ChartTone; tips?: string[] }) {
  const W = 200;
  const H = 70;
  const s = scale(values);
  const pts = values.length >= 2 ? values.map((v, i) => [(i / (values.length - 1)) * W, H - 6 - s(v) * (H - 18)] as [number, number]) : [];
  const line = pts.length ? smooth(pts) : `M0 ${H - 4} L${W} ${H - 4}`;
  const color = TONES[tone];
  const grad = `bs-area-${tone}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-[74px] w-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.3" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${W} ${H} L0 ${H} Z`} fill={`url(#${grad})`} className="bs-fade-once" />
      {/* Trois passes à épaisseur constante (le dessin s'étire avec la carte) : corps, teinte vive, reflet. */}
      <g fill="none" strokeLinecap="round" className="bs-fade-once">
        <path d={line} stroke={`color-mix(in srgb, ${color} 82%, #1a0a66)`} strokeWidth="5" vectorEffect="non-scaling-stroke" />
        <path d={line} stroke={color} strokeWidth="3.4" vectorEffect="non-scaling-stroke" />
        <path d={line} stroke="#fff" strokeOpacity="0.72" strokeWidth="1.1" vectorEffect="non-scaling-stroke" transform="translate(0 -0.8)" />
      </g>
      {tips && pts.length > 0 && <TipColumns xs={pts.map(([x]) => x)} width={W} height={H} tips={tips} />}
    </svg>
  );
}

// Courbe d'une série déjà découpée en tranches (une bulle par tranche), comme les mini-courbes de l'accueil.
export function AreaSpark({ values, label, tips, tone = 'violet' }: { values: number[]; label: string; tips?: string[]; tone?: ChartTone }) {
  return <Area values={values} label={label} tone={tone} tips={tips} />;
}

// Aire lissée d'une série brute : au-delà de dix points, moyenne par tranche (des collines douces, pas des pics).
export function AreaWave({ values: raw, label, tip, tone = 'blue' }: { values: number[]; label: string; tip?: RangeTip; tone?: ChartTone }) {
  const values = raw.length > 10 ? averages(raw, 10) : raw;
  const tips = tip ? bucketRanges(raw.length, 10).map(([from, to], i) => tip(from, to, values[i])) : undefined;
  return <Area values={values} label={label} tone={tone} tips={tips} />;
}

// Grille de points sur 7 lignes (13 colonnes pour 91 tranches) : point plus soutenu quand il y a eu de l'activité.
export function DotMatrix({
  values,
  label,
  tip,
  tone = 'blue',
}: {
  values: number[];
  label: string;
  tip?: (i: number, value: number) => string;
  tone?: ChartTone;
}) {
  const cells = values.slice(0, 91);
  const s = scale(cells);
  const cols = Math.max(1, Math.ceil(cells.length / 7));
  return (
    <svg viewBox={`0 0 ${cols * 12} 70`} role="img" aria-label={label} className="h-[74px] w-full" preserveAspectRatio="xMidYMid meet">
      <defs>
        <Bille id={`bs-bille-${tone}`} tone={TONES[tone]} />
      </defs>
      {cells.map((v, i) => {
        const col = Math.floor(i / 7);
        const row = i % 7;
        return (
          <circle
            key={i}
            cx={col * 12 + 6}
            cy={row * 10 + 5}
            r={v ? 2.9 + 1.3 * s(v) : 1.7}
            fill={v ? `url(#bs-bille-${tone})` : '#dfdfeb'}
            fillOpacity={v ? 0.62 + 0.38 * s(v) : 1}
            className="bs-fade-once"
            style={{ animationDelay: `${250 + col * 35}ms` }}
          />
        );
      })}
      {tip && cells.map((v, i) => <rect key={`t${i}`} x={Math.floor(i / 7) * 12} y={(i % 7) * 10} width="12" height="10" className="bs-tip-col" data-tip={tip(i, v)} />)}
    </svg>
  );
}

// Fil de verre : un tube fin qui relie les repères, une perle blanche sur chacun.
export function DottedLine({ values, label, tip, tone = 'orange' }: { values: number[]; label: string; tip?: RangeTip; tone?: ChartTone }) {
  const W = 150;
  const H = 62;
  const pts8 = buckets(values, 8);
  const s = scale(pts8);
  const last = Math.max(pts8.length - 1, 1);
  const pts = pts8.map((v, i) => [(i / last) * (W - 12) + 6, H - 8 - s(v) * (H - 20)] as [number, number]);
  const color = TONES[tone];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-[70px] w-full">
      <g className="bs-verre-fin">
        <VerreCadre width={W} height={H} />
        <path d={smooth(pts)} fill="none" stroke={color} strokeWidth="4.4" strokeLinecap="round" className="bs-fade-once" />
      </g>
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="3.1" fill="#fff" stroke={color} strokeWidth="1.7" className="bs-fade-once" style={{ animationDelay: `${350 + i * 60}ms` }} />
      ))}
      {tip && (
        <TipColumns
          xs={pts.map(([x]) => x)}
          width={W}
          height={H}
          tips={(values.length ? bucketRanges(values.length, 8) : []).map(([from, to], i) => tip(from, to, pts8[i]))}
        />
      )}
    </svg>
  );
}

// Sept barres verticales arrondies (la période découpée en sept tranches), en dégradé de la couleur de la carte.
export function Bars({ values, label, tip, tone = 'pink' }: { values: number[]; label: string; tip?: RangeTip; tone?: ChartTone }) {
  const seven = values.length === 7 ? values : buckets(values, 7);
  const s = scale(seven);
  const W = 150;
  const H = 70;
  const step = W / 7;
  const grad = `bs-bar-${tone}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-[74px] w-full">
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={TONES_2[tone]} />
          <stop offset="1" stopColor={TONES[tone]} />
        </linearGradient>
      </defs>
      <g className="bs-verre-fin">
        {seven.map((v, i) => {
          const h = v ? 14 + s(v) * (H - 18) : 6;
          return (
            <rect
              key={i}
              x={i * step + step / 2 - 5.5}
              y={H - h - 1}
              width="11"
              height={h}
              rx={v ? 5.5 : 3}
              fill={v ? `url(#${grad})` : '#e4e4ef'}
              className="bs-fade-once"
              style={{ animationDelay: `${300 + i * 60}ms` }}
            />
          );
        })}
      </g>
      {tip && values.length > 0 && (
        <TipColumns
          xs={seven.map((_, i) => i * step + step / 2)}
          width={W}
          height={H}
          tips={(values.length === 7 ? bucketRanges(7, 7) : bucketRanges(values.length, 7)).map(([from, to], i) => tip(from, to, seven[i]))}
        />
      )}
    </svg>
  );
}

// Jauge en demi-cercle : une rigole claire et le score en tube de verre, bleu à gauche, pêche à droite. Deux repères
// fins à 50 et 75 (les seuils des niveaux), une perle blanche au bout du score.
export function Gauge({ value, label, tip }: { value: number | null; label: string; tip?: string }) {
  const r = 38;
  const cx = 50;
  const cy = 50;
  const at = (v: number, rad = r) => {
    const a = Math.PI * (1 - v / 100);
    return [cx + Math.cos(a) * rad, cy - Math.sin(a) * rad] as const;
  };
  const arc = (from: number, to: number) => {
    const [x0, y0] = at(from);
    const [x1, y1] = at(to);
    return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  };
  const [ex, ey] = at(value ?? 0);
  return (
    <svg viewBox="0 0 100 58" role="img" aria-label={label} className="mx-auto h-[76px] w-auto overflow-visible">
      <defs>
        <linearGradient id="bs-jauge" gradientUnits="userSpaceOnUse" x1={cx - r} y1="0" x2={cx + r} y2="0">
          <stop offset="0" stopColor="#2457ff" />
          <stop offset="0.3" stopColor="#5a35ff" />
          <stop offset="0.58" stopColor="#a030ff" />
          <stop offset="0.82" stopColor="#f547f0" />
          <stop offset="1" stopColor="#ff9e86" />
        </linearGradient>
      </defs>
      <path d={arc(0, 100)} fill="none" stroke="#ededf6" strokeWidth="11" strokeLinecap="round" />
      {[50, 75].map((v) => {
        const [x0, y0] = at(v, r - 8.5);
        const [x1, y1] = at(v, r - 11.5);
        return <line key={v} x1={x0} y1={y0} x2={x1} y2={y1} stroke="#b9b9cc" strokeWidth="1.4" strokeLinecap="round" />;
      })}
      {value !== null && (
        <g className="bs-fade-once">
          <path d={arc(0, Math.max(value, 0.5))} fill="none" stroke="url(#bs-jauge)" strokeWidth="11" strokeLinecap="round" className="bs-verre-fin" />
          <circle cx={ex} cy={ey} r="2.6" fill="#fff" />
        </g>
      )}
      {tip && <rect x="0" y="0" width="100" height="58" className="bs-tip-col" data-tip={tip} />}
    </svg>
  );
}

// Ordre fixe, vérifié pour les daltoniens (skill dataviz : deux voisines ne se confondent jamais) ; chaque part garde
// aussi son nom et sa valeur en légende.
// Plus d'orange ni d'ocre (demande d'albino, 23 décembre) : bleu nuit et cyan BlackStart à leur place.
export const SERIES_COLORS = ['#4a35ff', '#0b2a6b', '#d63fc6', '#0f9f70', '#2f9bf0', '#b04bff', '#04b8e8', '#7f86a8', '#ff86b0'] as const;
export const PLAN_COLORS = { standard: TONES.blue, advanced: TONES.violet, premium: TONES.pink } as const;

// Anneau épais : une part par segment (séparées par un fin espace blanc), total au centre.
export function Donut({
  segments,
  center,
  caption,
  format,
}: {
  segments: { label: string; value: number; color: string }[];
  center: string;
  caption: string;
  // Valeur d'une part dans sa bulle (« 12 min ») ; sans elle, pas de bulle.
  format?: (value: number) => string;
}) {
  const total = segments.reduce((n, s) => n + s.value, 0);
  const r = 60;
  const c = 2 * Math.PI * r;
  const masque = `bs-anneau-${useId().replace(/:/g, '')}`;
  let offset = 0;
  return (
    <svg viewBox="0 0 160 160" aria-hidden="true" className="mx-auto h-auto w-full overflow-visible">
      {/* Arrivée : l'anneau se remplit d'un seul tour, dans le sens des parts (app/bs-arrivee.css). */}
      <mask id={masque} maskUnits="userSpaceOnUse" x="-20" y="-20" width="200" height="200">
        <circle cx="80" cy="80" r={r} fill="none" stroke="#fff" strokeWidth="40" pathLength={400} transform="rotate(-90 80 80)" className="bs-arrive-balaye" />
      </mask>
      <circle cx="80" cy="80" r={r} fill="none" stroke={TRACK} strokeWidth="22" />
      <g className="bs-verre" mask={`url(#${masque})`}>
        {total > 0 &&
          segments
            .filter((s) => s.value > 0)
            .map((s) => {
              const len = (s.value / total) * c;
              const el = (
                <circle
                  key={s.label}
                  cx="80"
                  cy="80"
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="22"
                  strokeDasharray={`${Math.max(0, len - (segments.length > 1 ? 5 : 0))} ${c}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 80 80)"
                  className={format ? 'bs-tip-hit' : undefined}
                  data-tip={format ? `${s.label}\n${format(s.value)} · ${Math.round((s.value / total) * 100)} %` : undefined}
                />
              );
              offset += len;
              return el;
            })}
      </g>
      <text x="80" y="82" textAnchor="middle" fontSize="18" fontWeight="700" fill={INK} pointerEvents="none">
        {center}
      </text>
      <text x="80" y="98" textAnchor="middle" fontSize="9.5" fontWeight="500" fill={INK_2} pointerEvents="none">
        {caption}
      </text>
    </svg>
  );
}

export function PlanDonut({
  segments,
  center,
  caption,
  labels,
  format,
}: {
  segments: { key: keyof typeof PLAN_COLORS; value: number }[];
  center: string;
  caption: string;
  labels?: Record<keyof typeof PLAN_COLORS, string>;
  format?: (value: number) => string;
}) {
  return (
    <Donut
      segments={segments.map((s) => ({ label: labels?.[s.key] ?? s.key, value: s.value, color: PLAN_COLORS[s.key] }))}
      center={center}
      caption={caption}
      format={format}
    />
  );
}

// Entonnoir : une goutte de verre étirée (bleu, violet, rose, pêche) dont l'épaisseur suit chaque étape, posée sur
// une grille de repères en tirets. Fixe après un fondu d'entrée.
export function FunnelFlow({ values, label, tips, className }: { values: number[]; label: string; tips?: string[]; className?: string }) {
  const W = 400;
  const H = 130;
  const max = Math.max(...values, 1);
  const half = (v: number) => Math.max(1.5, (v / max) * (H / 2 - 12));
  const xs = values.map((_, i) => ((i + 0.5) / values.length) * W);
  const profile: [number, number][] = [[0, half(values[0] ?? 0)], ...values.map((v, i) => [xs[i], half(v)] as [number, number]), [W - 12, 1.2]];
  const top = smooth(profile.map(([x, h]) => [x, H / 2 - h]));
  const bottom = smooth(profile.map(([x, h]) => [x, H / 2 + h] as [number, number]).reverse()).replace(/^M/, 'L');
  const shape = `${top} ${bottom} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className={cn('min-h-[130px] w-full flex-1 overflow-visible', className)} preserveAspectRatio="none">
      <defs>
        <linearGradient id="bs-funnel" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2457ff" />
          <stop offset="0.24" stopColor="#4a35ff" />
          <stop offset="0.48" stopColor="#a030ff" />
          <stop offset="0.72" stopColor="#f547f0" />
          <stop offset="0.9" stopColor="#ff86b0" />
          <stop offset="1" stopColor="#ffbe86" />
        </linearGradient>
      </defs>
      {xs.map((x, i) => (
        <line key={i} x1={x} x2={x} y1="4" y2={H - 4} stroke={LINE} strokeWidth="1" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
      ))}
      <g className="bs-fade-once">
        <path d={shape} fill="url(#bs-funnel)" className="bs-verre" />
        <line x1={W - 12} x2={W} y1={H / 2} y2={H / 2} stroke={TONES.orange} strokeOpacity="0.7" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </g>
      {tips && <TipColumns xs={xs} width={W} height={H} tips={tips} />}
    </svg>
  );
}

// Couleurs des tuiles (et des pastilles de légende) ; texte foncé de la même famille, lisible sur la teinte.
export const HEX_COLORS = ['#4a35ff', '#0b2a6b', '#d63fc6', '#0f9f70', '#2f9bf0', '#b04bff'] as const;
const HEX_TEXT = ['#3420c4', '#0b1c34', '#9c2b8f', '#0b6e4d', '#14639f', '#6f22b8'] as const;

// Santé en nid d'abeille : un anneau hexagonal découpé en tuiles teintées (une par facette, nom et valeur dedans),
// score global dans l'hexagone blanc central. Les couleurs suivent l'ordre des tuiles.
export function HexHealth({
  facets,
  center,
  caption,
  detail,
  names = true,
}: {
  facets: { label: string; value: number | null }[];
  center: number | null;
  caption: string;
  // Noms dans les tuiles ; inutiles (et coupés) quand la légende est écrite à côté : seule la note reste, plus grande.
  names?: boolean;
  // Détail de la bulle d'une tuile (« 4 appels notés ») ; le nom complet et la note y sont toujours.
  detail?: (i: number) => string | undefined;
}) {
  const cx = 100;
  const cy = 100;
  const R = 92;
  const r = 44;
  const n = Math.max(facets.length, 1);
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  // Distance du centre au bord d'un hexagone « pointe en haut » dans la direction d'angle a (degrés).
  const reach = (rad: number, a: number) => {
    const m = ((a % 60) + 60) % 60;
    const d = Math.min(m, 60 - m) * (Math.PI / 180);
    return (rad * Math.cos(Math.PI / 6)) / Math.cos(d);
  };
  const at = (rad: number, a: number) => [cx + Math.cos(toRad(a)) * reach(rad, a), cy + Math.sin(toRad(a)) * reach(rad, a)] as const;
  // Sommets de l'hexagone rencontrés entre deux angles (pour suivre ses arêtes).
  const cornersBetween = (a0: number, a1: number) => Array.from({ length: 19 }, (_, k) => -450 + 60 * k).filter((c) => c > a0 && c < a1);
  const tile = (a0: number, a1: number) => {
    const between = cornersBetween(a0, a1);
    const outer = [a0, ...between, a1].map((a) => at(R, a));
    const inner = [a1, ...[...between].reverse(), a0].map((a) => at(r, a));
    return [...outer, ...inner].map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ') + ' Z';
  };
  // Secteurs égaux, le premier centré en haut puis dans le sens des aiguilles d'une montre.
  const step = 360 / n;
  const inner = [-90, -30, 30, 90, 150, 210].map((a) => at(r - 3, a));
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" className="h-auto w-full max-w-[214px] overflow-visible" style={{ filter: 'drop-shadow(0 12px 14px rgb(86 48 220 / 0.16))' }}>
      <defs>
        {HEX_COLORS.map((color, k) => (
          <linearGradient key={color} id={`bs-vitre-${k}`} x1="0.1" y1="0" x2="0.9" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
            <stop offset="0.18" stopColor={`color-mix(in srgb, ${color} 14%, #fff)`} />
            <stop offset="1" stopColor={`color-mix(in srgb, ${color} 36%, #fff)`} />
          </linearGradient>
        ))}
      </defs>
      {facets.map((f, i) => {
        const a0 = -90 + step * i - step / 2;
        const a1 = a0 + step;
        const mid = (a0 + a1) / 2;
        const [lx, ly] = at((R + r) / 2 + 2, mid);
        const name = f.label.length > 11 ? `${f.label.slice(0, 10)}…` : f.label;
        const k = i % HEX_COLORS.length;
        return (
          <g
            key={f.label}
            className="bs-fade-once bs-tip-hit"
            style={{ animationDelay: `${300 + i * 80}ms` }}
            data-tip={[f.label, f.value === null ? '—' : `${f.value} / 100`, detail?.(i)].filter(Boolean).join('\n')}
          >
            {/* Vitrail : une plaque teintée, son arête de couleur, un filet de lumière en haut. */}
            <path d={tile(a0 + 1.6, a1 - 1.6)} fill={f.value === null ? '#f1f1f7' : `url(#bs-vitre-${k})`} stroke={f.value === null ? '#e6e6f0' : HEX_COLORS[k]} strokeOpacity={f.value === null ? 1 : 0.62} strokeWidth="1.6" strokeLinejoin="round" />
            {names && (
              <text x={lx} y={ly - 2} textAnchor="middle" fontSize="7.4" fontWeight="500" fill={INK_2}>
                {name}
              </text>
            )}
            <text x={lx} y={names ? ly + 10 : ly + 5} textAnchor="middle" fontSize={names ? 11 : 14.5} fontWeight="700" fill={f.value === null ? INK_2 : HEX_TEXT[k]}>
              {f.value ?? '—'}
            </text>
          </g>
        );
      })}
      <path d={inner.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ') + ' Z'} fill="#fff" stroke={LINE} strokeWidth="1.5" strokeLinejoin="round" />
      <text x={cx} y={cy + 4} textAnchor="middle" fontSize="24" fontWeight="700" fill={INK} data-tip={`${caption}\n${center ?? '—'}${center === null ? '' : ' / 100'}`}>
        {center ?? '—'}
      </text>
      <text x={cx} y={cy + 17} textAnchor="middle" fontSize="7.5" fontWeight="500" fill={INK_2}>
        {caption}
      </text>
    </svg>
  );
}

// Billes de verre aux couleurs de la marque, texte blanc (contraste AA sur le cœur de chaque teinte).
const BUBBLE_FILLS = ['#5a2df0', '#1f5ae8', '#b8309f', '#0c7f5a'];

// Place et taille de base des bulles, pour une à quatre catégories : elles se touchent sans se recouvrir. ref est la
// part pour laquelle la bulle garde exactement ce rayon.
const BUBBLE_SPOTS = [
  [{ x: 120, y: 82, r: 72, ref: 1 }],
  [
    { x: 76, y: 82, r: 62, ref: 0.65 },
    { x: 185, y: 98, r: 43, ref: 0.35 },
  ],
  [
    { x: 74, y: 80, r: 57, ref: 0.5 },
    { x: 171, y: 52, r: 42, ref: 0.3 },
    { x: 160, y: 134, r: 33, ref: 0.2 },
  ],
  [
    { x: 66, y: 80, r: 52, ref: 0.4 },
    { x: 154, y: 48, r: 37, ref: 0.28 },
    { x: 132, y: 134, r: 29, ref: 0.18 },
    { x: 186, y: 121, r: 25, ref: 0.14 },
  ],
];

// Coupe un libellé en deux lignes au blanc le plus proche du milieu (« Décision / repoussée »).
function twoLines(label: string) {
  if (label.length <= 11 || !label.includes(' ')) return [label.length > 15 ? `${label.slice(0, 14)}…` : label];
  const spaces = [...label].flatMap((c, i) => (c === ' ' ? [i] : []));
  const cut = spaces.reduce((best, i) => (Math.abs(i - label.length / 2) < Math.abs(best - label.length / 2) ? i : best));
  return [label.slice(0, cut), label.slice(cut + 1)].map((l) => (l.length > 14 ? `${l.slice(0, 13)}…` : l));
}

// Bulles : une par catégorie, quatre au plus (la plus grosse d'abord) ; leur taille suit la part de chacune dans le
// total. Billes de verre avec leur lumière au sol, légende lisible dessous, aucun mouvement après l'entrée.
export function Bubbles({ items, format }: { items: { label: string; value: number }[]; format?: (value: number) => string }) {
  const top = items.slice(0, 4);
  const total = items.reduce((n, i) => n + i.value, 0);
  if (top.length === 0) return null;
  const spots = BUBBLE_SPOTS[top.length - 1];
  const percent = (value: number) => Math.round(total ? (value / total) * 100 : 0);
  return (
    <>
      <svg viewBox="0 0 240 175" aria-hidden="true" className="mx-auto h-auto w-full max-w-[300px] overflow-visible">
        <defs>
          {BUBBLE_FILLS.map((color, i) => (
            <radialGradient key={color} id={`bs-bulle-${i}`} cx="0.5" cy="0.44" r="0.6">
              <stop offset="0" stopColor={`color-mix(in srgb, ${color} 94%, #fff)`} />
              <stop offset="0.62" stopColor={color} />
              <stop offset="0.86" stopColor={`color-mix(in srgb, ${color} 74%, #ff9df2)`} />
              <stop offset="1" stopColor={`color-mix(in srgb, ${color} 70%, #12064a)`} />
            </radialGradient>
          ))}
          <linearGradient id="bs-bulle-reflet" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.92" />
            <stop offset="1" stopColor="#fff" stopOpacity="0.04" />
          </linearGradient>
          <filter id="bs-bulle-flou" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="6.5" />
          </filter>
        </defs>
        {top.map((item, i) => {
          const share = total ? item.value / total : 0;
          const radius = spots[i].r * Math.min(1.12, Math.max(0.78, Math.sqrt(share / spots[i].ref)));
          const lines = twoLines(item.label);
          const [size, small] = radius >= 60 ? [25, 10.5] : radius >= 44 ? [18, 8.5] : [i === 1 ? 14 : 12, 7.5];
          const y0 = spots[i].y - (lines.length - 1) * small * 0.45;
          return (
            <g
              key={item.label}
              className="bs-fade-once bs-tip-hit"
              style={{ animationDelay: `${300 + i * 100}ms` }}
              data-tip={format ? `${item.label}\n${format(item.value)} · ${percent(item.value)} %` : undefined}
            >
              {/* Lumière colorée au sol, bille, reflet de fenêtre en haut, contre-jour en bas. */}
              <ellipse cx={spots[i].x + radius * 0.12} cy={spots[i].y + radius * 0.92} rx={radius * 0.74} ry={radius * 0.26} fill={BUBBLE_FILLS[i]} opacity="0.42" filter="url(#bs-bulle-flou)" />
              <circle cx={spots[i].x} cy={spots[i].y} r={radius} fill={`url(#bs-bulle-${i})`} />
              <ellipse cx={spots[i].x - radius * 0.1} cy={spots[i].y - radius * 0.7} rx={radius * 0.52} ry={radius * 0.17} fill="url(#bs-bulle-reflet)" />
              <path d={`M${spots[i].x - radius * 0.62} ${spots[i].y + radius * 0.62} A${radius * 0.88} ${radius * 0.88} 0 0 0 ${spots[i].x + radius * 0.62} ${spots[i].y + radius * 0.62}`} fill="none" stroke="#fff" strokeOpacity="0.5" strokeWidth={radius * 0.045} strokeLinecap="round" />
              <text x={spots[i].x} y={y0 + 1} textAnchor="middle" fontSize={size} fontWeight="700" fill="#fff">
                {percent(item.value)}%
              </text>
              {lines.map((line, k) => (
                <text key={k} x={spots[i].x} y={y0 + small * 1.65 + k * small * 1.1} textAnchor="middle" fontSize={small} fontWeight="500" fill="#fff" fillOpacity="0.95">
                  {line}
                </text>
              ))}
            </g>
          );
        })}
      </svg>
      <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2 text-[13px]">
        {top.map((item, i) => (
          <li key={item.label} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2.5 text-bs-ink">
              <span aria-hidden="true" className="bs-bille size-3 shrink-0" style={{ ['--b' as string]: BUBBLE_FILLS[i] }} />
              <span className="truncate">{item.label}</span>
            </span>
            <span className="shrink-0 font-semibold text-bs-ink tabular-nums">{format ? format(item.value) : `${percent(item.value)} %`}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

// Tendance d'une ligne du tableau (moyenne glissante pour lisser les jours sans appel) : verte, rouge ou orange.
export function TrendLine({ values, tone, tip }: { values: number[]; tone: 'up' | 'down' | 'flat'; tip?: (i: number, value: number) => string }) {
  const W = 84;
  const H = 22;
  const s = scale(values);
  const pts = values.map((v, i) => [(i / Math.max(values.length - 1, 1)) * W, H - 3 - s(v) * (H - 6)] as [number, number]);
  const stroke = tone === 'down' ? '#e5345a' : tone === 'up' ? TONES.green : TONES.orange;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="h-5 w-[84px] overflow-visible">
      <path d={pts.length > 1 ? smooth(pts) : `M0 ${H / 2} L${W} ${H / 2}`} fill="none" stroke={stroke} strokeWidth="2.6" strokeLinecap="round" pathLength={1} className="bs-draw-once" />
      {tip && pts.length > 0 && <TipColumns xs={pts.map(([x]) => x)} width={W} height={H} tips={values.map((v, i) => tip(i, v))} />}
    </svg>
  );
}

// Moyenne glissante sur k points (pour les tendances quotidiennes).
export function rolling(values: number[], k: number) {
  return values.map((_, i) => {
    const slice = values.slice(Math.max(0, i - k + 1), i + 1);
    return slice.reduce((a, b) => a + b, 0) / slice.length;
  });
}

// Objet décoratif de la carte « À retenir » : un diamant en verre soufflé (image calculée en 3D). Fixe.
// Version bleue (Réglages > Apparence) : la même gemme recolorée ; une seule des deux est montrée et téléchargée.
export function GlassRing({ className }: { className?: string }) {
  return ['/verre/v1/i/gem-384.webp', '/verre/v1/bleu/gem-384.webp'].map((src, i) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={src}
      src={src}
      alt=""
      width={384}
      height={384}
      loading="lazy"
      decoding="async"
      className={cn('bs-objet', i ? 'bs-verre-bleu' : 'bs-verre-defaut', className ?? 'h-auto w-[132px]')}
    />
  ));
}
