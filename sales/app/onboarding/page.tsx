import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { BsWordmark } from '@/components/landing/mark';
import { LanguageSwitch } from '@/components/shell/language-switch';
import { EXPERIENCES, PERSONAS, SKILLS, TRAINING_DIRECTIONS } from '@/lib/domain';
import { getCurrentProfile, getI18n, requireAuth } from '@/lib/server/context';
import { OnboardingForm } from './onboarding-form';

export const viewport: Viewport = { themeColor: '#ffffff', colorScheme: 'light' };

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.onboarding.title };
}

export default async function OnboardingPage() {
  const auth = await requireAuth();
  const profile = await getCurrentProfile();
  const { t, locale } = await getI18n();
  const o = t.onboarding;
  return (
    <div className="bs-light bs-app-light bs-hero-light min-h-dvh">
      <header className="flex items-center justify-between gap-4 px-4 py-5 sm:px-8">
        <Link href={profile ? '/dashboard' : '/onboarding'} aria-label={`${t.common.brand} ${t.common.appName}`}>
          <BsWordmark product={t.common.appName} />
        </Link>
        <LanguageSwitch locale={locale} label={t.common.language} />
      </header>
      <main className="mx-auto max-w-3xl px-4 pt-6 pb-20">
        <div className="bs-enter">
          <p className="bs-eyebrow">{t.common.appName}</p>
          <h1 className="mt-3 font-display text-[36px] leading-[1.02] font-bold tracking-[-0.042em] text-balance text-bs-ink sm:text-[56px]">{o.title}</h1>
          <p className="mt-3 text-[16px] leading-relaxed text-bs-ink-2">{o.subtitle}</p>
        </div>
        <OnboardingForm
          canRenameOrganization={auth.role === 'owner'}
          initial={{
            persona: profile?.persona,
            experience: profile?.experience,
            goals: profile?.goals ?? [],
            offerName: profile?.offerName ?? '',
            offerDescription: profile?.offerDescription ?? '',
            idealCustomer: profile?.idealCustomer ?? '',
            averageDeal: profile?.averageDeal ?? '',
            organizationName: auth.organization.kind === 'team' ? auth.organization.name : '',
            about: profile?.about ?? '',
            callDirection: profile?.callDirection,
          }}
          personas={PERSONAS.map((p) => ({ value: p, label: t.enums.persona[p], hint: t.enums.personaHint[p] }))}
          directions={TRAINING_DIRECTIONS.map((d) => ({ value: d, label: o.directions[d].label, hint: o.directions[d].hint }))}
          experiences={EXPERIENCES.map((e) => ({ value: e, label: t.enums.experience[e] }))}
          skills={SKILLS.map((s) => ({ value: s, label: t.enums.skill[s] }))}
          labels={{
            personaQuestion: o.personaQuestion,
            experienceQuestion: o.experienceQuestion,
            goalsQuestion: o.goalsQuestion,
            goalsError: o.goalsError,
            offerTitle: o.offerTitle,
            offerHint: o.offerHint,
            offerName: o.offerName,
            offerDescription: o.offerDescription,
            idealCustomer: o.idealCustomer,
            averageDeal: o.averageDeal,
            organizationName: o.organizationName,
            directionQuestion: o.directionQuestion,
            aboutTitle: o.aboutTitle,
            aboutHint: o.aboutHint,
            about: o.about,
            aboutPlaceholder: o.aboutPlaceholder,
            generating: o.generating,
            generatingHint: o.generatingHint,
            submit: o.submit,
            optional: t.common.optional,
          }}
        />
      </main>
    </div>
  );
}
