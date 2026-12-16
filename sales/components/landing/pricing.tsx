import Link from 'next/link';
import { Building2, Check } from 'lucide-react';
import { PaymentsSoonNotice, PaymentsSoonStrip } from '@/components/billing/payments-soon';
import { planFeatureList } from '@/lib/billing/display';
import { DEFAULT_PRICES, PAID_PLANS, RECOMMENDED_PLAN, currencyFor, perSeat, type Plan } from '@/lib/billing/plans';
import type { Locale } from '@/lib/domain';
import type { Dictionary } from '@/lib/i18n';
import { cn } from '@/lib/utils';

// Offres de l'accueil, en dollars : Free, Starter, Pro, Team (par utilisateur) et Enterprise sur devis. Noms,
// montants et limites viennent de lib/billing/plans (jamais recopiés ici). Tant que le paiement en ligne n'est pas
// ouvert (pas de clé Stripe, lib/billing/status), un bandeau au-dessus des offres et une bande sur chaque offre
// payante le disent ; leur bouton mène à l'inscription (compte Free) ou, connecté, à la page Abonnement.
export function Pricing({ t, locale, signedIn, paymentsOpen }: { t: Dictionary; locale: Locale; signedIn: boolean; paymentsOpen: boolean }) {
  const b = t.billing;
  const l = t.landing;
  const href = signedIn ? '/billing' : '/signup';
  const currency = currencyFor(locale);
  const money = (cents: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase(), maximumFractionDigits: cents % 100 === 0 ? 0 : 2 }).format(cents / 100);
  const check = (
    <span className="mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full bg-[#eef1ff]">
      <Check className="size-3 text-bs-blue" strokeWidth={3} aria-hidden="true" />
    </span>
  );
  const plans: Plan[] = ['free', ...PAID_PLANS];
  // Même hauteur de description et de prix sur toutes les cartes : les montants restent alignés.
  const description = 'mt-1.5 min-h-[40px] text-[14px] leading-snug text-bs-ink-2';
  const priceText = 'block font-display text-[40px] leading-none font-bold tracking-[-0.03em] text-bs-ink';
  const unitText = 'mt-2 block text-[13.5px] font-medium text-bs-ink-2';
  return (
    <section id="tarifs" aria-labelledby="pricing-title" className="scroll-mt-24 bg-bs-soft py-24 sm:py-32">
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
        <div className="mx-auto max-w-[760px] text-center">
          <p className="bs-eyebrow">{l.pricingEyebrow}</p>
          <h2 id="pricing-title" className="mt-4 font-display text-[clamp(30px,4vw,48px)] leading-[1.08] font-bold tracking-[-0.03em] text-bs-ink">
            {l.pricingTitle}
          </h2>
          <p className="mx-auto mt-4 max-w-[600px] text-[17px] leading-relaxed text-bs-ink-2">{l.pricingSubtitle}</p>
        </div>
        {!paymentsOpen && (
          <PaymentsSoonNotice
            className="mx-auto mt-10 max-w-[720px]"
            title={b.paymentsSoonTitle}
            text={signedIn ? b.paymentsSoonApp : b.paymentsSoonText}
          />
        )}
        {/* 5 cartes sur une ligne en grand écran ; 3 puis 2 centrées sur un portable ; 2 par ligne sur tablette. */}
        <div className={cn('grid gap-5 md:grid-cols-2 lg:grid-cols-6 2xl:grid-cols-5', paymentsOpen ? 'mt-14' : 'mt-10')}>
          {plans.map((plan) => {
            const recommended = plan === RECOMMENDED_PLAN;
            const features = planFeatureList(plan, t);
            const soon = !paymentsOpen && plan !== 'free';
            return (
              <div
                key={plan}
                className={cn(
                  'relative flex flex-col rounded-[20px] p-7 lg:col-span-2 2xl:col-span-1',
                  plan === 'premium' && 'lg:col-start-2 2xl:col-start-auto',
                  recommended ? 'bs-gradient-border shadow-[0_30px_70px_-34px_rgb(113_56_232/0.55)]' : 'bs-card',
                )}
              >
                <span className="flex h-8 items-center justify-between gap-2">
                  <span className="text-[18px] font-semibold text-bs-ink">{t.enums.plan[plan]}</span>
                  {recommended && (
                    <span className="rounded-full bg-[linear-gradient(100deg,#3457f5,#7138e8)] px-2.5 py-1 text-[11.5px] font-semibold text-white">{b.recommended}</span>
                  )}
                </span>
                <span className={description}>{b.planDescription[plan]}</span>
                <span className="mt-5 block">
                  <span className={priceText}>{plan === 'free' ? b.free : money(DEFAULT_PRICES[plan].amount)}</span>
                  <span className={unitText}>{plan === 'free' ? b.priceUnitFree : perSeat(plan) ? b.priceUnitUser : b.priceUnitMonth}</span>
                </span>
                <ul className="mt-6 flex-1 space-y-3 border-t border-bs-line pt-6">
                  {features.map((feature) => (
                    <li key={feature} className="flex gap-2.5 text-[14.5px] leading-snug text-bs-ink">
                      {check}
                      {feature}
                    </li>
                  ))}
                </ul>
                {soon && <PaymentsSoonStrip label={b.planSoon} className="-mx-7 mt-7" />}
                <Link href={href} className={cn('bs-btn w-full', soon ? 'mt-5' : 'mt-8', recommended ? 'bs-btn-primary' : 'bs-btn-secondary')}>
                  {l.pricingCta}
                </Link>
              </div>
            );
          })}
          <div className="bs-card relative flex flex-col rounded-[20px] p-7 md:col-span-2 lg:col-span-2 2xl:col-span-1">
            <span className="flex h-8 items-center justify-between gap-2">
              <span className="text-[18px] font-semibold text-bs-ink">{b.enterprise.name}</span>
              <span className="bs-chip size-8 rounded-[10px]" data-tone="blue">
                <Building2 className="size-4" aria-hidden="true" />
              </span>
            </span>
            <span className={description}>{b.enterprise.description}</span>
            <span className="mt-5 block">
              <span className={cn(priceText, 'text-[30px] leading-[40px] whitespace-nowrap 2xl:text-[26px]')}>{b.enterprise.price}</span>
              <span className={unitText}>{b.enterprise.unit}</span>
            </span>
            <ul className="mt-6 flex-1 space-y-3 border-t border-bs-line pt-6">
              {b.enterprise.features.map((feature) => (
                <li key={feature} className="flex gap-2.5 text-[14.5px] leading-snug text-bs-ink">
                  {check}
                  {feature}
                </li>
              ))}
            </ul>
            <Link href={href} className="bs-btn bs-btn-secondary mt-8 w-full">
              {b.enterprise.cta}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
