import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { BsWordmark } from '@/components/landing/mark';
import { getI18n } from '@/lib/server/context';

// Page introuvable, au style clair de l'accueil : logo, 404 en dégradé, retour à l'accueil.
export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <div className="bs-light bs-app-light bs-hero-light flex min-h-dvh flex-col">
      <header className="px-4 py-5 sm:px-8">
        <Link href="/" aria-label={`${t.common.brand} ${t.common.appName}`} className="inline-flex">
          <BsWordmark product={t.common.appName} />
        </Link>
      </header>
      <main className="grid flex-1 place-items-center px-4 pb-24 text-center">
        <div className="bs-enter">
          <p className="bs-gradient-text font-display text-[88px] leading-none font-bold tracking-[-0.04em]">404</p>
          <h1 className="mt-4 text-[28px] leading-tight font-bold tracking-[-0.025em] text-bs-ink">{t.common.notFound}</h1>
          <p className="mx-auto mt-2 max-w-md text-[16px] text-bs-ink-2">{t.common.notFoundText}</p>
          <Link href="/" className="bs-btn bs-btn-primary mt-8">
            <ArrowLeft className="size-4" aria-hidden="true" /> {t.common.home}
          </Link>
        </div>
      </main>
    </div>
  );
}
