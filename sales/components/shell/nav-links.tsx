'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CreditCard, Gauge, History, LayoutDashboard, Library, PlusCircle, Settings, Sparkles, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

const ICONS = {
  dashboard: LayoutDashboard,
  scenarios: Library,
  generate: Sparkles,
  history: History,
  new: PlusCircle,
  settings: Settings,
  billing: CreditCard,
  team: Users,
  admin: Gauge,
};
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS };
export type NavGroup = { title: string | null; items: NavItem[] };

// Navigation de la barre latérale claire (comme l'aperçu du tableau de bord de l'accueil) : lien actif en violet
// sur fond lilas, les autres en encre secondaire.
export function NavLinks({ groups, label }: { groups: NavGroup[]; label?: string }) {
  const pathname = usePathname();
  // Le lien le plus précis gagne : /scenarios/new ne doit pas aussi activer /scenarios.
  const all = groups.flatMap((g) => g.items);
  const active = all
    .filter((i) => pathname === i.href || pathname.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav aria-label={label} className="grid gap-6">
      {groups.map((group, gi) => (
        <div key={group.title ?? gi} className="grid gap-1">
          {group.title && <p className="px-3 pb-1.5 text-[11px] font-semibold tracking-[0.08em] text-bs-ink-2 uppercase">{group.title}</p>}
          {group.items.map((item) => {
            const Icon = ICONS[item.icon];
            const isActive = item.href === active;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] transition-colors',
                  isActive ? 'bg-[#f1ecfe] font-semibold text-bs-violet' : 'font-medium text-bs-ink-2 hover:bg-bs-soft hover:text-bs-ink',
                )}
              >
                <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
