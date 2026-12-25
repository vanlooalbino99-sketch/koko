import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { LOCALES, type Locale } from '@/lib/domain';
import type { Dictionary } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { BsWordmark } from './mark';
import { MobileMenu, ResourcesMenu, type ResourceItem } from './menus';

// Sélecteur de langue clair : formulaire POST classique vers /api/locale (jamais une action serveur, voir la mémoire du projet).
export function LightLanguageSwitch({ locale, label, className }: { locale: Locale; label: string; className?: string }) {
  return (
    <form method="post" action="/api/locale" aria-label={label} className={cn('flex items-center rounded-xl border border-bs-line bg-white p-1', className)}>
      {LOCALES.map((code) => (
        <button
          key={code}
          type="submit"
          name="locale"
          value={code}
          aria-pressed={code === locale}
          className={cn(
            'h-8 rounded-lg px-2.5 text-[13px] font-semibold uppercase transition-colors',
            code === locale ? 'bg-bs-ink text-white' : 'text-bs-ink-2 hover:text-bs-ink',
          )}
        >
          {code}
        </button>
      ))}
    </form>
  );
}

export function resourceItems(t: Dictionary): ResourceItem[] {
  const n = t.landing.nav;
  return [
    { href: '/demo', title: n.demo, text: n.demoText, icon: 'demo' },
    { href: '#comment-ca-marche', title: n.how, text: n.howText, icon: 'how' },
    { href: '#faq', title: n.faq, text: n.faqText, icon: 'faq' },
  ];
}

export function SiteHeader({ t, locale, signedIn }: { t: Dictionary; locale: Locale; signedIn: boolean }) {
  const l = t.landing;
  const links = [
    { href: '#produit', label: l.nav.product },
    { href: '#fonctionnalites', label: l.nav.features },
    { href: '#tarifs', label: l.nav.pricing },
  ];
  const company = { href: '#entreprise', label: l.nav.company };
  const resources = resourceItems(t);
  const primary = signedIn ? { href: '/dashboard', label: t.nav.dashboard } : { href: '/signup', label: l.startTrial };
  return (
    <header className="bs-arrive-haut sticky top-0 z-40 border-b border-bs-line/70 bg-white/80 backdrop-blur-md supports-[backdrop-filter]:bg-white/70">
      <div className="relative mx-auto grid h-[76px] max-w-[1280px] grid-cols-[1fr_auto] items-center gap-4 px-4 sm:px-6 xl:h-[84px] xl:grid-cols-[1fr_auto_1fr]">
        <Link href="/" aria-label={`${t.common.brand} ${t.common.appName}`} className="w-fit">
          <BsWordmark product={t.common.appName} />
        </Link>

        <nav aria-label={l.nav.label} className="hidden items-center gap-9 xl:flex">
          {links.map((item) => (
            <a key={item.href} href={item.href} className="py-2 text-[15px] font-medium text-bs-ink transition-colors hover:text-bs-blue">
              {item.label}
            </a>
          ))}
          <ResourcesMenu label={l.nav.resources} items={resources} />
          <a href={company.href} className="py-2 text-[15px] font-medium text-bs-ink transition-colors hover:text-bs-blue">
            {company.label}
          </a>
        </nav>

        <div className="flex items-center justify-end gap-3">
          <LightLanguageSwitch locale={locale} label={t.common.language} className="hidden xl:flex" />
          {!signedIn && (
            <Link href="/login" className="bs-btn bs-btn-ghost hidden xl:inline-flex">
              {l.login}
            </Link>
          )}
          <Link href={primary.href} className="bs-btn bs-btn-primary hidden sm:inline-flex">
            {primary.label}
          </Link>
          <MobileMenu
            label={t.nav.openMenu}
            closeLabel={t.nav.closeMenu}
            links={[...links, company]}
            resourcesLabel={l.nav.resources}
            resources={resources}
          >
            {!signedIn && (
              <Link href="/login" className="bs-btn bs-btn-secondary">
                {l.login}
              </Link>
            )}
            <Link href={primary.href} className="bs-btn bs-btn-primary">
              {primary.label} <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <LightLanguageSwitch locale={locale} label={t.common.language} className="ml-auto" />
          </MobileMenu>
        </div>
      </div>
    </header>
  );
}
