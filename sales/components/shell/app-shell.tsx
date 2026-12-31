import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowRight, CircleHelp, Crown, Menu } from 'lucide-react';
import { AccountAvatar, AccountMenu } from '@/components/shell/account-menu';
import { BoutonMenu, CoqueRepliable } from '@/components/shell/menu-repliable';
import { NavLinks, type NavGroup } from '@/components/shell/nav-links';
import { SearchBox } from '@/components/shell/search-box';
import { TopActions } from '@/components/shell/top-actions';
import { Wordmark } from '@/components/shell/wordmark';
import { VerreIcon } from '@/components/verre/icon';
import type { AuthContext } from '@/lib/auth/service';
import { can, type Locale } from '@/lib/domain';
import { cn } from '@/lib/utils';
import { format, type Dictionary } from '@/lib/i18n';
import { getApparence, getMenuReplie } from '@/lib/server/context';

type Plan = keyof Dictionary['enums']['plan'];

// Liens de la barre latérale, selon le rôle (création de scénario, équipe, cockpit de l'éditeur).
// Version bleue (Réglages > Apparence) : groupes du modèle d'albino du 2026-12-24 (/mnt/project-files/saas-ancienne-version/
// references/barre-navigation.png) : tableau de bord, entraînement, équipe (équipe, membres, classement), compte
// (abonnement, réglages, centre d'aide = questions fréquentes de l'accueil, cockpit de l'éditeur). Mêmes pages.
export function appNavGroups(auth: AuthContext, t: Dictionary, bleue = false): NavGroup[] {
  const entrainement: NavGroup = {
    title: t.nav.training,
    items: [
      { href: '/scenarios', label: t.nav.scenarios, icon: 'scenarios' },
      { href: '/scenarios/generate', label: t.nav.generate, icon: 'generate' },
      { href: '/simulations', label: t.nav.history, icon: 'history' },
      ...(can(auth.role, 'scenario:create') ? [{ href: '/scenarios/new', label: t.nav.newScenario, icon: 'new' as const }] : []),
    ],
  };
  const admin = auth.user.isPlatformAdmin ? [{ href: '/admin', label: t.nav.admin, icon: 'admin' as const }] : [];
  if (bleue) {
    return [
      { title: t.nav.dashboard, items: [{ href: '/dashboard', label: t.nav.overview, icon: 'dashboard' }] },
      entrainement,
      ...(can(auth.role, 'team:view')
        ? [
            {
              title: t.nav.teamGroup,
              items: [
                { href: '/team', label: t.nav.team, icon: 'team' as const },
                { href: '/team#membres', label: t.nav.members, icon: 'members' as const },
                { href: '/team#performance', label: t.nav.performance, icon: 'performance' as const },
              ],
            },
          ]
        : []),
      {
        title: t.nav.account,
        items: [
          { href: '/billing', label: t.nav.billingSubscription, icon: 'billing' },
          { href: '/settings', label: t.nav.settings, icon: 'settings' },
          { href: '/#faq', label: t.nav.help, icon: 'help' },
          ...admin,
        ],
      },
    ];
  }
  return [
    { title: null, items: [{ href: '/dashboard', label: t.nav.overview, icon: 'dashboard' }] },
    entrainement,
    ...(can(auth.role, 'team:view') ? [{ title: t.nav.teamGroup, items: [{ href: '/team', label: t.nav.team, icon: 'team' as const }] }] : []),
    {
      title: t.nav.settingsGroup,
      items: [
        { href: '/settings', label: t.nav.settings, icon: 'settings' },
        { href: '/billing', label: t.nav.billing, icon: 'billing' },
        ...admin,
      ],
    },
  ];
}

// Forfait de l'espace (vraie donnée du compte) et lien vers l'abonnement, en bas de la barre latérale.
function PlanCard({ auth, t }: { auth: AuthContext; t: Dictionary }) {
  const plan = t.enums.plan[auth.organization.plan as Plan] ?? auth.organization.plan;
  return (
    <div className="bs-coque-forfait rounded-2xl bg-[linear-gradient(150deg,#eef1ff,#f6eeff_60%,#fdf0f8)] p-4 ring-1 ring-[#e7e3fb]">
      <span className="flex items-center gap-3">
        <VerreIcon name="crown" size={38} />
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

// Version bleue : carte bleu nuit du modèle, « Passer à Pro » pour Free et Starter, puis le lien vers l'abonnement.
function ForfaitBleu({ auth, t }: { auth: AuthContext; t: Dictionary }) {
  const plan = t.enums.plan[auth.organization.plan as Plan] ?? auth.organization.plan;
  const monter = auth.organization.plan === 'free' || auth.organization.plan === 'standard';
  return (
    <div className="bs-coque-forfait rounded-xl bg-[#1a263d] p-3.5 ring-1 ring-[#2a364b]">
      <span className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#2a3548] text-[#d7deeb]">
          <Crown className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[13.5px] font-semibold text-white">{format(t.nav.planTitle, { plan })}</span>
          <span className="mt-0.5 block text-[12px] text-[#aab3c5]">{monter ? t.nav.planUpgradeText : auth.organization.name}</span>
        </span>
      </span>
      {monter && (
        <Link href="/billing" className="bs-btn bs-btn-primary mt-3 h-9 w-full rounded-lg text-[13.5px]">
          {t.nav.planUpgrade}
        </Link>
      )}
      <Link href="/billing" className="mt-2 flex items-center justify-center gap-1.5 py-1 text-[13px] font-semibold text-white hover:underline">
        {t.nav.planLink} <ArrowRight className="size-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}

// Coque claire de l'espace d'entraînement, dans le style de l'aperçu du tableau de bord de l'accueil : barre
// latérale blanche (logo, navigation, forfait, compte), barre du haut translucide (recherche ⌘K, période et export
// sur le tableau de bord et le cockpit), contenu sur fond #F8F8FC.
// actions remplace les actions de la barre du haut (les réglages y placent le choix de la langue).
// Version bleue (Réglages > Apparence) : barre bleu nuit du modèle d'albino (groupes, forfait), compte en haut à droite
// (avatar qui ouvre la langue et la déconnexion). Couleurs dans app/bs-apparence.css (classes bs-barre, bs-nav-*).
export async function AppShell({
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
  const bleue = (await getApparence()) === 'bleue';
  const replie = await getMenuReplie();
  const groups = appNavGroups(auth, t, bleue);
  const compte = {
    name: auth.user.name,
    detail: `${t.enums.role[auth.role]} · ${auth.organization.name}`,
    locale,
    labels: { menu: t.nav.accountMenu, language: t.common.language, logout: t.common.logout },
  };
  const account = bleue ? null : <AccountMenu {...compte} />;
  const forfait = bleue ? <ForfaitBleu auth={auth} t={t} /> : <PlanCard auth={auth} t={t} />;
  const tag = locale === 'fr' ? 'fr-FR' : 'en-GB';
  return (
    <CoqueRepliable initial={replie} className="bs-light bs-app-light min-h-dvh bg-bs-soft lg:grid lg:grid-cols-[256px_minmax(0,1fr)]">
      {/* Colonne blanche sur toute la hauteur (bleu nuit dans la version bleue) ; la barre reste collée en haut. Repliée
          par le bouton de la barre du haut : colonne d'icônes (app/bs-menu.css). */}
      <div
        id="menu-principal"
        className={cn('bs-coque-barre bs-arrive-gauche hidden lg:block', bleue ? 'bs-barre bg-[#111729]' : 'border-r border-bs-line bg-white')}
      >
        <aside className={cn('sticky top-0 flex h-dvh flex-col pb-4', bleue ? 'gap-4 px-3 pt-0' : 'gap-6 px-4 pt-6')}>
          <Link href="/dashboard" className={cn('bs-coque-logo rounded-lg', bleue ? '-mx-3 flex h-16 items-center border-b border-[#1f2a3f] px-5' : 'px-2')}>
            <Wordmark product={t.common.appName} />
          </Link>
          <div className="-mx-1 flex-1 overflow-y-auto px-1">
            <NavLinks groups={groups} label={t.nav.mainNav} />
          </div>
          <div className="grid gap-3 [&>*]:min-w-0">
            {forfait}
            {account}
          </div>
        </aside>
      </div>
      <div className="min-w-0">
        <header className="bs-arrive-haut sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-bs-line bg-white/85 px-4 backdrop-blur-md sm:px-6 lg:pr-8 lg:pl-5">
          <BoutonMenu labels={{ collapse: t.nav.collapseMenu, expand: t.nav.expandMenu }} controle="menu-principal" />
          <details className="group lg:hidden">
            <summary
              className="grid size-10 cursor-pointer list-none place-items-center rounded-xl border border-bs-line bg-white text-bs-ink [&::-webkit-details-marker]:hidden"
              aria-label={t.nav.openMenu}
            >
              <Menu className="size-[18px]" aria-hidden="true" />
            </summary>
            <div
              className={cn(
                'fixed inset-x-0 top-16 z-30 grid max-h-[calc(100dvh-64px)] gap-5 overflow-y-auto border-b p-4 shadow-[0_24px_40px_-24px_rgb(23_23_43/0.25)] [&>*]:min-w-0',
                bleue ? 'bs-barre border-[#1f2a3f] bg-[#111729]' : 'border-bs-line bg-white',
              )}
            >
              <NavLinks groups={groups} label={t.nav.mainNav} />
              {forfait}
              {account}
            </div>
          </details>
          <Link href="/dashboard" className="min-w-0 lg:hidden">
            <Wordmark product={t.common.appName} />
          </Link>
          <div className="hidden flex-1 sm:block">
            <SearchBox label={t.nav.searchShort} />
          </div>
          <div className={cn('ml-auto', bleue && 'flex items-center gap-2 sm:gap-3')}>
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
            {bleue && (
              <>
                <Link
                  href="/#faq"
                  aria-label={t.nav.help}
                  className="hidden size-9 shrink-0 place-items-center rounded-full text-bs-ink-2 transition-colors hover:bg-bs-soft hover:text-bs-ink sm:grid"
                >
                  <CircleHelp className="size-[19px]" aria-hidden="true" />
                </Link>
                <AccountAvatar {...compte} />
              </>
            )}
          </div>
        </header>
        <main id="contenu" className="mx-auto w-full max-w-[1480px] px-4 pt-6 pb-10 sm:px-6 lg:px-8 lg:pt-8">
          {children}
        </main>
      </div>
    </CoqueRepliable>
  );
}
