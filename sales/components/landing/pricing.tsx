import Link from 'next/link';
import { Check } from 'lucide-react';
import { DEFAULT_PRICES, PAID_PLANS, RECOMMENDED_PLAN, currencyFor, planLimits, type Plan } from '@/lib/billing/plans';
import type { Locale } from '@/lib/domain';
import type { Dictionary } from '@/lib/i18n';
import { format } from '@/lib/i18n/format';
import { cn } from '@/lib/utils';

// Offres de l'accueil : noms, montants et limites viennent de lib/billing/plans (jamais recopiés ici).
export function Pricing({ t, locale, href }: { t: Dictionary; locale: Locale; href: string }) {
  const b = t.billing;
  const l = t.landing;
  const currency = currencyFor(locale);
  const money = new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'fr-FR', { style: 'currency', currency: currency.toUpperCase() });
  const plans: Plan[] = ['free', ...PAID_PLANS];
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
        <div className="mt-14 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {plans.map((plan) => {
            const limits = planLimits(plan);
            const recommended = plan === RECOMMENDED_PLAN;
            const features =
              plan === 'free'
                ? [format(b.featureTrial, { calls: limits.trialCalls ?? 0, minutes: limits.maxCallMinutes }), format(b.featureScenarios, { n: limits.privateScenarios ?? 0 })]
                : [
                    format(plan === 'premium' ? b.featureMinutesShared : b.featureMinutes, { n: limits.monthlyCredits }),
                    b.featureAnalysis,
                    limits.privateScenarios === null ? b.featureScenariosUnlimited : format(b.featureScenarios, { n: limits.privateScenarios }),
                    ...(limits.teamSpace ? [format(b.featureMembers, { n: limits.seats })] : []),
                  ];
            return (
              <div
                key={plan}
                className={cn(
                  'relative flex flex-col rounded-[20px] p-7',
                  recommended ? 'bs-gradient-border shadow-[0_30px_70px_-34px_rgb(113_56_232/0.55)]' : 'bs-card',
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-[18px] font-semibold text-bs-ink">{t.enums.plan[plan]}</span>
                  {recommended && (
                    <span className="rounded-full bg-[linear-gradient(100deg,#3457f5,#7138e8)] px-2.5 py-1 text-[11.5px] font-semibold text-white">{b.recommended}</span>
                  )}
                </span>
                <span className="mt-1.5 text-[14px] leading-snug text-bs-ink-2">{b.planDescription[plan]}</span>
                <span className="mt-6 font-display text-[40px] leading-none font-bold tracking-[-0.03em] text-bs-ink">
                  {plan === 'free' ? b.free : money.format(DEFAULT_PRICES[plan].amount / 100)}
                  {plan !== 'free' && <span className="ml-1 font-sans text-[14px] font-medium tracking-normal text-bs-ink-2">{b.perMonth}</span>}
                </span>
                <ul className="mt-6 flex-1 space-y-3 border-t border-bs-line pt-6">
                  {features.map((feature) => (
                    <li key={feature} className="flex gap-2.5 text-[14.5px] leading-snug text-bs-ink">
                      <span className="mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full bg-[#eef1ff]">
                        <Check className="size-3 text-bs-blue" strokeWidth={3} aria-hidden="true" />
                      </span>
                      {feature}
                    </li>
                  ))}
                </ul>
                <Link href={href} className={cn('bs-btn mt-8 w-full', recommended ? 'bs-btn-primary' : 'bs-btn-secondary')}>
                  {l.pricingCta}
                </Link>
              </div>
            );
          })}
        </div>
        <p className="bs-card mt-5 px-6 py-5 text-[15px] text-bs-ink-2">
          <span className="font-semibold text-bs-ink">
            {b.enterprise.name} · {b.enterprise.price}
          </span>{' '}
          — {b.enterprise.description}
        </p>
      </div>
    </section>
  );
}
