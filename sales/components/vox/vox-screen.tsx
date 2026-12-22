'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Bookmark,
  ChevronDown,
  ClipboardList,
  CreditCard,
  Disc3,
  Ellipsis,
  Gauge,
  IdCard,
  LayoutDashboard,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  Play,
  Radio,
  Settings,
  TriangleAlert,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Dictionary } from '@/lib/i18n';
import { format } from '@/lib/i18n/format';
import type { Locale } from '@/lib/domain';
import type { DrillRequest } from '@/lib/simulations/service';
import {
  annotate,
  coachTip,
  PACE_TARGET,
  pace,
  paceBand,
  QUESTION_TARGET,
  TALK_TARGET,
  talkBand,
  talkRatio,
  type FillerCount,
  type LiveState,
  type Piece,
  type Signal,
} from '@/lib/live/speech';
import { Wordmark } from '@/components/shell/wordmark';
import { LiveFace } from '@/components/avatars/live-face';
import { VerreIcon } from '@/components/verre/icon';
import { RING_INNER, VoiceRing } from '@/components/vox/voice-ring';
import { cn } from '@/lib/utils';
import type { Tone } from '@/lib/voice/emotion';
import { phrase, verreColor } from '@/lib/verre';
import { drawCapsule, glassCapsule } from '@/lib/verre-canvas';

// ─── Données de l'écran ──────────────────────────────────────────────────────

export type CallLabels = Dictionary['call'];

const NAV_ICONS = {
  live: Radio,
  scenarios: ClipboardList,
  history: Disc3,
  dashboard: LayoutDashboard,
  new: IdCard,
  settings: Settings,
  team: Users,
  billing: CreditCard,
  admin: Gauge,
};
export type VoxNavItem = { href: string; label: string; icon: keyof typeof NAV_ICONS };
export type VoxRecent = { id: string; title: string; meta: string };

// Ce que le serveur fournit : rien de secret (ni faits cachés, ni conditions de fin du scénario).
export type VoxStatic = {
  appName: string;
  nav: VoxNavItem[];
  more: VoxNavItem[];
  recents: VoxRecent[];
  user: { name: string; plan: string };
  scenario: {
    id: string;
    family: string;
    familyLabel: string;
    language: Locale;
    estimatedMinutes: number;
    objective: string;
    context: string;
    chips: string[];
    // Prospect qui jure ou insulte : prévenu avant l'appel.
    warning?: string | null;
    // face : photo du prospect (absente pour les écrans qui ne la fournissent pas, comme la démo publique).
    prospect: { name: string; role: string; company: string; publicProfile: string; face?: number | null };
    offer: { name: string; price: string };
    memo: { steps: string[]; criteria: string[] };
    // Appel entrant : le client appelle, l'apprenant décroche (libellés de l'écran d'attente).
    inbound?: boolean;
  };
  // Exercice ciblé ou reprise après une coupure : ce que le prospect dira en décrochant et le conseil à appliquer.
  drill?: { ref: DrillRequest; kind: 'moment' | 'resume'; prospectLine: string; said?: string; better?: string } | null;
  // Appels précédents dont le prospect se souvient (0 : premier contact) et date du dernier, déjà mise en mots.
  memory?: { calls: number; when: string | null } | null;
  voiceName: string | null;
  remaining: string | null;
  // L'appel ne peut pas démarrer (clé absente, minutes épuisées) : message et lien éventuel.
  blocked: { message: string; link?: { href: string; label: string } } | null;
  locale: Locale;
  labels: CallLabels;
  // Démo publique (/demo) : liens vers des pages ouvertes à tous et bandeau qui annonce un appel scénarisé.
  links?: { home: string; live: string; scenario: string; family: string; newSession: string; quit: string };
  demo?: { badge: string };
};

export type VoxPhase = 'loading' | 'idle' | 'starting' | 'live' | 'ending';
export type VoxLine = { id: number; role: 'seller' | 'prospect'; text: string; at: number; tones?: Tone[] };

// Ton du prospect sur une réplique (« hausse le ton », « soupire »…) : le plus fort seulement.
export function ToneTag({ tones, labels }: { tones?: Tone[]; labels: Record<Tone, string> }) {
  const tone = tones?.[0];
  if (!tone) return null;
  const hot = tone === 'shouts' || tone === 'angry';
  return <span className={cn('mr-1.5 text-[12.5px] italic', hot ? 'text-[#c8304f]' : 'text-muted-foreground/80')}>({labels[tone]})</span>;
}
export type VoxSignal = Signal & { end: number };
export type WaveSample = { v: number; who: 's' | 'p' | '-' };

export type VoxLive = {
  phase: VoxPhase;
  elapsed: number;
  lines: VoxLine[];
  signals: VoxSignal[];
  markers: number[];
  stats: LiveState;
  fillers: FillerCount[];
  db: number | null;
  khz: number | null;
  isSpeaking: boolean;
  isMuted: boolean;
  volumeOn: boolean;
  interrupted: boolean;
  error?: string;
  // Message affiché à la place de « Prêt à appeler » quand l'écran est au repos (fin de la démo, par exemple).
  notice?: string;
  // L'appel a coupé après la connexion : reprendre tout de suite ou lire le rapport de la partie enregistrée.
  dropped?: { resumeHref: string; reportHref: string };
  // false : le vendeur repart de zéro, le prospect ne se souviendra pas des appels précédents.
  memoryOn?: boolean;
  // Le micro est testé avant l'appel (quelques dixièmes de seconde, jusqu'à 3 s pour un casque Bluetooth).
  checkingMic?: boolean;
  // Micros du poste (leurs noms sont connus une fois le micro autorisé) et celui choisi ('' : celui du système).
  mics?: { id: string; label: string }[];
  micId?: string;
  // Le test d'avant l'appel a trouvé un micro muet, suspendu ou débranché : l'appel n'est pas lancé.
  micIssue?: 'silent' | 'muted' | 'ended' | null;
  // Pendant l'appel : le prospect ne vous entend pas, connexion faible, son de l'appel bloqué par le navigateur.
  alert?: 'dead_mic' | 'poor_network' | 'audio_blocked' | null;
};

// Lecture du son en continu, sans re-rendu React : niveau global, spectre et historique de l'appel.
export type VoxMeter = { level(): number; bins(): Uint8Array | null; history(): WaveSample[] };

export type VoxHandlers = {
  start(): void;
  hangUp(): void;
  toggleMute(): void;
  toggleVolume(): void;
  mark(): void;
  // Le prospect se souvient (ou non) des appels précédents : choisi avant de décrocher.
  toggleMemory?(): void;
  // Choix du micro, avant ou pendant l'appel ('' : celui du système).
  pickMic?(id: string): void;
  // Appeler malgré un micro jugé muet par le test.
  forceStart?(): void;
  // Relancer le son de l'appel bloqué par le navigateur.
  enableAudio?(): void;
};

export const EMPTY_STATS: LiveState = {
  elapsed: 0,
  sellerSeconds: 0,
  prospectSeconds: 0,
  sellerWords: 0,
  openQuestions: 0,
  closedQuestions: 0,
  fillers: 0,
  concessions: 0,
};

export const SAMPLE_SECONDS = 0.25;

const TONE = { good: '#16a36a', warn: '#e08a1e', bad: '#e5484d' } as const;

function mmss(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function mss(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

// ─── Écran ───────────────────────────────────────────────────────────────────

export function VoxScreen({
  data,
  live,
  meter,
  on,
}: {
  data: VoxStatic;
  live: VoxLive;
  meter?: VoxMeter;
  on: VoxHandlers;
}) {
  const asked = live.stats.openQuestions + live.stats.closedQuestions;
  return (
    <div data-phase={live.phase} className="bs-light bs-app-light relative min-h-dvh bg-bs-soft lg:grid lg:grid-cols-[234px_minmax(0,1fr)] lg:grid-rows-[auto_auto_auto] xl:h-dvh xl:grid-cols-[234px_minmax(0,1fr)_336px] xl:grid-rows-[auto_minmax(0,1fr)] xl:overflow-hidden">
      <Sidebar data={data} asked={asked} />
      <Header data={data} />
      <main id="contenu" className="flex min-h-0 flex-col lg:col-start-2 xl:row-start-2">
        <div className="relative flex min-h-0 flex-1 flex-col px-4 pt-6 pb-3">
          <Brief data={data} live={live} on={on} />
          <Visualizer data={data} live={live} meter={meter} handlers={on} />
          <Transcript data={data} live={live} />
        </div>
        <Controls data={data} live={live} on={on} />
      </main>
      <Performance data={data} live={live} />
    </div>
  );
}

// ─── Colonne de gauche ───────────────────────────────────────────────────────

function NavLink({ item, active }: { item: VoxNavItem; active?: boolean }) {
  const Icon = NAV_ICONS[item.icon];
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] transition-colors',
        active ? 'bg-[#f1ecfe] font-semibold text-bs-violet' : 'font-medium text-bs-ink-2 hover:bg-bs-soft hover:text-bs-ink',
      )}
    >
      <Icon className="size-[18px]" aria-hidden="true" />
      {item.label}
    </Link>
  );
}

function Sidebar({ data, asked }: { data: VoxStatic; asked: number }) {
  const c = data.labels;
  const shown = Math.min(asked, QUESTION_TARGET);
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col border-r border-bs-line bg-white lg:row-span-3 lg:flex xl:row-span-2">
      <Link href={data.links?.home ?? '/dashboard'} className="flex h-[70px] shrink-0 items-center px-5">
        <Wordmark product={data.appName} />
      </Link>
      <nav className="grid gap-1 px-4 pt-4">
        <NavLink item={{ href: data.links?.live ?? `/scenarios/${data.scenario.id}/call`, label: c.navLive, icon: 'live' }} active />
        {data.nav.map((item) => (
          <NavLink key={item.href} item={item} />
        ))}
        {data.more.length > 0 && (
          <details className="group relative">
            <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium text-bs-ink-2 hover:bg-bs-soft hover:text-bs-ink [&::-webkit-details-marker]:hidden">
              <Ellipsis className="size-[18px]" aria-hidden="true" />
              {c.navMore}
            </summary>
            <div className="mt-1 grid gap-0.5 rounded-xl border border-bs-line bg-white p-1 shadow-[0_12px_32px_-14px_rgb(23_23_43/0.22)]">
              {data.more.map((item) => (
                <NavLink key={item.href} item={item} />
              ))}
            </div>
          </details>
        )}
      </nav>

      <details open className="group mt-9 min-h-0 flex-1 overflow-y-auto px-4">
        <summary className="flex cursor-pointer list-none items-center justify-between px-3 pb-2 text-[11px] font-semibold tracking-[0.08em] text-bs-ink-2 uppercase [&::-webkit-details-marker]:hidden">
          {c.recent}
          <ChevronDown className="size-4 -rotate-90 transition-transform group-open:rotate-0" aria-hidden="true" />
        </summary>
        <ul className="flex flex-col gap-1">
          {data.recents.length === 0 && <li className="px-2.5 text-[13px] text-muted-foreground">{c.recentEmpty}</li>}
          {data.recents.map((r) => (
            <li key={r.id} className="min-w-0">
              <Link href={`/simulations/${r.id}`} className="block rounded-xl px-3 py-2 hover:bg-bs-soft">
                <span className="block truncate text-[13.5px] font-medium text-bs-ink">{r.title}</span>
                <span className="block truncate text-[12px] text-muted-foreground">{r.meta}</span>
              </Link>
            </li>
          ))}
        </ul>
      </details>

      <div className="px-4 pb-4">
        <section aria-labelledby="arc-title" className="rounded-2xl bg-[linear-gradient(150deg,#eef1ff,#f6eeff_60%,#fdf0f8)] p-4 ring-1 ring-[#e7e3fb]" title={format(c.questionsHint, { n: QUESTION_TARGET })}>
          <div className="flex items-center justify-between text-[11px] font-semibold tracking-[0.08em] uppercase">
            <h2 id="arc-title" className="text-bs-ink-2">
              {c.questionsTitle}
            </h2>
            <span className="text-muted-foreground tabular-nums">
              {asked}/{QUESTION_TARGET}
            </span>
          </div>
          <ol className="mt-4 grid grid-cols-5" aria-label={format(c.questionsHint, { n: QUESTION_TARGET })}>
            {Array.from({ length: QUESTION_TARGET }, (_, i) => {
              const done = i < shown;
              const next = i === shown;
              return (
                <li key={i} className="relative grid justify-items-center gap-1.5">
                  {i < QUESTION_TARGET - 1 && (
                    <span aria-hidden="true" className={cn('absolute top-[5px] left-1/2 h-px w-full', i < shown ? 'bg-bs-violet' : 'bg-[#d9d3f5]')} />
                  )}
                  <span
                    aria-hidden="true"
                    className={cn(
                      'relative z-10 rounded-full',
                      done ? 'bs-bille -my-[3px] size-[17px]' : next ? 'size-[11px] border-[1.5px] border-bs-violet bg-white' : 'size-[11px] border border-[#cfc8ee] bg-white',
                    )}
                  />
                  <span className={cn('text-[10px] tabular-nums', done || next ? 'font-semibold text-bs-ink' : 'text-bs-ink-3')}>Q{i + 1}</span>
                </li>
              );
            })}
          </ol>
        </section>
        <div className="mt-3 flex items-center gap-3 rounded-2xl border border-bs-line bg-white px-2.5 py-2.5">
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#3457f5,#7138e8_55%,#d64dbb)] text-[13px] font-semibold text-white">
            {initials(data.user.name)}
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[13.5px] font-semibold text-bs-ink">{data.user.name}</span>
            <span className="block text-[12px] text-bs-ink-2">{data.user.plan}</span>
          </span>
        </div>
      </div>
    </aside>
  );
}

// ─── En-tête ─────────────────────────────────────────────────────────────────

function Clock({ locale }: { locale: Locale }) {
  const [now, setNow] = useState('');
  useEffect(() => {
    const fmt = new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
    const update = () => setNow(fmt.format(new Date()));
    update();
    const timer = window.setInterval(update, 10_000);
    return () => window.clearInterval(timer);
  }, [locale]);
  return <time className="min-w-[2.5rem] text-[14px] text-muted-foreground tabular-nums">{now}</time>;
}

function Header({ data }: { data: VoxStatic }) {
  const c = data.labels;
  return (
    <header className="sticky top-0 z-20 flex h-[70px] items-center gap-3 border-b border-bs-line bg-white/85 px-4 backdrop-blur-md lg:col-start-2 lg:px-6 xl:static xl:col-span-2">
      <Link href={data.links?.scenario ?? `/scenarios/${data.scenario.id}`} className="grid size-10 place-items-center rounded-xl border border-bs-line bg-white lg:hidden" aria-label={c.back}>
        <ArrowLeft className="size-4" aria-hidden="true" />
      </Link>
      <nav aria-label={c.breadcrumb} className="flex min-w-0 items-center gap-1.5 text-[14px]">
        <span className="hidden text-muted-foreground sm:inline">{c.navLive} /</span>
        <Link href={data.links?.family ?? `/scenarios?family=${data.scenario.family}`} className="flex min-w-0 items-center gap-1.5 font-semibold text-bs-ink hover:text-bs-violet">
          <span className="truncate">{data.scenario.familyLabel}</span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
      </nav>
      {data.demo && (
        <span className="hidden shrink-0 rounded-full border border-[#e4dafc] bg-[#f4f0fe] px-2.5 py-1 text-[11px] font-semibold tracking-[0.04em] text-bs-violet uppercase sm:inline">
          {data.demo.badge}
        </span>
      )}
      <div className="ml-auto flex items-center gap-4">
        <span className="hidden sm:inline">
          <Clock locale={data.locale} />
        </span>
        <span aria-hidden="true" className="hidden h-6 w-px bg-border sm:block" />
        <Link
          href={data.links?.newSession ?? '/scenarios'}
          className="vox-gradient inline-flex h-10 items-center gap-2 rounded-xl px-4 text-[14px] font-semibold text-white hover:brightness-110"
        >
          <AudioLines className="size-4" aria-hidden="true" />
          {c.newSession}
        </Link>
      </div>
    </header>
  );
}

// ─── Centre : objectif, visualiseur, transcription ───────────────────────────

function Brief({ data, live, on }: { data: VoxStatic; live: VoxLive; on: VoxHandlers }) {
  const c = data.labels;
  const s = data.scenario;
  return (
    <section aria-labelledby="call-objective" className="shrink-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[14px] text-bs-ink-2">
        <p className="min-w-0 truncate">
          <span className="font-semibold text-bs-ink">{s.prospect.name}</span>, {s.prospect.role} · {s.prospect.company}
        </p>
        <ul className="flex flex-wrap items-center gap-1.5">
          {s.chips.map((chip) => (
            <li key={chip} className="rounded-full bg-white px-2.5 py-[5px] text-[12px] leading-none font-medium text-bs-ink ring-1 ring-bs-line">
              {chip}
            </li>
          ))}
          <li className="pl-1.5">{format(c.estimate, { n: s.estimatedMinutes })}</li>
        </ul>
      </div>
      <h1 id="call-objective" className="mt-2 max-w-[46ch] font-display text-[24px] leading-[1.14] font-bold tracking-[-0.032em] text-balance text-bs-ink sm:text-[30px]">
        {s.objective}
      </h1>
      <div className={cn('grid gap-2.5', s.warning && data.memory && !data.drill && 'xl:grid-cols-2')}>
        {s.warning && (
          <p role="note" className="mt-3 flex items-center gap-2.5 rounded-2xl bg-[#fdf1e7] px-3.5 py-2.5 text-[13px] leading-snug text-[#7a3412] ring-1 ring-[#f6d4bd]">
            <VerreIcon name="circle-alert" size={30} className="-my-1" />
            {s.warning}
          </p>
        )}
        {data.memory && !data.drill && <MemoryNote data={data} live={live} on={on} />}
      </div>
      {data.drill && <DrillCard data={data} />}
    </section>
  );
}

// Mémoire du prospect : il reconnaît le vendeur et se souvient des appels précédents, sauf si l'on repart de zéro.
function MemoryNote({ data, live, on }: { data: VoxStatic; live: VoxLive; on: VoxHandlers }) {
  const m = data.labels.memory;
  const { calls, when } = data.memory!;
  const name = data.scenario.prospect.name;
  const kept = live.memoryOn !== false;
  const text =
    calls === 0
      ? format(m.first, { name })
      : !kept
        ? format(m.off, { name })
        : format(calls === 1 ? m.one : m.many, { name, n: calls, when: when ?? '' });
  return (
    <div role="note" aria-label={m.title} className={cn('mt-3 flex items-center gap-x-3 gap-y-2 rounded-2xl bg-white px-3.5 py-2.5 text-[13px] leading-snug ring-1 ring-bs-line max-sm:flex-wrap', data.scenario.warning && 'xl:mt-3 max-xl:mt-0')}>
      <VerreIcon name="brain" size={32} className={cn('-my-1', !(kept && calls > 0) && 'opacity-45 grayscale')} />
      <p className={cn('min-w-0 flex-1', kept ? 'text-bs-ink' : 'text-bs-ink-2')}>{text}</p>
      {calls > 0 && on.toggleMemory && (
        <button
          type="button"
          onClick={on.toggleMemory}
          disabled={live.phase !== 'idle' && live.phase !== 'loading'}
          aria-pressed={!kept}
          className="h-8 shrink-0 rounded-lg border border-bs-line bg-white px-3 text-[13px] font-medium text-bs-ink hover:bg-bs-soft disabled:opacity-50"
        >
          {kept ? m.reset : m.keep}
        </button>
      )}
    </div>
  );
}

// Exercice ciblé : la réplique du prospect qui ouvre l'appel, ce que le vendeur avait dit et la meilleure réponse.
function DrillCard({ data }: { data: VoxStatic }) {
  const c = data.labels;
  const d = data.drill!;
  return (
    <aside aria-label={d.kind === 'moment' ? c.drillTitle : c.resumeTitle} className="mt-4 grid gap-3 rounded-2xl border border-[#cfe9dc] bg-[#effaf5] p-4 text-[13.5px]">
      <div>
        <p className="text-[11px] font-semibold tracking-wide text-bs-violet uppercase">{d.kind === 'moment' ? c.drillTitle : c.resumeTitle}</p>
        <p className="mt-1 text-muted-foreground">{d.kind === 'moment' ? c.drillIntro : c.resumeIntro}</p>
      </div>
      <p>
        <span className="text-muted-foreground">{c.drillProspect} : </span>« {d.prospectLine} »
      </p>
      {d.kind === 'moment' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="text-[11px] tracking-wide text-muted-foreground uppercase">{c.drillSaid}</p>
            <p className="mt-1 text-foreground/80">« {d.said} »</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-bs-violet uppercase">{c.drillBetter}</p>
            <p className="mt-1">« {d.better} »</p>
          </div>
        </div>
      )}
    </aside>
  );
}

// Couleurs de la piste : le vendeur en bleu, le prospect en rose. Un moment repéré garde ces couleurs, posé sur une
// plage teintée et soulignée de son jugement (vert, orange, rouge).
const VOICE_RGB = { s: [58, 72, 255], p: [236, 70, 220] } as const;

// Piste de l'appel entier : une petite barre de verre par instant, moments repérés et marqueurs.
function Waveform({ meter, signals, markers, elapsed }: { meter?: VoxMeter; signals: VoxSignal[]; markers: number[]; elapsed: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const el = canvas.current;
    if (!el || width === 0) return;
    const H = 64;
    const PITCH = 6;
    const BAR = 3.5;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    el.width = width * dpr;
    el.height = H * dpr;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, H);
    const glass = { s: glassCapsule(BAR * dpr, VOICE_RGB.s), p: glassCapsule(BAR * dpr, VOICE_RGB.p) };
    const history = meter?.history() ?? [];
    const slots = Math.floor((width - 16) / PITCH);
    const windowSec = Math.max(history.length * SAMPLE_SECONDS, slots * SAMPLE_SECONDS, elapsed);
    const perSlot = windowSec / slots;
    const x = (seconds: number) => 8 + (seconds / windowSec) * (width - 16);
    const boxes = signals.map((s) => ({ x0: x(s.at) - 6, x1: Math.max(x(s.at) + 18, x(s.end) + 6), tone: s.tone }));
    for (const b of boxes) {
      ctx.fillStyle = `${TONE[b.tone]}14`;
      ctx.beginPath();
      ctx.roundRect(b.x0, 1, b.x1 - b.x0, H - 2, 8);
      ctx.fill();
      ctx.fillStyle = TONE[b.tone];
      ctx.beginPath();
      ctx.roundRect(b.x0 + 8, H - 4, Math.max(4, b.x1 - b.x0 - 16), 3, 1.5);
      ctx.fill();
    }
    for (let i = 0; i < slots; i++) {
      const t0 = i * perSlot;
      const a = Math.floor(t0 / SAMPLE_SECONDS);
      const z = Math.max(a + 1, Math.floor((t0 + perSlot) / SAMPLE_SECONDS));
      const px = 8 + i * PITCH + (PITCH - BAR) / 2;
      let v = -1;
      let who: WaveSample['who'] = '-';
      for (let k = a; k < z && k < history.length; k++) {
        if (history[k].v > v) v = history[k].v;
        if (history[k].who !== '-') who = history[k].who;
      }
      if (v < 0 || (who === '-' && v < 0.03)) {
        ctx.fillStyle = v < 0 ? 'rgb(23 23 43 / 0.12)' : 'rgb(23 23 43 / 0.24)';
        ctx.beginPath();
        ctx.arc(px + BAR / 2, H / 2, v < 0 ? 1.1 : 1.4, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      const h = Math.max(BAR * 1.6, Math.min(H - 16, 4 + Math.min(1, v * 2.4) * (H - 18)));
      drawCapsule(ctx, who === 'p' ? glass.p : glass.s, px, (H - h) / 2 - 1, h, BAR);
    }
    for (const m of markers) {
      const mx = x(m);
      ctx.fillStyle = 'rgb(23 23 43 / 0.85)';
      ctx.fillRect(mx, 6, 1.5, H - 12);
      ctx.beginPath();
      ctx.moveTo(mx - 3.5, 4);
      ctx.lineTo(mx + 5, 4);
      ctx.lineTo(mx + 0.75, 9);
      ctx.fill();
    }
  }, [meter, signals, markers, elapsed, width]);
  return <canvas ref={canvas} aria-hidden="true" className="block h-16 w-full" />;
}

// Portrait du prospect au centre de l'appel, dans l'anneau de verre qui suit la voix de celui qui parle. L'anneau et le
// halo prennent la teinte du ton de sa dernière réplique (rire, colère, soupir…). Sans photo : ses initiales.
function ProspectStage({ data, live, meter, small }: { data: VoxStatic; live: VoxLive; meter?: VoxMeter; small: boolean }) {
  const on = live.phase === 'live';
  const tone = on ? live.lines.findLast((l) => l.role === 'prospect')?.tones?.[0] : undefined;
  const { face, name } = data.scenario.prospect;
  // Le portrait occupe le cercle libre au centre de l'anneau, avec un peu d'air avant les premières barres.
  const inset = { inset: `${((1 - RING_INNER * 0.93) / 2) * 100}%` };
  return (
    <div className={cn('relative aspect-square shrink-0', small ? 'w-[clamp(168px,25vh,300px)] sm:w-[clamp(210px,33vh,340px)]' : 'w-[clamp(216px,35vh,380px)]')}>
      <span aria-hidden="true" className="vox-sol absolute inset-x-[14%] -bottom-[5%] h-[12%]" />
      <VoiceRing active={on} tone={tone} level={meter?.level} bins={meter?.bins} className="absolute inset-0 size-full" />
      {face ? (
        <LiveFace face={face} tone={tone} active={on} speaking={live.isSpeaking} level={meter?.level} className="absolute shadow-[0_26px_50px_-22px_rgb(52_40_160/0.6)] ring-4 ring-white" style={inset} />
      ) : (
        <span aria-hidden="true" className="absolute grid place-items-center rounded-full bg-white font-display text-[clamp(34px,6vh,60px)] font-bold tracking-[-0.04em] text-bs-ink shadow-[0_26px_50px_-22px_rgb(52_40_160/0.6)] ring-1 ring-bs-line" style={inset}>
          {initials(name)}
        </span>
      )}
    </div>
  );
}

// Choix du micro : celui du système par défaut, ou un micro précis (casque, micro USB…), retenu pour les appels suivants.
function MicPicker({
  id,
  labels,
  mics,
  value,
  onPick,
}: {
  id: string;
  labels: CallLabels;
  mics: { id: string; label: string }[];
  value: string;
  onPick: (id: string) => void;
}) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1.5">
      <Mic className="size-3.5 shrink-0 text-bs-ink-2" aria-hidden="true" />
      <label htmlFor={id} className="sr-only">
        {labels.micLabel}
      </label>
      <select
        id={id}
        value={mics.some((m) => m.id === value) ? value : ''}
        onChange={(e) => onPick(e.target.value)}
        className="h-8 max-w-[15rem] min-w-0 truncate rounded-lg border border-bs-line bg-white px-2 text-[13px] text-bs-ink focus-visible:ring-2 focus-visible:ring-bs-violet/40 focus-visible:outline-none"
      >
        <option value="">{labels.micSystem}</option>
        {mics.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </select>
    </span>
  );
}

function Visualizer({ data, live, meter, handlers }: { data: VoxStatic; live: VoxLive; meter?: VoxMeter; handlers: VoxHandlers }) {
  const c = data.labels;
  const on = live.phase === 'live';
  const last = live.lines.at(-1);
  // Avant l'appel : le message se lit à côté du portrait. Sur téléphone, il passe dessous et le cadre grandit pour
  // tout montrer (piste son comprise).
  const waiting = live.phase === 'idle' || live.phase === 'loading';
  const firstName = data.scenario.prospect.name.split(' ')[0];
  const mics = handlers.pickMic && live.mics ? live.mics : [];
  const picker = (id: string) =>
    handlers.pickMic && mics.length > 0 ? <MicPicker id={id} labels={c} mics={mics} value={live.micId ?? ''} onPick={handlers.pickMic} /> : null;
  const status =
    live.phase === 'starting'
      ? live.checkingMic
        ? c.micChecking
        : c.connecting
      : live.phase === 'ending'
        ? c.saving
        : on
          ? live.isSpeaking
            ? c.prospectSpeaking
            : c.listening
          : null;
  return (
    <section
      aria-label={c.live}
      className={cn(
        'vox-frame relative mt-4 flex h-[clamp(340px,54vh,600px)] shrink-0 flex-col overflow-hidden rounded-[28px]',
        waiting && 'max-sm:h-auto max-sm:min-h-[clamp(320px,52vh,540px)]',
      )}
    >
      <div className="relative flex items-start justify-between gap-3 px-5 pt-4 text-[12.5px] font-medium text-bs-ink-2">
        <p role="status" aria-live="polite" className="flex min-h-5 items-center gap-2">
          {status && (
            <>
              {live.phase === 'starting' || live.phase === 'ending' ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <span aria-hidden="true" className={cn('size-2 rounded-full', live.isSpeaking ? 'bg-[#e242d6]' : 'bg-[#3a48ff]')} />
              )}
              {status}
            </>
          )}
          {live.interrupted && <span className="text-warning">· {c.interrupted}</span>}
        </p>
        {data.voiceName && <p>{format(c.voice, { name: data.voiceName })}</p>}
      </div>

      {on && live.alert && (
        <div
          role="alert"
          className="relative z-10 mx-4 mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-[#f3c48f] bg-[#fff6ec] px-3.5 py-2.5 text-[13px] text-bs-ink shadow-[0_10px_24px_-18px_rgb(23_23_43/0.45)]"
        >
          <TriangleAlert className="size-4 shrink-0 text-[#c2410c]" aria-hidden="true" />
          <p className="min-w-0 flex-1 basis-56">
            {format(live.alert === 'dead_mic' ? c.alertDeadMic : live.alert === 'poor_network' ? c.alertPoorNetwork : c.alertAudioBlocked, { name: firstName })}
          </p>
          {live.alert === 'dead_mic' && picker('micro-alerte')}
          {live.alert === 'audio_blocked' && handlers.enableAudio && (
            <button type="button" onClick={handlers.enableAudio} className="bs-btn bs-btn-primary h-8 px-3 text-[13px]">
              {c.enableAudio}
            </button>
          )}
        </div>
      )}

      <div
        className={cn(
          'relative flex min-h-0 flex-1 items-center justify-center',
          waiting && 'gap-8 px-5 max-sm:flex-col max-sm:gap-4 max-sm:py-3 sm:px-8 lg:gap-12',
        )}
      >
        <ProspectStage data={data} live={live} meter={meter} small={waiting} />
        {waiting && (
          <div className="grid min-w-0 gap-2.5 max-sm:justify-items-center max-sm:text-center sm:max-w-[23rem]">
            {data.blocked ? (
              <p role="alert" className="max-w-md rounded-2xl border border-[#f6d4bd] bg-[#fdf1e7] px-4 py-3 text-[14px] leading-relaxed text-[#7a3412]">
                {data.blocked.message}
              </p>
            ) : live.dropped ? (
              <>
                <p role="alert" className="max-w-md font-display text-[22px] leading-tight font-bold tracking-[-0.025em] text-balance text-bs-ink">
                  {c.dropped}
                </p>
                <div className="flex flex-wrap gap-2 max-sm:justify-center">
                  <Link href={live.dropped.resumeHref} className="bs-btn bs-btn-primary h-9 px-3.5 text-[13.5px]">
                    {c.resume}
                  </Link>
                  <Link href={live.dropped.reportHref} className="bs-btn bs-btn-secondary h-9 px-3.5 text-[13.5px]">
                    {c.seeReport}
                  </Link>
                </div>
              </>
            ) : live.notice ? (
              <p className="max-w-md font-display text-[22px] leading-tight font-bold tracking-[-0.025em] text-balance text-bs-ink">{live.notice}</p>
            ) : live.micIssue ? (
              <div role="alert" className="grid max-w-xl gap-2.5 rounded-2xl border border-[#f3c48f] bg-[#fff6ec] px-4 py-3.5 text-[13.5px] leading-relaxed text-bs-ink max-sm:justify-items-center">
                <p className="text-balance">{live.micIssue === 'ended' ? c.micEnded : live.micIssue === 'muted' ? c.micMutedBySystem : c.micSilent}</p>
                <div className="flex flex-wrap items-center gap-2 max-sm:justify-center">
                  {picker('micro-test')}
                  {handlers.forceStart && (
                    <button type="button" onClick={handlers.forceStart} className="bs-btn bs-btn-secondary h-8 px-3 text-[13px]">
                      {data.scenario.inbound ? c.pickUpAnyway : c.callAnyway}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <p className="font-display text-[clamp(20px,2.1vw,28px)] leading-[1.12] font-bold tracking-[-0.03em] text-balance text-bs-ink">
                  {format(data.scenario.inbound ? c.readyInbound : c.ready, { name: data.scenario.prospect.name })}
                </p>
                {/* Appel entrant : la consigne du conseiller remplace l'aide sur le micro (même place, l'avatar reste dégagé). */}
                <p className="max-w-md text-[14px] leading-relaxed text-bs-ink-2">{data.scenario.inbound ? c.inboundHint : c.micHint}</p>
                {mics.length > 1 && picker('micro-appel')}
                {data.remaining && <p className="text-[12.5px] text-bs-ink-2">{data.remaining}</p>}
              </>
            )}
            {live.error && !live.dropped && (
              <p role="alert" className="max-w-md rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-[13px] text-destructive">
                {live.error}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="relative px-5 pb-3">
        <div className="mb-1 flex items-center gap-3 text-[13px] text-bs-ink-2">
          <span className="flex shrink-0 items-center gap-3">
            <span className="font-display text-[17px] font-bold tracking-[-0.02em] text-bs-ink tabular-nums">{mmss(live.elapsed)}</span>
            <span aria-hidden="true" className="hidden items-center gap-3 text-[12px] md:flex">
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#3a48ff]" /> {c.you}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#e242d6]" /> {firstName}
              </span>
            </span>
          </span>
          <p className="mx-auto min-w-0 max-w-[min(60%,32rem)]">
            {on && last && (
              <span className="block truncate rounded-full bg-white px-4 py-2 text-[13px] text-bs-ink shadow-[0_0_0_1px_var(--color-bs-line),0_14px_26px_-16px_rgb(40_30_130/0.5)]">
                {last.text}
              </span>
            )}
          </p>
          <span className="shrink-0 text-right tabular-nums">
            {live.db !== null ? `${live.db} dB` : '— dB'}
            {live.khz !== null && <> · {live.khz} kHz</>}
          </span>
        </div>
        <Waveform meter={meter} signals={live.signals} markers={live.markers} elapsed={live.elapsed} />
      </div>
    </section>
  );
}

// Réplique du vendeur surlignée : questions en vert, hésitations en ambre, concessions en rouge, tics soulignés.
function Annotated({ text, locale }: { text: string; locale: Locale }) {
  const pieces = annotate(text, locale);
  const runs: { question: boolean; pieces: Piece[] }[] = [];
  for (const p of pieces) {
    const q = Boolean(p.question);
    if (runs.at(-1)?.question === q) runs.at(-1)!.pieces.push(p);
    else runs.push({ question: q, pieces: [p] });
  }
  const piece = (p: Piece, i: number) =>
    p.mark === 'filler' ? (
      <span key={i} className="underline decoration-muted-foreground decoration-dotted decoration-1 underline-offset-[5px]">
        {p.text}
      </span>
    ) : p.mark === 'hedge' ? (
      <mark key={i} className="rounded-[3px] bg-[#f28a55]/25 px-0.5 text-foreground">
        {p.text}
      </mark>
    ) : p.mark === 'concession' ? (
      <mark key={i} className="rounded-[3px] bg-[#e5484d]/20 px-0.5 text-foreground">
        {p.text}
      </mark>
    ) : (
      <span key={i}>{p.text}</span>
    );
  return (
    <>
      {runs.map((run, r) => {
        if (!run.question) return <span key={r}>{run.pieces.map(piece)}</span>;
        const lastPiece = run.pieces.at(-1)!;
        const tail = lastPiece.text.match(/\s*$/)?.[0] ?? '';
        const trimmed = [...run.pieces.slice(0, -1), { ...lastPiece, text: lastPiece.text.slice(0, lastPiece.text.length - tail.length) }];
        const lead = trimmed[0].text.match(/^\s*/)?.[0] ?? '';
        trimmed[0] = { ...trimmed[0], text: trimmed[0].text.slice(lead.length) };
        return (
          <span key={r}>
            {lead}
            <mark className="rounded-[3px] bg-[#16a36a]/15 px-0.5 text-foreground [box-decoration-break:clone]">{trimmed.map(piece)}</mark>
            {tail}
          </span>
        );
      })}
    </>
  );
}

function Transcript({ data, live }: { data: VoxStatic; live: VoxLive }) {
  const c = data.labels;
  const box = useRef<HTMLElement>(null);
  const count = live.lines.length;
  // Sur grand écran, la transcription défile dans sa zone et suit la dernière réplique.
  useEffect(() => {
    const el = box.current;
    if (el && count > 0 && el.scrollHeight > el.clientHeight) el.scrollTop = el.scrollHeight;
  }, [count]);
  const firstName = data.scenario.prospect.name.split(' ')[0];
  return (
    <section ref={box} aria-labelledby="transcript-title" className="relative mt-4 xl:min-h-0 xl:flex-1 xl:overflow-y-auto">
      <h2 id="transcript-title" className="sr-only">
        {c.transcriptTitle}
      </h2>
      <ol className="grid gap-3.5" aria-live="polite">
        {count === 0 && <li className="px-4 text-[14px] text-muted-foreground">{c.liveEmpty}</li>}
        {live.lines.map((line) => (
          <li key={line.id} className="grid grid-cols-[46px_minmax(0,1fr)] gap-x-2 px-4 text-[14.5px] leading-[1.65]">
            <span className="pt-px text-[12.5px] text-muted-foreground tabular-nums">{mss(line.at)}</span>
            {line.role === 'seller' ? (
              <p className="text-foreground/95">
                <span className="sr-only">{c.you} : </span>
                <Annotated text={line.text} locale={data.scenario.language} />
              </p>
            ) : (
              <p className="text-muted-foreground">
                <span className="mr-2 text-[11px] font-medium tracking-[0.06em] text-muted-foreground/80 uppercase">{firstName}</span>
                <ToneTag tones={line.tones} labels={c.tones} />
                {line.text}
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

// ─── Barre de commandes ──────────────────────────────────────────────────────

function IconButton({ label, onClick, disabled, children, pressed }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode; pressed?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className="grid size-9 place-items-center rounded-xl border border-bs-line bg-white text-bs-ink-2 transition-colors hover:bg-bs-soft hover:text-bs-ink disabled:opacity-40 [&_svg]:size-4"
    >
      {children}
    </button>
  );
}

function Controls({ data, live, on }: { data: VoxStatic; live: VoxLive; on: VoxHandlers }) {
  const c = data.labels;
  const [brief, setBrief] = useState(false);
  const [full, setFull] = useState(false);
  const isLive = live.phase === 'live';
  const busy = live.phase === 'starting' || live.phase === 'ending' || live.phase === 'loading';
  const canStart = !data.blocked && (live.phase === 'idle' || live.phase === 'loading');

  useEffect(() => {
    const sync = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  };

  const s = data.scenario;
  return (
    <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 border-t border-bs-line bg-white/90 px-3 py-3 backdrop-blur-md sm:flex-nowrap sm:px-4">
      <div className="relative order-2 flex items-center gap-2 sm:order-none">
        {/* Pendant le chargement du module d'appel, l'écran affiché est remplacé par celui du module : un brief
            ouvert à ce moment se refermerait tout seul. Le bouton attend donc que l'écran soit prêt. */}
        <button
          type="button"
          onClick={() => setBrief((v) => !v)}
          disabled={live.phase === 'loading'}
          aria-expanded={brief}
          aria-controls="call-brief"
          className="h-9 rounded-xl border border-bs-line bg-white px-3.5 text-[14px] font-medium text-bs-ink hover:bg-bs-soft disabled:opacity-50"
        >
          {c.brief}
        </button>
        <IconButton label={live.markers.length ? `${c.bookmark} (${format(c.bookmarked, { n: live.markers.length })})` : c.bookmark} onClick={on.mark} disabled={!isLive}>
          <Bookmark className={cn(live.markers.length > 0 && 'fill-current')} />
        </IconButton>
        {brief && (
          <div
            id="call-brief"
            role="dialog"
            aria-label={c.briefTitle}
            className="absolute bottom-[calc(100%+12px)] left-0 z-30 grid w-[min(28rem,calc(100vw-1.5rem))] gap-3 rounded-2xl border border-bs-line bg-white p-4 text-[13.5px] shadow-[0_28px_60px_-24px_rgb(23_23_43/0.35)]"
          >
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold tracking-[0.08em] text-bs-ink-2 uppercase">{c.briefTitle}</p>
              <button type="button" onClick={() => setBrief(false)} aria-label={c.briefClose} className="grid size-7 place-items-center rounded-lg hover:bg-bs-soft">
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-bs-violet uppercase">{c.yourGoal}</p>
              <p className="mt-1">{s.objective}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-bs-violet uppercase">{c.youKnow}</p>
              <p className="mt-1">
                {s.prospect.name}, {s.prospect.role} · {s.prospect.company}
              </p>
              {s.prospect.publicProfile && <p className="mt-1 text-muted-foreground">{s.prospect.publicProfile}</p>}
            </div>
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-bs-violet uppercase">{c.offer}</p>
              <p className="mt-1">
                {s.offer.name}
                {s.offer.price && <span className="text-muted-foreground"> · {s.offer.price}</span>}
              </p>
            </div>
            {s.context && (
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-bs-violet uppercase">{c.context}</p>
                <p className="mt-1 text-muted-foreground">{s.context}</p>
              </div>
            )}
            {s.memo.steps.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-bs-violet uppercase">{c.memoSteps}</p>
                <ol className="mt-1 grid list-decimal gap-0.5 pl-5 text-muted-foreground">
                  {s.memo.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>
            )}
            {s.memo.criteria.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-bs-violet uppercase">{c.memoCriteria}</p>
                <ul className="mt-1 grid list-disc gap-0.5 pl-5 text-muted-foreground">
                  {s.memo.criteria.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="order-1 flex w-full items-center justify-center gap-2 sm:order-none sm:mx-auto sm:w-auto">
        <IconButton label={live.volumeOn ? c.volumeOff : c.volumeOn} onClick={on.toggleVolume} disabled={!isLive} pressed={!live.volumeOn}>
          {live.volumeOn ? <Volume2 /> : <VolumeX />}
        </IconButton>
        {isLive ? (
          <button
            type="button"
            onClick={on.toggleMute}
            aria-pressed={live.isMuted}
            className="vox-gradient inline-flex h-9 items-center gap-2 rounded-xl px-4 text-[14px] font-semibold text-white hover:brightness-110"
          >
            {data.demo ? (
              live.isMuted ? (
                <Play className="size-4" aria-hidden="true" />
              ) : (
                <Pause className="size-4" aria-hidden="true" />
              )
            ) : live.isMuted ? (
              <MicOff className="size-4" aria-hidden="true" />
            ) : (
              <Mic className="size-4" aria-hidden="true" />
            )}
            {live.isMuted ? c.unmute : c.mute}
          </button>
        ) : data.blocked?.link ? (
          <Link
            href={data.blocked.link.href}
            className="vox-gradient inline-flex h-9 items-center gap-2 rounded-xl px-4 text-[14px] font-semibold text-white hover:brightness-110"
          >
            {data.blocked.link.label}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        ) : (
          <button
            type="button"
            onClick={on.start}
            disabled={!canStart || live.phase === 'loading'}
            className="vox-gradient inline-flex h-9 items-center gap-2 rounded-xl px-4 text-[14px] font-semibold text-white hover:brightness-110 disabled:opacity-50"
          >
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {live.phase === 'starting' ? c.connecting : live.phase === 'ending' ? c.saving : data.scenario.inbound ? c.startInbound : c.start}
            {!busy && <ArrowRight className="size-4" aria-hidden="true" />}
          </button>
        )}
        <IconButton label={full ? c.exitFullscreen : c.fullscreen} onClick={toggleFull}>
          {full ? <Minimize2 /> : <Maximize2 />}
        </IconButton>
      </div>

      {isLive || live.phase === 'starting' ? (
        <button
          type="button"
          onClick={on.hangUp}
          className="order-3 ml-auto h-9 rounded-xl sm:order-none sm:ml-0 border border-destructive/35 bg-[#fdeced] px-3.5 text-[14px] font-semibold text-destructive hover:bg-[#fbdfe2]"
        >
          {c.hangUp}
        </button>
      ) : (
        <Link
          href={data.links?.quit ?? `/scenarios/${s.id}`}
          className="order-3 ml-auto inline-flex h-9 items-center rounded-xl sm:order-none sm:ml-0 border border-destructive/35 bg-[#fdeced] px-3.5 text-[14px] font-semibold text-destructive hover:bg-[#fbdfe2]"
        >
          {c.quit}
        </Link>
      )}
    </div>
  );
}

// ─── Panneau de droite : performance en direct ───────────────────────────────

// Pas encore de mesure : un trait fin, pas un gros tiret noir.
function Attente() {
  return <span className="font-normal text-[#c3c2d4]">–</span>;
}

const TALK_BARS = 34;
const TALK_HEIGHTS = phrase(TALK_BARS, 2.4);

// Votre part de parole, dessinée comme une voix : les barres de verre remplies sont le temps où vous parlez.
function TalkWave({ ratio }: { ratio: number | null }) {
  const filled = ratio === null ? 0 : Math.round((ratio / 100) * TALK_BARS);
  const bar = (i: number, fill: string) => {
    const h = 10 + TALK_HEIGHTS[i] * 34;
    // Valeurs arrondies : le serveur et le navigateur n'ont pas le même dernier chiffre pour un sinus.
    return <rect key={i} x={(i * 8.6 + 0.4).toFixed(1)} y={((46 - h) / 2).toFixed(1)} width="5.4" height={h.toFixed(1)} rx="2.7" fill={fill} />;
  };
  const all = Array.from({ length: TALK_BARS }, (_, i) => i);
  return (
    <svg viewBox="0 0 291 52" aria-hidden="true" className="mt-4 block h-auto w-full overflow-visible">
      {all.filter((i) => i >= filled).map((i) => bar(i, '#e6e4f2'))}
      <g className="bs-verre-fin">{all.filter((i) => i < filled).map((i) => bar(i, verreColor(i / (TALK_BARS - 1))))}</g>
    </svg>
  );
}

function Performance({ data, live }: { data: VoxStatic; live: VoxLive }) {
  const c = data.labels;
  const stats = live.stats;
  const ratio = talkRatio(stats);
  const wpm = pace(stats);
  const tip = coachTip(stats);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const firstName = data.scenario.prospect.name.split(' ')[0];
  const max = Math.max(10, ...live.fillers.map((f) => f.count));
  const recent = live.signals.slice(-4).reverse();
  const markerLeft = wpm === null ? null : ((Math.min(PACE_TARGET.scaleMax, Math.max(PACE_TARGET.scaleMin, wpm)) - PACE_TARGET.scaleMin) / (PACE_TARGET.scaleMax - PACE_TARGET.scaleMin)) * 100;
  const bandLeft = ((PACE_TARGET.min - PACE_TARGET.scaleMin) / (PACE_TARGET.scaleMax - PACE_TARGET.scaleMin)) * 100;
  const bandWidth = ((PACE_TARGET.max - PACE_TARGET.min) / (PACE_TARGET.scaleMax - PACE_TARGET.scaleMin)) * 100;
  const tipText = format(c.coach[tip.key], { value: tip.value ?? 0, name: firstName, objective: data.scenario.objective });
  const tipId = `${tip.key}:${tip.value ?? ''}`;
  return (
    <aside aria-labelledby="perf-title" className="relative border-t border-bs-line bg-white px-5 pt-6 pb-6 lg:col-start-2 xl:col-start-3 xl:row-start-2 xl:overflow-y-auto xl:border-t-0 xl:border-l">
      <h2 id="perf-title" className="font-display text-[20px] font-bold tracking-[-0.03em] text-bs-ink">
        {c.performance}
      </h2>

      <section className="mt-5" aria-label={c.talkTime} title={format(c.talkHint, { min: TALK_TARGET.min, max: TALK_TARGET.max })}>
        <div className="flex items-baseline justify-between gap-3 text-[13px]">
          <span className="font-medium text-bs-ink">{c.talkTime}</span>
          <span className="text-bs-ink-2">{ratio === null ? c.talkBand.none : c.talkBand[talkBand(ratio)]}</span>
        </div>
        <p className="mt-1 font-display text-[54px] leading-none font-bold tracking-[-0.05em] text-bs-ink tabular-nums">{ratio === null ? <Attente /> : `${ratio}%`}</p>
        <TalkWave ratio={ratio} />
        <p className="sr-only">{format(c.talkHint, { min: TALK_TARGET.min, max: TALK_TARGET.max })}</p>
      </section>

      <section className="mt-6 border-t border-bs-line pt-5" aria-label={c.pace}>
        <div className="flex items-baseline justify-between gap-3 text-[13px]">
          <span className="font-medium text-bs-ink">{c.pace}</span>
          <span className="text-bs-ink-2">{wpm === null ? c.paceBand.none : c.paceBand[paceBand(wpm)]}</span>
        </div>
        <p className="mt-1 flex items-baseline gap-2">
          <span className="font-display text-[54px] leading-none font-bold tracking-[-0.05em] text-bs-ink tabular-nums">{wpm ?? <Attente />}</span>
          <span className="text-[13px] text-bs-ink-2">{c.paceUnit}</span>
        </p>
        {/* La zone conseillée est un tube de verre dans la rigole ; la bille est votre débit du moment. */}
        <div aria-hidden="true" className="relative mt-5 h-[10px] rounded-full bg-[#ededf6] shadow-[inset_0_1px_2px_rgb(23_23_43/0.12)]">
          <span className="bs-tube absolute inset-y-0" style={{ left: `${bandLeft}%`, width: `${bandWidth}%`, ['--v' as string]: '100%', ['--a' as string]: '#9db4ff', ['--b' as string]: '#c3a8ff' }}>
            <span />
          </span>
          {markerLeft !== null && <span className="bs-bille absolute top-1/2 size-[22px] -translate-x-1/2 -translate-y-1/2" style={{ left: `${markerLeft}%` }} />}
        </div>
        <div className="mt-2.5 flex justify-between text-[12px] text-bs-ink-2 tabular-nums">
          <span>{PACE_TARGET.scaleMin}</span>
          <span>{format(c.paceTarget, { min: PACE_TARGET.min, max: PACE_TARGET.max })}</span>
          <span>{PACE_TARGET.scaleMax}</span>
        </div>
      </section>

      <section className="mt-6 border-t border-bs-line pt-5" aria-labelledby="fillers-title">
        <h3 id="fillers-title" className="text-[13px] font-medium text-bs-ink">
          {c.fillersTitle}
        </h3>
        <ul className="mt-2.5 grid">
          {live.fillers.slice(0, 3).map((f) => (
            <li key={f.key} className="grid grid-cols-[minmax(0,1fr)_116px_22px] items-center gap-3 py-[6px] text-[14px]">
              <span className="truncate">{f.label}</span>
              <span aria-hidden="true" className="bs-tube bs-tube-fin" style={{ ['--v' as string]: `${Math.round((f.count / max) * 100)}%`, ['--a' as string]: '#f5834a', ['--b' as string]: '#ff6fb0' }}>
                {f.count > 0 && <span />}
              </span>
              <span className="text-right text-[13px] font-semibold text-bs-ink tabular-nums">{f.count}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-5 border-t border-bs-line pt-5" aria-labelledby="signals-title">
        <h3 id="signals-title" className="text-[13px] font-medium text-bs-ink">
          {c.signalsTitle}
        </h3>
        <ol className="mt-2.5 grid" aria-live="polite">
          {recent.length === 0 && <li className="py-1.5 text-[13px] text-muted-foreground">{c.signalsEmpty}</li>}
          {recent.map((s, i) => (
            <li key={`${s.at}-${s.kind}-${i}`} className="grid grid-cols-[44px_auto_minmax(0,1fr)] items-baseline gap-x-2.5 py-[7px]">
              <span className="text-[12px] text-muted-foreground tabular-nums">{mmss(s.at)}</span>
              <span className="flex items-center gap-2 text-[14px]">
                <span aria-hidden="true" className="bs-bille size-2.5" style={{ ['--b' as string]: TONE[s.tone] }} />
                {c.signals[s.kind]}
              </span>
              <span className="truncate text-right text-[12px] text-muted-foreground">
                {s.kind === 'monologue'
                  ? format(c.monologueDetail, { n: s.detail })
                  : s.kind === 'fast_pace'
                    ? format(c.paceDetail, { n: s.detail })
                    : s.detail}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {dismissed !== tipId && (
        <section className="mt-5 rounded-[20px] bg-[linear-gradient(140deg,#eef1ff,#f7eeff_58%,#fff1f4)] p-4 ring-1 ring-[#e8e2fb]" aria-labelledby="coach-title">
          <h3 id="coach-title" className="flex items-center gap-2 font-display text-[17px] font-bold tracking-[-0.02em] text-bs-ink">
            <VerreIcon name="lightbulb" size={44} className="-my-2 -ml-1.5" />
            {c.coachTitle}
          </h3>
          <p className="mt-2 text-[14.5px] leading-[1.55] text-bs-ink" aria-live="polite">
            {tipText}
          </p>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-[12.5px] text-bs-ink-2">
              {format(c.criterion, { name: c.criteria[tip.criterion] })}
            </span>
            <button
              type="button"
              onClick={() => setDismissed(tipId)}
              className="h-8 rounded-lg bg-white px-3 text-[12.5px] font-semibold text-bs-ink ring-1 ring-bs-line hover:bg-bs-soft"
            >
              {c.dismiss}
            </button>
          </div>
        </section>
      )}
    </aside>
  );
}
