'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ConversationProvider, useConversation, type DisconnectionDetails } from '@elevenlabs/react';
import { finishSimulationAction, markConnectedAction, saveMarkersAction, startSimulationAction } from '@/app/actions/simulations';
import {
  EMPTY_STATS,
  SAMPLE_SECONDS,
  VoxScreen,
  type VoxLine,
  type VoxMeter,
  type VoxPhase,
  type VoxSignal,
  type VoxStatic,
  type WaveSample,
} from '@/components/vox/vox-screen';
import { addSellerLine, countFillers, countWords, lineSignals, pace, PACE_TARGET, type LiveState } from '@/lib/live/speech';
import { splitTones } from '@/lib/voice/emotion';
import { browserOf, createCallHealth, micKindOf, platformOf, type NetStats } from '@/lib/voice/call-health';
import {
  checkMicrophone,
  inputAnalyserOf,
  isMobile,
  listMicrophones,
  livePeak,
  loadMicChoice,
  micTrackOf,
  netStatsOf,
  newAudioContext,
  qualityOf,
  roomOf,
  saveMicChoice,
  sendHealth,
  type MicCheck,
  type MicOption,
} from '@/lib/voice/mic';

// Volume du micro au-delà duquel on considère que le vendeur parle (le micro capte aussi la pièce).
const VOICE_THRESHOLD = 0.06;
// Débit moyen d'une phrase parlée, pour situer le début d'une réplique transcrite à sa fin.
const WORDS_PER_SECOND = 2.5;
// Relevé des statistiques réseau du micro (paquets envoyés, perdus, chemin) : toutes les 5 s.
const NET_EVERY = Math.round(5 / SAMPLE_SECONDS);

type LiveAlert = 'dead_mic' | 'poor_network' | 'audio_blocked';
type MicIssue = 'silent' | 'muted' | 'ended';

// Ce que le serveur écrit dans son journal pour comprendre un appel raté : jamais le nom du micro ni le texte.
function clientInfo(label: string, chosen: boolean) {
  const ua = navigator.userAgent;
  return { platform: platformOf(ua, navigator.maxTouchPoints > 1), browser: browserOf(ua), mic: micKindOf(label, chosen) };
}

function Room({ data }: { data: VoxStatic }) {
  const router = useRouter();
  const c = data.labels;
  const language = data.scenario.language;
  const errors = {
    not_configured: c.notConfigured,
    quota_exceeded: c.quotaExceeded,
    concurrent_limit: c.concurrentLimit,
    platform_saturated: c.platformSaturated,
    provider_error: c.providerError,
    not_found: c.notFound,
  };

  const [phase, setPhase] = useState<VoxPhase>('idle');
  const [error, setError] = useState<string>();
  const [lines, setLines] = useState<VoxLine[]>([]);
  const [signals, setSignals] = useState<VoxSignal[]>([]);
  const [markers, setMarkers] = useState<number[]>([]);
  const [stats, setStats] = useState<LiveState>(EMPTY_STATS);
  const [elapsed, setElapsed] = useState(0);
  const [db, setDb] = useState<number | null>(null);
  const [khz, setKhz] = useState<number | null>(null);
  const [volumeOn, setVolumeOn] = useState(true);
  const [interrupted, setInterrupted] = useState(false);
  const [dropped, setDropped] = useState<{ resumeHref: string; reportHref: string }>();
  const [memoryOn, setMemoryOn] = useState(true);
  const [mics, setMics] = useState<MicOption[]>([]);
  const [micId, setMicId] = useState('');
  const [checkingMic, setCheckingMic] = useState(false);
  const [micIssue, setMicIssue] = useState<MicIssue | null>(null);
  const [callAlert, setCallAlert] = useState<LiveAlert | null>(null);

  const simulationId = useRef<string | null>(null);
  const maxSeconds = useRef(Infinity);
  const finished = useRef(false);
  const connected = useRef(false);
  const startedAt = useRef(0);
  const live = useRef<LiveState>({ ...EMPTY_STATS });
  const history = useRef<WaveSample[]>([]);
  const lastFast = useRef(-Infinity);
  const lastAt = useRef(0);
  const lineId = useRef(0);
  const speaking = useRef(false);
  const muted = useRef(false);
  // Santé du micro et de la ligne : conversation du SDK (pour lire le micro publié), mesures et bilan de l'appel.
  const rawConversation = useRef<unknown>(null);
  const health = useRef(createCallHealth());
  const lastCheck = useRef<MicCheck | null>(null);
  const forced = useRef(false);
  const net = useRef<NetStats | null>(null);
  const micLabel = useRef('');
  const switches = useRef(0);
  const blockedSeen = useRef(false);
  const ticks = useRef(0);
  const peakBuffer = useRef<Float32Array<ArrayBuffer> | null>(null);
  const hasDefaultMic = useRef(false);
  const chosenMic = useRef('');
  const reported = useRef<string | null>(null);

  const now = () => (startedAt.current ? (performance.now() - startedAt.current) / 1000 : 0);

  // Bilan technique de l'appel, une fois par appel : micro, réseau, alertes vues (journal du serveur).
  function report(id: string) {
    if (reported.current === id) return;
    reported.current = id;
    const check = lastCheck.current;
    const summary = health.current.summary();
    const alerts = [...summary.alerts, ...(blockedSeen.current ? (['audio_blocked'] as const) : [])];
    sendHealth({
      stage: 'call',
      simulationId: id,
      ...clientInfo(micLabel.current || check?.label || '', Boolean(chosenMic.current)),
      check: check && { verdict: check.verdict, ms: check.ms, peakDb: check.peakDb, ...(forced.current ? { forced: true } : {}) },
      call: { ...summary, alerts, switches: switches.current },
      net: net.current,
    });
  }

  // Fin d'appel, quelle qu'en soit la cause : le serveur récupère la transcription, puis on ouvre le rapport.
  // Un appel jamais connecté est simplement clos côté serveur et l'écran revient au départ, avec l'erreur.
  const finish = useCallback(
    async (reason: 'user' | 'agent' | 'error', message?: string) => {
      const id = simulationId.current;
      if (!id || finished.current) return;
      finished.current = true;
      if (connected.current) report(id);
      if (!connected.current) {
        await finishSimulationAction(id, reason === 'user' ? 'user' : 'error', message).catch(() => null);
        simulationId.current = null;
        setPhase('idle');
        return;
      }
      setPhase('ending');
      await finishSimulationAction(id, reason, message).catch(() => null);
      // Coupure en cours d'appel : on propose de reprendre tout de suite plutôt que d'ouvrir le rapport.
      if (reason === 'error') {
        setDropped({ resumeHref: `/scenarios/${data.scenario.id}/call?reprise=${id}`, reportHref: `/simulations/${id}` });
        setPhase('idle');
        return;
      }
      router.push(`/simulations/${id}`);
    },
    [router, data.scenario.id],
  );

  // Réplique du vendeur : comptes (mots, questions, tics, concessions) et signaux, horodatés à son début.
  function sellerLine(text: string, arrival: number) {
    const at = Math.max(lastAt.current, arrival - countWords(text) / WORDS_PER_SECOND);
    const s = live.current;
    addSellerLine(s, text, language);
    const found: VoxSignal[] = lineSignals(text, at, language).map((sig) => ({ ...sig, end: arrival }));
    const wpm = pace(s);
    if (wpm !== null && wpm > PACE_TARGET.max + 15 && arrival - lastFast.current > 30) {
      lastFast.current = arrival;
      found.push({ at, end: arrival, kind: 'fast_pace', detail: String(wpm), tone: 'warn' });
    }
    if (found.length) setSignals((prev) => [...prev, ...found]);
    setStats({ ...s });
    return at;
  }

  const conversation = useConversation({
    onConnect: ({ conversationId }) => {
      connected.current = true;
      startedAt.current = performance.now();
      setPhase('live');
      if (simulationId.current) void markConnectedAction(simulationId.current, conversationId);
    },
    onDisconnect: (details: DisconnectionDetails) => {
      if (details.reason === 'error') setError(c.connectionError);
      void finish(details.reason, details.reason === 'error' ? details.message : undefined);
    },
    onError: (message) => {
      setError(c.connectionError);
      console.error('[voice]', message);
      // Échec avant la connexion (réseau, jeton refusé) : le SDK ne signale pas toujours de déconnexion.
      if (!connected.current) void finish('error', message);
    },
    onMessage: ({ message, role }) => {
      const seller = role === 'user';
      // Les balises de voix du prospect (« [sighs] ») ne s'affichent pas : seul son ton est montré.
      const { text, tones } = seller ? { text: message.trim(), tones: [] } : splitTones(message);
      if (!text) return;
      const arrival = now();
      health.current.line(seller ? 'seller' : 'prospect', arrival);
      // La réplique du prospect arrive quand il commence à parler ; celle du vendeur, quand il a fini.
      const at = seller ? sellerLine(text, arrival) : Math.max(lastAt.current, arrival);
      lastAt.current = at;
      const id = lineId.current++;
      setLines((prev) => [...prev, { id, role: seller ? 'seller' : 'prospect', text, at, ...(tones.length ? { tones } : {}) }]);
    },
    onInterruption: () => {
      const at = now();
      setSignals((prev) => [...prev, { at, end: at + 1, kind: 'interruption', detail: '', tone: 'warn' }]);
      setInterrupted(true);
      window.setTimeout(() => setInterrupted(false), 2500);
    },
  });
  const { isSpeaking, isMuted, setMuted, setVolume, endSession, startSession, changeInputDevice } = conversation;
  const controls = useRef(conversation);
  useEffect(() => {
    controls.current = conversation;
    speaking.current = isSpeaking;
    muted.current = isMuted;
    chosenMic.current = micId;
  });

  // Mesure continue : temps de parole de chacun, niveau du micro et forme d'onde de l'appel.
  useEffect(() => {
    if (phase !== 'live') return;
    const timer = window.setInterval(() => {
      const conv = controls.current;
      const input = muted.current ? 0 : conv.getInputVolume();
      const output = conv.getOutputVolume();
      const prospect = speaking.current;
      const seller = !prospect && input > VOICE_THRESHOLD;
      const s = live.current;
      if (prospect) s.prospectSeconds += SAMPLE_SECONDS;
      else if (seller) s.sellerSeconds += SAMPLE_SECONDS;
      s.elapsed = (performance.now() - startedAt.current) / 1000;
      history.current.push({ v: Math.max(input, output), who: prospect ? 'p' : seller ? 's' : '-' });
      // Le prospect vous entend-il ? Son du micro publié (un micro coupé donne un son parfaitement nul), état de la
      // piste, qualité de la connexion, son de l'appel autorisé par le navigateur.
      const raw = rawConversation.current;
      const room = roomOf(raw);
      const track = micTrackOf(room);
      const media = track?.mediaStreamTrack;
      if (media?.label) micLabel.current = media.label;
      health.current.sample({
        t: s.elapsed,
        peak: livePeak(inputAnalyserOf(raw), peakBuffer),
        muted: muted.current,
        trackLive: media ? media.readyState === 'live' && !media.muted : undefined,
        quality: qualityOf(room),
        prospectSpeaking: prospect,
      });
      const blocked = room?.canPlaybackAudio === false;
      if (blocked) blockedSeen.current = true;
      const next: LiveAlert | null = blocked ? 'audio_blocked' : health.current.alert;
      setCallAlert((prev) => (prev === next ? prev : next));
      // Premier relevé réseau au bout de 2 s, puis toutes les 5 s.
      if (++ticks.current === 8 || ticks.current % NET_EVERY === 0) {
        void netStatsOf(track).then((stats) => {
          if (stats) net.current = stats;
        });
      }
      setElapsed(s.elapsed);
      // Durée maximale de l'offre (5 minutes pendant l'essai) : l'appel raccroche tout seul.
      if (s.elapsed >= maxSeconds.current) conv.endSession();
      setDb(input > 0.001 ? Math.max(-60, Math.round(20 * Math.log10(input))) : -60);
      setStats({ ...s });
    }, SAMPLE_SECONDS * 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  const meter = useMemo<VoxMeter>(
    () => ({
      level: () => (speaking.current ? controls.current.getOutputVolume() : controls.current.getInputVolume()),
      bins: () => (speaking.current ? controls.current.getOutputByteFrequencyData() : controls.current.getInputByteFrequencyData()) ?? null,
      history: () => history.current,
    }),
    [],
  );

  const fillers = useMemo(
    () =>
      countFillers(
        lines.filter((l) => l.role === 'seller').map((l) => l.text),
        language,
      ),
    [lines, language],
  );

  // Quitter la page raccroche : le serveur rattrapera la transcription plus tard.
  useEffect(() => () => endSession(), [endSession]);

  // Onglet fermé pendant l'appel : le bilan part quand même (sendBeacon survit à la page).
  useEffect(() => {
    const leave = () => {
      if (simulationId.current && connected.current && !finished.current) report(simulationId.current);
    };
    window.addEventListener('pagehide', leave);
    return () => window.removeEventListener('pagehide', leave);
  });

  // Micros du poste : le choix précédent est repris ; la liste suit les branchements (casque, micro USB).
  const refreshMics = useCallback(async () => {
    const found = await listMicrophones();
    hasDefaultMic.current = found.hasDefault;
    setMics(found.mics);
    if (found.mics.length > 0) setMicId((id) => (id && !found.mics.some((m) => m.id === id) ? '' : id));
  }, []);
  useEffect(() => {
    setMicId(loadMicChoice());
    void refreshMics();
    const devices = navigator.mediaDevices;
    devices?.addEventListener?.('devicechange', refreshMics);
    return () => devices?.removeEventListener?.('devicechange', refreshMics);
  }, [refreshMics]);

  async function pickMic(id: string) {
    setMicId(id);
    saveMicChoice(id);
    setMicIssue(null);
    if (phase !== 'live') return;
    switches.current++;
    // « Micro du système » pendant l'appel : l'alias « default » de Chrome, sinon le premier micro de la liste.
    const target = id || (hasDefaultMic.current ? 'default' : mics[0]?.id);
    if (!target) return;
    try {
      await changeInputDevice({ inputDeviceId: target });
    } catch {
      setError(c.micSwitchFailed);
    }
  }

  async function start(force = false) {
    setError(undefined);
    setDropped(undefined);
    setMicIssue(null);
    setPhase('starting');
    setCheckingMic(true);
    // Test du micro avant d'ouvrir l'appel (rien n'est encore dépensé) : un refus d'accès est expliqué clairement, et
    // un micro muet (coupé, Bluetooth mal relié, pris par une autre application) est signalé avant que le prospect
    // ne décroche dans le vide. Le contexte audio est créé pendant le clic, sinon le navigateur peut le bloquer.
    const ctx = newAudioContext();
    let check: MicCheck;
    try {
      check = await checkMicrophone(ctx, micId, { raw: !isMobile() });
    } catch {
      setCheckingMic(false);
      setError(c.micDenied);
      setPhase('idle');
      sendHealth({ stage: 'check', ...clientInfo('', Boolean(micId)), check: { verdict: 'denied', ms: 0, peakDb: -140 } });
      return;
    } finally {
      void ctx?.close().catch(() => {});
    }
    setCheckingMic(false);
    lastCheck.current = check;
    forced.current = force;
    setKhz(check.sampleRate ? Math.round(check.sampleRate / 100) / 10 : null);
    if (check.fellBack) {
      setMicId('');
      saveMicChoice('');
    }
    // Le micro est autorisé : les noms des micros sont maintenant lisibles.
    void refreshMics();
    if (!force && (check.verdict === 'silent' || check.verdict === 'muted' || check.verdict === 'ended')) {
      setMicIssue(check.verdict);
      setPhase('idle');
      sendHealth({
        stage: 'check',
        ...clientInfo(check.label, Boolean(micId)),
        check: { verdict: check.verdict, ms: check.ms, peakDb: check.peakDb },
      });
      return;
    }
    const device = check.fellBack ? '' : micId;
    const res = await startSimulationAction(data.scenario.id, data.drill?.ref ?? undefined, memoryOn).catch(() => ({
      ok: false as const,
      error: 'provider_error' as const,
    }));
    if (!res.ok) {
      setError(errors[res.error]);
      setPhase('idle');
      return;
    }
    simulationId.current = res.simulationId;
    maxSeconds.current = res.maxSeconds;
    finished.current = false;
    connected.current = false;
    rawConversation.current = null;
    health.current = createCallHealth();
    net.current = null;
    micLabel.current = '';
    switches.current = 0;
    blockedSeen.current = false;
    ticks.current = 0;
    setCallAlert(null);
    startedAt.current = 0;
    live.current = { ...EMPTY_STATS };
    history.current = [];
    lastFast.current = -Infinity;
    lastAt.current = 0;
    lineId.current = 0;
    setElapsed(0);
    setLines([]);
    setSignals([]);
    setMarkers([]);
    setStats(EMPTY_STATS);
    setVolumeOn(true);
    // Souvenirs du prospect et moment où son téléphone sonne (variables de sa consigne) ; il décroche sur la phrase
    // tirée par le serveur pour cet appel, ou sur la réplique d'un exercice ciblé.
    // Micro choisi par le vendeur (sinon celui du système), vérifié juste avant par le test.
    startSession({
      conversationToken: res.token,
      connectionType: 'webrtc',
      dynamicVariables: res.dynamicVariables,
      ...(device ? { inputDeviceId: device } : {}),
      ...(res.firstMessage ? { overrides: { agent: { firstMessage: res.firstMessage } } } : {}),
      onConversationCreated: (conv: unknown) => {
        rawConversation.current = conv;
      },
    });
  }

  function enableAudio() {
    void roomOf(rawConversation.current)
      ?.startAudio?.()
      .catch(() => {});
  }

  function mark() {
    const t = Math.floor(now());
    if (!simulationId.current || markers.includes(t)) return;
    const next = [...markers, t];
    setMarkers(next);
    void saveMarkersAction(simulationId.current, next);
  }

  return (
    <VoxScreen
      data={data}
      meter={meter}
      live={{
        phase,
        elapsed,
        lines,
        signals,
        markers,
        stats,
        fillers,
        db: phase === 'live' ? db : null,
        khz,
        isSpeaking,
        isMuted,
        volumeOn,
        interrupted,
        error,
        dropped,
        memoryOn,
        checkingMic,
        mics,
        micId,
        micIssue,
        alert: phase === 'live' ? callAlert : null,
      }}
      on={{
        start: () => void start(),
        hangUp: () => {
          // Avant la connexion, raccrocher annule l'appel ; ensuite, la fin est gérée par onDisconnect.
          endSession();
          if (!connected.current) void finish('user');
        },
        toggleMute: () => setMuted(!isMuted),
        toggleVolume: () => {
          setVolume({ volume: volumeOn ? 0 : 1 });
          setVolumeOn(!volumeOn);
        },
        mark,
        toggleMemory: () => setMemoryOn((on) => !on),
        pickMic: (id) => void pickMic(id),
        forceStart: () => void start(true),
        enableAudio,
      }}
    />
  );
}

export default function CallRoom({ data }: { data: VoxStatic }) {
  return (
    <ConversationProvider>
      <Room data={data} />
    </ConversationProvider>
  );
}
