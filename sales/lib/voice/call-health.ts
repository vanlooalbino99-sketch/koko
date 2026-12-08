// Santé du micro et de la ligne pendant un appel vocal : règles pures, testées sans navigateur.
//
// Ce qui a été vu en production (décembre 2026) : sur la plupart des appels, ElevenLabs n'a reçu aucune seconde de
// la voix du vendeur. Le prospect disait « Allô ? Vous m'entendez ? » puis raccrochait, et le vendeur ne savait pas
// pourquoi. Un micro coupé (touche micro du clavier ou du casque, casque Bluetooth mal relié, réglage de
// confidentialité du système, autre logiciel qui garde le micro) donne un son parfaitement nul, alors qu'un micro
// qui marche capte toujours un léger bruit de fond, même dans une pièce silencieuse. C'est ce qu'on détecte ici,
// avant l'appel (le micro est testé avant d'appeler, sans rien dépenser) et pendant l'appel (bandeau d'alerte).

// Crête en dessous de laquelle le son est considéré comme nul (environ −114 dB) : un vrai micro ne descend jamais si bas.
export const DEAD_PEAK = 2e-6;
// Silence parfait continu avant d'alerter pendant l'appel (le prospect relance au bout de 7 s sans réponse).
export const DEAD_SECONDS = 5;
// Piste du micro arrêtée ou suspendue par le système : alerte plus rapide.
export const LOST_TRACK_SECONDS = 1;
// Connexion jugée mauvaise par le serveur audio pendant ce temps : le prospect vous entend mal.
export const POOR_SECONDS = 4;
// Son revenu pendant ce temps : l'alerte « micro muet » disparaît.
const BACK_SECONDS = 0.5;
// Connexion redevenue bonne pendant ce temps : l'alerte « connexion faible » disparaît.
const GOOD_SECONDS = 2;

export type Quality = 'excellent' | 'good' | 'poor' | 'lost' | 'unknown';
// ok : le micro capte du son. silent : son parfaitement nul. muted : le système a suspendu le micro.
// ended : le micro s'est arrêté (débranché). unknown : impossible de mesurer (le test ne bloque alors rien).
export type MicVerdict = 'ok' | 'silent' | 'muted' | 'ended' | 'unknown';
export type CallAlert = 'dead_mic' | 'poor_network';

const QUALITY_RANK: Record<Quality, number> = { unknown: -1, excellent: 0, good: 1, poor: 2, lost: 3 };

export function isQuality(value: unknown): value is Quality {
  return typeof value === 'string' && value in QUALITY_RANK;
}

// Plus forte valeur absolue d'un extrait de son (échantillons entre −1 et 1).
export function peakOf(samples: ArrayLike<number>): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = Math.abs(samples[i]);
    if (v > peak) peak = v;
  }
  return peak;
}

// Niveau en décibels (0 = saturation), borné à −140 pour un son nul.
export function toDb(peak: number): number {
  return peak > 0 ? Math.max(-140, Math.round(20 * Math.log10(peak))) : -140;
}

// Verdict du test du micro avant l'appel.
export function micVerdict(o: { peak: number; trackMuted: boolean; trackEnded: boolean; measured: boolean }): MicVerdict {
  if (o.trackEnded) return 'ended';
  if (o.peak >= DEAD_PEAK) return 'ok';
  // Mesure impossible (contexte audio bloqué par le navigateur) : on ne bloque pas l'appel sur une supposition.
  if (!o.measured) return 'unknown';
  return o.trackMuted ? 'muted' : 'silent';
}

export type HealthSample = {
  // Secondes depuis le début de l'appel.
  t: number;
  // Crête du son du micro sur le dernier extrait ; null quand on ne peut pas mesurer.
  peak: number | null;
  // Le vendeur a coupé son micro avec le bouton de l'appel : son silence est voulu.
  muted: boolean;
  // false : la piste du micro est arrêtée ou suspendue par le système (débranché, pris par une autre appli).
  trackLive?: boolean;
  // Qualité de la connexion du vendeur, telle que la juge le serveur audio.
  quality?: Quality;
  // Le prospect parle : l'annulation d'écho du navigateur peut alors étouffer tout à fait le micro du vendeur. Ce
  // silence-là ne compte pas ; un micro muet est vu dès que le prospect se tait (il relance au bout de 7 s).
  prospectSpeaking?: boolean;
};

export type HealthSummary = {
  seconds: number;
  // Secondes de son parfaitement nul, micro non coupé par le vendeur.
  deadSeconds: number;
  maxPeakDb: number;
  worstQuality: Quality;
  alerts: CallAlert[];
  sellerLines: number;
  prospectLines: number;
  // Moment (s) de la première réplique du vendeur reçue par le prospect ; null : il ne l'a jamais entendu.
  firstSellerAt: number | null;
};

// Surveille l'appel échantillon par échantillon et dit s'il faut alerter le vendeur.
export function createCallHealth() {
  let deadSince: number | null = null;
  let soundSince: number | null = null;
  let poorSince: number | null = null;
  let goodSince: number | null = null;
  let alert: CallAlert | null = null;
  let firstT: number | null = null;
  let lastT = 0;
  let lastDead = false;
  let deadTotal = 0;
  let maxPeak = 0;
  let worst: Quality = 'unknown';
  const seen = new Set<CallAlert>();
  let sellerLines = 0;
  let prospectLines = 0;
  let firstSellerAt: number | null = null;

  function raise(kind: CallAlert) {
    alert = kind;
    seen.add(kind);
  }

  function sample(s: HealthSample) {
    if (firstT === null) firstT = s.t;
    const dt = Math.min(1, Math.max(0, s.t - lastT));
    if (lastDead) deadTotal += dt;
    lastT = Math.max(lastT, s.t);

    if (s.quality && QUALITY_RANK[s.quality] > QUALITY_RANK[worst]) worst = s.quality;
    if (s.peak !== null && s.peak > maxPeak) maxPeak = s.peak;

    // Micro coupé par le vendeur : rien à signaler, le bouton de l'appel le montre déjà.
    if (s.muted) {
      deadSince = null;
      soundSince = null;
      lastDead = false;
      if (alert === 'dead_mic') alert = null;
    } else {
      const lost = s.trackLive === false;
      const silent = lost || (s.peak !== null && s.peak < DEAD_PEAK);
      const masked = silent && !lost && s.prospectSpeaking === true;
      lastDead = silent && !masked;
      if (masked) {
        deadSince = null;
        soundSince = null;
      } else if (silent) {
        soundSince = null;
        deadSince ??= s.t;
        if (s.t - deadSince >= (lost ? LOST_TRACK_SECONDS : DEAD_SECONDS)) raise('dead_mic');
      } else if (s.peak !== null) {
        deadSince = null;
        soundSince ??= s.t;
        if (alert === 'dead_mic' && s.t - soundSince >= BACK_SECONDS) alert = null;
      }
    }

    if (s.quality === 'poor' || s.quality === 'lost') {
      goodSince = null;
      poorSince ??= s.t;
      if (alert !== 'dead_mic' && s.t - poorSince >= POOR_SECONDS) raise('poor_network');
    } else if (s.quality === 'good' || s.quality === 'excellent') {
      poorSince = null;
      goodSince ??= s.t;
      if (alert === 'poor_network' && s.t - goodSince >= GOOD_SECONDS) alert = null;
    }
  }

  // Réplique transcrite : celle du vendeur prouve que sa voix arrive jusqu'au prospect.
  function line(role: 'seller' | 'prospect', t: number) {
    if (role === 'prospect') {
      prospectLines++;
      return;
    }
    sellerLines++;
    firstSellerAt ??= Math.round(t * 10) / 10;
    deadSince = null;
    if (alert === 'dead_mic') alert = null;
  }

  function summary(): HealthSummary {
    return {
      seconds: Math.round((lastT - (firstT ?? lastT)) * 10) / 10,
      deadSeconds: Math.round(deadTotal * 10) / 10,
      maxPeakDb: toDb(maxPeak),
      worstQuality: worst,
      alerts: [...seen],
      sellerLines,
      prospectLines,
      firstSellerAt,
    };
  }

  return {
    sample,
    line,
    summary,
    get alert() {
      return alert;
    },
  };
}

// ─── Bilan technique envoyé au serveur (journal) : aucune donnée personnelle ─────────────────────────────────

export type Platform = 'android' | 'ios' | 'mac' | 'windows' | 'linux' | 'chromeos' | 'other';
export type Browser = 'edge' | 'opera' | 'samsung' | 'firefox' | 'chrome' | 'safari' | 'other';
// Nature du micro, déduite de son nom : le nom lui-même n'est jamais envoyé (il peut contenir un prénom).
export type MicKind = 'default' | 'bluetooth' | 'headset' | 'builtin' | 'virtual' | 'other' | 'unknown';

export function platformOf(ua: string, touch = false): Platform {
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && touch)) return 'ios';
  if (/cros/i.test(ua)) return 'chromeos';
  if (/windows/i.test(ua)) return 'windows';
  if (/macintosh|mac os x/i.test(ua)) return 'mac';
  if (/linux/i.test(ua)) return 'linux';
  return 'other';
}

export function browserOf(ua: string): Browser {
  if (/edg(e|a|ios)?\//i.test(ua)) return 'edge';
  if (/opr\/|opera/i.test(ua)) return 'opera';
  if (/samsungbrowser/i.test(ua)) return 'samsung';
  if (/firefox|fxios/i.test(ua)) return 'firefox';
  if (/chrome|crios|chromium/i.test(ua)) return 'chrome';
  if (/safari/i.test(ua)) return 'safari';
  return 'other';
}

export function micKindOf(label: string | null | undefined, chosen: boolean): MicKind {
  const name = (label ?? '').trim();
  if (!name) return chosen ? 'unknown' : 'default';
  if (/virtual|krisp|broadcast|voicemeeter|vb-audio|cable output|blackhole|loopback|soundflower|stereo mix|mixage st[ée]r[ée]o|\bobs\b|camo|iriun/i.test(name)) return 'virtual';
  if (/bluetooth|airpods|hands-?free|mains libres|\bbuds|\bbt\b|beats|wh-1000|wf-1000|bose|powerbeats|galaxy buds|soundcore|jbl/i.test(name)) return 'bluetooth';
  if (/headset|casque|headphone|[ée]couteur|jabra|plantronics|\bpoly\b|sennheiser|epos|hyperx|razer|steelseries|logitech|corsair|usb/i.test(name)) return 'headset';
  if (/built-?in|int[ée]gr[ée]|internal|interne|macbook|imac|realtek|microphone array|r[ée]seau de microphones|smart sound|iphone|ipad|webcam|camera|cam[ée]ra/i.test(name)) return 'builtin';
  return 'other';
}

export type NetStats = {
  candidate: 'host' | 'srflx' | 'prflx' | 'relay' | null;
  protocol: 'udp' | 'tcp' | 'tls' | null;
  packetsSent: number | null;
  packetsLost: number | null;
  rttMs: number | null;
};

// Résume les statistiques WebRTC de la piste du micro : le son part-il, se perd-il en route, par quel chemin ?
export function summarizeStats(entries: Iterable<Record<string, unknown>>): NetStats {
  const list = [...entries];
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const outbound = list.find((e) => e.type === 'outbound-rtp' && (e.kind ?? e.mediaType) === 'audio');
  const remote = list.find((e) => e.type === 'remote-inbound-rtp' && (e.kind ?? e.mediaType) === 'audio');
  const transport = list.find((e) => e.type === 'transport' && typeof e.selectedCandidatePairId === 'string');
  const pair =
    list.find((e) => e.type === 'candidate-pair' && transport && e.id === transport.selectedCandidatePairId) ??
    list.find((e) => e.type === 'candidate-pair' && e.state === 'succeeded' && (e.nominated === true || e.selected === true));
  const local = pair ? list.find((e) => e.type === 'local-candidate' && e.id === pair.localCandidateId) : undefined;
  const type = local?.candidateType;
  const candidate = type === 'host' || type === 'srflx' || type === 'prflx' || type === 'relay' ? type : null;
  const raw = String((candidate === 'relay' ? local?.relayProtocol : local?.protocol) ?? '').toLowerCase();
  const protocol = raw === 'udp' || raw === 'tcp' || raw === 'tls' ? raw : null;
  const rtt = num(remote?.roundTripTime) ?? num(pair?.currentRoundTripTime);
  return {
    candidate,
    protocol,
    packetsSent: num(outbound?.packetsSent),
    packetsLost: num(remote?.packetsLost),
    rttMs: rtt === null ? null : Math.round(rtt * 1000),
  };
}
