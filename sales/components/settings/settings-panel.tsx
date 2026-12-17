import { cn } from '@/lib/utils';

// Panneau d'une section des réglages : carte blanche Blackstart, titre et sous-titre, action à droite, puis le contenu.
export function SettingsPanel({
  title,
  subtitle,
  actions,
  className,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby="settings-title" className="bs-panel bs-enter min-w-0 overflow-hidden" style={{ ['--d' as string]: '80ms' }}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-bs-line px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h1 id="settings-title" className="text-[18px] leading-snug font-semibold tracking-[-0.015em] text-bs-ink">
            {title}
          </h1>
          {subtitle && <p className="mt-0.5 text-[13.5px] text-bs-ink-2">{subtitle}</p>}
        </div>
        {actions}
      </header>
      <div className={cn('grid gap-5 p-4 sm:p-6', className)}>{children}</div>
    </section>
  );
}
