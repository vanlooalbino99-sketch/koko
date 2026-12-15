// Offres et limites (grille du 15 décembre 2026, en dollars) : Free $0, Starter $19, Pro $49, Team $99 par
// utilisateur, Enterprise sur devis. Chaque offre se compte en simulations (appels) par mois ; les minutes
// (1 crédit = 1 minute, analyse comprise) restent un plafond de fair-use qui protège la facture voix.
// Les quantités se règlent par variables d'environnement ; les prix affichés viennent de Stripe.

// Clés internes conservées en base : free = Free, standard = Starter, advanced = Pro, premium = Team.
// L'offre Enterprise est sur devis (hors Stripe).
export const PLANS = ['free', 'standard', 'advanced', 'premium'] as const;
export type Plan = (typeof PLANS)[number];
export const PAID_PLANS = ['standard', 'advanced', 'premium'] as const;
export type PaidPlan = (typeof PAID_PLANS)[number];
export function isOneOfPaid(value: string | null | undefined): value is PaidPlan {
  return (PAID_PLANS as readonly string[]).includes(value ?? '');
}

// Mise en avant sur la page des offres.
export const RECOMMENDED_PLAN: PaidPlan = 'advanced';

// Les offres se vendent en dollars américains, quelle que soit la langue. L'euro reste reconnu pour les
// abonnements souscrits avant le 15 décembre 2026.
export const CURRENCIES = ['eur', 'usd'] as const;
export type Currency = (typeof CURRENCIES)[number];
export const SALES_CURRENCY: Currency = 'usd';
export function currencyFor(locale?: 'fr' | 'en'): Currency {
  void locale;
  return SALES_CURRENCY;
}

// Team se facture par utilisateur : au moins 2, au plus TEAM_MAX_SEATS (50 par défaut, au-delà : Enterprise).
export const TEAM_MIN_SEATS = 2;
export function teamMaxSeats(): number {
  return Math.max(TEAM_MIN_SEATS, envInt('TEAM_MAX_SEATS', 50));
}
export function clampTeamSeats(n: number): number {
  return Math.min(teamMaxSeats(), Math.max(TEAM_MIN_SEATS, Math.floor(Number.isFinite(n) ? n : TEAM_MIN_SEATS)));
}

// Durée maximale d'un appel, quel que soit le scénario : borne le coût d'une seule simulation.
export const MAX_CALL_MINUTES = 15;

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
}

export type PlanLimits = {
  // Crédits (minutes) du mois civil : plafond de fair-use, jamais mis en avant.
  monthlyCredits: number;
  // Simulations (appels) possibles par mois civil ; null = illimitées sous fair-use (plafond monthlyCredits).
  monthlyCalls: number | null;
  // Durée maximale d'un appel de cette offre.
  maxCallMinutes: number;
  // Membres de l'espace, invitations en attente comprises.
  seats: number;
  // Appels simultanés dans l'organisation.
  concurrentCalls: number;
  // Scénarios privés actifs ; null = sans limite.
  privateScenarios: number | null;
  // Invitations, rôles et tableau de l'équipe.
  teamSpace: boolean;
  // Scénarios écrits par Claude avec le bouton « Générer », par personne et par 24 heures (coût Anthropic).
  dailyGenerations: number;
};

// Générations par personne et par 24 heures : réservées aux offres qui créent des scénarios (Pro et Team).
// FREE_… et STARTER_… (0 par défaut) n'existent que pour ouvrir ces outils hors grille (tests de bout en bout).
const PAID_GENERATIONS = () => envInt('PLAN_DAILY_GENERATIONS', 25);
const FREE_GENERATIONS = () => envInt('FREE_DAILY_GENERATIONS', 0);
const FREE_SCENARIOS = () => envInt('FREE_PRIVATE_SCENARIOS', 0);
const STARTER_GENERATIONS = () => envInt('STARTER_DAILY_GENERATIONS', 0);
const STARTER_SCENARIOS = () => envInt('STARTER_PRIVATE_SCENARIOS', 0);
// Fair-use des offres illimitées : minutes par mois (par utilisateur pour Team).
const FAIR_USE_MINUTES = () => envInt('PLAN_FAIR_USE_MINUTES', 600);

// seats : utilisateurs payés de l'offre Team (quantité de l'abonnement Stripe). Ignoré pour les autres offres.
export function planLimits(plan: Plan, seats?: number | null): PlanLimits {
  if (plan === 'standard') {
    // Starter : 30 simulations par mois, appels entrants et sortants, feedback IA, transcriptions.
    const calls = envInt('PLAN_STARTER_CALLS', 30);
    const minutes = Math.max(1, envInt('PLAN_STARTER_CALL_MINUTES', 10));
    return {
      monthlyCalls: calls,
      monthlyCredits: calls * minutes,
      maxCallMinutes: minutes,
      seats: 1,
      concurrentCalls: 1,
      privateScenarios: STARTER_SCENARIOS(),
      teamSpace: false,
      dailyGenerations: STARTER_GENERATIONS(),
    };
  }
  if (plan === 'advanced') {
    // Pro : simulations illimitées sous fair-use, scénarios personnalisés.
    return {
      monthlyCalls: null,
      monthlyCredits: FAIR_USE_MINUTES(),
      maxCallMinutes: MAX_CALL_MINUTES,
      seats: 1,
      concurrentCalls: 1,
      privateScenarios: null,
      teamSpace: false,
      dailyGenerations: PAID_GENERATIONS(),
    };
  }
  if (plan === 'premium') {
    // Team : tout Pro, par utilisateur, avec l'espace manager.
    // Sans abonnement Stripe (droits ouverts à la main) : PLAN_PREMIUM_SEATS utilisateurs, 10 par défaut.
    const n = seats == null ? Math.max(TEAM_MIN_SEATS, envInt('PLAN_PREMIUM_SEATS', 10)) : clampTeamSeats(seats);
    return {
      monthlyCalls: null,
      monthlyCredits: FAIR_USE_MINUTES() * n,
      maxCallMinutes: MAX_CALL_MINUTES,
      seats: n,
      concurrentCalls: Math.min(n, 5),
      privateScenarios: null,
      teamSpace: true,
      dailyGenerations: PAID_GENERATIONS(),
    };
  }
  // Free : 3 simulations par mois, de 5 minutes au plus.
  const calls = envInt('FREE_MONTHLY_CALLS', 3);
  const minutes = Math.max(1, envInt('FREE_CALL_MINUTES', 5));
  return {
    monthlyCalls: calls,
    monthlyCredits: calls * minutes,
    maxCallMinutes: minutes,
    seats: 1,
    concurrentCalls: 1,
    privateScenarios: FREE_SCENARIOS(),
    teamSpace: false,
    dailyGenerations: FREE_GENERATIONS(),
  };
}

// Accès illimité offert (organizations.unlimited) : les droits de Premium, sans plafond de minutes. Le plafond technique
// d'un appel et les garde-fous de la plateforme restent en place.
export const UNLIMITED_CREDITS = 1_000_000;
export function unlimitedLimits(): PlanLimits {
  return { ...planLimits('premium'), monthlyCredits: UNLIMITED_CREDITS, dailyGenerations: envInt('UNLIMITED_DAILY_GENERATIONS', 100) };
}

// Garde-fous de la plateforme, au-dessus de toutes les organisations : ils protègent la facture
// ElevenLabs et Anthropic de l'éditeur si l'usage s'emballe.
export function platformLimits() {
  return {
    monthlyMinutes: envInt('PLATFORM_MONTHLY_MINUTES', 250),
    dailyAnalyses: envInt('PLATFORM_DAILY_ANALYSES', 100),
    // Scénarios écrits avec le bouton « Générer », toutes organisations confondues, par 24 heures.
    dailyGenerations: envInt('PLATFORM_DAILY_GENERATIONS', 500),
  };
}

// Prix créés dans Stripe si aucun identifiant de prix n'est fourni (en cents, TTC). Team : prix par utilisateur
// (quantité de l'abonnement = nombre d'utilisateurs). Une clé de recherche par offre et par monnaie.
export const DEFAULT_PRICES: Record<PaidPlan, { amount: number; name: string }> = {
  standard: { amount: envInt('PLAN_STARTER_PRICE_CENTS', 1900), name: 'Blackstart AI Closer Pro · Starter' },
  advanced: { amount: envInt('PLAN_PRO_PRICE_CENTS', 4900), name: 'Blackstart AI Closer Pro · Pro' },
  premium: { amount: envInt('PLAN_TEAM_PRICE_CENTS', 9900), name: 'Blackstart AI Closer Pro · Team (per user)' },
};

// Offre facturée par utilisateur.
export function perSeat(plan: PaidPlan): boolean {
  return plan === 'premium';
}

// Grille de décembre 2026 : nouvelles clés (les prix Stripe ne changent pas de montant). Les anciennes clés
// restent reconnues pour les abonnements déjà souscrits.
export function lookupKey(plan: PaidPlan, currency: Currency): string {
  return `bs_sales_${plan}_monthly_${currency}_2026_12`;
}
export function legacyLookupKey(plan: PaidPlan, currency: Currency): string {
  return `bs_sales_${plan}_monthly_${currency}`;
}

// Abonnement Stripe qui ouvre les droits de l'offre. past_due garde l'accès pendant les relances de paiement.
export function grantsAccess(status: string | null | undefined): boolean {
  return status === 'active' || status === 'trialing' || status === 'past_due';
}
