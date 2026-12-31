import type { Metadata } from 'next';
import { Check, Clock, CreditCard } from 'lucide-react';
import { cancelSubscriptionAction, changeSubscriptionAction, resumeSubscriptionAction, startCheckoutAction } from '@/app/actions/billing';
import { PaymentsSoonNotice } from '@/components/billing/payments-soon';
import { SettingsPanel } from '@/components/settings/settings-panel';
import { Badge } from '@/components/ui/badge';
import { FormAlert } from '@/components/ui/field';
import { VerreIcon } from '@/components/verre/icon';
import { PLAN_ICONS } from '@/components/verre/plan';
import { planFeatureList } from '@/lib/billing/display';
import { clampTeamSeats, currencyFor, DEFAULT_PRICES, grantsAccess, perSeat, PLANS, RECOMMENDED_PLAN, TEAM_MIN_SEATS, teamMaxSeats, type PaidPlan, type Plan } from '@/lib/billing/plans';
import { billingOverview, confirmCheckout, invoiceHistory } from '@/lib/billing/service';
import { billingProviderFromEnv, type PlanPrice } from '@/lib/billing/stripe';
import { getDb } from '@/lib/server/db';
import type { Locale } from '@/lib/domain';
import { format, formatDate } from '@/lib/i18n';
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

// Les dollars s'écrivent à l'américaine ($19) dans les deux langues ; les anciens abonnements en euros, à la
// manière de la langue de l'interface.
function money(cents: number, currency: string, locale: Locale) {
  return new Intl.NumberFormat(currency.toLowerCase() === 'usd' || locale === 'en' ? 'en-US' : 'fr-FR', {
    style: 'currency',
    currency: currency.toUpperCase(),
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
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

  // Toujours en dollars américains (les anciens abonnements en euros gardent leur monnaie chez Stripe).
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
  // Free et Starter : la jauge compte les simulations du mois ; Pro et Team : les minutes de fair-use.
  const counted = credits.callsLeft !== null;
  const [usedValue, usedMax] = counted ? [Math.min(credits.callsUsed ?? 0, credits.monthlyCalls ?? 0), credits.monthlyCalls ?? 0] : [credits.used, credits.monthlyCredits];
  // Team : utilisateurs proposés au passage en caisse (au moins les membres et invitations en cours).
  const teamSubscribed = subscribed && credits.plan === 'premium';
  const defaultSeats = clampTeamSeats(teamSubscribed ? (account?.seats ?? seatsInUse) : seatsInUse);
  const seatsInput = (
    <label className="grid gap-1.5 text-[12.5px] font-medium text-bs-ink-2">
      {b.teamSeats}
      <input
        type="number"
        name="seats"
        min={Math.max(TEAM_MIN_SEATS, seatsInUse)}
        max={teamMaxSeats()}
        defaultValue={defaultSeats}
        required
        className="h-10 rounded-xl bg-white px-3 text-[14px] font-semibold text-bs-ink ring-1 ring-bs-line outline-none focus-visible:ring-2 focus-visible:ring-bs-violet"
      />
      <span className="text-[12px] font-normal">{format(b.teamSeatsHint, { min: Math.max(TEAM_MIN_SEATS, seatsInUse), max: teamMaxSeats() })}</span>
    </label>
  );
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
      <span className="grid gap-1.5">
        <span className="font-display text-[34px] leading-none font-bold tracking-[-0.03em] text-bs-ink">{money(price.amount, price.currency, locale)}</span>
        <span className="text-[13px] font-medium text-bs-ink-2">{plan === 'free' ? b.priceUnitFree : perSeat(plan) ? b.priceUnitUser : b.priceUnitMonth}</span>
      </span>
    );
  };

  const invoices = provider
    ? await invoiceHistory(db, provider, auth).catch((err) => {
        console.error('[billing] factures', err instanceof Error ? err.message : err);
        return [];
      })
    : [];

  const pill = 'flex h-10 w-full items-center justify-center gap-2 rounded-xl px-3 text-center text-[13.5px] font-semibold';
  const muted = cn(pill, 'bg-bs-soft text-bs-ink-2 ring-1 ring-bs-line');

  const action = (plan: Plan) => {
    if (plan === credits.plan) {
      const current = (
        <div className={cn(pill, 'bg-[#f1ecfe] text-bs-violet ring-1 ring-[#e4dafc]')}>
          <CreditCard className="size-4" aria-hidden="true" /> {b.current}
        </div>
      );
      // Team en cours : changer le nombre d'utilisateurs, au prorata.
      if (plan === 'premium' && teamSubscribed && provider && canManage && prices) {
        return (
          <div className="grid gap-3">
            {current}
            <form action={changeSubscriptionAction} className="grid gap-2">
              <input type="hidden" name="plan" value={plan} />
              {seatsInput}
              <button type="submit" className="bs-btn bs-btn-secondary h-10 w-full text-[14px]">
                {b.teamSeatsUpdate}
              </button>
            </form>
          </div>
        );
      }
      return current;
    }
    // Même code couleur que les offres de l'accueil : horloge orange, « Paiement bientôt disponible ».
    if (!provider)
      return (
        <div className={cn(pill, 'bg-[#fff5ec] text-[#9a4a17] ring-1 ring-[#f6dcc4]')}>
          <Clock className="size-4" aria-hidden="true" /> {b.planSoon}
        </div>
      );
    if (!canManage) return <div className={muted}>{b.planOwnerOnly}</div>;
    if (plan === 'free') return <div className={muted}>{b.downgradeHint}</div>;
    if (!prices) return <div className={muted}>{b.priceUnavailable}</div>;
    const switching = subscribed;
    const primary = plan === RECOMMENDED_PLAN;
    return (
      <form action={switching ? changeSubscriptionAction : startCheckoutAction} className="grid gap-2">
        <input type="hidden" name="plan" value={plan} />
        {perSeat(plan) && seatsInput}
        <button type="submit" className={cn('bs-btn h-10 w-full text-[14px]', primary ? 'bs-btn-primary' : 'bs-btn-secondary')}>
          {format(b.choose, { plan: t.enums.plan[plan] })}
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
      icon="wallet"
      title={b.heading}
      subtitle={b.headingText}
    >
      <FormAlert tone="success" message={notice} />
      <FormAlert message={error} />
      {!provider && !credits.unlimited && <PaymentsSoonNotice className="bg-bs-soft" title={b.paymentsSoonTitle} text={b.paymentsSoonApp} />}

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
                <VerreIcon name={PLAN_ICONS[plan]} size={76} className="-mt-2 mb-1 -ml-2.5" />
                <span className="flex items-center justify-between gap-2">
                  <span className="font-display text-[24px] font-bold tracking-[-0.03em] text-bs-ink">{t.enums.plan[plan]}</span>
                  {recommended && (
                    <span className="rounded-full bg-[linear-gradient(100deg,#3457f5,#7138e8)] px-2.5 py-1 text-[11.5px] font-semibold text-white">{b.recommended}</span>
                  )}
                </span>
                <span className="mt-1.5 min-h-[40px] text-[14px] leading-snug text-bs-ink-2">{b.planDescription[plan]}</span>
                <span className="mt-5">{priceLine(plan)}</span>
                <div className="mt-5">{action(plan)}</div>
                <ul className="mt-5 grid flex-1 content-start gap-3 border-t border-bs-line pt-5">
                  {planFeatureList(plan, t).map((f) => (
                    <li key={f} className="flex gap-2.5 text-[14px] leading-snug text-bs-ink">
                      {check} {f}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>

        <article id="enterprise" aria-label={b.enterprise.name} className="bs-card mt-4 grid gap-6 p-6 md:grid-cols-[1fr_minmax(0,24rem)]">
          <div className="grid content-start gap-3">
            <span className="flex items-center gap-3">
              <VerreIcon name="building" size={76} className="-my-2 -ml-2.5" />
              <span className="font-display text-[24px] font-bold tracking-[-0.03em] text-bs-ink">{b.enterprise.name}</span>
            </span>
            <p className="font-display text-[42px] leading-none font-bold tracking-[-0.045em] text-bs-ink">{b.enterprise.price}</p>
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
        {/* Moyens de paiement : seulement une fois le paiement ouvert (sinon le bandeau du haut dit qu'il arrive). */}
        {provider && <p className="mt-3 text-[12.5px] text-bs-ink-2">{b.paymentMethods}</p>}
      </section>

      <section aria-labelledby="usage-title" className="grid gap-3">
        <h2 id="usage-title" className="font-display text-[24px] font-bold tracking-[-0.03em] text-bs-ink">
          {b.usageTitle}
        </h2>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className={usageCard}>
            <p className={usageLabel}>
              <VerreIcon name="gauge" size={38} />
              {counted ? b.callsTitleMonth : b.creditsTitle}
            </p>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="font-display text-[24px] font-bold tracking-[-0.02em] text-bs-ink tabular-nums">
                {credits.unlimited ? b.unlimited : counted ? format(b.callsLeft, { n: credits.callsLeft ?? 0 }) : format(b.creditsLeft, { n: credits.remaining })}
              </span>
              <span className="text-[12.5px] text-bs-ink-2 tabular-nums">
                {credits.unlimited ? format(b.unlimitedUsed, { used: credits.used }) : format(counted ? b.callsUsed : b.creditsUsed, { used: usedValue, total: usedMax })}
              </span>
            </div>
            {!credits.unlimited && (
              <div
                className="bs-tube"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={usedMax}
                aria-valuenow={usedValue}
                aria-label={counted ? b.callsTitleMonth : b.creditsTitle}
                style={{
                  ['--v' as string]: `${usedPct}%`,
                  ...(usedPct >= 90 ? { ['--a' as string]: '#ff7a59', ['--b' as string]: '#e5284d' } : usedPct >= 70 ? { ['--a' as string]: '#ffb14a', ['--b' as string]: '#f2763b' } : {}),
                }}
              >
                {usedPct > 0 && <span />}
              </div>
            )}
            <p className="text-[12.5px] leading-relaxed text-bs-ink-2">
              {credits.unlimited
                ? format(b.unlimitedHint, { minutes: credits.maxCallMinutes })
                : counted
                  ? format(b.callsHint, { calls: credits.monthlyCalls ?? 0, minutes: credits.maxCallMinutes })
                  : format(b.fairUseHint, { n: credits.monthlyCredits, minutes: credits.maxCallMinutes })}
            </p>
          </div>

          <div className={usageCard}>
            <p className={usageLabel}>
              <VerreIcon name="phone-call" size={38} />
              {b.callsTitle}
            </p>
            <p className="font-display text-[24px] font-bold tracking-[-0.02em] text-bs-ink tabular-nums">
              {format(b.callsValue, { active: credits.activeCalls, max: credits.concurrentCalls })}
            </p>
            {credits.teamSpace && (
              <>
                <p className={cn(usageLabel, 'mt-1')}>
                  <VerreIcon name="users" size={38} />
                  {b.seatsTitle}
                </p>
                <p className="text-[18px] font-semibold text-bs-ink tabular-nums">{format(b.seatsValue, { used: seatsInUse, total: credits.seats })}</p>
              </>
            )}
          </div>

          <div className={usageCard}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className={usageLabel}>
                <VerreIcon name="credit-card" size={38} />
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
            {provider && !canManage && <p className="text-[14px] leading-relaxed text-bs-ink-2">{b.notManager}</p>}
          </div>
        </div>
      </section>

      {provider && canManage && (subscribed || invoices.length > 0) && (
        <section aria-labelledby="manage-title" className="bs-card grid gap-4 p-6">
          <h2 id="manage-title" className="font-display text-[24px] font-bold tracking-[-0.03em] text-bs-ink">
            {b.manageTitle}
          </h2>
          {invoices.length > 0 && (
            <ul className="grid divide-y divide-bs-line">
              {invoices.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[14px] text-bs-ink">
                  <span>{formatDate(i.date, locale)}</span>
                  <span className="font-semibold tabular-nums">{money(i.amountCents, i.currency, locale)}</span>
                  {i.pdf && (
                    <a href={i.pdf} className="font-semibold text-bs-violet underline">
                      {b.invoiceDownload}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
          {subscribed &&
            (account?.cancelAtPeriodEnd ? (
              <form action={resumeSubscriptionAction}>
                <button type="submit" className="bs-btn bs-btn-primary h-10 px-4 text-[14px]">
                  {b.resume}
                </button>
              </form>
            ) : (
              <details>
                <summary className="cursor-pointer text-[14px] font-semibold text-bs-ink-2">{b.cancelSub}</summary>
                <form action={cancelSubscriptionAction} className="mt-3 grid justify-items-start gap-3">
                  <p className="text-[14px] text-bs-ink-2">{b.cancelConfirm}</p>
                  <button type="submit" className="bs-btn bs-btn-secondary h-10 px-4 text-[14px]">
                    {b.cancelYes}
                  </button>
                </form>
              </details>
            ))}
        </section>
      )}
    </SettingsPanel>
  );
}
