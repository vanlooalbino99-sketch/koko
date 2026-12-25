import Link from 'next/link';
import { ArrowLeft, FileText, Globe } from 'lucide-react';
import { BsWordmark } from '@/components/landing/mark';
import { LightLanguageSwitch } from '@/components/landing/header';
import type { Locale } from '@/lib/domain';
import { formatDate, type Dictionary } from '@/lib/i18n';
import { LEGAL_UPDATED } from '@/lib/legal/company';
import { LEGAL_DOCUMENTS, LEGAL_SLUGS, type LegalSlug } from '@/lib/legal/documents';
import { cn } from '@/lib/utils';
import { LegalBlockView } from './legal-text';

// Libellé d'un document dans la langue de l'interface (le texte lui-même est en anglais).
export function legalLabel(t: Dictionary, slug: LegalSlug): string {
  return t.legal[slug];
}

// Liens vers les quatre documents, réutilisés par le pied de page de l'accueil et de cette page.
export function LegalLinks({ t, className, current }: { t: Dictionary; className?: string; current?: LegalSlug }) {
  return (
    <nav aria-label={t.legal.label} className={className}>
      <ul className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {LEGAL_SLUGS.map((slug) => (
          <li key={slug}>
            <Link
              href={`/legal/${slug}`}
              aria-current={slug === current ? 'page' : undefined}
              className="text-[13px] font-medium text-bs-ink-2 transition-colors hover:text-bs-blue aria-[current=page]:text-bs-ink"
            >
              {legalLabel(t, slug)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// Page légale claire : en-tête simple, titre sur la lumière pastel de l'accueil, onglets des quatre documents,
// sommaire collant à gauche et texte anglais (lang="en") à droite.
export function LegalPage({ t, locale, slug }: { t: Dictionary; locale: Locale; slug: LegalSlug }) {
  const doc = LEGAL_DOCUMENTS[slug];
  const l = t.legal;
  return (
    <div className="bs-light min-h-dvh overflow-x-clip">
      <header className="sticky top-0 z-40 border-b border-bs-line/70 bg-white/80 backdrop-blur-md supports-[backdrop-filter]:bg-white/70">
        <div className="mx-auto flex h-[76px] max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" aria-label={`${t.common.brand} ${t.common.appName}`} className="w-fit">
            <BsWordmark product={t.common.appName} />
          </Link>
          <div className="flex items-center gap-3">
            <LightLanguageSwitch locale={locale} label={t.common.language} />
            <Link href="/" className="bs-btn bs-btn-ghost hidden md:inline-flex">
              <ArrowLeft className="size-4" aria-hidden="true" /> {t.common.home}
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="bs-hero-light border-b border-bs-line">
          <div className="bs-enter mx-auto max-w-[1280px] px-4 pt-14 pb-10 sm:px-6 lg:pt-20">
            <p className="bs-eyebrow">
              <FileText className="size-4" aria-hidden="true" /> {l.eyebrow}
            </p>
            <h1 lang="en" className="mt-4 font-display text-[40px] leading-[1.05] font-bold tracking-[-0.035em] text-bs-ink sm:text-[54px]">
              <span className="bs-gradient-text text-transparent">{doc.title}</span>
            </h1>
            <p lang="en" className="mt-4 max-w-[680px] text-[17px] leading-relaxed text-bs-ink-2">
              {doc.summary}
            </p>
            <p className="mt-4 text-[14px] font-medium text-bs-ink-2">
              {l.updated} <time dateTime={LEGAL_UPDATED}>{formatDate(new Date(`${LEGAL_UPDATED}T12:00:00Z`), locale)}</time>
            </p>
            <nav aria-label={l.otherDocs} className="mt-8">
              <ul className="grid grid-cols-2 gap-1.5 rounded-2xl border border-bs-line bg-white/80 p-1.5 shadow-[var(--bs-shadow-sm)] backdrop-blur sm:flex sm:w-max sm:gap-2">
                {LEGAL_SLUGS.map((item) => (
                  <li key={item}>
                    <Link
                      href={`/legal/${item}`}
                      aria-current={item === slug ? 'page' : undefined}
                      className={cn(
                        'flex min-h-10 items-center justify-center rounded-xl px-3 py-2 text-center text-[14px] leading-tight font-semibold transition-colors sm:px-4 sm:text-[14.5px] sm:whitespace-nowrap',
                        item === slug ? 'bg-bs-ink text-white' : 'text-bs-ink-2 hover:bg-bs-soft hover:text-bs-ink',
                      )}
                    >
                      {legalLabel(t, item)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </section>

        <div className="mx-auto grid max-w-[1280px] gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-16 lg:py-16">
          <aside className="hidden lg:block">
            <nav aria-label={l.onThisPage} className="sticky top-[100px]">
              <p className="text-[12.5px] font-bold tracking-[0.06em] text-bs-ink uppercase">{l.onThisPage}</p>
              <ol lang="en" className="mt-4 grid gap-1 border-l border-bs-line">
                {doc.sections.map((section) => (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      className="-ml-px block border-l-2 border-transparent py-1.5 pl-4 text-[14px] leading-snug text-bs-ink-2 transition-colors hover:border-bs-blue hover:text-bs-ink"
                    >
                      {section.heading}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </aside>

          <div className="min-w-0">
            {l.englishOnly && (
              <p className="mb-10 flex gap-3 rounded-2xl border border-bs-blue/20 bg-bs-blue/[0.06] px-5 py-4 text-[15px] leading-relaxed text-bs-ink">
                <Globe className="mt-0.5 size-5 shrink-0 text-bs-blue" aria-hidden="true" />
                <span>{l.englishOnly}</span>
              </p>
            )}
            <article lang="en" className="grid max-w-[760px] gap-12">
              {doc.sections.map((section) => (
                <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="scroll-mt-28">
                  <h2 id={`${section.id}-title`} className="font-display text-[24px] leading-tight font-bold tracking-[-0.02em] text-bs-ink">
                    {section.heading}
                  </h2>
                  <div className="mt-4 grid gap-4 text-[16px] leading-[1.7] text-bs-ink">
                    {section.blocks.map((block, i) => (
                      <LegalBlockView key={i} block={block} />
                    ))}
                  </div>
                </section>
              ))}
            </article>
          </div>
        </div>
      </main>

      <footer className="border-t border-bs-line bg-bs-soft">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-5 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
          <p className="text-[13px] text-bs-ink-2">{t.landing.footer.rights}</p>
          <LegalLinks t={t} current={slug} />
        </div>
      </footer>
    </div>
  );
}
