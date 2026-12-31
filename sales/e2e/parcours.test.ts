// Parcours complet dans un vrai navigateur, contre « next start » et une base PGlite jetable :
// inscription, onboarding, dashboard, catalogue, création et modification d'un scénario, langue,
// déconnexion et reconnexion, puis isolation entre deux comptes ; appel vocal ; rapport d'analyse de Claude ;
// espace équipe (invitation, inscription par le lien, mission, rôle, changement d'espace).
// Prérequis : npm run build. BS_SHOTS=dossier pour enregistrer des captures d'écran.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { levelOf } from '../lib/analysis/levels.ts';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright';
import type { ClaudeAnalysis } from '../lib/analysis/schema.ts';
import { getAuthContext, signUp as createAccount } from '../lib/auth/service.ts';
import { connectPglite } from '../lib/db/client.ts';
import { COMPANY, OPTIONAL_FIELDS, type CompanyField } from '../lib/legal/company.ts';
import { eq } from 'drizzle-orm';
import { billingAccounts, organizations, simulationAnalyses, simulations, users, type TranscriptTurn } from '../lib/db/schema.ts';
import type { Skill } from '../lib/domain.ts';
import { OnboardingSchema, saveProfile } from '../lib/profile/service.ts';
import { getPlayableVersion, listScenarios } from '../lib/scenarios/service.ts';

const PORT = 3000 + Math.floor(Math.random() * 1000) + 400;
const BASE = `http://127.0.0.1:${PORT}`;
const ANALYTICS_KEY = 'cle-crm-de-test-' + 'x'.repeat(24);
const SHOTS = process.env.BS_SHOTS;
const dataDir = mkdtempSync(join(tmpdir(), 'bs-sales-e2e-'));
let server: ChildProcess;

// Faux ElevenLabs : l'application lui parle comme à la vraie API (création d'agent, jeton, conversation).
// La connexion audio du navigateur, elle, part vers ElevenLabs avec un faux jeton et échoue : on teste ce cas.
const MOCK_PORT = PORT + 1;
const mockCalls: { method: string; url: string; key?: string; body: string }[] = [];
// Scénarios écrits par le faux Claude : chacun porte un numéro, comme deux scénarios réels n'ont jamais le même titre.
let scenarioWrites = 0;
let mock: Server;
let browser: Browser;
// Dernière page ouverte : capturée à la fin pour comprendre un échec.
let lastPage: Page | undefined;

// Faux Claude, sur le même serveur : renvoie l'analyse préparée par seedCompletedCall, après un délai
// pour que la page montre d'abord l'analyse en cours.
let claudeAnswer = '';
const report = { email: `romain.${Date.now()}@example.com`, simulationId: '', scenarioId: '', expectedScore: 0 };

const TRANSCRIPT: TranscriptTurn[] = [
  { role: 'prospect', text: 'Allô, oui ?', at: 0 },
  { role: 'seller', text: 'Bonjour Monsieur Lefèvre, je vous appelle au sujet des appels manqués, vous avez deux minutes ?', at: 2 },
  { role: 'prospect', text: 'Deux minutes, pas plus, je suis sur un chantier.', at: 9, interrupted: true, tones: ['rushed'] },
  { role: 'seller', text: "Combien d'appels pensez-vous rater par semaine quand vous êtes en intervention ?", at: 13 },
  { role: 'prospect', text: 'Une dizaine, peut-être plus.', at: 18 },
  { role: 'seller', text: 'Je vous propose une démo de vingt minutes jeudi à 18 heures, ça vous va ?', at: 22 },
];

// Un appel terminé, écrit directement en base avant le démarrage du serveur : le navigateur ne peut pas
// établir de vraie liaison audio ici, mais tout ce qui suit l'appel (analyse, rapport) est réel.
async function seedCompletedCall() {
  const { db, close } = await connectPglite(dataDir);
  try {
    const res = await createAccount(db, { name: 'Romain Rapport', email: report.email, password: 'motdepasse-solide', locale: 'fr' });
    if (!res.ok) throw new Error(res.error);
    const auth = (await getAuthContext(db, res.token))!;
    await saveProfile(db, auth, OnboardingSchema.parse({ persona: 'freelance', experience: 'intermediate', goals: ['closing'] }));
    const catalog = await listScenarios(db, auth, { scope: 'catalog', language: 'fr', family: 'cold_call' });
    const scenario = catalog.find((x) => /plombier/i.test(x.title))!;
    const playable = (await getPlayableVersion(db, auth, scenario.id))!;
    const weights = playable.content.skillWeights as Partial<Record<Skill, number>>;
    const skills = (Object.keys(weights) as Skill[]).filter((k) => (weights[k] ?? 0) > 0);
    const answer: ClaudeAnalysis = {
      summary: 'Accroche directe et question chiffrée, mais la démo est proposée avant d’avoir creusé le besoin.',
      outcome: 'postponed',
      skills: skills.map((skill, i) => ({
        skill,
        score: 35 + i * 9,
        justification: `Justification de la note ${skill}.`,
        evidence:
          i === 0
            ? [
                { turn: 3, quote: "Combien d'appels pensez-vous rater par semaine" },
                { turn: 3, quote: 'Citation inventée qui ne figure nulle part' },
              ]
            : [],
      })),
      successCriteria: [{ criterion: 'Obtenir un créneau de démo', met: false, evidence: 'Proposé, pas accepté.' }],
      hiddenFacts: [{ fact: 'Une dizaine d’appels manqués par semaine', uncovered: true, howToUncover: 'Déjà découvert.' }],
      objections: [{ objection: 'Pas le temps', handling: 'partly', comment: 'Reconnue mais pas traitée.' }],
      strengths: ['Question chiffrée sur les appels manqués'],
      improvements: [
        { turn: 5, said: 'Je vous propose une démo de vingt minutes jeudi', better: 'Qu’est-ce qui vous arrangerait cette semaine ?', why: 'Laisser le prospect choisir.' },
        { turn: 1, said: 'Phrase jamais prononcée par le vendeur', better: '…', why: '…' },
      ],
      focusSkills: ['needs_discovery'],
      prospectMemory: "Un vendeur de Blackstart m'a appelé pour un standard qui répond à ma place. Je lui ai dit que je rate une dizaine d'appels par semaine. Il voulait une démo jeudi, j'ai dit que je n'avais pas le temps.",
    };
    claudeAnswer = JSON.stringify(answer);
    const total = skills.reduce((n, k) => n + weights[k]!, 0);
    report.expectedScore = Math.round(skills.reduce((n, k, i) => n + (35 + i * 9) * weights[k]!, 0) / total);
    // Séances précédentes du même scénario, déjà analysées : elles alimentent la courbe des scores,
    // le centile et la moyenne du scénario (calculés par le serveur comme en production).
    for (const [i, base] of [38, 44, 41, 52, 47].entries()) {
      const overall = base === report.expectedScore ? base + 1 : base;
      const day = new Date(Date.now() - (20 - i * 4) * 86_400_000);
      const [old] = await db
        .insert(simulations)
        .values({
          organizationId: auth.organization.id,
          userId: auth.user.id,
          scenarioVersionId: playable.versionId,
          status: 'completed',
          endReason: 'user',
          transcript: TRANSCRIPT,
          durationSeconds: 30,
          overallScore: overall,
          createdAt: day,
          startedAt: day,
          endedAt: day,
        })
        .returning();
      await db.insert(simulationAnalyses).values({
        simulationId: old.id,
        status: 'completed',
        attempts: 1,
        createdAt: day,
        result: {
          ...answer,
          overallScore: overall,
          skills: answer.skills.map((sk, j) => ({ ...sk, score: Math.min(100, overall - 10 + j * 6), evidence: [] })),
          recommendedScenarioIds: [],
          locale: 'fr',
        },
      });
    }
    const [sim] = await db
      .insert(simulations)
      .values({
        organizationId: auth.organization.id,
        userId: auth.user.id,
        scenarioVersionId: playable.versionId,
        status: 'completed',
        endReason: 'user',
        transcript: TRANSCRIPT,
        durationSeconds: 30,
        startedAt: new Date(Date.now() - 60_000),
        endedAt: new Date(Date.now() - 30_000),
      })
      .returning();
    report.simulationId = sim.id;
    report.scenarioId = scenario.id;
  } finally {
    await close();
  }
}

// Une équipe abonnée à l'offre Team (espace équipe, 10 utilisateurs payés), comme après le webhook Stripe.
const team = { email: `tania.${Date.now()}@example.com`, invited: `noah.${Date.now()}@example.com` };
async function seedTeam() {
  const { db, close } = await connectPglite(dataDir);
  try {
    const res = await createAccount(db, { name: 'Tania Manager', email: team.email, password: 'motdepasse-solide', locale: 'fr' });
    if (!res.ok) throw new Error(res.error);
    const auth = (await getAuthContext(db, res.token))!;
    await saveProfile(db, auth, OnboardingSchema.parse({ persona: 'team', experience: 'expert', goals: ['closing'] }));
    await db.update(organizations).set({ plan: 'premium', kind: 'team', name: 'Équipe Tania' }).where(eq(organizations.id, auth.organization.id));
    await db.insert(billingAccounts).values({
      organizationId: auth.organization.id,
      stripeCustomerId: 'cus_e2e',
      stripeSubscriptionId: 'sub_e2e',
      plan: 'premium',
      status: 'active',
      currency: 'usd',
      seats: 10,
    });
  } finally {
    await close();
  }
}

// Le compte de l'éditeur, seul à voir le cockpit de la plateforme.
const admin = { email: `editeur.${Date.now()}@example.com` };
async function seedAdmin() {
  const { db, close } = await connectPglite(dataDir);
  try {
    const res = await createAccount(db, { name: 'Éditeur Blackstart', email: admin.email, password: 'motdepasse-solide', locale: 'fr' });
    if (!res.ok) throw new Error(res.error);
    const auth = (await getAuthContext(db, res.token))!;
    await saveProfile(db, auth, OnboardingSchema.parse({ persona: 'agency', experience: 'expert', goals: ['closing'] }));
    await db.update(users).set({ isPlatformAdmin: true }).where(eq(users.id, auth.user.id));
  } finally {
    await close();
  }
}

async function waitForHealth() {
  for (let i = 0; i < 120; i++) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {
      // le serveur démarre
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('le serveur ne répond pas');
}

// Court son WAV (220 Hz) que le faux ElevenLabs renvoie pour chaque réplique de la démo.
function toneWav(seconds: number) {
  const rate = 22050;
  const n = Math.round(rate * seconds);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(8000 * Math.sin((2 * Math.PI * 220 * i) / rate)), 44 + i * 2);
  return buf;
}

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  await page.evaluate(() => window.scrollTo(0, 0));
  // Attend la fin des entrées en fondu (2,5 s au plus) : pas de cartes encore transparentes sur la capture.
  await page.evaluate(() =>
    Promise.race([
      Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect?.getTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => undefined)),
      ),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]),
  );
  await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true });
}

before(async () => {
  mock = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      mockCalls.push({ method: req.method ?? '', url: req.url ?? '', key: req.headers['xi-api-key'] as string, body });
      res.setHeader('content-type', 'application/json');
      if (req.url === '/v1/voices') {
        return res.end(
          JSON.stringify({
            voices: [
              { voice_id: 'voixThomas01', name: 'Thomas', preview_url: null, labels: { gender: 'male', accent: 'french' } },
              { voice_id: 'voixCharlotte1', name: 'Charlotte', preview_url: null, labels: { gender: 'female', accent: 'french' } },
            ],
          }),
        );
      }
      if (req.url?.startsWith('/v1/convai/agents/create')) return res.end(JSON.stringify({ agent_id: `agent_e2e_${mockCalls.length}` }));
      if (req.url?.startsWith('/v1/convai/conversation/token')) {
        return res.end(JSON.stringify({ token: 'jeton-de-test', conversation_id: `conv_e2e_${mockCalls.length}` }));
      }
      if (req.method === 'POST' && req.url?.startsWith('/v1/messages')) {
        mockCalls[mockCalls.length - 1].key = req.headers['x-api-key'] as string;
        // Scénarios personnalisés de l'inscription : Claude écrit un scénario par case, d'après le profil.
        const asked = JSON.parse(mockCalls[mockCalls.length - 1].body || '{}') as { system?: string; messages?: { content: string }[] };
        if (asked.system?.includes('training scenarios')) {
          const inbound = asked.messages?.[0]?.content.includes('Direction: INBOUND') ?? false;
          const level = /Level: (\w+)/.exec(asked.messages?.[0]?.content ?? '')?.[1] ?? 'beginner';
          const written = {
            title: `Écrit par Claude : ${inbound ? 'appel entrant' : 'appel sortant'} ${level} n° ${++scenarioWrites}`,
            summary: 'Un artisan pressé, un standard IA à présenter.',
            industry: 'Artisanat',
            objective: 'Obtenir une démonstration datée.',
            context: 'Vous parlez à un plombier lyonnais débordé.',
            offer: { name: 'Standard téléphonique IA', description: 'Répond aux appels 24 h/24.', price: '149 € par mois' },
            prospect: { name: 'Bernard Petit', role: 'Gérant', company: 'Plomberie Petit', companySize: '6 salariés', publicProfile: 'Plombier à Lyon.' },
            callReason: inbound ? "Bonjour, j'ai vu votre publicité, je rate plein d'appels sur les chantiers." : '',
            need: 'Ne plus rater les urgences.',
            budget: 'Autour de 150 € par mois.',
            objections: ['Trop cher.', 'Mes clients veulent un humain.'],
            constraints: [],
            hiddenFacts: ['Sa femme arrête de tenir le téléphone en janvier.', 'Il rate dix appels par semaine.'],
            successCriteria: ['Deux questions sur les appels manqués.', 'Démonstration datée.'],
            endConditions: ['Raccroche si on lui récite un argumentaire.'],
          };
          const scenarioMessage = {
            id: 'msg_e2e_scenario',
            type: 'message',
            role: 'assistant',
            model: 'claude-opus-5-5',
            content: [{ type: 'text', text: JSON.stringify(written) }],
            stop_reason: 'end_turn',
            stop_sequence: null,
            usage: { input_tokens: 900, output_tokens: 700 },
          };
          setTimeout(() => res.end(JSON.stringify(scenarioMessage)), 300);
          return;
        }
        const message = {
          id: 'msg_e2e',
          type: 'message',
          role: 'assistant',
          model: 'claude-opus-5-5',
          content: [{ type: 'text', text: claudeAnswer }],
          stop_reason: 'end_turn',
          stop_sequence: null,
          usage: { input_tokens: 2400, output_tokens: 1500 },
        };
        setTimeout(() => res.end(JSON.stringify(message)), 1500);
        return;
      }
      // Démo publique : bibliothèque de voix, ajout au compte et synthèse des répliques.
      if (req.url?.startsWith('/v1/shared-voices')) {
        return res.end(
          JSON.stringify({
            voices: [
              { public_owner_id: 'proprio1', voice_id: 'voixCalmeBiblio', name: 'Paul', gender: 'male', age: 'middle_aged', descriptive: 'calm', usage_character_count_1y: 900 },
              { public_owner_id: 'proprio2', voice_id: 'voixGraveBiblio', name: 'Gérard', gender: 'male', age: 'middle_aged', descriptive: 'deep', usage_character_count_1y: 500, free_users_allowed: true },
            ],
            has_more: false,
          }),
        );
      }
      if (req.method === 'POST' && req.url?.startsWith('/v1/voices/add/')) return res.end(JSON.stringify({ voice_id: 'voixGraveAjoutee' }));
      if (req.method === 'POST' && req.url?.startsWith('/v1/text-to-speech/')) {
        res.setHeader('content-type', 'audio/wav');
        return res.end(toneWav(0.25));
      }
      res.statusCode = 404;
      res.end('{}');
    });
  });
  await new Promise<void>((resolve) => mock.listen(MOCK_PORT, '127.0.0.1', resolve));
  await seedCompletedCall();
  await seedTeam();
  await seedAdmin();
  // Groupe de processus à part : on arrête le serveur et ses enfants d'un coup à la fin.
  server = spawn('node_modules/.bin/next', ['start', '-p', String(PORT), '-H', '127.0.0.1'], {
    env: {
      ...process.env,
      PGLITE_DIR: dataDir,
      ALLOW_LOCAL_DB: '1',
      INSECURE_COOKIES: '1',
      DATABASE_URL: '',
      ELEVENLABS_API_KEY: 'cle-de-test',
      ELEVENLABS_API_BASE: `http://127.0.0.1:${MOCK_PORT}`,
      ELEVENLABS_VOICE_FR: 'voixThomas01',
      // Voix du compte simulé seulement : le choix parmi les voix de la bibliothèque est vérifié par tests/voices-library.test.ts.
      ELEVENLABS_LIBRARY_VOICES: 'off',
      ANTHROPIC_API_KEY: 'cle-de-test',
      ANTHROPIC_BASE_URL: `http://127.0.0.1:${MOCK_PORT}`,
      ANALYSIS_MODEL: '',
      BS_PREVIEW: '1',
      // Suivi des visites : clé de lecture du CRM, et Chromium sans écran compté comme un visiteur.
      ANALYTICS_API_KEY: ANALYTICS_KEY,
      ANALYTICS_TRACK_HEADLESS: '1',
      // La création et la génération de scénarios sont réservées à Pro et Team (vérifié par tests/billing.test.ts) :
      // ouvertes ici à l'offre Free pour parcourir l'éditeur et le générateur avec un compte tout neuf.
      FREE_PRIVATE_SCENARIOS: '3',
      FREE_DAILY_GENERATIONS: '5',
      // Le site est en anglais par défaut (marché US) ; le parcours se déroule en français avec un navigateur fr-FR,
      // grâce au choix de langue selon le navigateur (adresse locale, pays inconnu).
      LOCALE_BY_COUNTRY: '1',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
    detached: true,
  });
  server.stderr?.on('data', (d) => process.stderr.write(d));
  await waitForHealth();
  // Micro simulé par Chromium : l'autorisation est accordée sans fenêtre.
  // BS_CHROMIUM : navigateur déjà installé sur la machine, quand ce n'est pas la version attendue par Playwright.
  browser = await chromium.launch({ executablePath: process.env.BS_CHROMIUM || undefined, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
});

after(async () => {
  if (SHOTS && lastPage && !lastPage.isClosed()) {
    await lastPage.screenshot({ path: join(SHOTS, 'derniere-page.png'), fullPage: true }).catch(() => {});
  }
  await browser?.close();
  if (server?.pid) process.kill(-server.pid, 'SIGTERM');
  mock?.close();
  rmSync(dataDir, { recursive: true, force: true });
});

async function signUp(page: Page, name: string, email: string) {
  await page.goto(`${BASE}/signup`);
  await page.getByLabel('Prénom et nom').fill(name);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Mot de passe').fill('motdepasse-solide');
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await page.waitForURL(`${BASE}/onboarding`);
}

async function onboard(page: Page, direction: 'Appels sortants' | 'Appels entrants' | 'Les deux' = 'Appels sortants') {
  await page.getByText('Indépendant ou freelance').click();
  await page.getByText(direction, { exact: true }).click();
  await page.getByLabel('Votre métier, votre entreprise, vos clients, votre situation').fill('Je vends un standard téléphonique IA aux artisans et je reçois aussi les appels entrants des clients.');
  await page.getByText('Confirmé', { exact: true }).click();
  await page.getByText('Traitement des objections', { exact: true }).click();
  await page.getByText('Conclusion', { exact: true }).click();
  await page.getByLabel('Offre ou produit').fill('Assistant téléphonique IA');
  await page.getByRole('button', { name: 'Créer mes scénarios personnalisés' }).click();
  await page.waitForURL(`${BASE}/dashboard`);
  // L'adresse change dès que le squelette de chargement s'affiche (dashboard/loading.tsx) : attendre le tableau de
  // bord lui-même avant de le lire, sinon un compte immédiat peut tomber sur le squelette (0 scénario au lieu de 3).
  await page.locator('#personal-title').waitFor();
}

test('parcours complet d\'un nouvel utilisateur', async () => {
  const context = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1440, height: 900 } });
  context.setDefaultTimeout(15_000);
  const page = await context.newPage();
  lastPage = page;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`${e.message} (${page.url()})`));

  await page.goto(BASE);
  await assert.doesNotReject(page.getByRole('heading', { level: 1 }).waitFor());
  await shot(page, '01-accueil');
  // La bande « Pensé pour celles et ceux qui vendent au téléphone » défile vers la gauche (demande d'albino) ; ses
  // copies ne sont pas lues deux fois par les lecteurs d'écran.
  const audienceTrack = page.locator('.bs-marquee-track');
  const audienceX = () => audienceTrack.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41);
  const audienceStart = await audienceX();
  await page.waitForTimeout(500);
  assert.ok((await audienceX()) < audienceStart, 'la bande du public visé défile vers la gauche');
  assert.equal(await page.getByRole('list').filter({ hasText: 'Closers high-ticket' }).count(), 1);
  // Pub : une vraie animation dessinée (plus de vidéo), qui se joue seule, sans bouton (demande d'albino du 2026-12-23).
  // Les blocs encore sous l'écran attendent, transparents, puis entrent quand on y arrive (« des animations à chaque
  // défilement »).
  const cta = page.getByText('Votre prochain appel commence ici');
  const opacity = () => cta.evaluate((el) => getComputedStyle(el.closest('.bs-defile') ?? el).opacity);
  assert.equal(await opacity(), '0', 'le bandeau final attend d\'être à l\'écran');
  const pub = page.locator('.bs-pub');
  await pub.scrollIntoViewIfNeeded();
  assert.equal(await page.locator('video').count(), 0, 'plus de vidéo sur l\'accueil');
  assert.equal(await pub.getByRole('button').count(), 0, 'la pub n\'a aucun bouton');
  const scene = pub.locator('svg[data-actif]');
  await page.waitForFunction(() => (document.querySelector('.bs-pub svg[data-actif]')?.childElementCount ?? 0) > 0);
  const frame = await scene.innerHTML();
  await page.waitForTimeout(400);
  assert.notEqual(await scene.innerHTML(), frame, 'la scène de la pub bouge toute seule');
  await cta.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  assert.equal(await opacity(), '1', 'le bandeau final entre une fois à l\'écran');
  await page.waitForFunction(() => [...document.querySelectorAll('svg[data-scene]')].some((s) => s.childElementCount > 0));
  // Offres : sans clé Stripe, les visiteurs voient que le paiement en ligne ouvre bientôt (demande d'albino) ;
  // Starter, Pro et Team le rappellent juste au-dessus de leur bouton, qui mène à l'inscription (compte Free).
  const pricing = page.locator('#tarifs');
  await assert.doesNotReject(pricing.getByRole('note').getByText('Paiement en ligne bientôt disponible').waitFor());
  assert.equal(await pricing.getByText('Paiement bientôt disponible', { exact: true }).count(), 3);
  assert.equal(await pricing.getByRole('link', { name: 'Commencer', exact: true }).count(), 4);

  // Les pages protégées renvoient vers la connexion.
  await page.goto(`${BASE}/dashboard`);
  await page.waitForURL(`${BASE}/login`);

  const email = `albino.${Date.now()}@example.com`;
  await signUp(page, 'Albino Test', email);
  // Sans onboarding, le dashboard renvoie vers l'onboarding.
  await page.goto(`${BASE}/dashboard`);
  await page.waitForURL(`${BASE}/onboarding`);
  await shot(page, '02-onboarding');
  await onboard(page, 'Les deux');

  await assert.doesNotReject(page.getByRole('heading', { name: 'Bonjour Albino' }).waitFor());
  // Scénarios écrits d'après le profil (demande d'albino, 8 décembre) : trois appels sortants et trois entrants.
  const personal = page.locator('section[aria-labelledby="personal-title"] a[href^="/scenarios/"]:not([href^="/scenarios/generate"])');
  assert.equal(await personal.count(), 6);
  assert.equal(await personal.filter({ hasText: 'Appel entrant' }).count(), 3);
  assert.equal(await personal.filter({ hasText: 'Appel sortant' }).count(), 3);
  assert.equal(await personal.filter({ hasText: 'Écrit par Claude' }).count(), 6, 'scénarios écrits par Claude, pas le modèle de secours');
  const writing = mockCalls.filter((c) => c.url.startsWith('/v1/messages') && c.body.includes('training scenarios'));
  assert.equal(writing.length, 6);
  assert.ok(writing.every((c) => !c.body.includes(email) && !c.body.includes('Albino')), 'ni nom ni e-mail envoyés à Claude');
  assert.ok(writing.every((c) => c.body.includes('standard téléphonique IA aux artisans')), 'la description de la personne est envoyée');
  await shot(page, '03a-crees-pour-vous');
  // Appel entrant : le conseiller décroche, la raison de l'appel reste une surprise.
  await personal.filter({ hasText: 'Appel entrant' }).first().click();
  await page.waitForURL(/\/scenarios\/[0-9a-f-]{36}$/);
  assert.equal(await page.getByText('Informations cachées').count(), 0, 'pas de spoiler sur un scénario généré');
  await page.goto(`${page.url()}/call`);
  await assert.doesNotReject(page.getByText(/va vous appeler/).waitFor());
  assert.equal(await page.getByRole('button', { name: 'Décrocher' }).count(), 1);
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent?.includes('Décrocher') && !b.disabled));
  await shot(page, '03b-appel-entrant');
  await page.goto(`${BASE}/dashboard`);
  assert.equal(await page.getByText('Pas encore de score').count(), 1, 'aucun score inventé');
  assert.equal(await page.getByText('Aucune simulation pour l\'instant.').count(), 1);
  const recommended = page.locator('section[aria-labelledby="reco"] a[href^="/scenarios/"]');
  assert.equal(await recommended.count(), 3);
  // « Prochain niveau » : deux personnes dessinées se font une passe ; sans XP, le ballon reste au départ et la personne
  // arme son lancer (aucun progrès inventé).
  const pass = page.locator('section[aria-labelledby="passe-title"] svg[role="img"]');
  await pass.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => (document.querySelector('section[aria-labelledby="passe-title"] svg[role="img"]')?.childElementCount ?? 0) > 0);
  assert.match((await pass.getAttribute('aria-label')) ?? '', /\b0\s%/);
  await shot(page, '03-dashboard');

  // Catalogue : 26 scénarios, filtre par langue, recherche.
  await page.getByRole('link', { name: 'Scénarios', exact: true }).first().click();
  await page.waitForURL(`${BASE}/scenarios`);
  // 26 du catalogue et les 6 écrits pour la personne.
  await assert.doesNotReject(page.getByText('32 scénarios').waitFor());
  await page.getByLabel("Langue de l'appel").selectOption('fr');
  await page.getByRole('button', { name: 'Filtrer' }).click();
  await assert.doesNotReject(page.getByText('19 scénarios').waitFor());
  // Une vraie photo par prospect (public/faces), des visages différents d'une carte à l'autre, gardés un an en cache.
  const photos = page.locator('img[src^="/faces/"]');
  await photos.first().waitFor();
  const cards = await photos.evaluateAll((imgs) =>
    imgs.map((img) => ({ src: img.getAttribute('src') ?? '', name: img.nextElementSibling?.querySelector('span')?.textContent ?? '' })),
  );
  assert.equal(cards.length, 19, 'une photo par carte');
  // Une même photo, c'est le même prospect (même nom) ; deux prospects différents n'ont jamais la même photo.
  for (const card of cards) assert.ok(cards.every((c) => c.src !== card.src || c.name === card.name), `photo ${card.src} partagée`);
  assert.ok(new Set(cards.map((c) => c.src)).size >= new Set(cards.map((c) => c.name)).size, 'un visage par prospect');
  // Les 13 prospects du catalogue en français ont une photo HD de leur persona (The Skeptic, The Busy CEO…).
  assert.ok(cards.filter((c) => c.src.startsWith('/faces/hd1/')).length >= 13, `photos HD : ${cards.map((c) => c.src).join(' ')}`);
  const srcs = cards.map((c) => c.src);
  // Photos chargées : pour une photo HD, le navigateur prend dans le srcset le fichier (160 ou 480 px) qui reste net à
  // cette taille ; naturalWidth vaut alors la taille affichée.
  await page.waitForFunction(() => {
    const first = [...document.querySelectorAll<HTMLImageElement>('img[src^="/faces/"]')].slice(0, 4);
    return first.length === 4 && first.every((img) => img.complete && img.naturalWidth > 0 && /\/faces\/(v1|hd1|hd1-160)\/\d+\.webp$/.test(img.currentSrc));
  });
  for (const src of [srcs.find((s) => s.startsWith('/faces/hd1/'))!, srcs.find((s) => s.startsWith('/faces/hd1/'))!.replace('/hd1/', '/hd1-160/')]) {
    const photo = await page.request.get(`${BASE}${src}`);
    assert.equal(photo.status(), 200, src);
    assert.equal(photo.headers()['content-type'], 'image/webp');
    assert.match(photo.headers()['cache-control'] ?? '', /max-age=31536000, immutable/);
  }
  await shot(page, '04-scenarios');

  // Un scénario du catalogue ne montre jamais ses informations cachées.
  await page.getByRole('link', { name: /plombier/ }).click();
  await assert.doesNotReject(page.getByRole('heading', { name: /plombier/ }).waitFor());
  assert.equal(await page.getByText('Informations cachées').count(), 0);
  assert.equal(await page.getByText('dizaine d\'appels').count(), 0);
  await shot(page, '05-scenario-catalogue');

  // Création d'un scénario privé.
  await page.goto(`${BASE}/scenarios/new`);
  assert.equal(await page.getByLabel('Nom de l\'offre').inputValue(), 'Assistant téléphonique IA', 'offre reprise du profil');
  await page.getByRole('button', { name: 'Créer le scénario' }).click();
  await assert.doesNotReject(page.getByText('Vérifiez les champs signalés.').waitFor());
  // Photo choisie dans le catalogue, filtrée par genre, puis par persona : d'abord parmi les autres visages, puis
  // une photo HD de The Skeptic.
  await page.getByRole('button', { name: 'Choisir parmi 604 visages' }).click();
  await page.getByLabel('Genre').selectOption('male');
  await page.getByLabel('Persona').selectOption('mosaic');
  await page.getByRole('button', { name: 'Prendre la photo n° 3', exact: true }).click();
  await assert.doesNotReject(page.getByText('Photo n° 3', { exact: true }).waitFor());
  await page.getByLabel('Persona').selectOption('skeptic');
  await assert.doesNotReject(page.getByText('9 visages', { exact: true }).waitFor());
  await shot(page, '05c-choix-photo-persona');
  await page.getByRole('button', { name: 'Prendre la photo n° 1017', exact: true }).click();
  await assert.doesNotReject(page.getByText('Photo n° 1017', { exact: true }).waitFor());
  await page.getByRole('button', { name: 'Fermer le choix' }).click();
  await page.getByLabel('Titre').fill('Relance d\'un garage automobile');
  await page.getByLabel('Résumé en une phrase').fill('Relancer un garagiste après une démo.');
  await page.getByLabel('Secteur').fill('Automobile');
  await page.getByLabel('Objectif du vendeur').fill('Obtenir une date de décision.');
  await page.getByLabel('Nom', { exact: true }).fill('Karim Benali');
  await page.getByLabel('Fonction').fill('Gérant');
  await page.getByLabel('Entreprise', { exact: true }).fill('Garage Benali');
  await page.getByLabel('Besoin réel').fill('Ne plus rater les appels pendant les réparations.');
  await page.getByLabel('Budget', { exact: true }).fill('100 € par mois');
  await page.getByLabel('Objections (une par ligne)').fill('Trop cher\nPas le temps');
  await page.getByLabel('Informations cachées (une par ligne)').fill('Son associé veut un essai gratuit');
  await page.getByLabel('Critères de réussite (un par ligne)').fill('Date de décision obtenue');
  // Voix du prospect choisie parmi les voix du compte ElevenLabs.
  await page.getByLabel('Voix du prospect').selectOption('voixCharlotte1');
  // Langage et comportements humains : 3 au plus, les autres cases se grisent.
  await page.getByLabel('Langage du prospect').selectOption('abusive');
  for (const trait of ['Bavard, raconte sa vie', 'Bluffe', 'Dit oui pour se débarrasser de vous']) await page.getByLabel(trait).check();
  assert.equal(await page.getByLabel('Blagueur').isDisabled(), true, 'pas de quatrième comportement');
  await page.getByLabel('Dit oui pour se débarrasser de vous').uncheck();
  assert.equal(await page.getByLabel('Blagueur').isDisabled(), false);
  await shot(page, '05b-langage-et-comportements');
  await page.getByRole('button', { name: 'Créer le scénario' }).click();
  await assert.doesNotReject(page.getByText('Scénario créé.').waitFor());
  assert.equal(await page.getByText('Son associé veut un essai gratuit').count(), 1, 'l\'auteur voit ses infos cachées');
  assert.equal(await page.locator('img[src="/faces/hd1/1017.webp"]').count(), 1, 'la photo choisie');
  // Persona de la fiche, d'après la personnalité.
  await assert.doesNotReject(page.getByText('Persona', { exact: true }).waitFor());
  await assert.doesNotReject(page.getByText('Grossier, peut vous insulter').waitFor());
  await assert.doesNotReject(page.getByText('Bavard, raconte sa vie').waitFor());
  assert.equal(await page.getByText(/^poids \d$/).count(), 6, 'pondération par défaut des compétences');
  const privateUrl = page.url().split('?')[0];
  await shot(page, '06-scenario-prive');

  // Modification : nouvelle version.
  await page.getByRole('link', { name: 'Modifier' }).click();
  assert.equal(await page.getByLabel('Voix du prospect').inputValue(), 'voixCharlotte1', 'voix enregistrée dans la version');
  assert.equal(await page.getByLabel('Langage du prospect').inputValue(), 'abusive', 'langage enregistré dans la version');
  assert.equal(await page.getByLabel('Bluffe').isChecked(), true, 'comportements enregistrés dans la version');
  assert.equal(await page.getByLabel('Dit oui pour se débarrasser de vous').isChecked(), false);
  await page.getByLabel('Titre').fill('Relance d\'un garage automobile indépendant');
  await page.getByRole('button', { name: 'Enregistrer une nouvelle version' }).click();
  await assert.doesNotReject(page.getByText('Nouvelle version enregistrée.').waitFor());
  await assert.doesNotReject(page.getByText(/Version 2/).waitFor());

  // Langue anglaise, enregistrée sur le compte.
  // La langue se change dans le menu « ⋮ » du compte, en bas de la barre latérale.
  await page.locator('aside').getByLabel('Menu du compte').click();
  await page.locator('aside').getByRole('button', { name: 'en', exact: true }).click();
  await assert.doesNotReject(page.getByRole('link', { name: 'Overview' }).first().waitFor());
  await page.goto(`${BASE}/dashboard`);
  await assert.doesNotReject(page.getByRole('heading', { name: 'Hello Albino' }).waitFor());
  await page.locator('aside').getByLabel('Account menu').click();
  await page.locator('aside').getByRole('button', { name: 'fr', exact: true }).click();
  await assert.doesNotReject(page.getByRole('heading', { name: 'Bonjour Albino' }).waitFor());

  // Déconnexion puis reconnexion.
  await page.goto(`${BASE}/settings`);
  await assert.doesNotReject(page.getByRole('heading', { name: 'Profil d\'entraînement' }).waitFor());
  await shot(page, '07-reglages');

  // Apparence : la version bleue (barre bleu nuit, icônes à plat, compte en haut à droite), puis retour au visuel actuel.
  const apparence = page.getByRole('form', { name: 'Apparence' });
  await apparence.getByRole('button', { name: /Version bleue/ }).click();
  await page.waitForFunction(() => document.documentElement.dataset.apparence === 'bleue');
  await page.goto(`${BASE}/dashboard`);
  await assert.doesNotReject(page.getByRole('heading', { name: 'Bonjour Albino' }).waitFor());
  const nav = page.getByRole('navigation', { name: 'Navigation de l’application' }).first();
  await assert.doesNotReject(nav.getByRole('link', { name: 'Centre d’aide' }).waitFor());
  await assert.doesNotReject(nav.getByRole('link', { name: 'Abonnement et facturation' }).waitFor());
  const icones = await page.evaluate(() => ({
    plates: [...document.querySelectorAll('.bs-icone-plate')].filter((e) => getComputedStyle(e).display !== 'none').length,
    verre: [...document.querySelectorAll('.bs-verre-icon')].filter((e) => getComputedStyle(e).display !== 'none').length,
    bouton: getComputedStyle(document.querySelector('main .bs-btn-primary')!).backgroundColor,
  }));
  assert.ok(icones.plates > 0, 'icônes à plat visibles');
  assert.equal(icones.verre, 0, 'aucune icône de verre visible');
  assert.equal(icones.bouton, 'rgb(4, 104, 255)', 'bouton principal bleu uni');
  await page.locator('header').getByLabel('Menu du compte').click();
  await assert.doesNotReject(page.locator('header').getByRole('button', { name: 'Se déconnecter' }).waitFor());
  await page.goto(`${BASE}/settings`);
  await page.getByRole('form', { name: 'Apparence' }).getByRole('button', { name: /Nouveau visuel/ }).click();
  await page.waitForFunction(() => document.documentElement.dataset.apparence === undefined);
  await assert.doesNotReject(page.locator('aside').getByLabel('Menu du compte').waitFor());

  // Bouton tout à gauche de la barre du haut : replie le menu en colonne d'icônes de 68 px, gardé au rechargement.
  const largeurMenu = () => page.evaluate(() => document.getElementById('menu-principal')!.getBoundingClientRect().width);
  await page.getByRole('button', { name: 'Replier le menu' }).click();
  await page.waitForFunction(() => document.getElementById('menu-principal')!.getBoundingClientRect().width < 80);
  await page.reload();
  await assert.doesNotReject(page.getByRole('button', { name: 'Déplier le menu' }).waitFor());
  assert.equal(await largeurMenu(), 68, 'menu replié gardé au rechargement');
  assert.equal(await page.locator('aside').getByRole('link', { name: 'Réglages' }).getAttribute('title'), 'Réglages', 'nom du lien en bulle');
  await page.getByRole('button', { name: 'Déplier le menu' }).click();
  await page.waitForFunction(() => document.getElementById('menu-principal')!.getBoundingClientRect().width > 200);
  await page.getByRole('navigation', { name: 'Sections des réglages' }).getByRole('link', { name: 'Compte' }).click();
  await page.waitForURL(`${BASE}/settings/account`);
  await page.getByRole('main').getByRole('button', { name: 'Se déconnecter' }).click();
  await page.waitForURL(`${BASE}/login`);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Mot de passe').fill('mauvais-mot-de-passe');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await assert.doesNotReject(page.getByText('E-mail ou mot de passe incorrect.').waitFor());
  await page.getByLabel('Mot de passe').fill('motdepasse-solide');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL(`${BASE}/dashboard`);

  // Un autre compte ne voit pas le scénario privé.
  const other = await browser.newContext({ locale: 'fr-FR' });
  const otherPage = await other.newPage();
  await signUp(otherPage, 'Bob Autre', `bob.${Date.now()}@example.com`);
  await onboard(otherPage);
  const res = await otherPage.goto(privateUrl);
  assert.equal(res?.status(), 404);
  await otherPage.goto(`${BASE}/scenarios?scope=mine`);
  // Bob ne voit que ses propres scénarios, écrits pour lui à l'inscription (onglet « Créés pour vous »).
  await assert.doesNotReject(otherPage.getByText(/Écrit par Claude/).first().waitFor());
  assert.equal(await otherPage.getByText("Relance d'un garage automobile").count(), 0);
  await other.close();

  // Mobile : menu et pages lisibles sans défilement horizontal.
  const mobile = await browser.newContext({ locale: 'fr-FR', viewport: { width: 390, height: 844 }, storageState: await context.storageState() });
  const m = await mobile.newPage();
  await m.goto(`${BASE}/dashboard`);
  const overflow = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 1, `débordement horizontal de ${overflow}px`);
  await shot(m, '08-mobile-dashboard');
  await mobile.close();

  assert.deepEqual(errors, [], 'aucune erreur JavaScript');
  await context.close();
});

test('générer : en un clic ou guidé, toujours un scénario nouveau, que la personne peut retirer', async () => {
  const context = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1440, height: 900 } });
  context.setDefaultTimeout(15_000);
  const page = await context.newPage();
  lastPage = page;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`${e.message} (${page.url()})`));
  const email = `generer.${Date.now()}@example.com`;
  await signUp(page, 'Inès Générée', email);
  await onboard(page);
  const writes = () => mockCalls.filter((c) => c.url.startsWith('/v1/messages') && c.body.includes('training scenarios'));
  const section = page.locator('section[aria-labelledby="personal-title"]');
  const cards = section.locator('a[href^="/scenarios/"]:not([href^="/scenarios/generate"])');
  assert.equal(await cards.count(), 3);
  const seriesTitles = await cards.locator('h3').allTextContents();

  // Un clic (demande d'albino, 9 décembre) : tout au hasard d'après le profil, et rien de déjà écrit.
  const before = writes().length;
  await section.getByRole('button', { name: 'Générer', exact: true }).click();
  await page.waitForURL(/\/scenarios\/[0-9a-f-]{36}\?generated=1$/);
  await assert.doesNotReject(page.getByText('Nouveau scénario, écrit pour vous').waitFor());
  assert.equal(writes().length, before + 1);
  const quick = writes().at(-1)!.body;
  assert.match(quick, /<already_written>/);
  assert.ok(seriesTitles.every((title) => quick.includes(title)), 'les scénarios de la série sont à éviter');
  assert.ok(!quick.includes(email) && !quick.includes('Inès') && !quick.includes('Générée'), 'ni nom ni e-mail envoyés à Claude');
  assert.equal(await page.getByText('Informations cachées', { exact: true }).count(), 0, 'les surprises restent cachées');
  await assert.doesNotReject(page.getByText('Pour vous', { exact: true }).first().waitFor());
  const quickTitle = (await page.locator('h1').textContent())!.trim();
  assert.ok(!seriesTitles.includes(quickTitle));
  await shot(page, '03c-scenario-genere');

  // Générateur guidé : le client appelle, niveau Expert, négociation, avec une situation à travailler.
  await page.getByRole('link', { name: 'Générer un scénario' }).first().click();
  await page.waitForURL(`${BASE}/scenarios/generate`);
  await assert.doesNotReject(page.getByRole('heading', { name: 'Générer un scénario' }).waitFor());
  await assert.doesNotReject(page.getByText('Générations restantes', { exact: true }).waitFor());
  const kinds = page.getByRole('group', { name: 'Objectif de l’appel' });
  assert.equal(await kinds.getByText('Appel à froid', { exact: true }).count(), 1);
  await page.getByText('Le client vous appelle').click();
  assert.equal(await kinds.getByText('Appel à froid', { exact: true }).count(), 0, 'pas d’appel à froid quand le client appelle');
  await page.getByRole('group', { name: 'Niveau' }).getByText('Expert', { exact: true }).click();
  await kinds.getByText('Négociation', { exact: true }).click();
  const situation = 'Un client fidèle veut renégocier son abonnement avant l’été.';
  await page.getByLabel('Situation à travailler').fill(situation);
  await shot(page, '03d-generateur');
  await page.getByRole('button', { name: 'Générer le scénario' }).click();
  await page.waitForURL(/\/scenarios\/[0-9a-f-]{36}\?generated=1$/);
  const guided = writes().at(-1)!.body;
  assert.match(guided, /Direction: INBOUND/);
  assert.match(guided, /Level: expert/);
  assert.match(guided, /Call type: negotiation/);
  assert.ok(guided.includes(`Situation they want to practise: ${situation}`), 'la situation demandée part chez Claude');
  assert.ok(guided.includes(quickTitle), 'le scénario généré juste avant est à éviter');
  const badges = page.getByRole('main').locator('h1').locator('..');
  await assert.doesNotReject(badges.getByText('Appel entrant', { exact: true }).waitFor());
  await assert.doesNotReject(badges.getByText('Expert', { exact: true }).waitFor());
  await assert.doesNotReject(badges.getByText('Négociation', { exact: true }).waitFor());

  // « Générer un autre » : mêmes choix, nouveau tirage, nouvelle page.
  const guidedUrl = page.url();
  await page.getByRole('button', { name: 'Générer un autre' }).click();
  await page.waitForURL((url) => url.href !== guidedUrl && url.search === '?generated=1');
  const again = writes().at(-1)!.body;
  assert.match(again, /Call type: negotiation/);
  assert.ok(again.includes(situation));

  // « Changer les choix » : le générateur s'ouvre avec les mêmes réglages.
  await page.getByRole('link', { name: 'Changer les choix' }).click();
  await page.waitForURL(/\/scenarios\/generate\?/);
  assert.equal(await page.getByLabel('Situation à travailler').inputValue(), situation);
  assert.equal(await page.getByRole('radio', { name: /Le client vous appelle/ }).isChecked(), true);
  assert.equal(await page.getByRole('group', { name: 'Niveau' }).getByRole('radio', { name: 'Expert' }).isChecked(), true);
  await page.goBack();

  // Retirer : seulement ce scénario, l'historique reste.
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Retirer' }).click();
  await page.waitForURL(`${BASE}/scenarios?scope=mine&saved=removed`);
  await assert.doesNotReject(page.getByText('Scénario retiré.').waitFor());
  await assert.doesNotReject(page.getByText('5 scénarios').waitFor());
  assert.equal(await page.getByRole('link', { name: 'Créés pour vous' }).getAttribute('aria-current'), 'page');

  // Tableau de bord : les scénarios générés passent en tête de « Créés pour vous ».
  await page.goto(`${BASE}/dashboard`);
  await assert.doesNotReject(section.getByRole('heading', { name: 'Créés pour vous' }).waitFor());
  assert.equal(await cards.count(), 5);
  assert.deepEqual((await cards.locator('h3').allTextContents()).slice(2), seriesTitles);
  await shot(page, '03e-crees-pour-vous-generes');

  // Mobile : le générateur se lit sans défilement horizontal.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/scenarios/generate`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 1, `débordement horizontal de ${overflow}px`);
  await shot(page, '03f-generateur-mobile');

  assert.deepEqual(errors, [], 'aucune erreur JavaScript');
  await context.close();
});

test('appel vocal : prospect créé côté serveur, échec de connexion géré, session enregistrée', async () => {
  const context = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1280, height: 860 }, permissions: ['microphone'] });
  context.setDefaultTimeout(20_000);
  const page = await context.newPage();
  lastPage = page;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`${e.message} (${page.url()})`));
  await signUp(page, 'Claire Appel', `claire.${Date.now()}@example.com`);
  await onboard(page);

  await page.goto(`${BASE}/scenarios?language=fr`);
  await page.getByRole('link', { name: /plombier/ }).click();
  await page.getByRole('link', { name: "Démarrer l'appel" }).click();
  await page.waitForURL(/\/call$/);
  await assert.doesNotReject(page.getByText('3 sur 3 simulations restantes ce mois-ci, 5 min maximum chacune').waitFor());
  await assert.doesNotReject(page.getByText('Voix : Thomas').waitFor());
  // La consigne du prospect (faits cachés) ne quitte jamais le serveur.
  assert.equal((await page.content()).includes("dizaine d'appels"), false);
  await shot(page, '09-appel-brief');
  // Le brief du prospect s'ouvre depuis la barre de commandes, sans les faits cachés.
  await page.getByRole('button', { name: 'Brief' }).click();
  await assert.doesNotReject(page.getByRole('dialog', { name: 'Avant de décrocher' }).waitFor());
  await page.getByRole('button', { name: 'Fermer le brief' }).click();

  const before = mockCalls.length;
  await page.getByRole('button', { name: "Démarrer l'appel" }).click();
  await assert.doesNotReject(page.getByText('La connexion audio a été coupée.').waitFor({ timeout: 60_000 }));
  await assert.doesNotReject(page.getByRole('button', { name: "Démarrer l'appel" }).waitFor());
  await shot(page, '10-appel-echec');

  const calls = mockCalls.slice(before);
  assert.ok(calls.every((c) => c.key === 'cle-de-test'), 'la clé est envoyée par le serveur');
  const create = calls.find((c) => c.url.startsWith('/v1/convai/agents/create'));
  assert.ok(create, 'un prospect vocal est créé');
  const payload = JSON.parse(create.body);
  assert.equal(payload.conversation_config.agent.language, 'fr');
  assert.equal(payload.platform_settings.auth.enable_auth, true);
  assert.equal(payload.conversation_config.tts.voice_id, 'voixThomas01', 'voix française par défaut');
  assert.match(payload.conversation_config.agent.prompt.prompt, /dizaine d'appels/, 'les faits cachés sont dans la consigne serveur');
  const token = calls.find((c) => c.url.startsWith('/v1/convai/conversation/token'));
  assert.ok(token);
  const participant = new URL(token.url, 'http://x').searchParams.get('participant_name');
  assert.match(participant ?? '', /^[0-9a-f-]{36}$/, 'aucun nom ni e-mail envoyé à ElevenLabs');

  // L'appel raté apparaît dans l'historique, en échec, sans minute décomptée.
  await page.goto(`${BASE}/simulations`);
  await assert.doesNotReject(page.getByRole('link', { name: /plombier/ }).waitFor());
  await assert.doesNotReject(page.getByRole('cell', { name: 'Échouée', exact: true }).waitFor());
  await page.getByRole('link', { name: /plombier/ }).click();
  await assert.doesNotReject(page.getByText("L'appel n'a pas pu être enregistré. Aucune minute n'a été décomptée.").waitFor());
  await page.goto(`${BASE}/scenarios?language=fr`);
  await page.getByRole('link', { name: /plombier/ }).click();
  await page.getByRole('link', { name: "Démarrer l'appel" }).click();
  await assert.doesNotReject(page.getByText('3 sur 3 simulations restantes ce mois-ci, 5 min maximum chacune').waitFor());

  // Prospect grossier : l'apprenant est prévenu avant de décrocher ; ses comportements restent une surprise.
  await page.goto(`${BASE}/scenarios?language=fr`);
  await page.getByRole('link', { name: /garagiste à bout/ }).click();
  await assert.doesNotReject(page.getByText('Grossier, peut vous insulter').waitFor());
  assert.equal(await page.getByText('Coupe la parole').count(), 0, 'les comportements ne sont pas montrés à l\'apprenant');
  await page.getByRole('link', { name: "Démarrer l'appel" }).click();
  await page.waitForURL(/\/call$/);
  await assert.doesNotReject(page.getByText('Ce prospect est grossier : il peut jurer et vous insulter.', { exact: false }).waitFor());
  assert.equal((await page.content()).includes('Coupe la parole'), false);
  await shot(page, '09d-appel-prospect-grossier');

  // Écran en pleine conversation (aperçu des tests) : mêmes mesures que pendant un vrai appel.
  await page.setViewportSize({ width: 1440, height: 1024 });
  await page.goto(`${BASE}/preview/vox`);
  await assert.doesNotReject(page.getByText('Vous avez évoqué une remise.', { exact: false }).waitFor());
  await assert.doesNotReject(page.getByText('Question ouverte').first().waitFor());
  await assert.doesNotReject(page.getByText('Concession', { exact: true }).waitFor());
  // La photo du prospect au centre de l'appel : la photo HD de son persona, en grand.
  await page.waitForFunction(() => {
    const img = document.querySelector<HTMLImageElement>('img[src^="/faces/"]');
    return !!img && img.complete && img.naturalWidth > 0 && /\/faces\/hd1(-160)?\/\d+\.webp$/.test(img.currentSrc) && img.getBoundingClientRect().width >= 100;
  });
  await page.waitForTimeout(400);
  await shot(page, '09b-appel-en-direct');
  // Micro muet pendant l'appel : le vendeur est prévenu que le prospect ne l'entend pas, avec le choix du micro.
  await page.goto(`${BASE}/preview/vox?alerte=micro`);
  await assert.doesNotReject(page.getByText("ne vous entend pas : votre micro n'envoie aucun son", { exact: false }).waitFor());
  await assert.doesNotReject(page.getByRole('combobox', { name: 'Micro' }).waitFor());
  await shot(page, '09e-appel-alerte-micro');

  // Mobile : l'écran d'appel tient dans la largeur.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/scenarios?language=fr`);
  await page.getByRole('link', { name: /plombier/ }).click();
  await page.getByRole('link', { name: "Démarrer l'appel" }).click();
  await page.waitForURL(/\/call$/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 1, `débordement horizontal de ${overflow}px`);
  await shot(page, '09c-appel-mobile');
  // Petit téléphone, avant l'appel : la photo, le message et la piste son tiennent dans le cadre, sans se chevaucher.
  await page.setViewportSize({ width: 375, height: 667 });
  const stage = await page.locator('section.vox-frame').evaluate((el) => {
    const box = (e: Element) => e.getBoundingClientRect();
    const photo = box(el.querySelector('img[src^="/faces/"]')!);
    const message = box([...el.querySelectorAll('p')].find((p) => p.textContent?.startsWith('Prêt à appeler'))!);
    const track = box(el.lastElementChild!);
    return { overlap: message.top < photo.bottom, clipped: track.bottom > box(el).bottom + 1 };
  });
  assert.deepEqual(stage, { overlap: false, clipped: false }, 'écran d\'appel sur petit téléphone');
  assert.deepEqual(errors, [], 'aucune erreur JavaScript');
  await context.close();
});

// WAV mono 16 bits à 48 kHz ne contenant que des zéros : le son d'un micro coupé.
function silentWav(seconds: number): Buffer {
  const rate = 48_000;
  const bytes = rate * seconds * 2;
  const b = Buffer.alloc(44 + bytes);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + bytes, 4);
  b.write('WAVE', 8);
  b.write('fmt ', 12);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(bytes, 40);
  return b;
}

test('micro muet : repéré avant l\'appel sans rien dépenser, bilan envoyé au serveur, « Appeler quand même » possible', async () => {
  // Le faux micro de Chromium lit un fichier de zéros : exactement ce que renvoie un micro coupé.
  const wav = join(dataDir, 'silence.wav');
  writeFileSync(wav, silentWav(2));
  const muted = await chromium.launch({
    executablePath: process.env.BS_CHROMIUM || undefined,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`],
  });
  try {
    const context = await muted.newContext({ locale: 'fr-FR', viewport: { width: 1280, height: 860 }, permissions: ['microphone'] });
    context.setDefaultTimeout(20_000);
    // Copie de chaque bilan envoyé par sendBeacon (Playwright ne lit pas le corps d'une balise).
    await context.addInitScript(() => {
      const sent: string[] = [];
      (window as unknown as { __beacons: string[] }).__beacons = sent;
      const original = navigator.sendBeacon.bind(navigator);
      navigator.sendBeacon = (url, data) => {
        if (data instanceof Blob) void data.text().then((text) => sent.push(text));
        return original(url, data);
      };
    });
    const page = await context.newPage();
    lastPage = page;
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`${e.message} (${page.url()})`));
    await signUp(page, 'Marc Muet', `marc.${Date.now()}@example.com`);
    // Appels sortants et entrants : le micro muet est aussi repéré quand le prospect appelle (le conseiller parle le premier).
    await onboard(page, 'Les deux');
    await page.goto(`${BASE}/scenarios?language=fr`);
    await page.getByRole('link', { name: /plombier/ }).click();
    await page.getByRole('link', { name: "Démarrer l'appel" }).click();
    await page.waitForURL(/\/call$/);

    const before = mockCalls.length;
    await page.getByRole('button', { name: "Démarrer l'appel" }).click();
    await assert.doesNotReject(page.getByText("Votre micro n'envoie aucun son", { exact: false }).waitFor());
    assert.equal(mockCalls.length, before, "rien n'est demandé à ElevenLabs : le micro muet est repéré avant l'appel, rien n'est dépensé");
    await assert.doesNotReject(page.getByRole('button', { name: "Démarrer l'appel" }).waitFor());

    // Bilan du test du micro : sans le nom du micro, accepté tel quel par le serveur (journal voice_call_health).
    await page.waitForFunction(() => (window as unknown as { __beacons: string[] }).__beacons.length > 0);
    const sent = JSON.parse(await page.evaluate(() => (window as unknown as { __beacons: string[] }).__beacons[0]));
    assert.equal(sent.stage, 'check');
    assert.equal(sent.check.verdict, 'silent');
    assert.equal(sent.check.peakDb, -140);
    assert.equal(/fake/i.test(JSON.stringify(sent)), false, 'le nom du micro ne quitte pas le navigateur');
    const accepted = await page.request.post(`${BASE}/api/voice/health`, { data: sent });
    assert.equal(accepted.status(), 204);
    const refused = await page.request.post(`${BASE}/api/voice/health`, { data: { ...sent, label: 'AirPods de Marc' } });
    assert.equal(refused.status(), 400, 'champ inconnu refusé');

    // Les micros du poste sont proposés pour en choisir un autre.
    await assert.doesNotReject(page.getByRole('combobox', { name: 'Micro' }).waitFor());
    assert.ok((await page.getByRole('combobox', { name: 'Micro' }).locator('option').count()) >= 2);
    await shot(page, '10b-appel-micro-muet');

    // Le vendeur insiste : l'appel part (et échoue ici, faute de vraie liaison audio).
    await page.getByRole('button', { name: 'Appeler quand même' }).click();
    await assert.doesNotReject(page.getByText('La connexion audio a été coupée.').waitFor({ timeout: 60_000 }));
    assert.ok(
      mockCalls.slice(before).some((c) => c.url.startsWith('/v1/convai/conversation/token')),
      "l'appel est lancé quand le vendeur appelle quand même",
    );

    // Appel entrant, même micro muet : repéré avant de décrocher, et le bouton parle de décrocher, pas d'appeler.
    await page.goto(`${BASE}/dashboard`);
    await page.locator('section[aria-labelledby="personal-title"] a[href^="/scenarios/"]').filter({ hasText: 'Appel entrant' }).first().click();
    await page.waitForURL(/\/scenarios\/[0-9a-f-]{36}$/);
    await page.goto(`${page.url()}/call`);
    const inboundBefore = mockCalls.length;
    await page.getByRole('button', { name: 'Décrocher' }).click();
    await assert.doesNotReject(page.getByText("Votre micro n'envoie aucun son", { exact: false }).waitFor());
    assert.equal(mockCalls.length, inboundBefore, 'appel entrant : rien demandé à ElevenLabs avec un micro muet');
    assert.equal(await page.getByRole('button', { name: 'Décrocher quand même' }).count(), 1);
    assert.equal(await page.getByRole('button', { name: 'Appeler quand même' }).count(), 0);
    assert.deepEqual(errors, [], 'aucune erreur JavaScript');
    await context.close();
  } finally {
    await muted.close();
  }
});

test('rapport : Claude analyse l\'appel, scores justifiés par des citations vérifiées, exercices ciblés', async () => {
  const context = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1440, height: 900 } });
  context.setDefaultTimeout(20_000);
  const page = await context.newPage();
  lastPage = page;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`${e.message} (${page.url()})`));

  await page.goto(`${BASE}/login`);
  await page.getByLabel('E-mail').fill(report.email);
  await page.getByLabel('Mot de passe').fill('motdepasse-solide');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL(`${BASE}/dashboard`);

  const before = mockCalls.filter((c) => c.url.startsWith('/v1/messages')).length;
  await page.goto(`${BASE}/simulations/${report.simulationId}`);
  // L'analyse part après l'affichage : la page l'annonce, puis se met à jour seule.
  await assert.doesNotReject(page.getByText('Claude analyse votre appel.', { exact: false }).waitFor());
  await shot(page, '11-rapport-en-cours');
  await assert.doesNotReject(page.getByRole('heading', { name: 'Score global' }).waitFor({ timeout: 45_000 }));

  const overall = page.locator('section[aria-labelledby="report-title"]');
  assert.equal(await overall.getByText(String(report.expectedScore), { exact: true }).count(), 1, 'score global pondéré par le serveur');
  // Portrait du prospect en tête du rapport : un cercle net de 75 px dans l'anneau de sa voix, jamais étiré en ovale.
  const portrait = await page.locator('article > header img[src^="/faces/"]').evaluate((img: HTMLImageElement) => {
    const r = img.getBoundingClientRect();
    return { width: Math.round(r.width), height: Math.round(r.height), round: getComputedStyle(img).borderRadius !== '0px' };
  });
  assert.deepEqual(portrait, { width: 75, height: 75, round: true }, 'portrait du prospect dans le rapport');
  await assert.doesNotReject(page.getByText('Décision repoussée').waitFor());
  await assert.doesNotReject(page.getByRole('img', { name: 'Compétences' }).waitFor());
  // Courbe et centile calculés sur les cinq séances précédentes, réellement enregistrées.
  await assert.doesNotReject(page.getByRole('img', { name: 'Score au fil des sessions' }).waitFor());
  await assert.doesNotReject(page.getByText('des autres appels sur ce scénario', { exact: false }).waitFor());
  // Niveau atteint : Débutant, Intermédiaire, Pro ou Expert selon le score global, avec ce qui manque pour le suivant.
  const ladder = page.getByTestId('level-ladder');
  const expectedLevel = levelOf(report.expectedScore);
  assert.equal(await ladder.getAttribute('data-level'), expectedLevel);
  await assert.doesNotReject(ladder.getByRole('heading', { name: 'Niveau atteint' }).waitFor());
  assert.equal(await ladder.locator('li').count(), 4, 'les quatre niveaux');
  await assert.doesNotReject(ladder.locator('li[aria-current="step"]').waitFor());
  if (expectedLevel !== 'expert') await assert.doesNotReject(ladder.getByText(/pour atteindre le niveau/).waitFor());
  assert.equal(await overall.locator(`[data-level="${expectedLevel}"]`).count(), 1, 'niveau dans la carte du score global');
  await shot(page, '12-rapport');
  const tabs = page.getByRole('navigation', { name: 'Sections du rapport' });
  // Seules les citations réellement prononcées par le vendeur sont affichées.
  await tabs.getByRole('link', { name: 'Compétences' }).click();
  await page.waitForURL(/tab=skills/);
  await assert.doesNotReject(page.getByText("« Combien d'appels pensez-vous rater par semaine »").waitFor());
  assert.equal(await page.getByText('Citation inventée qui ne figure nulle part').count(), 0);
  await tabs.getByRole('link', { name: 'Recommandations' }).click();
  await page.waitForURL(/tab=recommendations/);
  await assert.doesNotReject(page.getByText('« Je vous propose une démo de vingt minutes jeudi »').waitFor());
  assert.equal(await page.getByText('Phrase jamais prononcée par le vendeur').count(), 0);
  // Exercices suivants : d'autres scénarios du catalogue, jamais celui qui vient d'être joué.
  const next = page.locator('section[aria-labelledby="next-title"] a[href^="/scenarios/"]');
  assert.ok((await next.count()) > 0, 'au moins un exercice recommandé');
  const hrefs = await next.evaluateAll((links) => links.map((a) => a.getAttribute('href')));
  assert.ok(!hrefs.includes(`/scenarios/${report.scenarioId}`));
  await shot(page, '12b-rapport-recommandations');
  // Exercice ciblé : le prospect décroche sur la réplique qui précédait la phrase à reformuler.
  await page.getByRole('link', { name: 'Rejouer ce moment' }).first().click();
  await page.waitForURL(/\/call\?exercice=/);
  const drill = page.getByRole('complementary', { name: 'Exercice ciblé' });
  await assert.doesNotReject(drill.getByText('« Une dizaine, peut-être plus. »').waitFor());
  await assert.doesNotReject(drill.getByText('« Qu’est-ce qui vous arrangerait cette semaine ? »').waitFor());
  // Fiche mémo du brief : trame de l'appel à froid et critères de réussite du scénario. On attend que l'écran
  // d'appel soit chargé : avant, le brief appartient à l'écran d'attente, remplacé ensuite.
  await page.locator('[data-phase="idle"]').waitFor();
  await page.getByRole('button', { name: 'Brief' }).click();
  await assert.doesNotReject(page.getByText('Trame conseillée').waitFor());
  await assert.doesNotReject(page.getByText('Rendez-vous fixé avec un jour et une heure.').waitFor());
  await shot(page, '12c-exercice-cible');
  await page.goto(`${BASE}/simulations/${report.simulationId}?tab=recommendations`);
  // Élocution : chiffres calculés sur la transcription réelle.
  await tabs.getByRole('link', { name: 'Élocution' }).click();
  await page.waitForURL(/tab=speech/);
  await assert.doesNotReject(page.getByText('Temps de parole').first().waitFor());
  // Transcription : le ton du prospect (tiré des balises de sa voix expressive) accompagne sa réplique.
  await page.goto(`${BASE}/simulations/${report.simulationId}?tab=recording`);
  await assert.doesNotReject(page.getByText('(s’impatiente)').first().waitFor());
  await page.goto(`${BASE}/simulations/${report.simulationId}?tab=speech`);
  await tabs.getByRole('link', { name: 'Vue d’ensemble' }).click();
  await page.waitForURL((url) => !url.search.includes('tab='));
  // Sur téléphone, le rapport tient dans la largeur de l'écran.
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, '12c-rapport-mobile');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
      .slice(0, 6)
      .map((el) => `${el.tagName}.${String(el.className).slice(0, 60)}`),
  );
  assert.ok(overflow <= 0, `débordement horizontal de ${overflow}px : ${wide.join(' | ')}`);
  await page.setViewportSize({ width: 1440, height: 900 });

  const claude = mockCalls.filter((c) => c.url.startsWith('/v1/messages'));
  assert.equal(claude.length - before, 1, 'un seul appel à Claude');
  const request = claude.at(-1)!;
  assert.equal(request.key, 'cle-de-test', 'la clé Claude reste côté serveur');
  const body = JSON.parse(request.body);
  assert.equal(body.model, 'claude-opus-5-5');
  assert.equal(body.output_config.format.type, 'json_schema');
  assert.match(body.messages[0].content, /\[3\] SELLER: Combien/);
  assert.ok(!request.body.includes(report.email) && !request.body.includes('Romain'), 'ni nom ni e-mail envoyés à Claude');
  assert.equal((await page.content()).includes('cle-de-test'), false);

  // Recharger ne relance pas l'analyse ; le score alimente l'historique.
  await page.reload();
  await assert.doesNotReject(page.getByRole('heading', { name: 'Score global' }).waitFor());
  assert.equal(mockCalls.filter((c) => c.url.startsWith('/v1/messages')).length, claude.length);
  await page.goto(`${BASE}/simulations`);
  await assert.doesNotReject(page.getByRole('cell', { name: String(report.expectedScore), exact: true }).waitFor());
  await assert.doesNotReject(page.locator(`td [data-level="${levelOf(report.expectedScore)}"]`).first().waitFor());

  // Tableau de bord : les séances analysées alimentent les compétences, l'issue des appels et l'export.
  await page.goto(`${BASE}/dashboard`);
  const skillsTable = page.locator('section[aria-labelledby="skills-title"] tbody tr');
  assert.ok((await skillsTable.count()) > 0, 'compétences notées listées');
  await assert.doesNotReject(page.getByRole('heading', { name: 'Parcours de vos appels' }).waitFor());
  await assert.doesNotReject(page.getByText('Votre point faible du moment', { exact: false }).waitFor());
  await assert.doesNotReject(page.getByText('Décision repoussée').first().waitFor());
  const csv = await page.request.get(`${BASE}/api/dashboard/export?period=30`);
  assert.equal(csv.status(), 200);
  assert.match(await csv.text(), /Date \(UTC\),Scénario,Statut/);
  await shot(page, '29b-tableau-de-bord-rempli');
  // « Minutes d'entraînement » : la vague de points ondule lentement sans s'arrêter, comme la première version
  // (demande d'albino) ; elle reste immobile si l'utilisateur réduit les animations.
  const wave = page.getByRole('img', { name: "Minutes d'entraînement par jour" });
  const waveFrame = () =>
    wave.evaluate((c: HTMLCanvasElement) => {
      const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum = (sum * 31 + data[i]) | 0;
      return sum;
    });
  await wave.waitFor();
  // La vague ne s'anime que visible à l'écran : la carte de la passe la fait descendre sous la ligne de flottaison.
  await wave.scrollIntoViewIfNeeded();
  const waveBefore = await waveFrame();
  await page.waitForTimeout(600);
  assert.notEqual(await waveFrame(), waveBefore, 'la vague de points ondule');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await wave.waitFor();
  await page.waitForTimeout(300);
  const waveStill = await waveFrame();
  await page.waitForTimeout(600);
  assert.equal(await waveFrame(), waveStill, 'vague immobile quand les animations sont réduites');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  // Graphiques : au survol, une bulle donne la tranche et sa valeur. La bulle se cache au défilement : le graphique
  // est amené à l'écran avant le survol (la question d'accord des visites, en haut de page, le pousse plus bas).
  const bubble = page.locator('[data-chart-tip]');
  const oneCall = page.locator('rect.bs-tip-col[data-tip$=" 1 appel"], rect.bs-tip-col[data-tip$="1 appel"]').first();
  await oneCall.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await oneCall.hover();
  await assert.doesNotReject(bubble.getByText('1 appel', { exact: true }).waitFor());
  const gauge = page.locator('rect[data-tip^="Score moyen"]').first();
  await gauge.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await gauge.hover();
  await assert.doesNotReject(bubble.getByText('Score moyen').waitFor());
  assert.match(await bubble.innerText(), /\d+ \/ 100\s+sur \d+ appels notés/);
  await page.mouse.move(5, 5);
  await bubble.waitFor({ state: 'detached' });
  await gauge.hover();
  if (SHOTS) await page.screenshot({ path: join(SHOTS, '29d-bulle-graphique.png'), clip: { x: 0, y: 0, width: 1440, height: 680 } });
  await page.goto(`${BASE}/dashboard?period=7`);
  await assert.doesNotReject(page.locator('a[aria-current="true"][href="/dashboard?period=7"]').first().waitFor({ state: 'attached' }));
  await page.setViewportSize({ width: 390, height: 844 });
  const dashOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const dashWide = await page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
      .slice(0, 6)
      .map((el) => `${el.tagName}.${String(el.className).slice(0, 60)}`),
  );
  assert.ok(dashOverflow <= 0, `tableau de bord : débordement horizontal de ${dashOverflow}px : ${dashWide.join(' | ')}`);
  await shot(page, '29c-tableau-de-bord-mobile');
  await page.setViewportSize({ width: 1440, height: 900 });

  // Abonnement : offre Free (simulations du mois) ; sans clé Stripe, aucun bouton de paiement n'est affiché.
  await page.getByRole('link', { name: 'Abonnement' }).first().click();
  await page.waitForURL(`${BASE}/billing`);
  await assert.doesNotReject(page.getByText(/^\d+ restantes?$/).first().waitFor());
  await assert.doesNotReject(page.getByRole('note').getByText('Paiement en ligne bientôt disponible').waitFor());
  assert.equal(await page.getByRole('button', { name: /Passer|Choisir/ }).count(), 0, 'pas de faux bouton de paiement');
  assert.equal(await page.getByText('Paiement sécurisé par Stripe', { exact: false }).count(), 0, 'pas de moyens de paiement annoncés avant l’ouverture');
  // Les offres : Pro mise en avant, Enterprise sur devis, prix en dollars même en français.
  await assert.doesNotReject(page.getByText('Recommandé', { exact: true }).waitFor());
  await assert.doesNotReject(page.getByText('$19', { exact: true }).waitFor());
  await assert.doesNotReject(page.getByText('Par utilisateur et par mois', { exact: true }).waitFor());
  await assert.doesNotReject(page.getByText('Sur devis').waitFor());
  const freeCard = page.locator('section[aria-labelledby="plans-title"] > div > *').first();
  await assert.doesNotReject(freeCard.getByText('Votre offre').waitFor());
  await shot(page, '13-abonnement');
  // Entreprise : la demande de devis est enregistrée pour l'éditeur.
  await page.locator('#quote-company').fill('Plomberie Durand & Fils');
  await page.locator('#quote-seats').fill('25');
  await page.locator('#quote-message').fill('Former 25 commerciaux terrain.');
  await page.getByRole('button', { name: 'Demander un devis' }).click();
  await assert.doesNotReject(page.getByText('Demande envoyée.', { exact: false }).waitFor());
  // La page des coûts de la plateforme n'existe pas pour un client.
  const admin = await page.goto(`${BASE}/admin`);
  assert.equal(admin?.status(), 404);
  // En anglais, les mêmes offres, toujours en dollars américains.
  await page.goto(`${BASE}/billing`);
  await page.getByRole('button', { name: 'en', exact: true }).click();
  await assert.doesNotReject(page.getByText('$19', { exact: true }).waitFor());
  await assert.doesNotReject(page.getByText('$49', { exact: true }).waitFor());
  await assert.doesNotReject(page.getByText('Custom quote').waitFor());
  await shot(page, '13b-abonnement-anglais');
  assert.deepEqual(errors, [], 'aucune erreur JavaScript');
  await context.close();
});

test('espace équipe : invitation par lien, inscription, mission attribuée, rôle et changement d\'espace', async () => {
  const ownerContext = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1440, height: 900 } });
  ownerContext.setDefaultTimeout(20_000);
  const owner = await ownerContext.newPage();
  lastPage = owner;
  const errors: string[] = [];
  owner.on('pageerror', (e) => errors.push(`${e.message} (${owner.url()})`));

  await owner.goto(`${BASE}/login`);
  await owner.getByLabel('E-mail').fill(team.email);
  await owner.getByLabel('Mot de passe').fill('motdepasse-solide');
  await owner.getByRole('button', { name: 'Se connecter' }).click();
  await owner.waitForURL(`${BASE}/dashboard`);
  await owner.getByRole('link', { name: 'Équipe', exact: true }).first().click();
  await owner.waitForURL(`${BASE}/team`);
  await assert.doesNotReject(owner.getByText('Sièges occupés : 1 sur 10').waitFor());

  // Invitation : le lien n'est affiché qu'une fois, l'invitation réserve un siège.
  await owner.getByLabel('E-mail de la personne').fill(team.invited);
  await owner.getByRole('button', { name: 'Créer le lien d’invitation' }).click();
  const linkField = owner.getByLabel(`Lien d’invitation pour ${team.invited}`);
  await linkField.waitFor();
  const link = await linkField.inputValue();
  assert.match(link, new RegExp(`^${BASE}/invite/[\\w-]{43}$`));
  await shot(owner, '14-equipe-invitation');
  await owner.reload();
  await assert.doesNotReject(owner.getByText('Sièges occupés : 2 sur 10').waitFor());
  await assert.doesNotReject(owner.getByText(team.invited).waitFor());
  assert.equal(await owner.getByLabel(/Lien d’invitation/).count(), 0, 'le lien ne réapparaît pas');

  // Ouvert avec un autre compte, le lien ne fait entrer personne.
  await owner.goto(link);
  await assert.doesNotReject(owner.getByText(`Vous êtes connecté avec ${team.email}`, { exact: false }).waitFor());
  assert.equal(await owner.getByRole('button', { name: 'Rejoindre l’équipe' }).count(), 0);

  // La personne invitée crée son compte depuis le lien, l'adresse est déjà remplie.
  const guestContext = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1280, height: 860 } });
  guestContext.setDefaultTimeout(20_000);
  const guest = await guestContext.newPage();
  guest.on('pageerror', (e) => errors.push(`${e.message} (${guest.url()})`));
  await guest.goto(link);
  await assert.doesNotReject(guest.getByRole('heading', { name: 'Rejoindre Équipe Tania' }).waitFor());
  await assert.doesNotReject(guest.getByText('jamais vos transcriptions', { exact: false }).waitFor());
  await shot(guest, '15-invitation');
  await guest.getByRole('link', { name: 'Créer mon compte' }).click();
  await guest.waitForURL(/\/signup\?/);
  assert.equal(await guest.getByLabel('E-mail').inputValue(), team.invited);
  await guest.getByLabel('Prénom et nom').fill('Noah Vendeur');
  await guest.getByLabel('Mot de passe').fill('motdepasse-solide');
  await guest.getByRole('button', { name: 'Créer mon compte' }).click();
  await guest.waitForURL(link);
  await guest.getByRole('button', { name: 'Rejoindre l’équipe' }).click();
  await guest.waitForURL(`${BASE}/onboarding`);
  await onboard(guest);
  await assert.doesNotReject(guest.getByText('Membre · Équipe Tania').first().waitFor());
  assert.equal(await guest.getByRole('link', { name: 'Équipe', exact: true }).count(), 0, 'un membre ne voit pas le tableau d\'équipe');
  assert.equal((await guest.goto(`${BASE}/team`))?.status(), 404);

  // Le responsable voit le nouveau membre et lui attribue un scénario.
  await owner.goto(`${BASE}/team`);
  const row = owner.locator(`li[data-member="${team.invited}"]`);
  await assert.doesNotReject(row.waitFor());
  await assert.doesNotReject(owner.getByText('Sièges occupés : 2 sur 10').waitFor());
  const scenarioLabel = (await owner.getByLabel('Scénario').locator('option').first().textContent())!;
  const scenarioTitle = scenarioLabel.replace(/ \((FR|EN)\)$/, '');
  await owner.getByLabel('Pour').selectOption({ label: 'Noah Vendeur' });
  await owner.getByRole('button', { name: 'Attribuer' }).click();
  await assert.doesNotReject(owner.getByText('Missions attribuées : 1.').waitFor());
  await owner.reload();
  await assert.doesNotReject(owner.locator('li[data-mission="todo"]').getByText(scenarioTitle).waitFor());

  await guest.goto(`${BASE}/dashboard`);
  const mission = guest.locator('li[data-mission="todo"]');
  await assert.doesNotReject(mission.getByText(scenarioTitle).waitFor());
  await assert.doesNotReject(mission.getByText('Par Tania Manager').waitFor());
  await shot(guest, '16-missions');

  // Rôle : Noah devient manager et voit alors l'équipe.
  await row.getByLabel('Rôle de Noah Vendeur').selectOption('manager');
  await row.getByRole('button', { name: 'Appliquer' }).click();
  await owner.waitForURL(`${BASE}/team?done=role`);
  await assert.doesNotReject(owner.getByText('Rôle mis à jour.').waitFor());
  await shot(owner, '17-equipe');
  await guest.reload();
  await assert.doesNotReject(guest.getByText('Manager · Équipe Tania').first().waitFor());

  // Deux espaces : Noah repasse dans son espace personnel depuis les réglages.
  await guest.goto(`${BASE}/settings/organization`);
  await assert.doesNotReject(guest.getByRole('heading', { name: 'Vos espaces' }).waitFor());
  await guest.getByRole('button', { name: 'Ouvrir' }).click();
  await guest.waitForURL(`${BASE}/dashboard`);
  await assert.doesNotReject(guest.getByText('Propriétaire · Noah Vendeur').first().waitFor());
  assert.equal(await guest.locator('li[data-mission]').count(), 0, 'les missions restent dans l\'espace de l\'équipe');

  assert.deepEqual(errors, [], 'aucune erreur JavaScript');
  await guestContext.close();
  await ownerContext.close();
});

test('démo publique : appel scénarisé joué sans compte, voix choisies et synthétisées côté serveur, une seule fois', async () => {
  const context = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  lastPage = page;
  await page.goto(`${BASE}/`);
  // Accueil clair : le second bouton de l'accroche mène à la démo publique.
  await page.getByRole('link', { name: 'Explorer la plateforme' }).click();
  await page.waitForURL(`${BASE}/demo`);
  await page.getByText('Démo · appel scénarisé').first().waitFor();
  await page.getByText('Écoutez Camille appeler Marc Lefèvre').waitFor();
  await page.getByRole('button', { name: "Écouter l'appel" }).click();
  await page.getByText("Plomberie Lefèvre, j'écoute.").first().waitFor({ timeout: 20_000 });
  await page.getByText('Qui décroche quand', { exact: false }).first().waitFor({ timeout: 20_000 });
  await page.locator('#signals-title + ol').getByText('Question ouverte').first().waitFor({ timeout: 20_000 });

  const tts = mockCalls.filter((c) => c.url.startsWith('/v1/text-to-speech/'));
  // Prospect : la voix grave trouvée dans la bibliothèque et ajoutée au compte ; vendeuse : voix féminine du compte.
  assert.ok(mockCalls.some((c) => c.method === 'POST' && c.url === '/v1/voices/add/proprio2/voixGraveBiblio'));
  const first = tts.find((c) => JSON.parse(c.body).text.startsWith('Plomberie Lefèvre'));
  assert.ok(first?.url.startsWith('/v1/text-to-speech/voixGraveAjoutee?'), first?.url);
  assert.equal(JSON.parse(first!.body).model_id, 'eleven_multilingual_v2');
  assert.ok(tts.some((c) => c.url.startsWith('/v1/text-to-speech/voixCharlotte1?')));
  assert.ok(tts.every((c) => c.key === 'cle-de-test'));
  assert.ok(!(await page.content()).includes('cle-de-test'), 'la clé reste sur le serveur');
  await shot(page, '38-demo-appel');

  // Réécouter : les répliques déjà synthétisées viennent de la base, ElevenLabs n'est pas rappelé pour elles.
  await page.getByRole('button', { name: 'Arrêter' }).click();
  const before = mockCalls.filter((c) => c.url.startsWith('/v1/text-to-speech/')).length;
  const page2 = await context.newPage();
  await page2.goto(`${BASE}/demo`);
  await page2.getByRole('button', { name: "Écouter l'appel" }).click();
  await page2.getByText("Plomberie Lefèvre, j'écoute.").first().waitFor({ timeout: 20_000 });
  const again = mockCalls.filter((c) => c.url.startsWith('/v1/text-to-speech/')).slice(before);
  assert.ok(!again.some((c) => JSON.parse(c.body).text.startsWith('Plomberie Lefèvre')), 'réplique déjà en base');
  await page2.getByRole('button', { name: 'Arrêter' }).click();

  // Seules les répliques du script existent.
  assert.equal((await page.request.get(`${BASE}/api/demo/audio?lang=fr&line=999`)).status(), 404);
  assert.equal((await page.request.get(`${BASE}/api/demo/audio?lang=fr&line=abc`)).status(), 404);
  assert.equal((await page.request.get(`${BASE}/api/demo/audio?lang=fr&call=inconnu&line=0`)).status(), 404);

  // Dix autres appels : 5 sortants, 5 entrants. Un appel entrant : la conseillère décroche et parle la première.
  await page.goto(`${BASE}/demo`);
  const gallery = page.locator('section[aria-labelledby="gallery-title"]');
  await gallery.getByRole('heading', { name: 'Écoutez 10 autres appels' }).waitFor();
  assert.equal(await gallery.getByRole('link').count(), 10);
  assert.equal(await gallery.locator('img[src*="/faces/"]').count(), 10, 'une photo par prospect');
  await gallery.getByRole('link', { name: /Client en colère qui veut résilier/ }).click();
  await page.waitForURL(`${BASE}/demo?call=angry-customer-retention#call`);
  await page.getByText("Écoutez Nadia répondre à l'appel de Patrick Henry").waitFor();
  // La photo du prospect au centre de l'écran d'appel.
  assert.ok(await page.locator('main img[src*="/faces/hd1"]').count() >= 1);
  await page.getByRole('button', { name: "Écouter l'appel" }).click();
  await page.getByText('Service client Linkwave, Nadia, bonjour.', { exact: false }).first().waitFor({ timeout: 20_000 });
  await page.getByText('Vous pouvez résilier mon abonnement', { exact: false }).first().waitFor({ timeout: 20_000 });
  const linkwave = mockCalls.filter((c) => c.url.startsWith('/v1/text-to-speech/') && JSON.parse(c.body).text.startsWith('Service client Linkwave'));
  assert.ok(linkwave[0]?.url.startsWith('/v1/text-to-speech/voixCharlotte1?'), 'la conseillère parle avec la voix de la vendeuse');
  await shot(page, '38b-demo-appel-entrant');
  await page.getByRole('button', { name: 'Arrêter' }).click();
  await gallery.scrollIntoViewIfNeeded();
  await shot(page, '38c-demo-galerie');
  await context.close();
});

test('cockpit de l\'éditeur : chiffres réels de la plateforme, comptes à surveiller, export CSV', async () => {
  const context = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1440, height: 1000 } });
  context.setDefaultTimeout(20_000);
  const page = await context.newPage();
  lastPage = page;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`${e.message} (${page.url()})`));
  await page.goto(`${BASE}/login`);
  await page.getByLabel('E-mail').fill(admin.email);
  await page.getByLabel('Mot de passe').fill('motdepasse-solide');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL(`${BASE}/dashboard`);
  await page.getByRole('link', { name: 'Cockpit', exact: true }).first().click();
  await page.waitForURL(`${BASE}/admin`);
  await assert.doesNotReject(page.getByRole('heading', { name: 'Cockpit', level: 1 }).waitFor());

  // MRR : l'abonnement Team de Tania, 10 utilisateurs à 99 $, sans Stripe pas d'encaissé inventé.
  const mrr = page.locator('section', { has: page.getByRole('heading', { name: 'MRR', exact: true }) });
  await assert.doesNotReject(mrr.getByText(/^\$990$/).first().waitFor());
  await assert.doesNotReject(page.getByText('Stripe n’est pas encore connecté', { exact: false }).waitFor());
  // Comptes à surveiller : les espaces qui ont appelé ou payé, avec leur santé.
  const risk = page.locator('section[aria-labelledby="risk-title"]');
  await assert.doesNotReject(risk.getByText('Équipe Tania').waitFor());
  await assert.doesNotReject(risk.getByText('Romain Rapport', { exact: false }).first().waitFor());
  // Demandes de devis Entreprise envoyées depuis la page Abonnement.
  const quotes = page.locator('section[aria-labelledby="quotes-title"]');
  await assert.doesNotReject(quotes.getByText('Plomberie Durand & Fils').waitFor());
  await assert.doesNotReject(quotes.getByText('Former 25 commerciaux terrain.').waitFor());
  await shot(page, '18-cockpit');

  // Période et export.
  await page.locator('header summary', { hasText: '–' }).click();
  await page.locator('header').getByRole('link', { name: '7 derniers jours' }).click();
  await page.waitForURL(`${BASE}/admin?period=7`);
  const csv = await page.request.get(`${BASE}/api/admin/export?period=7`);
  assert.equal(csv.status(), 200);
  assert.match(csv.headers()['content-type'], /text\/csv/);
  const body = await csv.text();
  assert.match(body, /^\uFEFFCompte,Offre,Santé/);
  assert.ok(body.includes('Équipe Tania'));

  // Sur téléphone, le cockpit tient dans la largeur (le tableau défile dans sa carte).
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 0, `débordement horizontal de ${overflow}px`);
  await shot(page, '18b-cockpit-mobile');

  // Un client n'a ni la page ni l'export.
  const client = await browser.newContext();
  const res = await client.request.get(`${BASE}/api/admin/export`);
  assert.equal(res.status(), 404);
  await client.close();
  assert.deepEqual(errors, [], 'aucune erreur JavaScript');
  await context.close();
});

test('pages légales : liens du pied de page et de l\'inscription, texte anglais, langue de l\'interface, identité de la société', async () => {
  const context = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1440, height: 900 } });
  context.setDefaultTimeout(15_000);
  const page = await context.newPage();
  lastPage = page;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`${e.message} (${page.url()})`));

  // Depuis le pied de page de l'accueil, en français.
  await page.goto(BASE);
  const legalNav = page.locator('footer').getByRole('navigation', { name: 'Informations légales' });
  await legalNav.getByRole('link', { name: 'Politique de confidentialité' }).click();
  await page.waitForURL(`${BASE}/legal/privacy`);
  await assert.doesNotReject(page.getByRole('heading', { level: 1, name: 'Privacy Policy' }).waitFor());
  assert.equal(await page.locator('article').getAttribute('lang'), 'en');
  await assert.doesNotReject(page.getByText('Ces documents sont pour l’instant rédigés en anglais.', { exact: false }).waitFor());
  // Sous-traitants réels du code, droits RGPD et CCPA.
  for (const name of ['Render Services, Inc.', 'Supabase, Inc.', 'Anthropic, PBC', 'Stripe, Inc. and its affiliates']) {
    await assert.doesNotReject(page.getByRole('cell', { name, exact: true }).waitFor(), name);
  }
  await assert.doesNotReject(page.getByRole('heading', { name: '11. Your rights (California and other U.S. states)' }).waitFor());
  await assert.doesNotReject(page.getByRole('heading', { name: '4. Visit measurement' }).waitFor());
  // Sans représentant dans l'UE, son paragraphe n'est pas affiché.
  assert.equal(await page.getByText('EU representative (Article 27 GDPR)', { exact: false }).count(), COMPANY.euRepresentative ? 1 : 0);
  await shot(page, '19-legal-privacy');

  // Onglets entre les documents et sommaire.
  await page.getByRole('navigation', { name: 'Autres documents' }).getByRole('link', { name: 'Politique de cookies' }).click();
  await page.waitForURL(`${BASE}/legal/cookies`);
  for (const cookie of ['bs_session', 'bs_locale', 'bs_demo', 'bs_vid', 'bs_sid', 'bs_vm']) await assert.doesNotReject(page.getByRole('cell', { name: cookie, exact: true }).waitFor());
  await assert.doesNotReject(page.getByRole('switch', { name: 'Visit measurement in this browser' }).waitFor());

  // Le choix de langue passe l'interface en anglais ; le texte reste le même.
  await page.locator('header').getByRole('button', { name: 'en', exact: true }).click();
  await page.waitForURL(`${BASE}/legal/cookies`);
  await assert.doesNotReject(page.getByRole('navigation', { name: 'Other documents' }).waitFor());
  assert.equal(await page.getByText('Ces documents sont pour l’instant', { exact: false }).count(), 0);
  await page.getByRole('navigation', { name: 'Other documents' }).getByRole('link', { name: 'Legal Notice' }).click();
  await page.waitForURL(`${BASE}/legal/notice`);
  await assert.doesNotReject(page.getByRole('heading', { level: 2, name: 'Hosting' }).waitFor());
  // Identité de la société : une information connue est affichée, une information inconnue reste signalée à compléter.
  const notice = await page.locator('article').innerText();
  for (const field of (Object.keys(COMPANY) as CompanyField[]).filter((name) => !OPTIONAL_FIELDS.has(name))) {
    const value = COMPANY[field];
    const todo = await page.locator(`mark[data-legal-todo="${field}"]`).count();
    if (value) assert.ok(notice.includes(value) && todo === 0, `${field} absent des mentions légales`);
    else assert.ok(todo > 0, `${field} inconnu mais non signalé`);
  }
  await shot(page, '19-legal-notice');

  // /legal mène aux mentions légales ; un document inconnu est une 404.
  await page.goto(`${BASE}/legal`);
  await page.waitForURL(`${BASE}/legal/notice`);
  assert.equal((await page.request.get(`${BASE}/legal/inconnu`)).status(), 404);

  // L'inscription renvoie vers les conditions et la confidentialité.
  await page.goto(`${BASE}/signup`);
  await page.getByRole('link', { name: 'Terms of Service' }).click();
  await page.waitForURL(`${BASE}/legal/terms`);
  await assert.doesNotReject(page.getByRole('heading', { level: 1, name: 'Terms of Service' }).waitFor());

  // Sur téléphone, aucune page légale ne déborde (les tableaux défilent dans leur cadre).
  await page.setViewportSize({ width: 390, height: 844 });
  for (const slug of ['notice', 'terms', 'privacy', 'cookies']) {
    await page.goto(`${BASE}/legal/${slug}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 0, `débordement horizontal de ${overflow}px sur /legal/${slug}`);
  }
  assert.deepEqual(errors, [], 'aucune erreur JavaScript');
  await context.close();
});

test('visites suivies pour le CRM : visiteur en direct, compte suivi seulement avec son accord, historique, clé exigée', async () => {
  const context = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1280, height: 860 } });
  context.setDefaultTimeout(20_000);
  const page = await context.newPage();
  lastPage = page;
  const read = async (query: string, key: string | null = ANALYTICS_KEY) => {
    const res = await page.request.get(`${BASE}/api/analytics?${query}`, { headers: key ? { authorization: `Bearer ${key}` } : {} });
    return { status: res.status(), body: res.status() === 200 ? await res.json() : null };
  };
  assert.equal((await read('view=live', null)).status, 401);
  assert.equal((await read('view=live', 'mauvaise-cle-' + 'y'.repeat(24))).status, 401);

  const email = `visites.${Date.now()}@example.com`;
  await page.goto(`${BASE}/?utm_source=linkedin&utm_campaign=lancement`);
  await page.getByRole('link', { name: 'Explorer la plateforme' }).waitFor();
  await page.waitForTimeout(1200);
  // Identifiant de mesure d'audience de ce navigateur (visiteur anonyme).
  const anonKey = await page.evaluate(() => (localStorage.getItem('bs_vid') ?? '').split('.')[0]);
  assert.match(anonKey, /^[A-Za-z0-9_-]{22}$/);
  await signUp(page, 'Inès Visiteuse', email);
  await page.waitForTimeout(1200);

  type LiveVisitor = { id: string; path: string; user: { id: string; name: string; email: string } | null };
  // Pas encore d'accord : le compte n'est relié à rien, ses pages comptent comme celles du visiteur anonyme.
  let live = await read('view=live');
  assert.equal(live.status, 200);
  assert.ok(!live.body.visitors.some((v: LiveVisitor) => v.user?.email === email), 'aucun suivi nominatif sans accord');
  assert.ok(live.body.visitors.some((v: LiveVisitor) => v.id === anonKey && v.path === '/onboarding'));

  // La question est posée une fois, en haut de l'espace, avec deux boutons de même poids.
  await onboard(page);
  const question = page.getByRole('region', { name: 'Un accompagnement sur mesure ?' });
  await question.waitFor();
  const refuse = question.getByRole('button', { name: 'Refuser', exact: true });
  const accept = question.getByRole('button', { name: 'Accepter', exact: true });
  assert.equal(await refuse.getAttribute('class'), await accept.getAttribute('class'), 'refuser aussi visible qu\'accepter');
  await shot(page, '22-accord-visites');
  await accept.click();
  await assert.doesNotReject(page.getByText('Merci, c’est noté.', { exact: false }).waitFor());
  await shot(page, '22b-accord-merci');
  // Réponse enregistrée : la question ne revient pas.
  await page.goto(`${BASE}/scenarios`);
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  assert.equal(await page.getByRole('region', { name: 'Un accompagnement sur mesure ?' }).count(), 0);
  await page.waitForTimeout(1200);

  live = await read('view=live');
  const me = live.body.visitors.find((v: LiveVisitor) => v.user?.email === email);
  assert.ok(me, 'avec son accord, la personne apparaît en direct avec son compte');
  assert.equal(me.user.name, 'Inès Visiteuse');
  assert.equal(me.path, '/scenarios');
  // Le même navigateur, compté anonyme jusque-là, n'est plus compté en direct.
  assert.ok(!live.body.visitors.some((v: LiveVisitor) => v.id === anonKey));

  // Historique du compte : seulement les pages vues après l'accord. Celles d'avant restent anonymes (mesure
  // d'audience jamais recoupée avec un compte), avec leur source LinkedIn.
  const hist = await read(`view=person&key=${me.user.id}`);
  assert.equal(hist.status, 200);
  const paths = hist.body.views.map((v: { path: string }) => v.path);
  assert.deepEqual(paths, ['/scenarios']);
  assert.ok(!JSON.stringify(hist.body).includes(anonKey), 'aucun lien avec l\'identifiant anonyme');
  assert.ok(!JSON.stringify(hist.body).includes('127.0.0.1'), 'aucune adresse IP renvoyée');
  const anon = await read(`view=person&key=${anonKey}`);
  assert.equal(anon.body.user, null);
  const anonPaths = anon.body.views.map((v: { path: string }) => v.path);
  for (const path of ['/', '/signup', '/onboarding', '/dashboard']) assert.ok(anonPaths.includes(path), anonPaths.join(', '));
  assert.ok(anon.body.views.some((v: { path: string; source: string | null; campaign: string | null }) => v.path === '/' && v.source === 'Linkedin' && v.campaign === 'lancement'));

  const o = await read('view=overview&days=1&tz=Europe/Paris');
  assert.ok(o.body.totals.visitors >= 2 && o.body.totals.signups >= 1);
  assert.ok(o.body.sources.some((s: { source: string }) => s.source === 'Linkedin'));
  const ppl = await read(`view=people&q=${encodeURIComponent('Inès')}`);
  assert.equal(ppl.body.people[0].key, me.user.id);

  // Politique de cookies : l'accord se retire d'un clic, et l'historique relié au compte est effacé.
  await page.goto(`${BASE}/legal/cookies`);
  const consent = page.getByRole('switch', { name: 'Visits linked to your account' });
  await consent.waitFor();
  assert.equal(await consent.getAttribute('aria-checked'), 'true');
  await consent.click();
  await assert.doesNotReject(page.getByText('the history linked to your account has been deleted', { exact: false }).waitFor());
  assert.equal(await consent.getAttribute('aria-checked'), 'false');
  assert.deepEqual((await read(`view=person&key=${me.user.id}`)).body.views, []);
  assert.ok(!(await read('view=live')).body.visitors.some((v: LiveVisitor) => v.user?.email === email));
  // Redonné : le compte est de nouveau suivi à la page suivante.
  await consent.click();
  await page.waitForFunction(() => document.querySelectorAll('[role=switch]')[1]?.getAttribute('aria-checked') === 'true');

  // Mesure coupée depuis la politique de cookies : plus aucun signal, identifiant effacé ; rallumée, elle reprend.
  const signals: string[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/api/t')) signals.push(r.url());
  });
  await page.goto(`${BASE}/legal/cookies`);
  const toggle = page.getByRole('switch', { name: 'Visit measurement in this browser' });
  await page.waitForFunction(() => document.querySelector('[role=switch]')?.getAttribute('aria-checked') === 'true');
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-checked'), 'false');
  assert.equal(await page.evaluate(() => [localStorage.getItem('bs_vm'), localStorage.getItem('bs_vid')].join('|')), 'off|');
  signals.length = 0;
  await page.goto(`${BASE}/dashboard`);
  await page.waitForTimeout(1500);
  assert.deepEqual(signals, [], 'aucun signal une fois la mesure coupée');
  await page.goto(`${BASE}/legal/cookies`);
  await page.waitForFunction(() => document.querySelector('[role=switch]')?.getAttribute('aria-checked') === 'false');
  await toggle.click();
  assert.equal(await page.evaluate(() => localStorage.getItem('bs_vm')), null);
  await page.goto(`${BASE}/dashboard`);
  await page.waitForTimeout(1500);
  assert.ok(signals.length > 0, 'signaux repris une fois la mesure rallumée');

  // Onglet fermé : la personne quitte la liste « en ce moment ». Fermeture comme dans un vrai navigateur (pagehide,
  // donc signal de départ) ; fermer tout le contexte d'un coup ne laisse pas partir ce signal.
  const closed = page.waitForEvent('close');
  await page.close({ runBeforeUnload: true });
  await closed;
  await new Promise((r) => setTimeout(r, 800));
  await context.close();
  const res = await fetch(`${BASE}/api/analytics?view=live`, { headers: { authorization: `Bearer ${ANALYTICS_KEY}` } });
  const after = await res.json();
  assert.ok(!after.visitors.some((v: { user: { email: string } | null }) => v.user?.email === email));
});
