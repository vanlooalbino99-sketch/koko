import { EllipsisVertical, LogOut } from 'lucide-react';
import { logOutAction } from '@/app/actions/auth';
import { LanguageSwitch } from '@/components/shell/language-switch';
import type { Locale } from '@/lib/domain';

export function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

// Bas de la barre latérale : avatar en dégradé Blackstart, nom, rôle, et un menu « ⋮ » (carte blanche qui s'ouvre
// vers le haut) pour la langue et la déconnexion.
export function AccountMenu({
  name,
  detail,
  locale,
  labels,
}: {
  name: string;
  detail: string;
  locale: Locale;
  labels: { menu: string; language: string; logout: string };
}) {
  return (
    <div className="bs-compte flex items-center gap-3 rounded-2xl border border-bs-line bg-white px-2.5 py-2.5">
      <span
        aria-hidden="true"
        className="grid size-9 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#3457f5,#7138e8_55%,#d64dbb)] text-xs font-bold text-white"
      >
        {initials(name)}
      </span>
      <span className="bs-compte-nom min-w-0 flex-1 leading-tight">
        <span className="block truncate text-[13.5px] font-semibold text-bs-ink">{name}</span>
        <span className="mt-0.5 block truncate text-[12px] text-bs-ink-2">{detail}</span>
      </span>
      <details className="relative">
        <summary
          className="grid size-8 cursor-pointer list-none place-items-center rounded-lg text-bs-ink-2 transition-colors hover:bg-bs-soft hover:text-bs-ink [&::-webkit-details-marker]:hidden"
          aria-label={labels.menu}
        >
          <EllipsisVertical className="size-4" aria-hidden="true" />
        </summary>
        <div className="bs-compte-menu absolute right-0 bottom-10 z-30 grid w-52 gap-1 rounded-[14px] border border-bs-line bg-white p-2 shadow-[0_12px_32px_-12px_rgb(23_23_43/0.22)]">
          <div className="flex items-center justify-between gap-2 px-2 py-1">
            <span className="text-[12.5px] font-medium text-bs-ink-2">{labels.language}</span>
            <LanguageSwitch locale={locale} label={labels.language} />
          </div>
          <form action={logOutAction}>
            <button
              type="submit"
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[13.5px] font-medium text-bs-ink transition-colors hover:bg-bs-soft"
            >
              <LogOut className="size-4 text-bs-ink-2" aria-hidden="true" /> {labels.logout}
            </button>
          </form>
        </div>
      </details>
    </div>
  );
}

// Version bleue, barre du haut à droite (modèle d'albino du 2026-12-24) : l'avatar ouvre une carte blanche vers le bas avec le nom,
// le rôle, la langue et la déconnexion.
export function AccountAvatar({
  name,
  detail,
  locale,
  labels,
}: {
  name: string;
  detail: string;
  locale: Locale;
  labels: { menu: string; language: string; logout: string };
}) {
  return (
    <details className="relative shrink-0">
      <summary
        className="grid size-9 cursor-pointer list-none place-items-center rounded-full bg-[#0b1c34] text-xs font-bold text-white ring-2 ring-white transition-shadow hover:ring-[#dbe3f0] [&::-webkit-details-marker]:hidden"
        aria-label={labels.menu}
      >
        <span aria-hidden="true">{initials(name)}</span>
      </summary>
      <div className="absolute top-11 right-0 z-40 grid w-64 gap-1 rounded-[14px] border border-bs-line bg-white p-2 shadow-[0_12px_32px_-12px_rgb(23_23_43/0.22)]">
        <div className="px-2 pt-1 pb-2 leading-tight">
          <span className="block truncate text-[13.5px] font-semibold text-bs-ink">{name}</span>
          <span className="mt-0.5 block truncate text-[12px] text-bs-ink-2">{detail}</span>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-bs-line px-2 pt-2 pb-1">
          <span className="text-[12.5px] font-medium text-bs-ink-2">{labels.language}</span>
          <LanguageSwitch locale={locale} label={labels.language} />
        </div>
        <form action={logOutAction}>
          <button
            type="submit"
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[13.5px] font-medium text-bs-ink transition-colors hover:bg-bs-soft"
          >
            <LogOut className="size-4 text-bs-ink-2" aria-hidden="true" /> {labels.logout}
          </button>
        </form>
      </div>
    </details>
  );
}
