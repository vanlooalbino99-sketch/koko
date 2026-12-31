import { VerreIcon, type VerreName } from '@/components/verre/icon';
import { cn } from '@/lib/utils';

// Panneau d'une section des réglages : carte blanche Blackstart, objet de verre, titre et sous-titre, action à droite, puis
// le contenu.
export function SettingsPanel({
  icon,
  title,
  subtitle,
  actions,
  className,
  children,
}: {
  icon: VerreName;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby="settings-title" className="bs-panel bs-enter min-w-0 overflow-hidden" style={{ ['--d' as string]: '80ms' }}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-bs-line px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <VerreIcon name={icon} size={64} className="-my-1.5 -ml-2" />
          <div className="min-w-0">
            <h1 id="settings-title" className="font-display text-[24px] leading-[1.1] font-bold tracking-[-0.03em] text-bs-ink">
              {title}
            </h1>
            {subtitle && <p className="mt-1 text-[14px] text-bs-ink-2">{subtitle}</p>}
          </div>
        </div>
        {actions}
      </header>
      <div className={cn('grid gap-5 p-4 sm:p-6', className)}>{children}</div>
    </section>
  );
}
