import type { Viewport } from 'next';
import { Arrivee } from '@/components/arrivee/arrivee';
import { SiteHeader } from '@/components/landing/header';
import { Hero } from '@/components/landing/hero';
import { Pricing } from '@/components/landing/pricing';
import { Audience, Capabilities, Pub, CtaBand, Faq, Features, SiteFooter, Simulation, Steps } from '@/components/landing/sections';
import { paymentsOpen } from '@/lib/billing/status';
import { getAuth, getI18n } from '@/lib/server/context';

// Accueil public de Blackstart AI Closer Pro, design clair premium (skill .claude/skills/blackstart-premium-saas) :
// en-tête, accroche centrée et aperçu du tableau de bord, public visé, simulation, fonctionnalités, intérêt commercial de chaque fonctionnalité, étapes,
// offres (montants de lib/billing/plans), FAQ, appel final et pied de page.

export const viewport: Viewport = { themeColor: '#ffffff', colorScheme: 'light' };

export default async function LandingPage() {
  const { t, locale } = await getI18n();
  const auth = await getAuth();
  const signedIn = Boolean(auth);
  return (
    <div className="bs-light min-h-dvh overflow-x-clip">
      <Arrivee label={`${t.common.brand} ${t.common.appName}`} />
      <SiteHeader t={t} locale={locale} signedIn={signedIn} />
      <main>
        <Hero t={t} locale={locale} signedIn={signedIn} />
        <Audience t={t} />
        <Pub t={t} locale={locale} />
        <Simulation t={t} />
        <Features t={t} />
        <Capabilities t={t} />
        <Steps t={t} />
        <Pricing t={t} locale={locale} signedIn={signedIn} paymentsOpen={paymentsOpen()} />
        <Faq t={t} />
        <CtaBand t={t} signedIn={signedIn} />
      </main>
      <SiteFooter t={t} locale={locale} signedIn={signedIn} />
    </div>
  );
}
