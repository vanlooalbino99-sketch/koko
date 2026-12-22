import { AppShell } from '@/components/shell/app-shell';
import { LanguageSwitch } from '@/components/shell/language-switch';
import { SettingsNav, type SettingsNavItem } from '@/components/shell/settings-nav';
import type { AuthContext } from '@/lib/auth/service';
import { can, type Locale } from '@/lib/domain';
import type { Dictionary } from '@/lib/i18n';

// Réglages dans la même coque claire que le reste de l'application (barre latérale Blackstart) : titre de la page,
// sous-navigation des sections à gauche, panneau de la section à droite. Le choix de la langue reste visible en haut.
export function SettingsShell({ auth, t, locale, children }: { auth: AuthContext; t: Dictionary; locale: Locale; children: React.ReactNode }) {
  const sections: SettingsNavItem[] = [
    { href: '/settings', label: t.nav.profile, icon: 'profile' },
    { href: '/settings/organization', label: t.nav.organization, icon: 'organization' },
    ...(can(auth.role, 'team:view') ? [{ href: '/team', label: t.nav.team, icon: 'team' as const }] : []),
    { href: '/billing', label: t.nav.billingUsage, icon: 'billing' },
    { href: '/settings/account', label: t.nav.accountSettings, icon: 'account' },
  ];
  return (
    <AppShell auth={auth} t={t} locale={locale} actions={<LanguageSwitch locale={locale} label={t.common.language} />}>
      <div className="grid gap-6">
        <div className="bs-enter">
          <p className="font-display text-[32px] leading-[1.04] font-bold tracking-[-0.038em] text-balance text-bs-ink sm:text-[42px]">{t.settings.title}</p>
          <p className="mt-1.5 text-[15px] text-bs-ink-2">{t.settings.subtitle}</p>
        </div>
        <div className="grid items-start gap-5 lg:grid-cols-[236px_minmax(0,1fr)]">
          <SettingsNav label={t.nav.settingsSections} items={sections} />
          <div className="min-w-0">{children}</div>
        </div>
      </div>
    </AppShell>
  );
}
