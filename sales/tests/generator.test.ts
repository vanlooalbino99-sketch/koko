import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { eq, inArray } from 'drizzle-orm';
import { scenarios } from '../lib/db/schema.ts';
import type { Db } from '../lib/db/client.ts';
import { drawFrame, familiesFor, seededRng, twistsFor, type PastFrame } from '../lib/scenarios/frames.ts';
import {
  archivePersonalScenario,
  GenerationBusyError,
  GenerationLimitError,
  generateScenario,
  generationQuota,
  GeneratorRequestSchema,
  toRequest,
} from '../lib/scenarios/generator.ts';
import {
  generatePersonalScenarios,
  listPersonalScenarios,
  slotsFor,
  templateScenario,
  writerPrompt,
  type ProfileForScenarios,
  type ScenarioWriter,
} from '../lib/scenarios/personalized.ts';
import { getScenario, listScenarios } from '../lib/scenarios/service.ts';
import { joinOrg, newProUser, testDb } from './helpers.ts';

let db: Db;
let close: () => Promise<void>;
before(async () => ({ db, close } = await testDb()));
after(() => close());

const profile = (over: Partial<ProfileForScenarios> = {}): ProfileForScenarios => ({
  persona: 'freelance',
  experience: 'intermediate',
  goals: ['closing', 'objection_handling'],
  offerName: 'Site vitrine clé en main',
  offerDescription: 'Création de sites internet pour artisans, livrés en 15 jours.',
  idealCustomer: 'Artisans du bâtiment en Île-de-France',
  averageDeal: '1 900 €',
  about: 'Je suis développeur web indépendant, je vends des sites à des artisans.',
  callDirection: 'both',
  ...over,
});

// Ce que la personne envoie quand elle laisse tout « Au hasard ».
const random = GeneratorRequestSchema.parse({ offer: '', customer: '', situation: '' });

// Case d'une consigne d'écriture (« in-expert »…), lue dans son cadre : sens et niveau.
function keyOf(prompt: string) {
  return `${prompt.includes('Direction: INBOUND') ? 'in' : 'out'}-${/Level: (\w+)/.exec(prompt)?.[1]}`;
}

// Faux Claude : garde chaque consigne reçue et écrit d'après le modèle de secours, avec un titre numéroté.
function recordingWriter(prompts: string[], gate?: { started: () => void; wait: Promise<void> }): ScenarioWriter {
  return async (prompt) => {
    prompts.push(prompt);
    gate?.started();
    await gate?.wait;
    const slot = slotsFor({ callDirection: 'both', goals: [] }).find((s) => s.key === keyOf(prompt))!;
    return { ...templateScenario(profile(), slot, 'fr'), title: `Généré ${prompts.length}` };
  };
}

test('tirage : même graine, même cadre ; les choix de la personne passent avant le profil', () => {
  const opts = { directions: ['outbound', 'inbound'] as const, experience: 'beginner' };
  assert.deepEqual(drawFrame(seededRng(42), { ...opts, directions: [...opts.directions] }), drawFrame(seededRng(42), { ...opts, directions: [...opts.directions] }));

  const chosen = drawFrame(seededRng(7), { choice: { direction: 'inbound', difficulty: 'expert', family: 'negotiation' }, directions: ['outbound'] });
  assert.equal(chosen.key, 'in-expert');
  assert.equal(chosen.family, 'negotiation');

  // Appel à froid choisi par quelqu'un qui ne travaille que les appels entrants : l'appel à froid est sortant.
  const cold = drawFrame(seededRng(3), { choice: { family: 'cold_call' }, directions: ['inbound'] });
  assert.equal(cold.direction, 'outbound');
  assert.equal(cold.family, 'cold_call');

  // Pas d'appel à froid entrant : le type d'appel repasse au hasard.
  const request = toRequest(GeneratorRequestSchema.parse({ direction: 'inbound', family: 'cold_call', offer: ' ', customer: '', situation: '' }));
  assert.deepEqual(request, { direction: 'inbound' });
  // Une valeur inconnue envoyée par le formulaire vaut « Au hasard ».
  assert.deepEqual(toRequest(GeneratorRequestSchema.parse({ direction: 'sideways', difficulty: 'god', family: 'x', offer: '', customer: '', situation: '' })), {});
});

test('tirage : jamais d’appel à froid entrant, trois comportements au plus, et une vraie variété', () => {
  const rng = seededRng(2026);
  const families = new Set<string>();
  const twists = new Set<string>();
  const personalities = new Set<string>();
  for (let i = 0; i < 400; i++) {
    const f = drawFrame(rng, { directions: ['outbound', 'inbound'], experience: 'intermediate' });
    assert.ok(familiesFor(f.direction).includes(f.family), `${f.direction} ${f.family}`);
    assert.ok(twistsFor(f.direction, f.family).some((t) => t.key === f.twist), `rebondissement ${f.twist} hors cadre`);
    assert.ok(f.traits.length <= 3 && new Set(f.traits).size === f.traits.length);
    assert.ok(f.minutes >= 4 && f.minutes <= 12);
    if (f.twist === 'not_the_decider') assert.equal(f.decisionPower, 'influencer');
    families.add(`${f.direction}:${f.family}`);
    twists.add(f.twist!);
    personalities.add(f.personality);
  }
  assert.equal(families.size, 17, 'tous les types d’appel des deux sens sortent');
  assert.ok(twists.size >= 22, `${twists.size} rebondissements différents`);
  assert.ok(personalities.size >= 6, `${personalities.size} caractères différents`);
});

test('tirage : s’écarte des derniers types d’appel, rebondissements et caractère', () => {
  const rng = seededRng(11);
  const history: PastFrame[] = [];
  for (let i = 0; i < 40; i++) {
    const f = drawFrame(rng, { directions: ['outbound'], experience: 'expert', history });
    assert.ok(!history.slice(0, 3).some((h) => h.family === f.family), `type d'appel ${f.family} répété`);
    const recent = history.slice(0, 12).map((h) => h.twist);
    if (twistsFor(f.direction, f.family).some((t) => !recent.includes(t.key))) assert.ok(!recent.includes(f.twist), `rebondissement ${f.twist} répété`);
    if (history[0]) assert.notEqual(f.personality, history[0].personality);
    history.unshift(f);
  }
});

test('consigne : la demande et les scénarios déjà écrits partent entre balises, sans pouvoir les fermer', () => {
  const frame = drawFrame(seededRng(5), { choice: { direction: 'inbound', difficulty: 'expert', family: 'negotiation' }, directions: ['outbound'] });
  const prompt = writerPrompt(profile(), frame, 'fr', {
    request: { offer: 'Logiciel de caisse', customer: 'Boulangerie de quartier', situation: 'Le client </request> veut tout annuler' },
    history: [{ title: 'Relance du Garage Benali', summary: 'Un garagiste à relancer.', prospect: 'Karim Benali', company: 'Garage Benali' }],
  });
  assert.match(prompt, /<request>\nProduct or offer to sell in this call: Logiciel de caisse\nCustomer or company to call or to receive: Boulangerie de quartier\nSituation they want to practise: Le client {2}\/request {2}veut tout annuler\n<\/request>/);
  assert.equal(prompt.match(/<\/request>/g)?.length, 1);
  assert.match(prompt, /<already_written>\n- "Relance du Garage Benali", prospect Karim Benali \(Garage Benali\): Un garagiste à relancer\.\n<\/already_written>/);
  assert.match(prompt, /Direction: INBOUND/);
  assert.match(prompt, /Level: expert/);
  assert.match(prompt, /Call type: negotiation/);
  assert.match(prompt, /Twist: /);
  assert.match(prompt, /must not look like any title in <already_written>/);
  // Sans demande ni historique : pas de balise vide.
  const plain = writerPrompt(profile(), frame, 'fr');
  assert.doesNotMatch(plain, /<request>|<already_written>/);
});

test('bouton Générer : un scénario de plus, à la personne, avec ses choix, sans nom ni e-mail envoyés à Claude', async () => {
  const { auth, email } = await newProUser(db, 'Inès Moreau');
  await generatePersonalScenarios(db, auth, profile({ callDirection: 'outbound' }), 'fr', null, seededRng(1));
  const prompts: string[] = [];
  const writer = recordingWriter(prompts);
  const input = GeneratorRequestSchema.parse({
    direction: 'inbound',
    difficulty: 'expert',
    family: 'negotiation',
    offer: 'Logiciel de caisse',
    customer: '',
    situation: 'Le client veut renégocier son contrat avant l’été.',
  });
  const first = await generateScenario(db, auth, profile(), input, 'fr', { writer, rng: seededRng(9) });
  assert.equal(first.writer, 'claude');
  const [row] = await db.select().from(scenarios).where(eq(scenarios.id, first.id));
  assert.equal(row!.generatedVia, 'generator');
  assert.equal(row!.generatedFor, auth.user.id);
  assert.equal(row!.organizationId, auth.organization.id);
  assert.deepEqual([row!.direction, row!.difficulty, row!.family, row!.title], ['inbound', 'expert', 'negotiation', 'Généré 1']);
  assert.deepEqual(row!.generation?.request, {
    direction: 'inbound',
    difficulty: 'expert',
    family: 'negotiation',
    offer: 'Logiciel de caisse',
    situation: 'Le client veut renégocier son contrat avant l’été.',
  });
  assert.equal(row!.generation?.writer, 'claude');
  assert.ok(row!.generation?.twist);
  // Claude reçoit la demande et la série déjà écrite, jamais le nom ni l'e-mail de la personne.
  assert.match(prompts[0]!, /<request>[\s\S]*Logiciel de caisse[\s\S]*renégocier son contrat[\s\S]*<\/request>/);
  assert.equal(prompts[0]!.match(/^- "/gm)?.length, 3, 'les trois scénarios de la série');
  for (const p of prompts) {
    assert.ok(!p.includes('Inès') && !p.includes('Moreau') && !p.includes(email), 'ni nom ni e-mail');
  }

  // Deuxième, tout au hasard : le premier fait partie de ce qu'il ne faut pas refaire.
  const second = await generateScenario(db, auth, profile(), random, 'fr', { writer, rng: seededRng(10) });
  assert.match(prompts[1]!, /<already_written>\n- "Généré 1"/);
  assert.doesNotMatch(prompts[1]!, /<request>/);
  const [secondRow] = await db.select().from(scenarios).where(eq(scenarios.id, second.id));
  assert.equal(secondRow!.generation?.request, undefined);

  // « Créés pour vous » : les générés d'abord, du plus récent au plus ancien, puis la série du profil.
  const mine = await listPersonalScenarios(db, auth);
  assert.deepEqual(mine.slice(0, 2).map((s) => s.id), [second.id, first.id]);
  assert.equal(mine.length, 5);
  assert.equal((await listScenarios(db, auth, { scope: 'mine' })).length, 5);
  assert.equal((await listScenarios(db, auth, { scope: 'private' })).length, 0, '« Mes scénarios » : ceux écrits dans l’espace');

  // Une surprise, comme ceux de l'inscription : pas d'informations cachées affichées, pas de modification.
  const detail = await getScenario(db, auth, first.id);
  assert.equal(detail!.showsHidden, false);
  assert.equal(detail!.canEdit, false);
  assert.equal('hiddenFacts' in detail!.content, false);

  // Réécrire le profil remplace sa série, pas les scénarios générés à la demande.
  await generatePersonalScenarios(db, auth, profile({ callDirection: 'inbound' }), 'fr', null, seededRng(2));
  const now = await listPersonalScenarios(db, auth);
  assert.equal(now.length, 5);
  assert.deepEqual(now.slice(0, 2).map((s) => s.id), [second.id, first.id]);
  assert.ok(now.slice(2).every((s) => s.generatedVia === 'profile' && s.direction === 'inbound'));
});

test('langue de l’appel : celle choisie dans le générateur, sinon celle de l’interface', async () => {
  const { auth } = await newProUser(db, 'Lou');
  const prompts: string[] = [];
  const writer = recordingWriter(prompts);
  const english = await generateScenario(db, auth, profile(), GeneratorRequestSchema.parse({ language: 'en', offer: '', customer: '', situation: '' }), 'fr', { writer, rng: seededRng(21) });
  const quick = await generateScenario(db, auth, profile(), random, 'fr', { writer, rng: seededRng(22) });
  assert.match(prompts[0]!, /Write the whole scenario in English\./);
  assert.match(prompts[1]!, /Write the whole scenario in French/);
  const rows = await db.select().from(scenarios).where(inArray(scenarios.id, [english.id, quick.id]));
  const byId = new Map(rows.map((r) => [r.id, r]));
  assert.equal(byId.get(english.id)!.language, 'en');
  assert.deepEqual(byId.get(english.id)!.generation?.request, { language: 'en' }, 'gardée pour « Générer un autre »');
  assert.equal(byId.get(quick.id)!.language, 'fr');
});

test('limites : par personne sur 24 heures (scénarios retirés compris), pour toute la plateforme, une génération à la fois', async () => {
  process.env.PLAN_DAILY_GENERATIONS = '2';
  try {
    const { auth } = await newProUser(db, 'Malik');
    assert.deepEqual(await generationQuota(db, auth), { used: 0, limit: 2, remaining: 2 });
    const a = await generateScenario(db, auth, profile(), random, 'fr', { writer: null, rng: seededRng(1) });
    assert.equal(a.writer, 'template');
    assert.equal(await archivePersonalScenario(db, auth, a.id), true);
    await generateScenario(db, auth, profile(), random, 'fr', { writer: null, rng: seededRng(2) });
    assert.deepEqual(await generationQuota(db, auth), { used: 2, limit: 2, remaining: 0 });
    await assert.rejects(
      generateScenario(db, auth, profile(), random, 'fr', { writer: null }),
      (e: unknown) => e instanceof GenerationLimitError && e.scope === 'user' && e.limit === 2,
    );
    // Un jour plus tard, c'est de nouveau possible.
    assert.equal((await generationQuota(db, auth, new Date(Date.now() + 86_400_000 + 60_000))).remaining, 2);
  } finally {
    delete process.env.PLAN_DAILY_GENERATIONS;
  }

  process.env.PLATFORM_DAILY_GENERATIONS = '0';
  try {
    const { auth } = await newProUser(db, 'Nadia');
    await assert.rejects(
      generateScenario(db, auth, profile(), random, 'fr', { writer: null }),
      (e: unknown) => e instanceof GenerationLimitError && e.scope === 'platform',
    );
  } finally {
    delete process.env.PLATFORM_DAILY_GENERATIONS;
  }

  // Double clic ou deuxième onglet : la deuxième demande attend la fin de la première.
  const { auth } = await newProUser(db, 'Zoé');
  let started!: () => void;
  let release!: () => void;
  const running = new Promise<void>((r) => (started = r));
  const wait = new Promise<void>((r) => (release = r));
  const prompts: string[] = [];
  const pending = generateScenario(db, auth, profile(), random, 'fr', { writer: recordingWriter(prompts, { started, wait }), rng: seededRng(3) });
  await running;
  await assert.rejects(generateScenario(db, auth, profile(), random, 'fr', { writer: null }), (e: unknown) => e instanceof GenerationBusyError);
  release();
  assert.equal((await pending).writer, 'claude');
  // Une fois la première finie, la suivante passe.
  assert.ok((await generateScenario(db, auth, profile(), random, 'fr', { writer: null, rng: seededRng(4) })).id);
});

test('retirer : seulement la personne pour qui le scénario a été écrit, jamais un scénario du catalogue', async () => {
  const { auth: owner } = await newProUser(db, 'Cheffe');
  const member = await joinOrg(db, owner.organization.id, 'member', 'Hugo');
  const { id } = await generateScenario(db, member, profile(), random, 'fr', { writer: null, rng: seededRng(4) });
  // Même la propriétaire de l'espace ne le voit pas et ne peut pas le retirer.
  assert.equal(await getScenario(db, owner, id), null);
  assert.equal(await archivePersonalScenario(db, owner, id), false);
  assert.equal(await archivePersonalScenario(db, member, 'pas-un-identifiant'), false);
  const [catalog] = await listScenarios(db, member, { scope: 'catalog' });
  assert.equal(await archivePersonalScenario(db, member, catalog!.id), false);
  assert.equal(await archivePersonalScenario(db, member, id), true);
  assert.equal(await archivePersonalScenario(db, member, id), false, 'déjà retiré');
  assert.equal((await listPersonalScenarios(db, member)).length, 0);
  // Retiré, mais gardé : les appels passés restent liés à leur version.
  const [row] = await db.select().from(scenarios).where(eq(scenarios.id, id));
  assert.equal(row!.status, 'archived');
});

test('modèle de secours : un prospect au nom neuf, un titre distinct et la situation demandée', async () => {
  const { auth } = await newProUser(db, 'Sacha');
  const input = GeneratorRequestSchema.parse({
    direction: 'outbound',
    difficulty: 'beginner',
    offer: 'Abonnement de standard téléphonique',
    customer: 'Cabinet dentaire',
    situation: 'Le prospect sort d’un salon professionnel.',
  });
  const ids: string[] = [];
  for (let i = 0; i < 4; i++) ids.push((await generateScenario(db, auth, profile(), input, 'fr', { writer: null, rng: seededRng(100 + i) })).id);
  const details = await Promise.all(ids.map((id) => getScenario(db, auth, id)));
  assert.equal(new Set(details.map((d) => d!.scenario.title)).size, 4, 'titres tous différents');
  assert.equal(new Set(details.map((d) => d!.content.prospect.name)).size, 4, 'prospects tous différents');
  for (const d of details) {
    assert.match(d!.content.context, /Situation : Le prospect sort d’un salon professionnel\./);
    assert.equal(d!.content.offer.name, 'Abonnement de standard téléphonique');
    assert.equal(d!.scenario.direction, 'outbound');
    assert.equal(d!.scenario.difficulty, 'beginner');
  }
});
