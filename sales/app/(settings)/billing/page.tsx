import type { Metadata } from 'next';
import { Building2, Check, CreditCard, Gauge, PhoneCall, ReceiptText, Sparkles, Users } from 'lucide-react';
import { changeSubscriptionAction, openPortalAction, startCheckoutAction } from '@/app/actions/billing';
import { SettingsPanel } from '@/components/settings/settings-panel';
import { Badge } from '@/components/ui/badge';
import { FormAlert } from '@/components/ui/field';
import { currencyFor, DEFAULT_PRICES, grantsAccess, PLANS, planLimits, RECOMMENDED_PLAN, type PaidPlan, type Plan } from '@/lib/billing/plans';
import { billingOverview, confirmCheckout } from '@/lib/billing/service';
import { billingProviderFromEnv, type PlanPrice } from '@/lib/billing/stripe';
import { getDb } from '@/lib/server/db';
import type { Locale } from '@/lib/domain';
import { format, formatDate, type Dictionary } from '@/lib/i18n';
import { getI18n, requireOnboarded } from '@/lib/server/context';
import { cn } from '@/lib/utils';
import { QuoteForm } from './quote-form';

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.billing.heading };
}

function money(cents: number, currency: string, locale: Locale) {
  return new Intl.NumberFormat(locale === 'fr' ? 'fr-FR' : 'en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

function features(plan: Plan, t: Dictionary): string[] {
  const b = t.billing;
  const limits = planLimits(plan);
  const minutes =
    limits.trialCalls !== null
      ? format(b.featureTrial, { calls: limits.trialCalls, minutes: limits.maxCallMinutes })
      : format(limits.teamSpace ? b.featureMinutesShared : b.featureMinutes, { n: limits.monthlyCredits });
  return [
    minutes,
    b.featureAnalysis,
    limits.privateScenarios === null ? b.featureScenariosUnlimited : format(b.featureScenarios, { n: limits.privateScenarios }),
    ...(limits.teamSpace
      ? [format(b.featureMembers, { n: limits.seats }), format(b.featureConcurrent, { n: limits.concurrentCalls })]
      : [b.featureOneCall, b.featureCatalog]),
  ];
}

export default async function BillingPage({ searchParams }: Props) {
  const { auth } = await requireOnboarded();
  const { t, locale } = await getI18n();
  const b = t.billing;
  const params = await searchParams;
  const db = await getDb();
  const provider = billingProviderFromEnv();

  // Retour de Stripe Checkout : l'offre est activée tout de suite, sans attendre le webhook.
  const checkout = typeof params.checkout === 'string' ? params.checkout : null;
  let confirmed: boolean | null = null;
  if (checkout && provider) {
    confirmed = await confirmCheckout(db, provider, auth, checkout).catch((error) => {
      console.error('[billing] confirmation', error instanceof Error ? error.message : error);
      return false;
    });
  }
  const overview = await billingOverview(db, auth);
  const notice = params.updated
    ? b.updated
    : params.canceled
      ? b.canceled
      : confirmed === null
        ? undefined
        : confirmed
          ? format(b.success, { plan: t.enums.plan[overview.plan] })
          : b.pending;
  const error = typeof params.error === 'string' ? b.errors[params.error as keyof typeof b.errors] : undefined;

  // Euros en français, dollars américains en anglais.
  const currency = currencyFor(locale);
  let prices: Record<PaidPlan, PlanPrice> | null = null;
  if (provider) {
    prices = await provider.prices(currency).catch((err) => {
      console.error('[billing] prix', err instanceof Error ? err.message : err);
      return null;
    });
  }

  const { credits, account, canManage, seatsInUse } = overview;
  const subscribed = Boolean(account?.stripeSubscriptionId && grantsAccess(account.status));
  const trial = credits.trialCallsLeft !== null;
  // Essai : la jauge compte les appels passés ; offres payantes : les minutes du mois.
  const [usedValue, usedMax] = trial ? [Math.min(credits.trialCallsUsed ?? 0, credits.trialCalls ?? 0), credits.trialCalls ?? 0] : [credits.used, credits.monthlyCredits];
  const usedPct = usedMax ? Math.min(100, Math.round((usedValue / usedMax) * 100)) : 100;

  // Prix affiché : celui de Stripe ; sans Stripe, le prix que l'application créera à l'ouverture du paiement
  // (sauf si un identifiant de prix Stripe est imposé, qu'on ne peut pas lire sans clé).
  const priceOf = (plan: PaidPlan): { amount: number; currency: string } | null => {
    if (prices) return prices[plan];
    if (provider) return null;
    if (process.env[`STRIPE_PRICE_${plan.toUpperCase()}_${currency.toUpperCase()}`]?.trim()) return null;
    return { amount: DEFAULT_PRICES[plan].amount, currency };
  };

  const priceLine = (plan: Plan) => {
    const price = plan === 'free' ? { amount: 0, currency } : priceOf(plan);
    if (!price) return <span className="text-[14px] font-medium text-bs-ink-2">{b.priceUnavailable}</span>;
    return (
      <span className="flex items-baseline gap-1">
        <span className="font-display text-[34px] leading-none font-bold tracking-[-0.03em] text-bs-ink">{money(price.amount, price.currency, locale)}</span>
        {plan !== 'free' && <span className="text-[13.5px] font-medium text-bs-ink-2">{b.perMonth}</span>}
      </span>
    );
  };

  const pill = 'flex h-10 w-full items-center justify-center gap-2 rounded-xl px-3 text-center text-[13.5px] font-semibold';
  const muted = cn(pill, 'bg-bs-soft text-bs-ink-2 ring-1 ring-bs-line');

  const action = (plan: Plan) => {
    if (plan === credits.plan) {
      return (
        <div className={cn(pill, 'bg-[#f1ecfe] text-bs-violet ring-1 ring-[#e4dafc]')}>
          <CreditCard className="size-4" aria-hidden="true" /> {b.current}
        </div>
      );
    }
    if (!provider) return <div className={muted}>{b.planSoon}</div>;
    if (!canManage) return <div className={muted}>{b.planOwnerOnly}</div>;
    if (plan === 'free') return <div className={muted}>{b.downgradeHint}</div>;
    if (!prices) return <div className={muted}>{b.priceUnavailable}</div>;
    const switching = subscribed;
    const primary = plan === RECOMMENDED_PLAN;
    return (
      <form action={switching ? changeSubscriptionAction : startCheckoutAction}>
        <input type="hidden" name="plan" value={plan} />
        <button type="submit" className={cn('bs-btn h-10 w-full text-[14px]', primary ? 'bs-btn-primary' : 'bs-btn-secondary')}>
          <Sparkles className="size-4" aria-hidden="true" />
          {switching ? b.switchTo : format(b.choose, { plan: t.enums.plan[plan] })}
        </button>
      </form>
    );
  };

  const check = (
    <span className="mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full bg-[#eef1ff]">
      <Check className="size-3 text-bs-blue" strokeWidth={3} aria-hidden="true" />
    </span>
  );
  const usageCard = 'grid content-start gap-3 rounded-2xl bg-bs-soft p-5 ring-1 ring-bs-line';
  const usageLabel = 'flex items-center gap-2.5 text-[13.5px] font-medium text-bs-ink-2';

  return (
    <SettingsPanel
      title={b.heading}
      subtitle={b.headingText}
      actions={
        provider &&
        canManage &&
        account && (
          <form action={openPortalAction}>
            <button type="submit" className="bs-btn bs-btn-secondary h-10 px-4 text-[13.5px]">
              <ReceiptText className="size-4" aria-hidden="true" /> {b.manage}
            </button>
          </form>
        )
      }
    >
      <FormAlert tone="success" message={notice} />
      <FormAlert message={error} />

      <section aria-labelledby="plans-title">
        <h2 id="plans-title" className="sr-only">
          {b.plansTitle}
        </h2>
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
          {PLANS.map((plan) => {
            const recommended = plan === RECOMMENDED_PLAN;
            return (
              <article
                key={plan}
                aria-label={t.enums.plan[plan]}
                className={cn(
                  'relative flex flex-col rounded-[20px] p-6',
                  recommended ? 'bs-gradient-border shadow-[0_30px_70px_-34px_rgb(113_56_232/0.55)]' : 'bs-card',
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-[18px] font-semibold text-bs-ink">{t.enums.plan[plan]}</span>
                  {recommended && (
                    <span className="rounded-full bg-[linear-gradient(100deg,#3457f5,#7138e8)] px-2.5 py-1 text-[11.5px] font-semibold text-white">{b.recommended}</span>
                  )}
                </span>
                <span className="mt-1.5 min-h-[40px] text-[14px] leading-snug text-bs-ink-2">{b.planDescription[plan]}</span>
                <span className="mt-5">{priceLine(plan)}</span>
                <div className="mt-5">{action(plan)}</div>
                <ul className="mt-5 grid flex-1 content-start gap-3 border-t border-bs-line pt-5">
                  {features(plan, t).map((f) => (
                    <li key={f} className="flex gap-2.5 text-[14px] leading-snug text-bs-ink">
                      {check} {f}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>

        <article aria-label={b.enterprise.name} className="bs-card mt-4 grid gap-6 p-6 md:grid-cols-[1fr_minmax(0,24rem)]">
          <div className="grid content-start gap-3">
            <span className="flex items-center gap-3">
              <span className="bs-chip" data-tone="blue">
                <Building2 className="size-4" aria-hidden="true" />
              </span>
              <span className="text-[18px] font-semibold text-bs-ink">{b.enterprise.name}</span>
            </span>
            <p className="font-display text-[34px] leading-none font-bold tracking-[-0.03em] text-bs-ink">{b.enterprise.price}</p>
            <p className="text-[14px] leading-relaxed text-bs-ink-2">{b.enterprise.description}</p>
            <ul className="mt-1 grid gap-3">
              {b.enterprise.features.map((f) => (
                <li key={f} className="flex gap-2.5 text-[14px] leading-snug text-bs-ink">
                  {check} {f}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl bg-bs-soft p-4 ring-1 ring-bs-line sm:p-5">
            <QuoteForm labels={b.quote} defaults={{ company: auth.organization.name, email: auth.user.email }} />
          </div>
        </article>
        <p className="mt-3 text-[12.5px] text-bs-ink-2">{b.paymentMethods}</p>
      </section>

      <section aria-labelledby="usage-title" className="grid gap-3">
        <h2 id="usage-title" className="text-[16px] font-semibold text-bs-ink">
          {b.usageTitle}
        </h2>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className={usageCard}>
            <p className={usageLabel}>
              <span className="bs-chip" data-tone="violet">
                <Gauge className="size-4" aria-hidden="true" />
              </span>
              {trial ? b.trialTitle : b.creditsTitle}
            </p>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="font-display text-[24px] font-bold tracking-[-0.02em] text-bs-ink tabular-nums">
                {credits.unlimited ? b.unlimited : trial ? format(b.trialLeft, { n: credits.trialCallsLeft ?? 0 }) : format(b.creditsLeft, { n: credits.remaining })}
              </span>
              <span className="text-[12.5px] text-bs-ink-2 tabular-nums">
                {credits.unlimited ? format(b.unlimitedUsed, { used: credits.used }) : format(trial ? b.trialUsed : b.creditsUsed, { used: usedValue, total: usedMax })}
              </span>
            </div>
            {!credits.unlimited && (
              <div
                className="h-2 rounded-full bg-[#e6e6f0]"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={usedMax}
                aria-valuenow={usedValue}
                aria-label={trial ? b.trialTitle : b.creditsTitle}
              >
                <div
                  className={cn(
                    'h-2 rounded-full',
                    usedPct >= 90 ? 'bg-[#e5484d]' : usedPct >= 70 ? 'bg-bs-orange' : 'bg-[linear-gradient(90deg,#3457f5,#7138e8)]',
                  )}
                  style={{ width: `${usedPct}%` }}
                />
              </div>
            )}
            <p className="text-[12.5px] leading-relaxed text-bs-ink-2">
              {credits.unlimited
                ? format(b.unlimitedHint, { minutes: credits.maxCallMinutes })
                : trial
                  ? format(b.trialHint, { calls: credits.trialCalls ?? 0, minutes: credits.maxCallMinutes })
                  : b.creditsHint}
            </p>
          </div>

          <div className={usageCard}>
            <p className={usageLabel}>
              <span className="bs-chip" data-tone="blue">
                <PhoneCall className="size-4" aria-hidden="true" />
              </span>
              {b.callsTitle}
            </p>
            <p className="font-display text-[24px] font-bold tracking-[-0.02em] text-bs-ink tabular-nums">
              {format(b.callsValue, { active: credits.activeCalls, max: credits.concurrentCalls })}
            </p>
            {credits.teamSpace && (
              <>
                <p className={cn(usageLabel, 'mt-1')}>
                  <span className="bs-chip" data-tone="green">
                    <Users className="size-4" aria-hidden="true" />
                  </span>
                  {b.seatsTitle}
                </p>
                <p className="text-[18px] font-semibold text-bs-ink tabular-nums">{format(b.seatsValue, { used: seatsInUse, total: credits.seats })}</p>
              </>
            )}
          </div>

          <div className={usageCard}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className={usageLabel}>
                <span className="bs-chip" data-tone="pink">
                  <CreditCard className="size-4" aria-hidden="true" />
                </span>
                {b.subscriptionTitle}
              </p>
              <Badge variant="outline" className="border-[#e4dafc] bg-[#f4f0fe] font-semibold text-bs-violet">
                {credits.unlimited ? b.unlimited : t.enums.plan[credits.plan]}
              </Badge>
            </div>
            {account?.status && (
              <p className="text-[14px] text-bs-ink">
                <span className={cn('font-semibold', account.status === 'active' || account.status === 'trialing' ? 'text-[#12855a]' : 'text-[#a8481a]')}>
                  {b.status[account.status as keyof typeof b.status] ?? account.status}
                </span>
                {account.currentPeriodEnd && grantsAccess(account.status) && (
                  <span className="text-bs-ink-2">
                    {' · '}
                    {format(account.cancelAtPeriodEnd ? b.endsOn : b.renewsOn, { date: formatDate(account.currentPeriodEnd, locale) })}
                  </span>
                )}
              </p>
            )}
            {account?.status === 'past_due' && <FormAlert message={b.pastDue} />}
            {credits.unlimited && <p className="text-[14px] leading-relaxed text-bs-ink-2">{format(b.unlimitedHint, { minutes: credits.maxCallMinutes })}</p>}
            {!provider && !credits.unlimited && <p className="text-[14px] leading-relaxed text-bs-ink-2">{b.notConfigured}</p>}
            {provider && !canManage && <p className="text-[14px] leading-relaxed text-bs-ink-2">{b.notManager}</p>}
          </div>
        </div>
      </section>
    </SettingsPanel>
  );
}
