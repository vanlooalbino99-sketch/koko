import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEAD_PEAK,
  browserOf,
  createCallHealth,
  micKindOf,
  micVerdict,
  peakOf,
  platformOf,
  summarizeStats,
  toDb,
  type HealthSample,
} from '../lib/voice/call-health.ts';
import { healthProblem, healthReportSchema } from '../lib/voice/health-report.ts';

// Un micro qui marche capte toujours un léger bruit de fond (ici −80 dB) ; un micro coupé, des zéros.
const NOISE = 1e-4;
const VOICE = 0.3;

function run(health: ReturnType<typeof createCallHealth>, from: number, to: number, sample: Omit<HealthSample, 't'>) {
  for (let t = from; t <= to + 1e-9; t += 0.25) health.sample({ t: Math.round(t * 100) / 100, ...sample });
}

test('crête et décibels : zéro pour un micro coupé, bruit de fond pour un vrai micro', () => {
  assert.equal(peakOf(new Float32Array(2048)), 0);
  assert.equal(peakOf([0.001, -0.25, 0.1]), 0.25);
  assert.equal(toDb(0), -140);
  assert.equal(toDb(1), 0);
  assert.equal(toDb(NOISE), -80);
  assert.ok(NOISE > DEAD_PEAK, 'le bruit de fond d’un vrai micro dépasse le seuil du son nul');
});

test('test du micro avant l’appel : muet, suspendu, débranché, ou impossible à mesurer (on ne bloque pas)', () => {
  assert.equal(micVerdict({ peak: NOISE, measured: true, trackMuted: false, trackEnded: false }), 'ok');
  assert.equal(micVerdict({ peak: 0, measured: true, trackMuted: false, trackEnded: false }), 'silent');
  assert.equal(micVerdict({ peak: 0, measured: true, trackMuted: true, trackEnded: false }), 'muted');
  assert.equal(micVerdict({ peak: 0, measured: true, trackMuted: false, trackEnded: true }), 'ended');
  // Contexte audio bloqué par le navigateur : aucune mesure, l'appel n'est pas bloqué sur une supposition.
  assert.equal(micVerdict({ peak: 0, measured: false, trackMuted: false, trackEnded: false }), 'unknown');
  // Le son passe, même si le système signale la piste comme suspendue un instant.
  assert.equal(micVerdict({ peak: VOICE, measured: true, trackMuted: true, trackEnded: false }), 'ok');
});

test('pendant l’appel : micro muet signalé après 5 s de son parfaitement nul, puis effacé quand le son revient', () => {
  const h = createCallHealth();
  run(h, 0, 4.5, { peak: 0, muted: false });
  assert.equal(h.alert, null, 'pas d’alerte avant 5 s');
  run(h, 4.75, 5.25, { peak: 0, muted: false });
  assert.equal(h.alert, 'dead_mic');
  // Le vendeur réactive son micro : le son revient, l'alerte disparaît une demi-seconde plus tard.
  run(h, 5.5, 5.75, { peak: VOICE, muted: false });
  assert.equal(h.alert, 'dead_mic', 'un seul extrait ne suffit pas');
  run(h, 6, 6.25, { peak: NOISE, muted: false });
  assert.equal(h.alert, null);
  const sum = h.summary();
  assert.deepEqual(sum.alerts, ['dead_mic']);
  assert.ok(sum.deadSeconds >= 5 && sum.deadSeconds <= 5.75, `secondes muettes : ${sum.deadSeconds}`);
  assert.equal(sum.maxPeakDb, toDb(VOICE));
});

test('un vrai micro dans une pièce silencieuse ne déclenche jamais l’alerte', () => {
  const h = createCallHealth();
  run(h, 0, 60, { peak: NOISE, muted: false, quality: 'excellent' });
  assert.equal(h.alert, null);
  assert.deepEqual(h.summary().alerts, []);
  assert.equal(h.summary().deadSeconds, 0);
});

test('micro coupé avec le bouton de l’appel : silence voulu, aucune alerte', () => {
  const h = createCallHealth();
  run(h, 0, 20, { peak: 0, muted: true });
  assert.equal(h.alert, null);
  assert.equal(h.summary().deadSeconds, 0);
  // Une alerte en cours disparaît quand le vendeur coupe lui-même son micro.
  run(h, 20.25, 26, { peak: 0, muted: false });
  assert.equal(h.alert, 'dead_mic');
  h.sample({ t: 26.25, peak: 0, muted: true });
  assert.equal(h.alert, null);
});

test('piste du micro arrêtée ou suspendue par le système : alerte au bout d’une seconde', () => {
  const h = createCallHealth();
  run(h, 0, 2, { peak: NOISE, muted: false, trackLive: true });
  run(h, 2.25, 2.75, { peak: null, muted: false, trackLive: false });
  assert.equal(h.alert, null);
  run(h, 3, 3.5, { peak: null, muted: false, trackLive: false });
  assert.equal(h.alert, 'dead_mic');
});

test('sans mesure possible (contexte audio en pause), rien n’est conclu', () => {
  const h = createCallHealth();
  run(h, 0, 30, { peak: null, muted: false });
  assert.equal(h.alert, null);
  assert.equal(h.summary().deadSeconds, 0);
});

test('une réplique du vendeur transcrite prouve que sa voix arrive : l’alerte tombe', () => {
  const h = createCallHealth();
  run(h, 0, 6, { peak: 0, muted: false });
  assert.equal(h.alert, 'dead_mic');
  h.line('seller', 6.1);
  assert.equal(h.alert, null);
  // Le compte repart de zéro : il faut de nouveau 5 s de silence parfait.
  run(h, 6.25, 10, { peak: 0, muted: false });
  assert.equal(h.alert, null);
  run(h, 10.25, 11.5, { peak: 0, muted: false });
  assert.equal(h.alert, 'dead_mic');
  h.line('prospect', 12);
  const sum = h.summary();
  assert.equal(sum.sellerLines, 1);
  assert.equal(sum.prospectLines, 1);
  assert.equal(sum.firstSellerAt, 6.1);
});

test('pendant que le prospect parle, un silence parfait ne compte pas (annulation d’écho) ; il compte dès qu’il se tait', () => {
  const h = createCallHealth();
  run(h, 0, 12, { peak: 0, muted: false, prospectSpeaking: true });
  assert.equal(h.alert, null);
  assert.equal(h.summary().deadSeconds, 0);
  // Le prospect se tait et attend une réponse : micro muet signalé au bout de 5 s.
  run(h, 12.25, 17, { peak: 0, muted: false, prospectSpeaking: false });
  assert.equal(h.alert, null);
  run(h, 17.25, 17.25, { peak: 0, muted: false, prospectSpeaking: false });
  assert.equal(h.alert, 'dead_mic');
  // L'alerte reste pendant que le prospect relance : seul le son du vendeur la fait tomber.
  run(h, 17.5, 20, { peak: 0, muted: false, prospectSpeaking: true });
  assert.equal(h.alert, 'dead_mic');
  // Piste du micro arrêtée par le système : signalée même pendant que le prospect parle.
  const lost = createCallHealth();
  run(lost, 0, 1, { peak: null, muted: false, trackLive: false, prospectSpeaking: true });
  assert.equal(lost.alert, 'dead_mic');
});

test('connexion faible pendant 4 s : alerte, levée après 2 s de bonne connexion ; le micro muet reste prioritaire', () => {
  const h = createCallHealth();
  run(h, 0, 3.5, { peak: NOISE, muted: false, quality: 'poor' });
  assert.equal(h.alert, null);
  run(h, 3.75, 4.25, { peak: NOISE, muted: false, quality: 'poor' });
  assert.equal(h.alert, 'poor_network');
  run(h, 4.5, 6, { peak: NOISE, muted: false, quality: 'good' });
  assert.equal(h.alert, 'poor_network');
  run(h, 6.25, 7, { peak: NOISE, muted: false, quality: 'good' });
  assert.equal(h.alert, null);
  const sum = h.summary();
  assert.equal(sum.worstQuality, 'poor');
  assert.deepEqual(sum.alerts, ['poor_network']);

  const both = createCallHealth();
  run(both, 0, 8, { peak: 0, muted: false, quality: 'lost' });
  assert.equal(both.alert, 'dead_mic');
  assert.equal(both.summary().worstQuality, 'lost');
});

test('bilan sans données personnelles : système, navigateur et nature du micro seulement', () => {
  const chromeWin = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const edge = `${chromeWin} Edg/131.0.0.0`;
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
  const android = 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36';
  const ipad = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
  assert.equal(platformOf(chromeWin), 'windows');
  assert.equal(browserOf(chromeWin), 'chrome');
  assert.equal(browserOf(edge), 'edge');
  assert.equal(platformOf(iphone), 'ios');
  assert.equal(browserOf(iphone), 'safari');
  assert.equal(platformOf(android), 'android');
  assert.equal(browserOf(android), 'samsung');
  assert.equal(platformOf(ipad), 'mac');
  assert.equal(platformOf(ipad, true), 'ios', 'un iPad se présente comme un Mac, avec un écran tactile');

  assert.equal(micKindOf('', false), 'default');
  assert.equal(micKindOf('', true), 'unknown');
  assert.equal(micKindOf('AirPods Pro de Albino', true), 'bluetooth');
  assert.equal(micKindOf('Casque (Jabra Evolve2 65)', true), 'headset');
  assert.equal(micKindOf('Micro MacBook Pro (Intégré)', false), 'builtin');
  assert.equal(micKindOf('Microphone (Realtek(R) Audio)', false), 'builtin');
  assert.equal(micKindOf('Microphone (NVIDIA Broadcast)', true), 'virtual');
  assert.equal(micKindOf('Headset (Hands-Free AG Audio)', false), 'bluetooth');
});

test('statistiques WebRTC : le son part-il, se perd-il, par quel chemin ?', () => {
  const stats = summarizeStats([
    { type: 'outbound-rtp', kind: 'audio', packetsSent: 1500 },
    { type: 'remote-inbound-rtp', kind: 'audio', packetsLost: 30, roundTripTime: 0.084 },
    { type: 'transport', selectedCandidatePairId: 'P1' },
    { type: 'candidate-pair', id: 'P0', state: 'failed', localCandidateId: 'L0' },
    { type: 'candidate-pair', id: 'P1', state: 'succeeded', localCandidateId: 'L1', currentRoundTripTime: 0.09 },
    { type: 'local-candidate', id: 'L0', candidateType: 'host', protocol: 'udp' },
    { type: 'local-candidate', id: 'L1', candidateType: 'relay', protocol: 'udp', relayProtocol: 'tls' },
  ]);
  assert.deepEqual(stats, { candidate: 'relay', protocol: 'tls', packetsSent: 1500, packetsLost: 30, rttMs: 84 });
  // Navigateur sans « transport » (Firefox) : la paire nommée réussie ; rien de connu, rien d'inventé.
  const ff = summarizeStats([
    { type: 'candidate-pair', id: 'A', state: 'succeeded', nominated: true, localCandidateId: 'X', currentRoundTripTime: 0.05 },
    { type: 'local-candidate', id: 'X', candidateType: 'host', protocol: 'udp' },
  ]);
  assert.deepEqual(ff, { candidate: 'host', protocol: 'udp', packetsSent: null, packetsLost: null, rttMs: 50 });
  assert.deepEqual(summarizeStats([]), { candidate: null, protocol: null, packetsSent: null, packetsLost: null, rttMs: null });
});

test('bilan reçu par le serveur : validé strictement, problème résumé en clair', () => {
  const silentCall = {
    stage: 'call',
    simulationId: '5f0c7d2e-8a1b-4c3d-9e8f-0a1b2c3d4e5f',
    platform: 'windows',
    browser: 'chrome',
    mic: 'bluetooth',
    check: { verdict: 'ok', ms: 140, peakDb: -78 },
    call: {
      seconds: 48,
      deadSeconds: 46.5,
      maxPeakDb: -140,
      worstQuality: 'good',
      alerts: ['dead_mic'],
      sellerLines: 0,
      prospectLines: 5,
      firstSellerAt: null,
      switches: 0,
    },
    net: { candidate: 'host', protocol: 'udp', packetsSent: 2400, packetsLost: 0, rttMs: 40 },
  };
  const parsed = healthReportSchema.parse(silentCall);
  assert.equal(healthProblem(parsed), "micro muet pendant l'appel (46.5 s), le prospect n'a jamais entendu le vendeur");

  const check = healthReportSchema.parse({ stage: 'check', platform: 'mac', browser: 'safari', mic: 'default', check: { verdict: 'silent', ms: 3010, peakDb: -140 } });
  assert.equal(healthProblem(check), "micro muet avant l'appel (silent)");

  const good = healthReportSchema.parse({ ...silentCall, call: { ...silentCall.call, deadSeconds: 0, maxPeakDb: -6, alerts: [], sellerLines: 7, firstSellerAt: 3.2 } });
  assert.equal(healthProblem(good), null);

  const lossy = healthReportSchema.parse({ ...silentCall, call: { ...silentCall.call, deadSeconds: 0, maxPeakDb: -6, alerts: [], sellerLines: 3, firstSellerAt: 3 }, net: { ...silentCall.net, packetsLost: 300 } });
  assert.equal(healthProblem(lossy), 'son perdu sur le réseau');

  // Champ inconnu (nom du micro, texte…) ou valeur hors bornes : refusé.
  assert.equal(healthReportSchema.safeParse({ ...silentCall, label: 'AirPods de Albino' }).success, false);
  assert.equal(healthReportSchema.safeParse({ ...silentCall, mic: 'AirPods' }).success, false);
  assert.equal(healthReportSchema.safeParse({ ...silentCall, simulationId: 'pas-un-uuid' }).success, false);
  assert.equal(healthReportSchema.safeParse({ ...silentCall, call: { ...silentCall.call, seconds: 1e9 } }).success, false);
});
