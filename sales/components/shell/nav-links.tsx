'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CircleHelp, CreditCard, Gauge, History, LayoutGrid, Library, PlusCircle, Settings, Sparkles, TrendingUp, Users } from 'lucide-react';
import { useMenuReplie } from '@/components/shell/menu-repliable';
import { cn } from '@/lib/utils';

const ICONS = {
  dashboard: LayoutGrid,
  scenarios: Library,
  generate: Sparkles,
  history: History,
  new: PlusCircle,
  settings: Settings,
  billing: CreditCard,
  team: Users,
  admin: Gauge,
  members: Users,
  performance: TrendingUp,
  help: CircleHelp,
};
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS };
export type NavGroup = { title: string | null; items: NavItem[] };

// Navigation de la barre latérale claire (comme l'aperçu du tableau de bord de l'accueil) : lien actif en violet
// sur fond lilas, les autres en encre secondaire. Version bleue : barre bleu nuit (classes bs-nav-*, app/bs-apparence.css).
// Un lien avec ancre (#) n'est jamais marqué actif : il mène à une partie d'une page.
export function NavLinks({ groups, label }: { groups: NavGroup[]; label?: string }) {
  const pathname = usePathname();
  // Menu replié : seules les icônes restent ; le nom reste lu par les lecteurs d'écran et s'affiche en bulle.
  const replie = useMenuReplie();
  // Le lien le plus précis gagne : /scenarios/new ne doit pas aussi activer /scenarios.
  const all = groups.flatMap((g) => g.items).filter((i) => !i.href.includes('#'));
  const active = all
    .filter((i) => pathname === i.href || pathname.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav aria-label={label} className="grid gap-6">
      {groups.map((group, gi) => (
        <div key={group.title ?? gi} className="grid gap-1">
          {group.title && <p className="bs-nav-titre px-3 pb-1.5 text-[11px] font-semibold tracking-[0.08em] text-bs-ink-2 uppercase">{group.title}</p>}
          {group.items.map((item) => {
            const Icon = ICONS[item.icon];
            const isActive = item.href === active;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                title={replie ? item.label : undefined}
                className={cn(
                  'bs-nav-lien flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] transition-colors',
                  isActive ? 'bg-[#f1ecfe] font-semibold text-bs-violet' : 'font-medium text-bs-ink-2 hover:bg-bs-soft hover:text-bs-ink',
                )}
              >
                <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                <span className="bs-nav-texte">{item.label}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
