import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { eq } from 'drizzle-orm';
import Stripe from 'stripe';
import { getAuthContext } from '../lib/auth/service.ts';
import { creditStatus } from '../lib/billing/credits.ts';
import {
  applySubscription,
  BillingError,
  changeSubscription,
  confirmCheckout,
  handleWebhook,
  openPortal,
  startCheckout,
} from '../lib/billing/service.ts';
import {
  stripeProvider,
  WebhookSignatureError,
  type BillingProvider,
  type CheckoutSnapshot,
  type PlanPrice,
  type SubscriptionSnapshot,
  type WebhookEvent,
} from '../lib/billing/stripe.ts';
import { PAID_PLANS, type Currency, type PaidPlan } from '../lib/billing/plans.ts';
import { paymentsOpen } from '../lib/billing/status.ts';
import { syncUnlimited } from '../lib/billing/unlimited.ts';
import type { Db } from '../lib/db/client.ts';
import { auditLog, billingAccounts, organizations, simulations } from '../lib/db/schema.ts';
import { ScenarioInputSchema } from '../lib/scenarios/content.ts';
import { createScenario, getPlayableVersion, listScenarios, PlanLimitError } from '../lib/scenarios/service.ts';
import { joinOrg, newUser, testDb } from './helpers.ts';

let db: Db;
let close: () => Promise<void>;
before(async () => ({ db, close } = await testDb()));
after(() => close());

const AMOUNTS: Record<PaidPlan, number> = { standard: 1900, advanced: 4900, premium: 9900 };
function PRICES(currency: Currency): Record<PaidPlan, PlanPrice> {
  const price = (plan: PaidPlan): PlanPrice => ({
    plan,
    priceId: `price_${plan}_${currency}`,
    productId: `prod_${plan}`,
    amount: AMOUNTS[plan],
    currency,
    interval: 'month',
  });
  return { standard: price('standard'), advanced: price('advanced'), premium: price('premium') };
}

// Faux Stripe : garde les clients, sessions et abonnements en mémoire, au format des instantanés.
let fakes = 0;
class FakeStripe implements BillingProvider {
  async setCancelAtPeriodEnd(): Promise<never> {
    throw new Error('non utilisé');
  }
  async listInvoices() {
    return [];
  }
  async paidInvoices() {
    return [];
  }
  readonly prefix = `f${++fakes}`;
  customers: { name: string; email: string; organizationId: string }[] = [];
  checkouts: Parameters<BillingProvider['createCheckout']>[0][] = [];
  sessions = new Map<string, CheckoutSnapshot>();
  subscriptions = new Map<string, SubscriptionSnapshot>();
  failSubscription = false;
  async prices(currency: Currency) {
    return PRICES(currency);
  }
  async createCustomer(input: { name: string; email: string; organizationId: string }) {
    this.customers.push(input);
    return `cus_${this.prefix}_${this.customers.length}`;
  }
  async createCheckout(input: Parameters<BillingProvider['createCheckout']>[0]) {
    this.checkouts.push(input);
    return `https://checkout.stripe.test/${this.checkouts.length}`;
  }
  async getCheckout(id: string) {
    return (
      this.sessions.get(id) ?? {
        organizationId: null,
        customerId: null,
        subscriptionId: null,
      }
    );
  }
  async createPortal() {
    return 'https://billing.stripe.test/portal';
  }
  async getSubscription(id: string) {
    if (this.failSubscription) throw new Error('Stripe indisponible');
    const sub = this.subscriptions.get(id);
    if (!sub) throw new Error(`no such subscription ${id}`);
    return sub;
  }
  async updateSubscription(id: string, _itemId: string, priceId: string, quantity: number) {
    const sub = {
      ...(await this.getSubscription(id)),
      priceId,
      seats: quantity,
      plan: PAID_PLANS.find((p) => priceId.startsWith(`price_${p}_`)) ?? null,
    };
    this.subscriptions.set(id, sub);
    return sub;
  }
  parseWebhook(body: string, signature: string): WebhookEvent {
    if (signature !== 'signature-valide') throw new WebhookSignatureError('invalid');
    return JSON.parse(body) as WebhookEvent;
  }
  // Ce que Stripe crée au paiement : un abonnement actif rattaché au client.
  subscribe(customerId: string, plan: PaidPlan, status = 'active', currency: Currency = 'eur') {
    const id = `sub_${this.prefix}_${this.subscriptions.size + 1}`;
    this.subscriptions.set(id, {
      id,
      customerId,
      status,
      priceId: PRICES(currency)[plan].priceId,
      plan,
      currency,
      itemId: `si_${id}`,
      seats: 1,
      currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000),
      cancelAtPeriodEnd: false,
      organizationId: null,
    });
    return id;
  }
}

const URLS = {
  success: 'https://app.test/billing?checkout={CHECKOUT_SESSION_ID}',
  cancel: 'https://app.test/billing?canceled=1',
};

async function orgPlan(id: string) {
  const [org] = await db.select({ plan: organizations.plan, kind: organizations.kind }).from(organizations).where(eq(organizations.id, id));
  return org;
}

function webhook(fake: FakeStripe, event: WebhookEvent, signature = 'signature-valide') {
  return handleWebhook(db, fake, JSON.stringify(event), signature);
}

test('offre Free : 3 simulations de 5 minutes par mois, pas de création de scénarios (réservée à Pro et Team)', async () => {
  const { auth } = await newUser(db, 'Gaspard');
  const credits = await creditStatus(db, auth.organization);
  assert.equal(credits.plan, 'free');
  assert.equal(credits.monthlyCalls, 3);
  assert.equal(credits.callsLeft, 3);
  assert.equal(credits.maxCallMinutes, 5);
  assert.equal(credits.monthlyCredits, 15);
  assert.equal(credits.dailyGenerations, 0);
  assert.equal(credits.concurrentCalls, 1);
  const input = ScenarioInputSchema.parse({
    meta: {
      title: 'Relance d’un devis',
      summary: 'Relancer un devis envoyé la semaine dernière.',
      industry: 'BTP',
      family: 'follow_up',
      difficulty: 'beginner',
      language: 'fr',
      channel: 'phone',
      estimatedMinutes: 5,
    },
    content: {
      objective: 'Obtenir une date de décision.',
      context: 'Devis envoyé il y a huit jours.',
      offer: {
        name: 'Standard IA',
        description: 'Répond aux appels manqués.',
        price: '49 € / mois',
      },
      prospect: {
        name: 'Sophie Martin',
        role: 'Gérante',
        company: 'Martin Rénovation',
        companySize: '8 salariés',
        personality: 'busy',
        decisionPower: 'decider',
        publicProfile: '',
      },
      need: 'Ne plus rater d’appels.',
      budget: '50 € par mois',
      objections: ['Pas le temps'],
      constraints: [],
      hiddenFacts: ['A déjà un devis concurrent'],
      successCriteria: ['Date de décision obtenue'],
      endConditions: [],
      skillWeights: { closing: 3 },
    },
  });
  await assert.rejects(createScenario(db, auth, input), PlanLimitError);
});

test("offre Free : épuisée après trois appels aboutis dans le mois, même s'il reste des minutes ; un appel échoué ne compte pas", async () => {
  const { auth } = await newUser(db, 'Gilles');
  const [scenario] = await listScenarios(db, auth, { scope: 'catalog', language: 'fr', family: 'cold_call' });
  const playable = (await getPlayableVersion(db, auth, scenario.id))!;
  const call = (status: 'completed' | 'failed', durationSeconds: number, createdAt = new Date()) =>
    db.insert(simulations).values({
      organizationId: auth.organization.id,
      userId: auth.user.id,
      scenarioVersionId: playable.versionId,
      status,
      durationSeconds,
      createdAt,
    });
  // Un appel du mois précédent ne compte pas : les simulations se renouvellent le 1er.
  await call('completed', 60, new Date(Date.UTC(2020, 0, 15)));
  await call('failed', 0);
  await call('completed', 60);
  await call('completed', 60);
  let credits = await creditStatus(db, auth.organization);
  assert.equal(credits.callsLeft, 1);
  assert.equal(credits.remaining, 15, 'aucun débit enregistré : les minutes restent entières');
  await call('completed', 90);
  credits = await creditStatus(db, auth.organization);
  assert.equal(credits.callsUsed, 3);
  assert.equal(credits.callsLeft, 0);
  assert.equal(credits.remaining, 0);
});

test('accès illimité offert : ni essai ni plafond de minutes, droits de Premium, appel toujours borné à 15 minutes', async () => {
  const { auth } = await newUser(db, 'Hector');
  await db.update(organizations).set({ unlimited: true }).where(eq(organizations.id, auth.organization.id));
  const [scenario] = await listScenarios(db, auth, { scope: 'catalog', language: 'fr', family: 'cold_call' });
  const playable = (await getPlayableVersion(db, auth, scenario.id))!;
  for (let i = 0; i < 3; i++) {
    await db.insert(simulations).values({
      organizationId: auth.organization.id,
      userId: auth.user.id,
      scenarioVersionId: playable.versionId,
      status: 'completed',
      durationSeconds: 600,
    });
  }
  const credits = await creditStatus(db, auth.organization);
  assert.equal(credits.plan, 'free');
  assert.equal(credits.unlimited, true);
  assert.equal(credits.callsUsed, null);
  assert.equal(credits.callsLeft, null);
  assert.ok(credits.remaining > 100_000);
  assert.equal(credits.maxCallMinutes, 15);
  assert.equal(credits.privateScenarios, null);
  assert.equal(credits.teamSpace, true);
  // Un espace ordinaire n'en profite pas.
  const other = await newUser(db, 'Inès');
  assert.equal((await creditStatus(db, other.auth.organization)).unlimited, false);
});

test('accès illimité : recopié depuis la liste des e-mails pour les espaces possédés, retiré quand l’e-mail sort de la liste', async () => {
  const owner = await newUser(db, 'Jules');
  const member = await joinOrg(db, owner.auth.organization.id, 'member', 'Katia');
  const unlimited = async (id: string) => (await db.select({ u: organizations.unlimited }).from(organizations).where(eq(organizations.id, id)))[0].u;
  // Simple membre de l'espace : sa présence dans la liste n'ouvre rien.
  await syncUnlimited(db, [member.user.email]);
  assert.equal(await unlimited(owner.auth.organization.id), false);
  await syncUnlimited(db, [owner.email.toUpperCase()]);
  assert.equal(await unlimited(owner.auth.organization.id), true);
  await syncUnlimited(db, []);
  assert.equal(await unlimited(owner.auth.organization.id), false);
});

test('paiement : seuls propriétaire et administrateurs passent en caisse ; une offre solo refuse un espace à plusieurs', async () => {
  const fake = new FakeStripe();
  const owner = await newUser(db, 'Hélène');
  const member = await joinOrg(db, owner.auth.organization.id, 'member', 'Igor');
  const manager = await joinOrg(db, owner.auth.organization.id, 'manager', 'Jade');
  for (const auth of [member, manager]) {
    await assert.rejects(startCheckout(db, fake, auth, 'standard', URLS, 'fr'), (e) => e instanceof BillingError && e.code === 'forbidden');
  }
  // Trois personnes dans l'espace : seule l'offre Team (espace équipe) convient, avec 3 utilisateurs au moins.
  for (const plan of ['standard', 'advanced'] as const) {
    await assert.rejects(startCheckout(db, fake, owner.auth, plan, URLS, 'fr'), (e) => e instanceof BillingError && e.code === 'too_many_members');
  }
  await assert.rejects(startCheckout(db, fake, owner.auth, 'premium', URLS, 'fr', 2), (e) => e instanceof BillingError && e.code === 'too_many_members');
  const url = await startCheckout(db, fake, owner.auth, 'premium', URLS, 'fr');
  assert.equal(url, 'https://checkout.stripe.test/1');
  assert.equal(fake.checkouts[0].price.priceId, 'price_premium_usd');
  assert.equal(fake.checkouts[0].quantity, 3, 'Team : un utilisateur payé par membre ou invitation en cours');
  assert.equal(fake.checkouts[0].organizationId, owner.auth.organization.id);
  // Un seul client Stripe par organisation, même après plusieurs passages en caisse.
  await startCheckout(db, fake, owner.auth, 'premium', URLS, 'fr');
  assert.equal(fake.customers.length, 1);
  assert.equal(fake.customers[0].email, owner.email);
  await assert.rejects(openPortal(db, fake, member, URLS.cancel, 'fr'), (e) => e instanceof BillingError && e.code === 'forbidden');
});

test('webhook : un abonnement test ouvre réellement les droits, une seule fois, puis la résiliation les retire', async () => {
  const fake = new FakeStripe();
  const { auth } = await newUser(db, 'Karim');
  await startCheckout(db, fake, auth, 'standard', URLS, 'fr');
  const [account] = await db.select().from(billingAccounts).where(eq(billingAccounts.organizationId, auth.organization.id));
  const subId = fake.subscribe(account.stripeCustomerId, 'standard');

  await assert.rejects(
    webhook(
      fake,
      {
        id: 'evt_1',
        type: 'customer.subscription.created',
        subscriptionId: subId,
      },
      'fausse',
    ),
    WebhookSignatureError,
  );
  assert.equal((await orgPlan(auth.organization.id)).plan, 'free', 'signature invalide : aucun droit ouvert');

  assert.equal(
    await webhook(fake, {
      id: 'evt_1',
      type: 'customer.subscription.created',
      subscriptionId: subId,
    }),
    'applied',
  );
  assert.equal((await orgPlan(auth.organization.id)).plan, 'standard');
  const fresh = (await getAuthContext(db, (await newSessionToken(auth)) ?? ''))!;
  const starter = await creditStatus(db, fresh.organization);
  assert.equal(starter.monthlyCalls, 30);
  assert.equal(starter.callsLeft, 30);
  assert.equal(
    await webhook(fake, {
      id: 'evt_1',
      type: 'customer.subscription.created',
      subscriptionId: subId,
    }),
    'duplicate',
  );

  // Stripe en panne au moment du webhook : l'événement est rejoué plus tard et traité.
  fake.subscriptions.set(subId, {
    ...fake.subscriptions.get(subId)!,
    status: 'canceled',
  });
  fake.failSubscription = true;
  await assert.rejects(
    webhook(fake, {
      id: 'evt_2',
      type: 'customer.subscription.deleted',
      subscriptionId: subId,
    }),
  );
  fake.failSubscription = false;
  assert.equal(
    await webhook(fake, {
      id: 'evt_2',
      type: 'customer.subscription.deleted',
      subscriptionId: subId,
    }),
    'applied',
  );
  assert.equal((await orgPlan(auth.organization.id)).plan, 'free');
  const logs = await db.select().from(auditLog).where(eq(auditLog.organizationId, auth.organization.id));
  assert.ok(logs.some((l) => l.action === 'billing.subscription_synced'));
});

// Session neuve du même compte : le contexte relit l'offre en base.
async function newSessionToken(auth: { user: { email: string } }) {
  const { logIn } = await import('../lib/auth/service.ts');
  return (await logIn(db, auth.user.email, 'motdepasse-solide'))?.token;
}

test("webhook : la fin d'un ancien abonnement ne retire pas les droits du nouveau", async () => {
  const fake = new FakeStripe();
  const { auth } = await newUser(db, 'Léon');
  await startCheckout(db, fake, auth, 'standard', URLS, 'fr');
  const [account] = await db.select().from(billingAccounts).where(eq(billingAccounts.organizationId, auth.organization.id));
  const oldSub = fake.subscribe(account.stripeCustomerId, 'standard', 'canceled');
  const newSub = fake.subscribe(account.stripeCustomerId, 'standard');
  await webhook(fake, {
    id: `evt_${newSub}`,
    type: 'customer.subscription.created',
    subscriptionId: newSub,
  });
  assert.equal(
    await webhook(fake, {
      id: `evt_${oldSub}`,
      type: 'customer.subscription.deleted',
      subscriptionId: oldSub,
    }),
    'ignored',
  );
  assert.equal((await orgPlan(auth.organization.id)).plan, 'standard');
});

test("retour de paiement : seule la session de sa propre organisation active l'offre", async () => {
  const fake = new FakeStripe();
  const a = await newUser(db, 'Manon');
  const b = await newUser(db, 'Nils');
  await startCheckout(db, fake, a.auth, 'standard', URLS, 'fr');
  const [account] = await db.select().from(billingAccounts).where(eq(billingAccounts.organizationId, a.auth.organization.id));
  const subId = fake.subscribe(account.stripeCustomerId, 'standard');
  fake.sessions.set('cs_test_a', {
    organizationId: a.auth.organization.id,
    customerId: account.stripeCustomerId,
    subscriptionId: subId,
  });
  assert.equal(await confirmCheckout(db, fake, b.auth, 'cs_test_a'), false);
  assert.equal((await orgPlan(b.auth.organization.id)).plan, 'free');
  assert.equal(await confirmCheckout(db, fake, a.auth, 'cs_test_a'), true);
  assert.equal((await orgPlan(a.auth.organization.id)).plan, 'standard');
});

test('monnaie : toujours en dollars, quelle que soit la langue ; Starter et Pro à 1 utilisateur', async () => {
  const fake = new FakeStripe();
  const fr = await newUser(db, 'Quentin');
  const en = await newUser(db, 'Rose');
  await startCheckout(db, fake, fr.auth, 'premium', URLS, 'fr', 4);
  await startCheckout(db, fake, en.auth, 'advanced', URLS, 'en', 4);
  assert.deepEqual(
    fake.checkouts.map((c) => [c.price.priceId, c.price.amount, c.quantity, c.locale]),
    [
      ['price_premium_usd', 9900, 4, 'fr'],
      ['price_advanced_usd', 4900, 1, 'en'],
    ],
  );
});

test("changement d'offre : Starter vers Team au prorata dans la monnaie de l'abonnement, retour refusé tant que l'équipe compte plusieurs membres", async () => {
  const fake = new FakeStripe();
  const owner = await newUser(db, 'Oscar');
  await startCheckout(db, fake, owner.auth, 'standard', URLS, 'en');
  const [account] = await db.select().from(billingAccounts).where(eq(billingAccounts.organizationId, owner.auth.organization.id));
  const subId = fake.subscribe(account.stripeCustomerId, 'standard', 'active', 'usd');
  await applySubscription(db, fake.subscriptions.get(subId)!);
  // Interface passée en français entre-temps : l'abonnement reste en dollars.
  await changeSubscription(db, fake, owner.auth, 'premium', 'fr');
  assert.equal(fake.subscriptions.get(subId)!.priceId, 'price_premium_usd');
  const org = await orgPlan(owner.auth.organization.id);
  assert.deepEqual(org, { plan: 'premium', kind: 'team' });
  const credits = await creditStatus(db, {
    id: owner.auth.organization.id,
    plan: org.plan,
  });
  assert.equal(credits.seats, 2, 'Team : 2 utilisateurs au moins');
  assert.equal(credits.monthlyCalls, null, 'simulations illimitées sous fair-use');
  assert.equal(credits.monthlyCredits, 1200);
  // Passer à 5 utilisateurs : quantité de l'abonnement et droits de l'espace suivent.
  await changeSubscription(db, fake, owner.auth, 'premium', 'fr', 5);
  assert.equal(fake.subscriptions.get(subId)!.seats, 5);
  assert.equal((await creditStatus(db, { id: owner.auth.organization.id, plan: 'premium' })).seats, 5);
  await joinOrg(db, owner.auth.organization.id, 'member', 'Pia');
  await assert.rejects(changeSubscription(db, fake, owner.auth, 'advanced', 'fr'), (e) => e instanceof BillingError && e.code === 'too_many_members');
});

test('vrai client Stripe : la signature du webhook est vérifiée sur le corps brut', () => {
  const secret = 'whsec_test_secret';
  const provider = stripeProvider('sk_test_fake', secret);
  const stripe = new Stripe('sk_test_fake');
  const payload = JSON.stringify({
    id: 'evt_test_1',
    object: 'event',
    type: 'checkout.session.completed',
    data: {
      object: {
        object: 'checkout.session',
        id: 'cs_test_1',
        mode: 'subscription',
        subscription: 'sub_123',
      },
    },
  });
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
  assert.deepEqual(provider.parseWebhook(payload, header), {
    id: 'evt_test_1',
    type: 'checkout.session.completed',
    subscriptionId: 'sub_123',
  });
  assert.throws(() => provider.parseWebhook(payload.replace('sub_123', 'sub_999'), header), WebhookSignatureError);
  const other = stripe.webhooks.generateTestHeaderString({
    payload,
    secret: 'whsec_autre',
  });
  assert.throws(() => provider.parseWebhook(payload, other), WebhookSignatureError);
});

test('paiement en ligne : « bientôt disponible » tant que la clé Stripe manque, ouvert dès qu’elle est posée', () => {
  const saved = process.env.STRIPE_SECRET_KEY;
  try {
    delete process.env.STRIPE_SECRET_KEY;
    assert.equal(paymentsOpen(), false);
    process.env.STRIPE_SECRET_KEY = '   ';
    assert.equal(paymentsOpen(), false, 'une clé vide ne compte pas');
    process.env.STRIPE_SECRET_KEY = 'sk_test_123';
    assert.equal(paymentsOpen(), true);
  } finally {
    if (saved === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = saved;
  }
});
