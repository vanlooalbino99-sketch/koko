import { Arrivee } from '@/components/arrivee/arrivee';
import { VisitConsentPrompt } from '@/components/analytics/visit-consent-prompt';
import { DemoLayer } from '@/components/demo/demo-layer';
import { AppShell } from '@/components/shell/app-shell';
import { getI18n, requireOnboarded } from '@/lib/server/context';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { auth } = await requireOnboarded();
  const { t, locale } = await getI18n();
  return (
    <AppShell auth={auth} t={t} locale={locale}>
      <Arrivee label={`${t.common.brand} ${t.common.appName}`} />
      {/* Une seule fois, tant que le client n'a pas répondu (jamais pendant la démo). */}
      {!auth.demo && auth.user.visitConsent === null && <VisitConsentPrompt labels={t.visitConsent} />}
      {children}
      <DemoLayer auth={auth} t={t} />
    </AppShell>
  );
}
