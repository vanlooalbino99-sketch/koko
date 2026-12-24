import Link from 'next/link';
import { LightLanguageSwitch } from '@/components/landing/header';
import { BsWordmark } from '@/components/landing/mark';
import { ProspectAvatar } from '@/components/avatars/prospect-avatar';
import { VerreIcon } from '@/components/verre/icon';
import { getI18n } from '@/lib/server/context';
import { ImageVerre } from '@/components/apparence/image-verre';

// Cadre des pages hors de l'application (connexion, inscription, invitation), au design clair Blackstart
// (skill blackstart-premium-saas) : formulaire à gauche ; à droite, la promesse du produit au-dessus d'une voix de verre
// vue de tout près, et un prospect qui attend sa réponse.
export async function AuthFrame({ children }: { children: React.ReactNode }) {
  const { t, locale } = await getI18n();
  const l = t.landing;
  return (
    <div className="bs-light bs-app-light grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <div className="flex min-w-0 flex-col bg-white lg:bg-bs-soft">
        <header className="flex items-center justify-between gap-4 px-4 py-5 sm:px-8">
          <Link href="/" aria-label={`${t.common.brand} ${t.common.appName}`}>
            <BsWordmark product={t.common.appName} />
          </Link>
          <LightLanguageSwitch locale={locale} label={t.common.language} />
        </header>
        <main className="flex flex-1 items-start justify-center px-4 pt-6 pb-16 sm:items-center sm:pt-0">
          <div className="bs-card bs-enter w-full max-w-md rounded-[28px] p-6 shadow-[0_40px_80px_-44px_rgb(70_50_210/0.45)] sm:p-9">{children}</div>
        </main>
      </div>
      <aside className="relative hidden overflow-hidden bg-white lg:block">
        <ImageVerre
          src="/verre/v1/orgue-1240.webp"
          srcSet="/verre/v1/orgue-620.webp 620w, /verre/v1/orgue-1240.webp 1240w"
          sizes="48vw"
          width={1240}
          height={1500}
          alt=""
          decoding="async"
          fetchPriority="high"
          className="bs-orgue"
        />
        <div className="relative flex min-h-dvh flex-col px-10 pt-[clamp(40px,8vh,88px)] pb-10 xl:px-16">
          <p className="max-w-[14ch] font-display text-[clamp(38px,4vw,60px)] leading-[0.98] font-bold tracking-[-0.045em] text-balance text-bs-ink">
            {l.titleLine1} {l.titleLine2}
          </p>
          <ul className="mt-7 grid gap-2.5">
            {l.benefits.map((b) => (
              <li key={b} className="flex items-center gap-3 text-[16px] font-medium text-bs-ink">
                <VerreIcon name="circle-check" size={26} />
                {b}
              </li>
            ))}
          </ul>
          <div aria-hidden="true" className="bs-plaque mt-auto flex w-full max-w-[400px] items-start gap-4 self-end p-5">
            <ProspectAvatar face={1036} size={56} />
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[13px] text-bs-ink-2">
                <span className="font-semibold text-bs-ink">{l.simulation.prospectName}</span>
                <span className="size-2 rounded-full bg-bs-red" />
                <span className="tabular-nums">0:24</span>
              </p>
              <p className="mt-1 text-[15.5px] leading-snug text-bs-ink">{l.simulation.prospectLine}</p>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
