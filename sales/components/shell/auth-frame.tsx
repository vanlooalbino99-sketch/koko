import Link from 'next/link';
import { Check } from 'lucide-react';
import { LightLanguageSwitch } from '@/components/landing/header';
import { BsWordmark } from '@/components/landing/mark';
import { getI18n } from '@/lib/server/context';

// Cadre des pages hors de l'application (connexion, inscription, invitation), au design clair Blackstart
// (skill blackstart-premium-saas) : formulaire à gauche, panneau en dégradé avec la promesse du produit à droite.
export async function AuthFrame({ children }: { children: React.ReactNode }) {
  const { t, locale } = await getI18n();
  const l = t.landing;
  return (
    <div className="bs-light bs-app-light grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <div className="bs-hero-light flex min-w-0 flex-col">
        <header className="flex items-center justify-between gap-4 px-4 py-5 sm:px-8">
          <Link href="/" aria-label={`${t.common.brand} ${t.common.appName}`}>
            <BsWordmark product={t.common.appName} />
          </Link>
          <LightLanguageSwitch locale={locale} label={t.common.language} />
        </header>
        <main className="flex flex-1 items-start justify-center px-4 pt-6 pb-16 sm:items-center sm:pt-0">
          <div className="bs-card bs-enter w-full max-w-md p-6 shadow-[0_30px_70px_-34px_rgb(52_87_245/0.35)] sm:p-8">{children}</div>
        </main>
      </div>
      <aside className="bs-cta-band relative hidden overflow-hidden px-14 py-16 text-white lg:flex lg:flex-col lg:justify-center">
        <span aria-hidden="true" className="absolute -top-40 -right-24 size-[460px] rounded-full border border-white/15" />
        <span aria-hidden="true" className="absolute -bottom-52 -left-24 size-[520px] rounded-full border border-white/15" />
        <p className="relative text-[12.5px] font-bold tracking-[0.08em] text-white/80 uppercase">{t.common.brand} · {t.common.appName}</p>
        <p className="relative mt-5 max-w-[520px] font-display text-[40px] leading-[1.08] font-bold tracking-[-0.03em] text-balance">
          {l.titleLine1} {l.titleLine2}
        </p>
        <ul className="relative mt-8 grid gap-3">
          {l.benefits.map((b) => (
            <li key={b} className="flex items-center gap-3 text-[16px] font-medium text-white/95">
              <span className="grid size-6 place-items-center rounded-full bg-white/20 ring-1 ring-white/30">
                <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
              </span>
              {b}
            </li>
          ))}
        </ul>
        <div aria-hidden="true" className="relative mt-12 max-w-[440px] rounded-[22px] bg-white p-6 text-bs-ink shadow-[0_30px_60px_-28px_rgb(23_23_43/0.55)]">
          <p className="bs-accent-text w-fit font-display text-[18px] font-semibold">{l.simulation.prospectName}</p>
          <p className="mt-2 text-[15.5px] leading-snug">{l.simulation.prospectLine}</p>
          <p className="mt-4 flex items-center gap-2 border-t border-bs-line pt-4 text-[13px] text-bs-ink-2">
            <span className="size-2.5 rounded-full bg-bs-red" />
            <span className="tabular-nums">0:24</span> · {l.simulation.recording}
          </p>
        </div>
      </aside>
    </div>
  );
}
