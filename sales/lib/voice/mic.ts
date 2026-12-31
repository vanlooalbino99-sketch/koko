// Micro du vendeur dans le navigateur : choix de l'appareil, test avant l'appel, mesures pendant l'appel et bilan
// technique envoyé au serveur. Les règles (seuils, verdicts) sont dans call-health.ts, testées sans navigateur.
import {
  DEAD_PEAK,
  isQuality,
  micVerdict,
  peakOf,
  summarizeStats,
  toDb,
  type MicVerdict,
  type NetStats,
  type Quality,
} from './call-health.ts';

export type MicOption = { id: string; label: string };
export type MicList = { mics: MicOption[]; hasDefault: boolean };
export type MicCheck = {
  verdict: MicVerdict;
  ms: number;
  peakDb: number;
  label: string;
  sampleRate: number | null;
  // Le micro choisi n'existe plus : le test a pris celui du système.
  fellBack: boolean;
};

const STORE = 'bs.micro';

export function loadMicChoice(): string {
  try {
    return localStorage.getItem(STORE) ?? '';
  } catch {
    return '';
  }
}

export function saveMicChoice(id: string) {
  try {
    if (id) localStorage.setItem(STORE, id);
    else localStorage.removeItem(STORE);
  } catch {
    // Stockage refusé (navigation privée) : le choix vaut pour cette page seulement.
  }
}

// Micros du poste. Leurs noms ne sont connus qu'une fois le micro autorisé : avant, la liste est vide.
export async function listMicrophones(): Promise<MicList> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return { mics: [], hasDefault: false };
  const devices = await navigator.mediaDevices.enumerateDevices().catch(() => [] as MediaDeviceInfo[]);
  const inputs = devices.filter((d) => d.kind === 'audioinput' && d.deviceId);
  const seen = new Set<string>();
  const mics: MicOption[] = [];
  for (const d of inputs) {
    // « default » et « communications » (Chrome sous Windows) sont des alias : « Micro du système » les couvre.
    if (!d.label || d.deviceId === 'default' || d.deviceId === 'communications' || seen.has(d.deviceId)) continue;
    seen.add(d.deviceId);
    mics.push({ id: d.deviceId, label: d.label });
  }
  return { mics, hasDefault: inputs.some((d) => d.deviceId === 'default') };
}

export function isMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android|iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

// À créer pendant le clic du vendeur : hors d'un geste, Safari et Chrome peuvent laisser le contexte audio en pause.
export function newAudioContext(): AudioContext | null {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    const ctx = new Ctx();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function openMic(deviceId: string, raw: boolean): Promise<{ stream: MediaStream; fellBack: boolean }> {
  // Sur ordinateur, le son brut (sans traitement du navigateur) : un micro coupé y est exactement nul. Sur téléphone,
  // on garde les réglages par défaut pour ne pas faire basculer la sortie du son (écouteur au lieu du haut-parleur).
  const base: MediaTrackConstraints = raw ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : {};
  try {
    const audio = deviceId ? { ...base, deviceId: { exact: deviceId } } : raw ? base : true;
    return { stream: await navigator.mediaDevices.getUserMedia({ audio }), fellBack: false };
  } catch (err) {
    const name = (err as { name?: string } | null)?.name;
    if (!deviceId || (name !== 'OverconstrainedError' && name !== 'NotFoundError' && name !== 'NotReadableError')) throw err;
    // Micro choisi débranché ou pris par une autre application : celui du système.
    return { stream: await navigator.mediaDevices.getUserMedia({ audio: raw ? base : true }), fellBack: true };
  }
}

// Test du micro avant l'appel. Un micro qui marche capte du bruit de fond en quelques dixièmes de seconde ; un micro
// coupé ne renvoie que des zéros. On écoute au plus maxMs (un casque Bluetooth met parfois plus d'une seconde à
// s'ouvrir). Un refus d'accès au micro est renvoyé tel quel (NotAllowedError) pour l'expliquer au vendeur.
export async function checkMicrophone(ctx: AudioContext | null, deviceId: string, options: { raw: boolean; maxMs?: number }): Promise<MicCheck> {
  const started = performance.now();
  const { stream, fellBack } = await openMic(deviceId, options.raw);
  const track = stream.getAudioTracks()[0];
  let peak = 0;
  let measured = false;
  try {
    if (ctx && track) {
      if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      const deadline = started + (options.maxMs ?? 3000);
      while (performance.now() < deadline && track.readyState === 'live') {
        await wait(60);
        if (ctx.state !== 'running') continue;
        measured = true;
        analyser.getFloatTimeDomainData(buf);
        peak = Math.max(peak, peakOf(buf));
        if (peak >= DEAD_PEAK) break;
      }
      source.disconnect();
    }
    const settings = track?.getSettings?.() ?? {};
    return {
      verdict: micVerdict({ peak, measured, trackMuted: track?.muted ?? false, trackEnded: !track || track.readyState === 'ended' }),
      ms: Math.round(performance.now() - started),
      peakDb: toDb(peak),
      label: track?.label ?? '',
      sampleRate: typeof settings.sampleRate === 'number' ? settings.sampleRate : null,
      fellBack,
    };
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}

// ─── Pendant l'appel ─────────────────────────────────────────────────────────

type LiveTrack = { mediaStreamTrack?: MediaStreamTrack; getRTCStatsReport?: () => Promise<RTCStatsReport | undefined> };
export type LiveRoom = {
  canPlaybackAudio?: boolean;
  startAudio?: () => Promise<void>;
  localParticipant?: {
    connectionQuality?: unknown;
    getTrackPublication?: (source: string) => { track?: LiveTrack } | undefined;
  };
};

// Salle LiveKit de l'appel. Le SDK ElevenLabs (version figée dans package.json) ne l'expose pas dans son interface
// publique : on la lit prudemment, et tout ce qui en dépend se désactive si elle change de forme.
export function roomOf(conversation: unknown): LiveRoom | null {
  try {
    const connection = (conversation as { connection?: { getRoom?: () => unknown } } | null)?.connection;
    const room = typeof connection?.getRoom === 'function' ? connection.getRoom() : null;
    return room && typeof room === 'object' ? (room as LiveRoom) : null;
  } catch {
    return null;
  }
}

export function micTrackOf(room: LiveRoom | null): LiveTrack | null {
  try {
    return room?.localParticipant?.getTrackPublication?.('microphone')?.track ?? null;
  } catch {
    return null;
  }
}

export function qualityOf(room: LiveRoom | null): Quality | undefined {
  const q = room?.localParticipant?.connectionQuality;
  return isQuality(q) ? q : undefined;
}

// Analyseur que le SDK branche sur le micro publié (il le rebranche quand le micro change).
export function inputAnalyserOf(conversation: unknown): AnalyserNode | null {
  try {
    return (conversation as { input?: { getAnalyser?: () => AnalyserNode | undefined } } | null)?.input?.getAnalyser?.() ?? null;
  } catch {
    return null;
  }
}

// Crête du son du micro ; null si on ne peut pas mesurer (contexte audio en pause : on ne conclut rien).
export function livePeak(analyser: AnalyserNode | null, buffer: { current: Float32Array<ArrayBuffer> | null }): number | null {
  if (!analyser || analyser.context.state !== 'running') return null;
  if (!buffer.current || buffer.current.length !== analyser.fftSize) buffer.current = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(buffer.current);
  return peakOf(buffer.current);
}

export async function netStatsOf(track: LiveTrack | null): Promise<NetStats | null> {
  try {
    const report = await track?.getRTCStatsReport?.();
    if (!report) return null;
    return summarizeStats([...report.values()] as Record<string, unknown>[]);
  } catch {
    return null;
  }
}

// Bilan technique de l'appel (ou du test du micro), lu dans le journal du serveur : jamais bloquant.
export function sendHealth(report: object) {
  const body = JSON.stringify(report);
  try {
    if (navigator.sendBeacon?.('/api/voice/health', new Blob([body], { type: 'application/json' }))) return;
  } catch {
    // sendBeacon indisponible : fetch ci-dessous.
  }
  void fetch('/api/voice/health', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
}
