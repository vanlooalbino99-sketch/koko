import { ProspectAvatar } from '@/components/avatars/prospect-avatar';
import { VerreIcon, type VerreName } from '@/components/verre/icon';
import type { Dictionary } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { ImageVerre } from '@/components/apparence/image-verre';

// Fonctionnalités de l'accueil : chaque carte montre le produit au travail (données d'exemple) plutôt qu'une icône et
// deux lignes. Grille de 12 colonnes aux largeurs inégales : 7/5, 5/7, puis 6/6. Rien ne bouge.

type Landing = Dictionary['landing'];
type Scenes = Landing['scenes'];

function Card({ title, text, icon, className, children }: { title: string; text: string; icon: VerreName; className?: string; children: React.ReactNode }) {
  return (
    <li className={cn('bs-card bs-card-hover bs-defile relative flex min-w-0 flex-col overflow-hidden rounded-[28px] p-7 sm:p-8', className)}>
      <div className="flex items-start gap-4">
        <VerreIcon name={icon} size={60} className="-mt-1.5 -ml-2" />
        <div className="min-w-0">
          <h3 className="font-display text-[21px] leading-tight font-semibold tracking-[-0.02em] text-bs-ink">{title}</h3>
          <p className="mt-1.5 max-w-[46ch] text-[15px] leading-relaxed text-bs-ink-2 text-pretty">{text}</p>
        </div>
      </div>
      <div aria-hidden="true" className="mt-auto pt-7">
        {children}
      </div>
    </li>
  );
}

// Appel en cours : le portrait, le chrono, et l'onde de verre qui sort de la carte.
function VoiceScene({ s }: { s: Scenes }) {
  return (
    <div className="relative -mx-8 -mb-8 h-[236px] sm:h-[268px]">
      <ImageVerre src="/verre/v1/souffle-1200.webp" srcSet="/verre/v1/souffle-1200.webp 1200w, /verre/v1/souffle-2400.webp 2400w" sizes="(min-width: 1024px) 760px, 100vw" width={2400} height={900} alt="" loading="lazy" decoding="async" className="absolute inset-x-0 bottom-0 h-full w-full max-w-none object-cover object-[60%_70%]" />
      <span className="bs-plaque absolute top-0 left-8 flex items-center gap-3 py-2.5 pr-5 pl-2.5">
        <ProspectAvatar face={1036} size={52} />
        <span className="leading-tight">
          <span className="block text-[14.5px] font-semibold text-bs-ink">{s.call.name}</span>
          <span className="block text-[12.5px] text-bs-ink-2">{s.call.role}</span>
        </span>
        <span className="ml-3 flex items-center gap-1.5 text-[13px] font-semibold text-bs-ink tabular-nums">
          <span className="size-2 rounded-full bg-bs-green" />
          {s.call.time}
        </span>
      </span>
    </div>
  );
}

// Correction : ce qui a été dit, barré de rouge doux, et la phrase à dire à la place.
function CoachScene({ s }: { s: Scenes }) {
  return (
    <div className="grid gap-3">
      <p className="max-w-[88%] rounded-2xl rounded-bl-md bg-bs-soft px-4 py-3 text-[14.5px] leading-snug text-bs-ink ring-1 ring-bs-line">
        <span className="block text-[11.5px] font-semibold text-bs-ink-2">{s.coach.saidLabel}</span>
        <span className="mt-1 block underline decoration-[#ff7b8d] decoration-2 underline-offset-4">{s.coach.said}</span>
      </p>
      <p className="ml-auto max-w-[92%] rounded-2xl rounded-br-md bg-[linear-gradient(120deg,#eef0ff,#f7ecff_60%,#fff0f5)] px-4 py-3 text-[15.5px] leading-snug font-medium text-bs-ink ring-1 ring-[#e3dbfb]">
        <span className="block text-[11.5px] font-semibold text-[#5a2fd0]">{s.coach.betterLabel}</span>
        <span className="mt-1 block">{s.coach.better}</span>
      </p>
      <span className="mt-1 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 text-[13px] font-semibold text-bs-ink">
        {s.coach.skill}
        <span className="bs-tube" data-plein="marque" style={{ ['--v' as string]: '82%' }}>
          <span />
        </span>
        <span className="tabular-nums">82</span>
      </span>
    </div>
  );
}

const PERSONA_FACES = [1001, 1017, 1036, 1049, 1050] as const;

// Prospects : des portraits en éventail et leurs réglages de caractère.
function ProspectScene({ s }: { s: Scenes }) {
  return (
    <div className="grid gap-6">
      <span className="flex justify-center pl-4">
        {PERSONA_FACES.map((face, i) => (
          <span
            key={face}
            className="-ml-4 rounded-full"
            style={{ transform: `translateY(${[14, 4, 0, 4, 14][i]}px)`, zIndex: i === 2 ? 3 : i % 2 ? 2 : 1 }}
          >
            <ProspectAvatar face={face} size={i === 2 ? 112 : i % 2 ? 92 : 76} className="ring-4" />
          </span>
        ))}
      </span>
      <span className="grid gap-3">
        {s.sliders.map((slider, i) => (
          <span key={slider.label} className="grid grid-cols-[84px_minmax(0,1fr)] items-center gap-3 text-[13px] font-medium text-bs-ink">
            {slider.label}
            <span
              className="bs-tube"
              style={{ ['--v' as string]: `${slider.value}%`, ['--a' as string]: ['#2457ff', '#7a35ff', '#e23fe0'][i % 3], ['--b' as string]: ['#7a35ff', '#e23fe0', '#ff9a86'][i % 3] }}
            >
              <span />
            </span>
          </span>
        ))}
      </span>
    </div>
  );
}

// Progression : une seule courbe, en tube de verre, qui sort par la droite.
function ScoreScene({ s }: { s: Scenes }) {
  return (
    <div className="relative -mx-8 -mb-8 h-[236px]">
      <span className="absolute top-0 left-8 z-10">
        <span className="block text-[13px] font-medium text-bs-ink-2">{s.score.label}</span>
        <span className="block font-display text-[64px] leading-[0.95] font-bold tracking-[-0.05em] text-bs-ink tabular-nums">{s.score.value}</span>
        <span className="mt-1 block text-[13px] font-semibold text-[#12855a]">{s.score.delta}</span>
      </span>
      <svg viewBox="0 0 720 236" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full">
        <defs>
          <linearGradient id="scene-aire" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#a030ff" stopOpacity="0.16" />
            <stop offset="1" stopColor="#a030ff" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[60, 108, 156, 204].map((y) => (
          <line key={y} x1="0" x2="720" y1={y} y2={y} stroke="#ececf3" strokeDasharray="3 6" />
        ))}
        <path d="M-10 206 C70 204 96 176 160 182 S262 214 330 168 S430 120 492 132 S600 92 740 34 V236 H-10 Z" fill="url(#scene-aire)" />
        <g className="bs-verre">
          <path d="M-10 206 C70 204 96 176 160 182 S262 214 330 168 S430 120 492 132 S600 92 740 34" fill="none" stroke="url(#verre-marque)" strokeWidth="13" strokeLinecap="round" />
        </g>
        <circle cx="492" cy="132" r="11" fill="#fff" stroke="#e23fe0" strokeWidth="5" />
      </svg>
    </div>
  );
}

// Objections : elles arrivent en escalier, de la plus simple à la plus dure.
function ObjectionScene({ s }: { s: Scenes }) {
  return (
    <span className="grid gap-2.5">
      {s.objections.map((line, i) => (
        <span
          key={line}
          className="flex w-fit items-center gap-3.5 rounded-full bg-white py-3 pr-6 pl-4 text-[16px] font-medium text-bs-ink shadow-[0_14px_28px_-18px_rgb(60_36_170/0.5)] ring-1 ring-[#e9e4fa]"
          style={{ marginLeft: `${i * 13}%` }}
        >
          <span className="flex items-end gap-[3px]">
            {[0, 1, 2, 3].map((k) => (
              <span
                key={k}
                className="w-[5px] rounded-full"
                style={{ height: 7 + k * 4, background: k <= i ? `linear-gradient(90deg,#fff8,transparent 60%),${['#2457ff', '#7a35ff', '#e23fe0', '#ff7f9c'][i]}` : '#e6e6f0' }}
              />
            ))}
          </span>
          {line}
        </span>
      ))}
    </span>
  );
}

const TEAM_FACES = [1008, 1013, 1002, 1055] as const;

// Équipe : un classement où la hauteur du tube dit le score.
function TeamScene({ s }: { s: Scenes }) {
  const top = Math.max(...s.team.map((m) => m.score));
  return (
    <span className="block">
      <span className="block text-[13px] font-semibold text-bs-ink">{s.teamTitle}</span>
      <span className="mt-4 flex items-end justify-between gap-3">
        {s.team.map((m, i) => (
          <span key={m.name} className="grid min-w-0 flex-1 justify-items-center gap-2">
            <ProspectAvatar face={TEAM_FACES[i % TEAM_FACES.length]} size={48} />
            <svg viewBox="0 0 34 120" className="h-[120px] w-[34px] overflow-visible">
              <rect x="4" y="0" width="26" height="120" rx="13" fill="#f0f0f7" />
              <rect x="4" y={120 - (m.score / top) ** 3 * 116} width="26" height={(m.score / top) ** 3 * 116} rx="13" fill={['#4a35ff', '#a030ff', '#f547f0', '#ff9e86'][i % 4]} className="bs-verre" />
            </svg>
            <span className="text-[13px] font-medium text-bs-ink">{m.name}</span>
            <span className="-mt-1.5 text-[15px] font-bold text-bs-ink tabular-nums">{m.score}</span>
          </span>
        ))}
      </span>
    </span>
  );
}

export function FeatureGrid({ l }: { l: Landing }) {
  const [voice, prospects, coaching, analytics, objections, team] = l.features;
  const s = l.scenes;
  return (
    <ul className="mt-14 grid gap-5 lg:grid-cols-12 lg:gap-6">
      <Card title={voice.title} text={voice.text} icon="mic" className="lg:col-span-7">
        <VoiceScene s={s} />
      </Card>
      <Card title={coaching.title} text={coaching.text} icon="message-square-quote" className="lg:col-span-5">
        <CoachScene s={s} />
      </Card>
      <Card title={prospects.title} text={prospects.text} icon="sliders-horizontal" className="lg:col-span-5">
        <ProspectScene s={s} />
      </Card>
      <Card title={analytics.title} text={analytics.text} icon="chart-line" className="lg:col-span-7">
        <ScoreScene s={s} />
      </Card>
      <Card title={objections.title} text={objections.text} icon="zap" className="lg:col-span-6">
        <ObjectionScene s={s} />
      </Card>
      <Card title={team.title} text={team.text} icon="users-round" className="lg:col-span-6">
        <TeamScene s={s} />
      </Card>
    </ul>
  );
}
