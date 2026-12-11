'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, CircleUserRound, ReceiptText, Settings, UserRound, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

const ICONS = {
  profile: UserRound,
  organization: Building2,
  team: Users,
  billing: ReceiptText,
  account: CircleUserRound,
  settings: Settings,
};
export type SettingsNavItem = { href: string; label: string; icon: keyof typeof ICONS };

// Sous-navigation des réglages : carte blanche collée en haut sur ordinateur, rangée qui défile sur téléphone.
// Section ouverte en violet, comme la barre latérale.
export function SettingsNav({ label, items }: { label: string; items: SettingsNavItem[] }) {
  const pathname = usePathname();
  const list = useRef<HTMLUListElement>(null);
  // Sur téléphone, la rangée défile jusqu'à la section ouverte.
  useEffect(() => {
    const ul = list.current;
    const active = ul?.querySelector<HTMLElement>('[aria-current="page"]');
    if (ul && active && ul.scrollWidth > ul.clientWidth) ul.scrollLeft = active.offsetLeft - (ul.clientWidth - active.offsetWidth) / 2;
  }, [pathname]);
  return (
    <nav aria-label={label} className="bs-panel bs-enter min-w-0 p-2 lg:sticky lg:top-24" style={{ ['--d' as string]: '40ms' }}>
      <ul ref={list} className="relative flex gap-1 overflow-x-auto [scrollbar-width:none] lg:grid lg:overflow-visible">
        {items.map((item) => {
          const Icon = ICONS[item.icon];
          const active = pathname === item.href;
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] whitespace-nowrap transition-colors lg:whitespace-normal',
                  active ? 'bg-[#f1ecfe] font-semibold text-bs-violet' : 'font-medium text-bs-ink-2 hover:bg-bs-soft hover:text-bs-ink',
                )}
              >
                <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
