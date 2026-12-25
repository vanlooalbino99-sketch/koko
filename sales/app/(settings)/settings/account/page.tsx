import type { Metadata } from 'next';
import { LogOut } from 'lucide-react';
import { logOutAction } from '@/app/actions/auth';
import { SettingsPanel } from '@/components/settings/settings-panel';
import { Button } from '@/components/ui/button';
import { format } from '@/lib/i18n';
import { getI18n, requireOnboarded } from '@/lib/server/context';
import { getDb } from '@/lib/server/db';
import { getCareer } from '@/lib/dashboard/career';
import { BlackStartLevelCard } from '@/components/niveaux/level-card';
import { BlackStartLevelTimeline } from '@/components/niveaux/level-timeline';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.settings.accountTitle };
}

export default async function AccountPage() {
  const { auth } = await requireOnboarded();
  const { t, locale } = await getI18n();
  const st = t.settings;
  const career = await getCareer(await getDb(), auth);
  return (
    <SettingsPanel icon="key-round" title={st.accountTitle} subtitle={st.accountSubtitle}>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-bs-line bg-bs-soft p-4">
        <p className="text-sm">
          <span className="block font-medium">{auth.user.name}</span>
          <span className="block text-muted-foreground">{format(st.signedInAs, { email: auth.user.email })}</span>
        </p>
        <form action={logOutAction}>
          <Button type="submit" variant="outline" size="sm">
            <LogOut /> {t.common.logout}
          </Button>
        </form>
      </div>
      <BlackStartLevelCard career={career} name={auth.user.name} t={t} locale={locale} id="compte-niveau" />
      <BlackStartLevelTimeline career={career} t={t} locale={locale} />
    </SettingsPanel>
  );
}
