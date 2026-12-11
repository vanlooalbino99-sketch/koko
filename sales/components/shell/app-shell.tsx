import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowRight, Crown, Menu } from 'lucide-react';
import { AccountMenu } from '@/components/shell/account-menu';
import { NavLinks, type NavGroup } from '@/components/shell/nav-links';
import { SearchBox } from '@/components/shell/search-box';
import { TopActions } from '@/components/shell/top-actions';
import { Wordmark } from '@/components/shell/wordmark';
import type { AuthContext } from '@/lib/auth/service';
import { can, type Locale } from '@/lib/domain';
import type { Dictionary } from '@/lib/i18n';

type Plan = keyof Dictionary['enums']['plan'];

// Liens de la barre latérale, selon le rôle (création de scénario, équipe, cockpit de l'éditeur).
export function appNavGroups(auth: AuthContext, t: Dictionary): NavGroup[] {
  return [
    { title: null, items: [{ href: '/dashboard', label: t.nav.overview, icon: 'dashboard' }] },
    {
      title: t.nav.training,
      items: [
        { href: '/scenarios', label: t.nav.scenarios, icon: 'scenarios' },
        { href: '/scenarios/generate', label: t.nav.generate, icon: 'generate' },
        { href: '/simulations', label: t.nav.history, icon: 'history' },
        ...(can(auth.role, 'scenario:create') ? [{ href: '/scenarios/new', label: t.nav.newScenario, icon: 'new' as const }] : []),
      ],
    },
    ...(can(auth.role, 'team:view') ? [{ title: t.nav.teamGroup, items: [{ href: '/team', label: t.nav.team, icon: 'team' as const }] }] : []),
    {
      title: t.nav.settingsGroup,
      items: [
        { href: '/settings', label: t.nav.settings, icon: 'settings' },
        { href: '/billing', label: t.nav.billing, icon: 'billing' },
        ...(auth.user.isPlatformAdmin ? [{ href: '/admin', label: t.nav.admin, icon: 'admin' as const }] : []),
      ],
    },
  ];
}

// Forfait de l'espace (vraie donnée du compte) et lien vers l'abonnement, en bas de la barre latérale.
function PlanCard({ auth, t }: { auth: AuthContext; t: Dictionary }) {
  const plan = t.enums.plan[auth.organization.plan as Plan] ?? auth.organization.plan;
  return (
    <div className="rounded-2xl bg-[linear-gradient(150deg,#eef1ff,#f6eeff_60%,#fdf0f8)] p-4 ring-1 ring-[#e7e3fb]">
      <span className="flex items-center gap-3">
        <span className="bs-chip" data-tone="violet">
          <Crown className="size-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block text-[12px] font-medium text-bs-ink-2">{t.nav.planLabel}</span>
          <span className="mt-0.5 block truncate text-[14px] font-semibold text-bs-ink">{plan}</span>
        </span>
      </span>
      <Link href="/billing" className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-semibold text-bs-blue hover:underline">
        {t.nav.planLink} <ArrowRight className="size-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}

// Coque claire de l'espace d'entraînement, dans le style de l'aperçu du tableau de bord de l'accueil : barre
// latérale blanche (logo, navigation, forfait, compte), barre du haut translucide (recherche ⌘K, période et export
// sur le tableau de bord et le cockpit), contenu sur fond #F8F8FC.
// actions remplace les actions de la barre du haut (les réglages y placent le choix de la langue).
export function AppShell({
  auth,
  t,
  locale,
  actions,
  children,
}: {
  auth: AuthContext;
  t: Dictionary;
  locale: Locale;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const groups = appNavGroups(auth, t);
  const account = (
    <AccountMenu
      name={auth.user.name}
      detail={`${t.enums.role[auth.role]} · ${auth.organization.name}`}
      locale={locale}
      labels={{ menu: t.nav.accountMenu, language: t.common.language, logout: t.common.logout }}
    />
  );
  const tag = locale === 'fr' ? 'fr-FR' : 'en-GB';
  return (
    <div className="bs-light bs-app-light min-h-dvh bg-bs-soft lg:grid lg:grid-cols-[256px_minmax(0,1fr)]">
      {/* Colonne blanche sur toute la hauteur ; la barre elle-même reste collée en haut de l'écran. */}
      <div className="hidden border-r border-bs-line bg-white lg:block">
        <aside className="sticky top-0 flex h-dvh flex-col gap-6 px-4 pt-6 pb-4">
          <Link href="/dashboard" className="rounded-lg px-2">
            <Wordmark product={t.common.appName} />
          </Link>
          <div className="-mx-1 flex-1 overflow-y-auto px-1">
            <NavLinks groups={groups} label={t.nav.mainNav} />
          </div>
          <div className="grid gap-3 [&>*]:min-w-0">
            <PlanCard auth={auth} t={t} />
            {account}
          </div>
        </aside>
      </div>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-bs-line bg-white/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <details className="group lg:hidden">
            <summary
              className="grid size-10 cursor-pointer list-none place-items-center rounded-xl border border-bs-line bg-white text-bs-ink [&::-webkit-details-marker]:hidden"
              aria-label={t.nav.openMenu}
            >
              <Menu className="size-[18px]" aria-hidden="true" />
            </summary>
            <div className="fixed inset-x-0 top-16 z-30 grid max-h-[calc(100dvh-64px)] gap-5 overflow-y-auto border-b border-bs-line bg-white p-4 shadow-[0_24px_40px_-24px_rgb(23_23_43/0.25)] [&>*]:min-w-0">
              <NavLinks groups={groups} label={t.nav.mainNav} />
              <PlanCard auth={auth} t={t} />
              {account}
            </div>
          </details>
          <Link href="/dashboard" className="min-w-0 lg:hidden">
            <Wordmark product={t.common.appName} />
          </Link>
          <div className="hidden flex-1 sm:block">
            <SearchBox label={t.nav.searchShort} />
          </div>
          <div className="ml-auto">
            {actions ?? (
              <Suspense>
                <TopActions
                  tag={tag}
                  labels={{
                    periods: t.dashboard.periods,
                    period: t.dashboard.period,
                    export: t.dashboard.export,
                    newScenario: can(auth.role, 'scenario:create') ? t.nav.newScenario : null,
                  }}
                />
              </Suspense>
            )}
          </div>
        </header>
        <main id="contenu" className="mx-auto w-full max-w-[1480px] px-4 pt-6 pb-10 sm:px-6 lg:px-8 lg:pt-8">
          {children}
        </main>
      </div>
    </div>
  );
}
