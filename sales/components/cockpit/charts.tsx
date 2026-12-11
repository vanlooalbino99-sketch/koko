// Graphiques du tableau de bord et du cockpit, dessinés en SVG sur fond clair avec les couleurs Blackstart (skill
// blackstart-premium-saas), à partir des chiffres calculés par le serveur. Une seule entrée en fondu, puis des
// graphiques immobiles : aucune animation qui tourne en boucle. Les bulles passent par l'attribut data-tip
// (components/charts/chart-tips.tsx).

export const TONES = { violet: '#7138e8', blue: '#3457f5', green: '#16a36a', orange: '#f28a55', pink: '#d64dbb' } as const;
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
          <stop offset="0" stopColor={color} stopOpacity="0.24" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${W} ${H} L0 ${H} Z`} fill={`url(#${grad})`} className="bs-fade-once" />
      <path d={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="bs-fade-once" />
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
      {cells.map((v, i) => {
        const col = Math.floor(i / 7);
        const row = i % 7;
        return (
          <circle
            key={i}
            cx={col * 12 + 6}
            cy={row * 10 + 5}
            r={v ? 2.5 : 2}
            fill={v ? TONES[tone] : '#e3e3ee'}
            fillOpacity={v ? 0.35 + 0.65 * s(v) : 1}
            className="bs-fade-once"
            style={{ animationDelay: `${250 + col * 35}ms` }}
          />
        );
      })}
      {tip && cells.map((v, i) => <rect key={`t${i}`} x={Math.floor(i / 7) * 12} y={(i % 7) * 10} width="12" height="10" className="bs-tip-col" data-tip={tip(i, v)} />)}
    </svg>
  );
}

// Ligne en tirets : un point cerclé par repère (blanc, contour de la couleur de la carte).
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
      <path d={smooth(pts)} fill="none" stroke={color} strokeOpacity="0.55" strokeWidth="1.6" strokeDasharray="3 4" strokeLinecap="round" className="bs-fade-once" />
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="3" fill="#fff" stroke={color} strokeWidth="1.8" className="bs-fade-once" style={{ animationDelay: `${350 + i * 60}ms` }} />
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
          <stop offset="0" stopColor={TONES[tone]} />
          <stop offset="1" stopColor={TONES[tone]} stopOpacity="0.45" />
        </linearGradient>
      </defs>
      {seven.map((v, i) => {
        const h = v ? 14 + s(v) * (H - 16) : 5;
        return (
          <rect
            key={i}
            x={i * step + step / 2 - 4.5}
            y={H - h}
            width="9"
            height={h}
            rx="4.5"
            fill={v ? `url(#${grad})` : LINE}
            className="bs-fade-once"
            style={{ animationDelay: `${300 + i * 60}ms` }}
          />
        );
      })}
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

// Jauge en demi-cercle : zones grise (< 50), pervenche (50-75) et violette (≥ 75), aiguille encre sur la valeur.
export function Gauge({ value, label, tip }: { value: number | null; label: string; tip?: string }) {
  const r = 36;
  const cx = 50;
  const cy = 48;
  const arc = (from: number, to: number) => {
    const a0 = Math.PI * (1 - from / 100);
    const a1 = Math.PI * (1 - to / 100);
    return `M${(cx + Math.cos(a0) * r).toFixed(2)} ${(cy - Math.sin(a0) * r).toFixed(2)} A${r} ${r} 0 0 1 ${(cx + Math.cos(a1) * r).toFixed(2)} ${(cy - Math.sin(a1) * r).toFixed(2)}`;
  };
  const deg = ((value ?? 0) / 100) * 180 - 90;
  return (
    <svg viewBox="0 0 100 56" role="img" aria-label={label} className="mx-auto h-[66px] w-auto">
      <path d={arc(0, 49)} fill="none" stroke="#e6e6f0" strokeWidth="12" />
      <path d={arc(51, 74)} fill="none" stroke="#b9c3ff" strokeWidth="12" />
      <path d={arc(76, 100)} fill="none" stroke={TONES.violet} strokeWidth="12" />
      {value !== null && (
        <path
          d={`M${cx - 2.4} ${cy} L${cx} ${cy - r + 4} L${cx + 2.4} ${cy} Z`}
          fill={INK}
          transform={`rotate(${deg} ${cx} ${cy})`}
          className="bs-fade-once"
        />
      )}
      <circle cx={cx} cy={cy} r="4" fill={INK} />
      <circle cx={cx} cy={cy} r="1.5" fill="#fff" />
      {tip && <rect x="0" y="0" width="100" height="56" className="bs-tip-col" data-tip={tip} />}
    </svg>
  );
}

export const SERIES_COLORS = ['#7138e8', '#3457f5', '#d64dbb', '#f28a55', '#16a36a', '#5b8def', '#a78bfa', '#e0a43a', '#8a8aa0'] as const;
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
  let offset = 0;
  return (
    <svg viewBox="0 0 160 160" aria-hidden="true" className="h-auto w-full max-w-[176px]">
      <circle cx="80" cy="80" r={r} fill="none" stroke={TRACK} strokeWidth="24" />
      <g className="bs-fade-once">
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
                  strokeWidth="24"
                  strokeDasharray={`${Math.max(0, len - (segments.length > 1 ? 2.5 : 0))} ${c}`}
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

// Entonnoir : une bande en dégradé Blackstart (bleu, violet, rose, orange) dont l'épaisseur suit chaque étape, posée
// sur une grille de repères en tirets, avec une ombre colorée douce. Fixe après un fondu d'entrée.
export function FunnelFlow({ values, label, tips }: { values: number[]; label: string; tips?: string[] }) {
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
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-[130px] w-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id="bs-funnel" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={TONES.blue} />
          <stop offset="0.38" stopColor={TONES.violet} />
          <stop offset="0.72" stopColor={TONES.pink} />
          <stop offset="1" stopColor={TONES.orange} />
        </linearGradient>
        <filter id="bs-funnel-shadow" x="-5%" y="-30%" width="110%" height="160%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>
      {xs.map((x, i) => (
        <line key={i} x1={x} x2={x} y1="4" y2={H - 4} stroke={LINE} strokeWidth="1" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
      ))}
      <g className="bs-fade-once">
        <path d={shape} fill="url(#bs-funnel)" opacity="0.28" filter="url(#bs-funnel-shadow)" transform="translate(0 7)" />
        <path d={shape} fill="url(#bs-funnel)" />
        <line x1={W - 12} x2={W} y1={H / 2} y2={H / 2} stroke={TONES.orange} strokeOpacity="0.7" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </g>
      {tips && <TipColumns xs={xs} width={W} height={H} tips={tips} />}
    </svg>
  );
}

// Couleurs des tuiles (et des pastilles de légende) ; texte foncé de la même famille, lisible sur la teinte.
export const HEX_COLORS = ['#7138e8', '#3457f5', '#d64dbb', '#f28a55', '#16a36a', '#5b8def'] as const;
const HEX_TEXT = ['#4f22b8', '#233fc4', '#9c2b84', '#a8481a', '#0d6f47', '#2852b8'] as const;

// Santé en nid d'abeille : un anneau hexagonal découpé en tuiles teintées (une par facette, nom et valeur dedans),
// score global dans l'hexagone blanc central. Les couleurs suivent l'ordre des tuiles.
export function HexHealth({
  facets,
  center,
  caption,
  detail,
}: {
  facets: { label: string; value: number | null }[];
  center: number | null;
  caption: string;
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
    <svg viewBox="0 0 200 200" aria-hidden="true" className="h-auto w-full max-w-[200px]">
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
            <path
              d={tile(a0, a1)}
              fill={f.value === null ? '#f1f1f7' : HEX_COLORS[k]}
              fillOpacity={f.value === null ? 1 : 0.17}
              stroke="#fff"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <text x={lx} y={ly - 2} textAnchor="middle" fontSize="7.4" fontWeight="500" fill={INK_2}>
              {name}
            </text>
            <text x={lx} y={ly + 10} textAnchor="middle" fontSize="11" fontWeight="700" fill={f.value === null ? INK_2 : HEX_TEXT[k]}>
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

// Bulles pleines aux couleurs de la marque, texte blanc (contraste AA sur chaque teinte).
const BUBBLE_FILLS = ['#7138e8', '#3457f5', '#b8379c', '#1b1f8f'];

// Coupe un libellé en deux lignes au blanc le plus proche du milieu (« Décision / repoussée »).
function twoLines(label: string) {
  if (label.length <= 11 || !label.includes(' ')) return [label.length > 15 ? `${label.slice(0, 14)}…` : label];
  const spaces = [...label].flatMap((c, i) => (c === ' ' ? [i] : []));
  const cut = spaces.reduce((best, i) => (Math.abs(i - label.length / 2) < Math.abs(best - label.length / 2) ? i : best));
  return [label.slice(0, cut), label.slice(cut + 1)].map((l) => (l.length > 14 ? `${l.slice(0, 13)}…` : l));
}

// Bulles : une par catégorie (grosse à gauche, trois plus petites qui la touchent) ; leur taille suit la part de
// chacune autour de ce gabarit. Ombre colorée douce, aucun mouvement après l'entrée.
export function Bubbles({ items, format }: { items: { label: string; value: number }[]; format?: (value: number) => string }) {
  const top = items.slice(0, 4);
  const total = top.reduce((n, i) => n + i.value, 0);
  const spots = [
    { x: 66, y: 80, r: 52, ref: 0.4 },
    { x: 154, y: 48, r: 37, ref: 0.28 },
    { x: 132, y: 134, r: 29, ref: 0.18 },
    { x: 186, y: 121, r: 25, ref: 0.14 },
  ];
  return (
    <svg viewBox="0 0 240 175" aria-hidden="true" className="h-auto w-full overflow-visible">
      <defs>
        <filter id="bs-bubble-shadow" x="-30%" y="-30%" width="160%" height="170%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#4c3cc8" floodOpacity="0.22" />
        </filter>
      </defs>
      {top.map((item, i) => {
        const share = total ? item.value / total : 0;
        const radius = spots[i].r * Math.min(1.12, Math.max(0.78, Math.sqrt(share / spots[i].ref)));
        const lines = twoLines(item.label);
        const big = i === 0;
        const y0 = spots[i].y - (lines.length - 1) * 4;
        return (
          <g
            key={item.label}
            className="bs-fade-once bs-tip-hit"
            style={{ animationDelay: `${300 + i * 100}ms` }}
            data-tip={format ? `${item.label}\n${format(item.value)} · ${Math.round(share * 100)} %` : undefined}
          >
            <circle cx={spots[i].x} cy={spots[i].y} r={radius} fill={BUBBLE_FILLS[i]} filter="url(#bs-bubble-shadow)" />
            <text x={spots[i].x} y={y0 + (big ? 1 : 0)} textAnchor="middle" fontSize={big ? 17 : i === 1 ? 14 : 12} fontWeight="700" fill="#fff">
              {Math.round(share * 100)}%
            </text>
            {lines.map((line, k) => (
              <text key={k} x={spots[i].x} y={y0 + (big ? 15 : 12) + k * 9} textAnchor="middle" fontSize={big ? 8.5 : 7.5} fontWeight="500" fill="#fff" fillOpacity="0.95">
                {line}
              </text>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

// Tendance d'une ligne du tableau (moyenne glissante pour lisser les jours sans appel) : verte, rouge ou orange.
export function TrendLine({ values, tone, tip }: { values: number[]; tone: 'up' | 'down' | 'flat'; tip?: (i: number, value: number) => string }) {
  const W = 84;
  const H = 22;
  const s = scale(values);
  const pts = values.map((v, i) => [(i / Math.max(values.length - 1, 1)) * W, H - 3 - s(v) * (H - 6)] as [number, number]);
  const stroke = tone === 'down' ? '#e5484d' : tone === 'up' ? TONES.green : TONES.orange;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="h-5 w-[84px] overflow-visible">
      <path d={pts.length > 1 ? smooth(pts) : `M0 ${H / 2} L${W} ${H / 2}`} fill="none" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" pathLength={1} className="bs-draw-once" />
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

// Anneau décoratif de la carte « À retenir » : ruban en dégradé Blackstart, reflet blanc et ombre colorée. Fixe.
export function GlassRing({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" className={className ?? 'h-auto w-[112px]'}>
      <defs>
        <linearGradient id="bs-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={TONES.blue} />
          <stop offset="0.45" stopColor={TONES.violet} />
          <stop offset="0.75" stopColor={TONES.pink} />
          <stop offset="1" stopColor={TONES.orange} />
        </linearGradient>
        <filter id="bs-ring-shadow" x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow dx="0" dy="9" stdDeviation="8" floodColor="#7138e8" floodOpacity="0.3" />
        </filter>
      </defs>
      <g transform="rotate(-32 60 62)">
        <ellipse cx="60" cy="62" rx="30" ry="44" fill="none" stroke="url(#bs-ring)" strokeWidth="13" filter="url(#bs-ring-shadow)" />
        <ellipse cx="60" cy="62" rx="30" ry="44" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="2.2" strokeDasharray="38 400" strokeDashoffset="-150" strokeLinecap="round" />
      </g>
    </svg>
  );
}
