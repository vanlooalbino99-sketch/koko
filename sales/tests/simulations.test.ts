import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { eq } from 'drizzle-orm';
import { simulationAnalyses, simulations, voiceAgents } from '../lib/db/schema.ts';
import type { Db } from '../lib/db/client.ts';
import { getPlayableVersion, listScenarios } from '../lib/scenarios/service.ts';
import { ScenarioMetaSchema } from '../lib/scenarios/content.ts';
import { agentPayload, firstMessage, prospectPrompt } from '../lib/voice/agent-config.ts';
import { guessGender } from '../lib/voice/gender.ts';
import { withProspectVoice } from '../lib/voice/assign.ts';
import { byFrenchAccent, completeVoices, pickProspectVoice, prospectVoiceId, usableVoices } from '../lib/voice/voices.ts';
import { frenchVariant } from '../lib/voice/catalog.ts';
import { LIBRARY_VOICES, libraryClosed } from '../lib/voice/library.ts';
import { isRefusedVoice } from '../lib/voice/refused.ts';
import type { Voice } from '../lib/voice/catalog.ts';
import { analysisPrompt } from '../lib/analysis/prompt.ts';
import {
  ensureVoiceAgent,
  finishSimulation,
  getSimulation,
  HISTORY_PAGE_SIZE,
  listSimulationsPage,
  markSimulationConnected,
  DRILL_MAX_SECONDS,
  MAX_MARKERS,
  prepareDrill,
  saveMarkers,
  startSimulation,
  syncSimulation,
} from '../lib/simulations/service.ts';
import { creditStatus } from '../lib/billing/credits.ts';
import { VoiceProviderError, type AgentPayload, type ProviderConversation, type VoiceProvider } from '../lib/voice/provider.ts';
import { joinOrg, newUser, testDb } from './helpers.ts';

let db: Db;
let close: () => Promise<void>;
before(async () => ({ db, close } = await testDb()));
after(() => close());

// Faux ElevenLabs : enregistre les appels et renvoie des réponses au format de l'API.
let instances = 0;
class FakeProvider implements VoiceProvider {
  // Identifiants uniques d'un test à l'autre, comme chez ElevenLabs (la base est partagée par le fichier).
  readonly prefix = `t${++instances}`;
  agents: AgentPayload[] = [];
  tokens: { agentId: string; participant: string }[] = [];
  conversations = new Map<string, ProviderConversation>();
  failToken = false;
  async createAgent(config: AgentPayload) {
    this.agents.push(config);
    return { agentId: this.agentId(this.agents.length) };
  }
  async getConversationToken(agentId: string, participant: string) {
    if (this.failToken) throw new Error('ElevenLabs GET /v1/convai/conversation/token → 401');
    this.tokens.push({ agentId, participant });
    return { token: `tok_${this.tokens.length}`, conversationId: this.conv(this.tokens.length) };
  }
  agentId(n: number) {
    return `agent_${this.prefix}_${n}`;
  }
  conv(n: number) {
    return `conv_${this.prefix}_${n}`;
  }
  async getConversation(id: string) {
    return this.conversations.get(id) ?? { status: 'in-progress', agent_id: null, transcript: null, metadata: null };
  }
}

let provider: FakeProvider;
beforeEach(() => {
  provider = new FakeProvider();
});

async function firstCatalogScenario(auth: Parameters<typeof listScenarios>[1], language: 'fr' | 'en' = 'fr') {
  const [scenario] = await listScenarios(db, auth, { scope: 'catalog', language });
  return scenario;
}

test('prospect vocal : consigne complète côté serveur, un agent par version, réutilisé', async () => {
  const { auth } = await newUser(db, 'Vera');
  const scenario = await firstCatalogScenario(auth);
  const a = await startSimulation(db, provider, auth, scenario.id);
  assert.equal(a.ok, true);
  const b = await startSimulation(db, provider, auth, scenario.id);
  assert.equal(b.ok, true);
  assert.equal(provider.agents.length, 1, 'le même agent sert aux deux appels');
  const [payload] = provider.agents;
  assert.equal(payload.conversation_config.agent.language, 'fr');
  assert.equal(payload.platform_settings.auth.enable_auth, true, 'seuls nos jetons ouvrent une conversation');
  assert.ok(payload.conversation_config.conversation.max_duration_seconds <= 15 * 60);
  // Les faits cachés sont dans la consigne du prospect (serveur), jamais dans la réponse au navigateur.
  assert.match(payload.conversation_config.agent.prompt.prompt, /Hidden facts/);
  assert.equal(JSON.stringify(a).includes('Hidden'), false);
  // Le nom de participant envoyé à ElevenLabs est l'identifiant de simulation, pas le nom ni l'e-mail.
  assert.ok(a.ok && provider.tokens[0].participant === a.simulationId);
  assert.equal(JSON.stringify(provider.tokens).includes(auth.user.email), false);
});

test('prospect vocal : la voix choisie dans le scénario passe avant la voix par défaut de la langue', async () => {
  const { auth } = await newUser(db, 'Yann');
  const scenario = await firstCatalogScenario(auth);
  const playable = (await getPlayableVersion(db, auth, scenario.id))!;
  const meta = ScenarioMetaSchema.parse(playable.scenario);
  const version = { id: playable.versionId, number: playable.versionNumber };
  assert.equal(agentPayload(meta, playable.content, version).conversation_config.tts.voice_id, undefined);
  assert.equal(agentPayload(meta, playable.content, version, { fr: 'voixLangueFr1' }).conversation_config.tts.voice_id, 'voixLangueFr1');
  const chosen = agentPayload(meta, { ...playable.content, voiceId: 'voixScenario1' }, version, { fr: 'voixLangueFr1' });
  assert.equal(chosen.conversation_config.tts.voice_id, 'voixScenario1');
});

test('prospect vocal : voix expressive et humeur changeante ; voix rapide sans balises si ElevenLabs refuse', async () => {
  const { auth } = await newUser(db, 'Zoé');
  const scenario = await firstCatalogScenario(auth);
  const playable = (await getPlayableVersion(db, auth, scenario.id))!;
  const meta = ScenarioMetaSchema.parse(playable.scenario);
  const version = { id: playable.versionId, number: playable.versionNumber };
  const expressive = agentPayload(meta, playable.content, version);
  assert.equal(expressive.conversation_config.tts.model_id, 'eleven_v4_turbo');
  const prompt = expressive.conversation_config.agent.prompt.prompt;
  assert.match(prompt, /calm, guarded, impatient, irritated, angry/);
  assert.match(prompt, /\[shouts\]/);
  assert.ok(prompt.indexOf('# Rules') < prompt.indexOf('<scenario>'), 'les règles du jeu restent avant le scénario');
  // Sans voix expressive, aucune balise dans la consigne : la voix les lirait à voix haute.
  const plain = agentPayload(meta, playable.content, version, {}, { expressive: false });
  assert.equal(plain.conversation_config.tts.model_id, 'eleven_flash_v2_5');
  assert.doesNotMatch(plain.conversation_config.agent.prompt.prompt, /\[[a-z]+\]/);

  // Le prospect pense comme une personne : une vie à lui, de la réflexion avant de répondre, la mémoire de l'appel.
  assert.match(prompt, /# You are a real person with a life/);
  assert.match(prompt, /# Think before you answer/);
  assert.match(prompt, /You remember the whole call/);
  assert.match(prompt, /\[thoughtful\]/);
  assert.match(plain.conversation_config.agent.prompt.prompt, /# Think before you answer/, 'la voix rapide réfléchit aussi');

  // Les bruits d'une vraie personne : rires, souffles, gorge, voix basse, à leur moment et sans tic.
  assert.match(prompt, /# The sounds of a real person/);
  for (const tag of ['laughs', 'starts laughing', 'exhales', 'inhales deeply', 'clears throat', 'gasps', 'whispers', 'snorts']) {
    assert.ok(prompt.includes(`[${tag}]`), `balise [${tag}] proposée`);
  }
  assert.match(prompt, /never write a laugh as letters/);
  assert.match(prompt, /pfff/);
  // Sans voix expressive, les bruits passent par des mots que la voix dit bien.
  assert.match(plain.conversation_config.agent.prompt.prompt, /pfff/);
  // Moins de « Euh… » d'attente : pas avant 2 s de calcul, un seul par réplique, des mots variés.
  const soft = expressive.conversation_config.turn.soft_timeout_config!;
  assert.ok(soft.timeout_seconds >= 2);
  assert.equal(soft.max_soft_timeouts_per_generation, 1);
  assert.ok((soft.additional_soft_timeout_messages ?? []).length >= 5);
  // Un « Euh… » quand le modèle tarde (jamais avant que le vendeur parle), les « d'accord » du vendeur ne coupent pas
  // la parole, et pas de personnalité d'assistant ajoutée par ElevenLabs.
  const turn = expressive.conversation_config.turn;
  assert.equal(turn.soft_timeout_config?.message, 'Euh…');
  assert.equal(turn.soft_timeout_config?.disable_until_first_user_message, true);
  assert.ok(turn.interruption_ignore_terms?.includes("d'accord"));
  assert.equal(expressive.conversation_config.agent.prompt.ignore_default_personality, true);
  const bare = agentPayload(meta, playable.content, version, {}, { extras: false });
  assert.deepEqual(bare.conversation_config.turn, { turn_eagerness: expressive.conversation_config.turn.turn_eagerness });
  assert.equal(bare.conversation_config.agent.prompt.ignore_default_personality, undefined);

  // ElevenLabs refuse la voix expressive : le prospect est créé une seule fois, avec la voix rapide.
  class Refusing extends FakeProvider {
    status = 400;
    async createAgent(config: AgentPayload) {
      if (config.conversation_config.tts.model_id === 'eleven_v4_turbo') throw new VoiceProviderError(`ElevenLabs POST /v1/convai/agents/create → ${this.status}`, this.status);
      return super.createAgent(config);
    }
  }
  const refusing = new Refusing();
  const voices = { fr: 'voixRepli1' };
  const first = await ensureVoiceAgent(db, refusing, playable, voices);
  assert.equal(await ensureVoiceAgent(db, refusing, playable, voices), first, 'pas de nouvel essai à chaque appel');
  assert.equal(refusing.agents.length, 1);
  assert.equal(refusing.agents[0].conversation_config.tts.model_id, 'eleven_flash_v2_5');
  // Une clé refusée ou une panne n'est pas masquée par le repli.
  const down = new Refusing();
  down.status = 401;
  await assert.rejects(ensureVoiceAgent(db, down, playable, { fr: 'voixRepli2' }), /401/);
  assert.equal(down.agents.length, 0);

  // ElevenLabs refuse les réglages fins : la voix expressive est gardée, sans eux.
  class NoExtras extends FakeProvider {
    tries = 0;
    async createAgent(config: AgentPayload) {
      this.tries++;
      if (config.conversation_config.turn.soft_timeout_config) {
        throw new VoiceProviderError('ElevenLabs POST /v1/convai/agents/create → 422 {"detail":"extra fields not permitted"}', 422);
      }
      return super.createAgent(config);
    }
  }
  const noExtras = new NoExtras();
  await ensureVoiceAgent(db, noExtras, playable, { fr: 'voixSansReglages1' });
  assert.equal(noExtras.tries, 3, 'expressive avec réglages, rapide avec réglages, puis expressive sans réglages');
  assert.equal(noExtras.agents.length, 1);
  assert.equal(noExtras.agents[0].conversation_config.tts.model_id, 'eleven_v4_turbo');
  assert.equal(noExtras.agents[0].conversation_config.turn.interruption_ignore_terms, undefined);
  // Une clé refusée (ElevenLabs répond 400) n'est pas un refus de configuration : aucun nouvel essai.
  class BadKey extends FakeProvider {
    tries = 0;
    async createAgent(): Promise<{ agentId: string }> {
      this.tries++;
      throw new VoiceProviderError('ElevenLabs POST /v1/convai/agents/create → 400 {"detail":{"type":"authentication_error","code":"invalid_api_key"}}', 400);
    }
  }
  const badKey = new BadKey();
  await assert.rejects(ensureVoiceAgent(db, badKey, playable, { fr: 'voixCleRefusee1' }), /invalid_api_key/);
  assert.equal(badKey.tries, 1);

  // L'analyse voit le ton du prospect sur sa réplique.
  const analysis = analysisPrompt({
    meta,
    content: playable.content,
    weights: playable.content.skillWeights,
    transcript: [
      { role: 'seller', text: 'Je vous rappelle pour la troisième fois.', at: 0 },
      { role: 'prospect', text: 'MAIS ÇA SUFFIT !', at: 3, tones: ['shouts', 'angry'] },
    ],
    feedbackLocale: 'fr',
  });
  assert.match(analysis, /\[1\] PROSPECT \(tone: shouts, angry\): MAIS ÇA SUFFIT !/);
});

test('prospect vocal : le premier appel précédent passe en récupération quand on en démarre un autre', async () => {
  const { auth } = await newUser(db, 'Hugo');
  const scenario = await firstCatalogScenario(auth);
  const first = await startSimulation(db, provider, auth, scenario.id);
  assert.ok(first.ok);
  await markSimulationConnected(db, auth, first.simulationId, provider.conv(1));
  await startSimulation(db, provider, auth, scenario.id);
  const [row] = await db.select().from(simulations).where(eq(simulations.id, first.simulationId));
  assert.equal(row.status, 'processing');
});

test('session : fin d\'appel, transcription normalisée, durée et coût enregistrés', async () => {
  const { auth } = await newUser(db, 'Nina');
  const scenario = await firstCatalogScenario(auth);
  const started = await startSimulation(db, provider, auth, scenario.id);
  assert.ok(started.ok);
  assert.equal(await markSimulationConnected(db, auth, started.simulationId, 'ignored'), true);
  const [connected] = await db.select().from(simulations).where(eq(simulations.id, started.simulationId));
  assert.equal(connected.status, 'in_progress');
  assert.equal(connected.providerConversationId, provider.conv(1), 'l\'identifiant du serveur prime sur celui du navigateur');
  // L'agent de la version peut venir d'un test précédent : c'est celui enregistré sur la simulation qui compte.
  const agentId = connected.providerAgentId;

  provider.conversations.set(provider.conv(1), {
    status: 'processing',
    agent_id: agentId,
    transcript: null,
    metadata: null,
  });
  const processing = await finishSimulation(db, provider, auth, started.simulationId, 'user');
  assert.equal(processing?.status, 'processing');

  provider.conversations.set(provider.conv(1), {
    status: 'done',
    agent_id: agentId,
    transcript: [
      { role: 'agent', message: 'Allô, oui ?', time_in_call_secs: 0 },
      { role: 'user', message: 'Bonjour, ici Albino de Blackstart.', time_in_call_secs: 2.4 },
      { role: 'agent', message: '[sighs] Je suis en plein chantier, [snappy] faites vite', time_in_call_secs: 6, interrupted: true },
      { role: 'user', message: '  ', time_in_call_secs: 9 },
      { role: 'user', message: 'Deux minutes et je vous laisse.', time_in_call_secs: 9.6 },
    ],
    metadata: { call_duration_secs: 74, cost: 512 },
  });
  const sim = (await getSimulation(db, auth, started.simulationId))!;
  const done = await syncSimulation(db, provider, sim, new Date(Date.now() + 5000));
  assert.equal(done.status, 'completed');
  assert.equal(done.durationSeconds, 74);
  assert.equal(done.providerCost, 512);
  assert.equal(done.endReason, 'user');
  assert.deepEqual(done.transcript, [
    { role: 'prospect', text: 'Allô, oui ?', at: 0 },
    { role: 'seller', text: 'Bonjour, ici Albino de Blackstart.', at: 2 },
    // Les balises de la voix expressive sortent du texte ; le ton du prospect est gardé pour le rapport et l'analyse.
    { role: 'prospect', text: 'Je suis en plein chantier, faites vite', at: 6, interrupted: true, tones: ['sighs', 'rushed'] },
    { role: 'seller', text: 'Deux minutes et je vous laisse.', at: 10 },
  ]);
  // Une simulation terminée n'est plus modifiée par une nouvelle synchronisation.
  provider.conversations.set(provider.conv(1), { status: 'failed', agent_id: agentId, transcript: null, metadata: null });
  assert.equal((await syncSimulation(db, provider, done, new Date(Date.now() + 10_000))).status, 'completed');
  // 74 secondes : 2 crédits débités une seule fois, malgré les synchronisations répétées.
  const credits = await creditStatus(db, auth.organization);
  assert.equal(credits.used, 2);
});

test('session : une conversation d\'un autre agent n\'est jamais rattachée', async () => {
  const { auth } = await newUser(db, 'Omar');
  const scenario = await firstCatalogScenario(auth);
  const started = await startSimulation(db, provider, auth, scenario.id);
  assert.ok(started.ok);
  provider.conversations.set(provider.conv(1), {
    status: 'done',
    agent_id: 'agent_autre',
    transcript: [{ role: 'user', message: 'Conversation de quelqu\'un d\'autre', time_in_call_secs: 1 }],
    metadata: { call_duration_secs: 30 },
  });
  const sim = await finishSimulation(db, provider, auth, started.simulationId, 'user');
  // Jamais connectée : annulée sans aller chercher de transcription.
  assert.equal(sim?.status, 'cancelled');

  const again = await startSimulation(db, provider, auth, scenario.id);
  assert.ok(again.ok);
  await markSimulationConnected(db, auth, again.simulationId, 'conv_x');
  provider.conversations.set(provider.conv(2), { ...provider.conversations.get(provider.conv(1))! });
  const mismatch = await finishSimulation(db, provider, auth, again.simulationId, 'user');
  assert.equal(mismatch?.status, 'failed');
  assert.equal(mismatch?.transcript, null);
});

test('isolation : un autre compte ne voit ni ne termine la simulation', async () => {
  const a = await newUser(db, 'Iris');
  const b = await newUser(db, 'Jules');
  const scenario = await firstCatalogScenario(a.auth);
  const started = await startSimulation(db, provider, a.auth, scenario.id);
  assert.ok(started.ok);
  assert.equal(await getSimulation(db, b.auth, started.simulationId), null);
  assert.equal(await markSimulationConnected(db, b.auth, started.simulationId, provider.conv(1)), false);
  assert.equal(await finishSimulation(db, provider, b.auth, started.simulationId, 'user'), null);
  assert.equal(await saveMarkers(db, b.auth, started.simulationId, [3]), false);
  const [row] = await db.select().from(simulations).where(eq(simulations.id, started.simulationId));
  assert.equal(row.status, 'connecting');
  assert.deepEqual(row.markers, []);
});

test('moments marqués : triés, sans doublon, bornés à la durée d\'un appel', async () => {
  const { auth } = await newUser(db, 'Kim');
  const scenario = await firstCatalogScenario(auth);
  const started = await startSimulation(db, provider, auth, scenario.id);
  assert.ok(started.ok);
  assert.equal(await saveMarkers(db, auth, started.simulationId, [42, 7, 42, -1, 1.5, 9999, 12]), true);
  let [row] = await db.select().from(simulations).where(eq(simulations.id, started.simulationId));
  assert.deepEqual(row.markers, [7, 12, 42]);
  await saveMarkers(db, auth, started.simulationId, Array.from({ length: 80 }, (_, i) => i));
  [row] = await db.select().from(simulations).where(eq(simulations.id, started.simulationId));
  assert.equal(row.markers.length, MAX_MARKERS);
});

test('coûts : plus de crédits ce mois-ci, pas d\'appel ; jeton refusé, simulation en échec', async () => {
  const { auth } = await newUser(db, 'Lina');
  const scenario = await firstCatalogScenario(auth);
  const started = await startSimulation(db, provider, auth, scenario.id);
  assert.ok(started.ok);
  // Appel de 15 minutes : tout le forfait gratuit.
  const [sim] = await db.select().from(simulations).where(eq(simulations.id, started.simulationId));
  provider.conversations.set(provider.conv(1), {
    status: 'done',
    agent_id: sim.providerAgentId,
    transcript: [{ role: 'user', message: 'Bonjour', time_in_call_secs: 1 }],
    metadata: { call_duration_secs: 15 * 60, cost: 1200 },
  });
  // Deux synchronisations simultanées (deux onglets) : un seul débit.
  const [a, b] = await Promise.all([syncSimulation(db, provider, sim), syncSimulation(db, provider, sim)]);
  assert.ok([a.status, b.status].includes('completed'));
  const credits = await creditStatus(db, auth.organization);
  assert.equal(credits.used, 15);
  assert.equal(credits.remaining, 0);
  assert.deepEqual(await startSimulation(db, provider, auth, scenario.id), { ok: false, error: 'quota_exceeded' });

  const other = await newUser(db, 'Malo');
  provider.failToken = true;
  const failed = await startSimulation(db, provider, other.auth, scenario.id);
  assert.deepEqual(failed, { ok: false, error: 'provider_error' });
  const rows = await db.select().from(simulations).where(eq(simulations.userId, other.auth.user.id));
  assert.equal(rows[0].status, 'failed');
});

test('scénario privé d\'une autre organisation ou archivé : impossible à jouer', async () => {
  const { auth } = await newUser(db, 'Paul');
  assert.deepEqual(await startSimulation(db, provider, auth, '00000000-0000-0000-0000-000000000000'), { ok: false, error: 'not_found' });
  assert.equal(provider.agents.length, 0);
});

test('consigne : règles du jeu avant le scénario, contenu balisé, langue imposée', async () => {
  const { auth } = await newUser(db, 'Rita');
  const scenario = await firstCatalogScenario(auth, 'en');
  await startSimulation(db, provider, auth, scenario.id);
  const prompt = provider.agents[0].conversation_config.agent.prompt.prompt;
  assert.ok(prompt.indexOf('# Rules') < prompt.indexOf('<scenario>'));
  assert.match(prompt, /Speak only English/);
  assert.match(prompt, /Never say or hint that you are an AI/);
  const [stored] = await db.select().from(voiceAgents).where(eq(voiceAgents.agentId, provider.agentId(1)));
  assert.ok(stored, 'l\'agent est enregistré pour sa version');
});

test('coûts : un appel à la fois dans l\'offre gratuite, garde-fou mensuel de la plateforme', async () => {
  const owner = await newUser(db, 'Sacha');
  const colleague = await joinOrg(db, owner.auth.organization.id, 'member', 'Tess');
  const scenario = await firstCatalogScenario(owner.auth);
  const first = await startSimulation(db, provider, owner.auth, scenario.id);
  assert.ok(first.ok);
  assert.deepEqual(await startSimulation(db, provider, colleague, scenario.id), { ok: false, error: 'concurrent_limit' });

  const solo = await newUser(db, 'Ugo');
  process.env.PLATFORM_MONTHLY_MINUTES = '0';
  try {
    assert.deepEqual(await startSimulation(db, provider, solo.auth, scenario.id), { ok: false, error: 'platform_saturated' });
  } finally {
    delete process.env.PLATFORM_MONTHLY_MINUTES;
  }
  assert.ok((await startSimulation(db, provider, solo.auth, scenario.id)).ok);
});

// Appel terminé avec une reformulation conseillée au tour 3 (la réplique du prospect juste avant est au tour 2).
async function finishedCallWithImprovement(auth: Parameters<typeof listScenarios>[1], scenarioId: string) {
  const started = await startSimulation(db, provider, auth, scenarioId);
  assert.ok(started.ok);
  await db
    .update(simulations)
    .set({
      status: 'completed',
      endReason: 'user',
      endedAt: new Date(),
      transcript: [
        { role: 'prospect', text: 'Allô, oui ?', at: 0 },
        { role: 'seller', text: 'Bonjour, je vous appelle pour notre logiciel.', at: 2 },
        { role: 'prospect', text: "C'est trop cher pour nous, franchement.", at: 6 },
        { role: 'seller', text: 'Je peux vous faire une remise de 20 %.', at: 9 },
      ],
    })
    .where(eq(simulations.id, started.simulationId));
  await db.insert(simulationAnalyses).values({
    simulationId: started.simulationId,
    status: 'completed',
    result: { improvements: [{ turn: 3, said: 'Je peux vous faire une remise de 20 %.', better: 'Trop cher par rapport à quoi ?', why: 'Comprendre avant de céder.' }] },
  });
  return started.simulationId;
}

test('exercice ciblé : le prospect décroche sur la réplique ratée, 3 minutes au plus, texte relu par le serveur', async () => {
  const { auth } = await newUser(db, 'Awa');
  const scenario = await firstCatalogScenario(auth);
  const from = await finishedCallWithImprovement(auth, scenario.id);

  const drill = await startSimulation(db, provider, auth, scenario.id, {}, { kind: 'moment', from, moment: 0 });
  assert.ok(drill.ok);
  assert.equal(drill.firstMessage, "C'est trop cher pour nous, franchement.");
  assert.ok(drill.maxSeconds <= DRILL_MAX_SECONDS);
  const [row] = await db.select().from(simulations).where(eq(simulations.id, drill.simulationId));
  assert.equal(row.drill?.kind, 'moment');
  assert.equal(row.drill?.fromSimulationId, from);
  assert.equal(row.drill?.better, 'Trop cher par rapport à quoi ?');

  // Moment inexistant, autre scénario ou appel d'un autre utilisateur : refusé.
  assert.deepEqual(await startSimulation(db, provider, auth, scenario.id, {}, { kind: 'moment', from, moment: 5 }), { ok: false, error: 'not_found' });
  const [other] = (await listScenarios(db, auth, { scope: 'catalog', language: 'fr' })).filter((s) => s.id !== scenario.id);
  assert.equal(await prepareDrill(db, auth, other.id, { kind: 'moment', from, moment: 0 }), null);
  const { auth: stranger } = await newUser(db, 'Kofi');
  assert.equal(await prepareDrill(db, stranger, scenario.id, { kind: 'moment', from, moment: 0 }), null);

  // L'analyse de l'exercice sait qu'il commence au milieu d'un appel.
  const playable = (await getPlayableVersion(db, auth, scenario.id))!;
  // La première phrase peut être remplacée à l'ouverture, la consigne non.
  const payload = agentPayload(ScenarioMetaSchema.parse(playable.scenario), playable.content, { id: playable.versionId, number: playable.versionNumber });
  assert.deepEqual(payload.platform_settings.overrides, { conversation_config_override: { agent: { first_message: true } } });
  const prompt = analysisPrompt({
    meta: ScenarioMetaSchema.parse(playable.scenario),
    content: playable.content,
    weights: playable.content.skillWeights,
    transcript: [],
    feedbackLocale: 'fr',
    drill: row.drill,
  });
  assert.match(prompt, /<targeted_drill>/);
  assert.match(prompt, /Trop cher par rapport à quoi/);
});

test('reprise : proposée seulement après une coupure récente de son propre appel', async () => {
  const { auth } = await newUser(db, 'Fatou');
  const scenario = await firstCatalogScenario(auth);
  const from = await finishedCallWithImprovement(auth, scenario.id);
  // Appel terminé normalement : pas de reprise.
  assert.equal(await prepareDrill(db, auth, scenario.id, { kind: 'resume', from }), null);
  await db.update(simulations).set({ endReason: 'error' }).where(eq(simulations.id, from));
  const resume = await startSimulation(db, provider, auth, scenario.id, {}, { kind: 'resume', from });
  assert.ok(resume.ok);
  assert.match(resume.firstMessage ?? '', /coupé/);
  // Trois heures plus tard, c'est trop tard.
  const later = new Date(Date.now() + 3 * 60 * 60 * 1000);
  assert.equal(await prepareDrill(db, auth, scenario.id, { kind: 'resume', from }, later), null);
});

test('prospect vocal : une prospecte a automatiquement une voix de femme', async () => {
  const { auth } = await newUser(db, 'Inès');
  const scenario = await firstCatalogScenario(auth);
  const playable = (await getPlayableVersion(db, auth, scenario.id))!;
  const meta = ScenarioMetaSchema.parse(playable.scenario);
  const version = { id: playable.versionId, number: playable.versionNumber };
  const account = [
    { id: 'voixHomme01', name: 'Adam', previewUrl: null, hint: '', gender: 'male', accent: 'american' },
    { id: 'voixFemme01', name: 'Bella', previewUrl: null, hint: '', gender: 'female', accent: 'american' },
    { id: 'voixFemmeFr', name: 'Claire', previewUrl: null, hint: '', gender: 'female', accent: 'french' },
  ];
  const voices = completeVoices({ fr: 'voixHomme01' }, account);
  const as = (name: string) => agentPayload(meta, { ...playable.content, prospect: { ...playable.content.prospect, name } }, version, voices).conversation_config.tts.voice_id;
  assert.equal(guessGender('Aminata Koné'), 'female');
  assert.equal(guessGender('Léa Mbemba-Martin'), 'female');
  assert.equal(guessGender('Marc Lefèvre'), 'male');
  assert.equal(as('Nathalie Roux'), 'voixFemmeFr');
  assert.equal(as('Marc Lefèvre'), 'voixHomme01');
  // Sans voix par défaut : seule la prospecte reçoit une voix, l'homme garde celle d'ElevenLabs.
  const bare = completeVoices({}, account);
  assert.equal(bare.fr_female, 'voixFemmeFr');
  assert.equal(bare.fr_male, undefined);
  // Une voix choisie dans le scénario passe toujours en premier.
  assert.equal(agentPayload(meta, { ...playable.content, voiceId: 'voixScenario1', prospect: { ...playable.content.prospect, name: 'Sophie Martin' } }, version, voices).conversation_config.tts.voice_id, 'voixScenario1');
});

test('prospect vocal : chaque prospect a sa propre voix, stable et cohérente', async () => {
  const { auth } = await newUser(db, 'Voix');
  const scenario = await firstCatalogScenario(auth);
  const playable = (await getPlayableVersion(db, auth, scenario.id))!;
  const meta = ScenarioMetaSchema.parse(playable.scenario);
  const version = { id: playable.versionId, number: playable.versionNumber };
  const v = (id: string, gender: string, accent: string, age: string, category = 'premade') => ({ id, name: id, previewUrl: null, hint: '', gender, accent, age, category });
  const pool = [
    v('homme_fr_jeune1', 'male', 'french', 'young'),
    v('homme_fr_mur01', 'male', 'french', 'middle_aged'),
    v('homme_fr_mur02', 'male', 'parisian', 'old'),
    v('homme_us_mur01', 'male', 'american', 'middle_aged'),
    v('femme_fr_jeune1', 'female', 'french', 'young'),
    v('femme_fr_jeune2', 'female', 'french', 'young'),
    v('femme_fr_mur01', 'female', 'french', 'middle_aged'),
    v('femme_fr_mur02', 'female', 'french', 'middle_aged'),
    v('voixDuVendeur1', 'male', 'french', 'middle_aged', 'cloned'),
  ];
  const voices = { fr: 'voixHomme01', pool };
  const as = (name: string, role = 'Responsable achats', company = 'Acme') =>
    agentPayload(meta, { ...playable.content, prospect: { ...playable.content.prospect, name, role, company } }, version, voices).conversation_config.tts.voice_id!;
  // Stable : le même prospect garde sa voix d'un appel à l'autre.
  assert.equal(as('Nathalie Roux'), as('Nathalie Roux'));
  // Genre respecté, accent de la langue préféré, voix du vendeur jamais prise.
  const names = ['Nathalie Roux', 'Sophie Martin', 'Claire Dubois', 'Julie Petit', 'Camille Leroy', 'Marie Garnier'];
  for (const n of names) assert.match(as(n), /^femme_fr_/);
  for (const n of ['Marc Lefèvre', 'Paul Morel', 'Hugo Blanc', 'Thomas Girard', 'Julien Faure']) assert.match(as(n), /^homme_fr_/);
  // Sans base, le choix reste stable mais le hasard peut donner la même voix à deux prospects ; avec la base,
  // chaque nouveau prospect prend la voix la moins utilisée : quatre prospectes, quatre voix différentes.
  const assigned: string[] = [];
  for (const n of names.slice(0, 4)) {
    const content = { prospect: { name: n, role: 'Responsable achats', company: 'Acme' } };
    assigned.push(prospectVoiceId(await withProspectVoice(db, voices, 'fr', content), 'fr', content)!);
  }
  assert.equal(new Set(assigned).size, 4, `quatre voix différentes : ${assigned.join(', ')}`);
  assert.ok(assigned.every((id) => id.startsWith('femme_fr_')));
  // Le même prospect retrouve sa voix enregistrée.
  const again = { prospect: { name: names[0]!, role: 'Responsable achats', company: 'Acme' } };
  assert.equal(prospectVoiceId(await withProspectVoice(db, voices, 'fr', again), 'fr', again), assigned[0]);
  // La voix part du compte : le prospect en reçoit une autre.
  const shrunk = { ...voices, pool: pool.filter((x) => x.id !== assigned[0]) };
  const moved = prospectVoiceId(await withProspectVoice(db, shrunk, 'fr', again), 'fr', again)!;
  assert.notEqual(moved, assigned[0]);
  assert.match(moved, /^femme_fr_/);
  // Âge selon le poste : une directrice a une voix mûre, une stagiaire une voix jeune.
  for (const n of names) {
    assert.match(as(n, 'Directrice générale'), /^femme_fr_mur/);
    assert.match(as(n, 'Stagiaire marketing'), /^femme_fr_jeune/);
  }
  // Une voix choisie dans le scénario passe toujours en premier ; sans voix du compte, la voix par défaut.
  assert.equal(agentPayload(meta, { ...playable.content, voiceId: 'voixScenario1' }, version, voices).conversation_config.tts.voice_id, 'voixScenario1');
  assert.equal(pickProspectVoice([], 'fr', { name: 'Marc Lefèvre' }, 'male'), undefined);
});

// Réponses d'ElevenLabs vues en production le 7 décembre 2026 : voix de la bibliothèque absente du compte, voix du
// compte dont l'auteur a activé la modération en direct.
const NOT_FOUND = (id: string) =>
  new VoiceProviderError(`ElevenLabs POST /v1/convai/agents/create → 400 {"detail":{"type":"not_found","code":"voice_not_found","message":"A voice for the voice_id ${id} was not found.","status":"voice_not_found"}}`, 400);
const MODERATED = (id: string) =>
  new VoiceProviderError(
    `ElevenLabs POST /v1/convai/agents/create → 400 {"detail":{"type":"invalid_request","code":"bad_request","message":"Voice '${id}' has live moderation enabled and cannot be used for agents. Please choose a voice without live moderation.","status":"voice_live_moderated_not_allowed"}}`,
    400,
  );

// Refuse les voix données, comme ElevenLabs ; retient chaque voix essayée (« defaut » : sans voix, celle d'ElevenLabs).
class RefusesVoices extends FakeProvider {
  tries: string[] = [];
  refuse = new Map<string, (id: string) => VoiceProviderError>();
  async createAgent(config: AgentPayload) {
    const id = config.conversation_config.tts.voice_id ?? 'defaut';
    this.tries.push(id);
    const why = this.refuse.get(id);
    if (why) throw why(id);
    return super.createAgent(config);
  }
}

test('prospect vocal : une voix refusée par ElevenLabs laisse la place à la suivante, l’appel ne bloque jamais', async () => {
  const { auth } = await newUser(db, 'Refus');
  const scenario = await firstCatalogScenario(auth);
  const playable = (await getPlayableVersion(db, auth, scenario.id))!;
  const as = (name: string) => ({ ...playable, content: { ...playable.content, voiceId: undefined, prospect: { ...playable.content.prospect, name } } });
  const voice = (id: string): Voice => ({ id, name: id, previewUrl: null, hint: '', gender: 'female', accent: 'standard', age: 'middle_aged', category: 'professional', variant: 'france', place: null });
  const voiceOf = async (pool: Voice[], content: ReturnType<typeof as>['content']) =>
    prospectVoiceId(await withProspectVoice(db, usableVoices({ pool }), 'fr', content), 'fr', content);

  // Voix du compte attribuée au prospect, puis refusée (modération en direct) : un seul essai avec elle, pas les
  // quatre configurations ; le prospect prend une autre voix du compte, enregistrée à la place.
  const lina = voice('linaModeree01');
  const clemence = voice('clemenceOk001');
  const linaProspect = as('Nathalie Modérée');
  assert.equal(await voiceOf([lina], linaProspect.content), lina.id);
  const moderated = new RefusesVoices();
  moderated.refuse.set(lina.id, MODERATED);
  await ensureVoiceAgent(db, moderated, linaProspect, { pool: [lina, clemence] });
  assert.deepEqual(moderated.tries, [lina.id, clemence.id]);
  assert.equal(moderated.agents.length, 1);
  assert.ok(isRefusedVoice(lina.id));
  assert.equal(await voiceOf([lina, clemence], linaProspect.content), clemence.id, 'nouvelle voix enregistrée');
  // Une voix interdite aux agents d'après la liste du compte n'est jamais proposée.
  assert.equal(await voiceOf([{ ...voice('moderee00002'), moderated: true }], as('Sophie Autre').content), undefined);

  // Voix de la bibliothèque absente du compte : refusée, et toute la bibliothèque est coupée d'un coup.
  const library = LIBRARY_VOICES.filter((v) => v.gender === 'female' && v.variant === 'france' && !v.place);
  const libraryProspect = as('Nathalie Bibliothèque');
  const first = (await voiceOf(library.slice(0, 1), libraryProspect.content))!;
  const notFound = new RefusesVoices();
  for (const v of library) notFound.refuse.set(v.id, NOT_FOUND);
  const account = voice('voixDuCompte1');
  await ensureVoiceAgent(db, notFound, libraryProspect, { pool: [...library, account] });
  assert.deepEqual(notFound.tries, [first, account.id], 'aucune autre voix de la bibliothèque essayée');
  assert.ok(libraryClosed());

  // Plus aucune voix acceptée : la voix par défaut d'ElevenLabs plutôt qu'un appel impossible.
  const all = ['refusee00001', 'refusee00002', 'refusee00003', 'refusee00004'].map(voice);
  const none = new RefusesVoices();
  for (const v of all) none.refuse.set(v.id, MODERATED);
  await ensureVoiceAgent(db, none, as('Claire Sans-Voix'), { pool: all, fr: all[0]!.id });
  assert.equal(none.tries.length, 4);
  assert.equal(none.tries.at(-1), 'defaut');
  assert.equal(none.agents[0]!.conversation_config.tts.voice_id, undefined);

  // Une panne ou une clé refusée n'est pas un refus de voix : erreur rendue, aucune voix écartée.
  const down = new (class extends FakeProvider {
    async createAgent(): Promise<{ agentId: string }> {
      throw new VoiceProviderError('ElevenLabs POST /v1/convai/agents/create → 401', 401);
    }
  })();
  await assert.rejects(ensureVoiceAgent(db, down, as('Nathalie Panne'), { pool: [voice('voixPanne0001')] }), /401/);
  assert.equal(isRefusedVoice('voixPanne0001'), false);
});

test('prospect vocal : accent de France pour un prospect français, jamais québécois s\'il y a une autre voix', () => {
  const v = (id: string, gender: string, accent: string | null, variant: 'france' | 'canada' | null) => ({ id, name: id, previewUrl: null, hint: '', gender, accent, variant });
  const pool = [
    v('femme_quebec1', 'female', 'canadian french', 'canada'),
    v('femme_quebec2', 'female', 'french', 'canada'),
    v('femme_paris01', 'female', 'parisian', 'france'),
    v('femme_us_0001', 'female', 'american', null),
  ];
  for (const name of ['Nathalie Roux', 'Sophie Martin', 'Claire Dubois', 'Julie Petit']) {
    assert.equal(pickProspectVoice(pool, 'fr', { name }, 'female'), 'femme_paris01');
  }
  // Sans voix de France : une voix française d'ailleurs, puis tout sauf le Québec.
  const noFrance = pool.filter((x) => x.variant !== 'france');
  assert.equal(pickProspectVoice(noFrance, 'fr', { name: 'Sophie Martin' }, 'female'), 'femme_us_0001');
  assert.equal(byFrenchAccent([pool[0]!, pool[1]!]).length, 2, 'rien d\'autre : on garde ce qu\'il y a');
  // Accent lu dans les étiquettes, la langue vérifiée et la description d'ElevenLabs.
  assert.equal(frenchVariant({ accent: 'canadian' }), 'canada');
  assert.equal(frenchVariant({ accent: 'french', verified: [{ language: 'fr', accent: 'quebecois', locale: 'fr-CA' }] }), 'canada');
  assert.equal(frenchVariant({ description: 'Voix posée, accent parisien', name: 'Paris' }), 'france');
  assert.equal(frenchVariant({ accent: 'french' }), 'france');
  assert.equal(frenchVariant({ accent: 'standard', language: 'fr' }), 'france');
  assert.equal(frenchVariant({ accent: 'american' }), null);
  // Voix toute faite d'ElevenLabs (Roger, Sarah…) : anglaise, elle parle aussi français, mais avec son accent.
  const multilingual = ['en', 'fr', 'de', 'es', 'it'].map((language) => ({ language, accent: 'standard', locale: language === 'fr' ? 'fr-FR' : null }));
  assert.equal(frenchVariant({ accent: 'american', name: 'Roger - Laid-Back, Casual, Resonant', verified: multilingual }), null);
  // Voix de la bibliothèque vérifiée en français seulement : native.
  assert.equal(frenchVariant({ accent: 'standard', verified: [{ language: 'fr', accent: 'standard', locale: 'fr-FR' }] }), 'france');
});

test('prospect vocal : langage du poli à l\'insultant, comportements humains, analyse prévenue', async () => {
  const { auth } = await newUser(db, 'Langage');
  const scenario = await firstCatalogScenario(auth);
  const playable = (await getPlayableVersion(db, auth, scenario.id))!;
  const meta = { ...ScenarioMetaSchema.parse(playable.scenario), language: 'fr' as const, family: 'cold_call' as const };
  const version = { id: playable.versionId, number: playable.versionNumber };
  // Le premier scénario du catalogue peut déjà avoir un langage et des comportements : on part d'un prospect neutre.
  const withProspect = (extra: Record<string, unknown>) => ({
    ...playable.content,
    prospect: { ...playable.content.prospect, manners: undefined, traits: undefined, ...extra },
  });

  // Sans réglage : la règle d'avant (agacé mais correct), aucune section de comportements.
  const plain = prospectPrompt(meta, withProspect({ manners: undefined, traits: undefined }));
  assert.match(plain, /never insult the seller personally/);
  assert.doesNotMatch(plain, /# Your own habits/);
  assert.match(plain, /never: insults or jokes about origin/);

  const polite = prospectPrompt(meta, withProspect({ manners: 'polite' }));
  assert.match(polite, /you never swear/);
  assert.match(polite, /"vous"/);

  const swears = prospectPrompt(meta, withProspect({ manners: 'foul_mouthed' }));
  assert.match(swears, /putain/);
  assert.match(swears, /you do not insult the seller personally/);

  const abusive = prospectPrompt(meta, withProspect({ manners: 'abusive' }));
  assert.match(abusive, /you insult the seller directly/);
  assert.match(abusive, /connard/);
  assert.match(abusive, /If the seller is rude or insulting back, you hang up at once/);
  // Les limites valent pour tous les profils, même le plus grossier.
  assert.match(abusive, /never: insults or jokes about origin, skin colour, nationality, religion, gender, sexual orientation, disability/);
  assert.doesNotMatch(abusive, /never insult the seller personally/);

  const habits = prospectPrompt(meta, withProspect({ traits: ['chatty', 'fake_yes', 'suspicious'] }));
  assert.match(habits, /# Your own habits on this call/);
  assert.match(habits, /drift off topic/);
  assert.match(habits, /This empty agreement is not a real next step/);
  assert.match(habits, /how they got your number/);
  assert.doesNotMatch(habits, /bad reception/);

  // Ça s'entend dès le « Allô ».
  assert.match(firstMessage(meta, withProspect({ traits: ['bad_line'] }) as never), /en voiture/);
  assert.match(firstMessage(meta, withProspect({ traits: ['distracted'] }) as never), /Deux secondes/);
  assert.equal(firstMessage(meta, withProspect({ manners: 'abusive' }) as never), "Ouais, c'est pour quoi ?");
  assert.equal(firstMessage(meta, withProspect({}) as never), 'Allô, oui ?');

  // Un prospect qui coupe la parole répond plus vite aux pauses du vendeur.
  const eager = agentPayload(meta, withProspect({ traits: ['interrupts'], personality: 'analytical' }) as never, version);
  assert.equal(eager.conversation_config.turn.turn_eagerness, 'eager');

  // Le coach sait que les insultes et les détours faisaient partie de l'exercice.
  const analysis = analysisPrompt({
    meta,
    content: withProspect({ manners: 'abusive', traits: ['chatty'] }) as never,
    weights: { opening: 3 },
    transcript: [{ role: 'prospect', text: 'Allô ?', startSeconds: 0 }] as never,
    feedbackLocale: 'fr',
  });
  assert.match(analysis, /manners rude, swears and insults the seller on purpose/);
  assert.match(analysis, /Prospect habits played on purpose: talkative, drifts off topic/);
});

test('historique : chaque appel est gardé et consultable page par page, sans limite à 50', async () => {
  const { auth } = await newUser(db, 'Hugo');
  const scenario = await firstCatalogScenario(auth);
  const first = await startSimulation(db, provider, auth, scenario.id);
  assert.ok(first.ok);
  const [stored] = await db.select().from(simulations).where(eq(simulations.id, first.simulationId));
  const base = Date.parse('2026-01-01T00:00:00Z');
  await db.insert(simulations).values(
    Array.from({ length: 59 }, (_, i) => ({
      organizationId: stored.organizationId,
      userId: stored.userId,
      scenarioVersionId: stored.scenarioVersionId,
      status: i % 3 === 0 ? 'failed' : 'completed',
      createdAt: new Date(base + i * 60_000),
    })),
  );
  const p1 = await listSimulationsPage(db, auth, 1);
  assert.equal(p1.total, 60);
  assert.equal(p1.pages, Math.ceil(60 / HISTORY_PAGE_SIZE));
  assert.equal(p1.rows[0].id, first.simulationId, 'le plus récent en tête');
  const seen = new Set<string>();
  for (let n = 1; n <= p1.pages; n++) for (const row of (await listSimulationsPage(db, auth, n)).rows) seen.add(row.id);
  assert.equal(seen.size, 60, 'aucun appel en double ni oublié entre les pages');
  assert.equal((await listSimulationsPage(db, auth, 999)).page, p1.pages, 'page trop loin : dernière page');
  assert.equal((await listSimulationsPage(db, auth, Number.NaN)).page, 1);
  const other = await newUser(db, 'Ines');
  assert.equal((await listSimulationsPage(db, other.auth, 1)).total, 0, 'un autre compte ne voit rien');
});
