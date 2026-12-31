'use client';

import { useId, useState } from 'react';
import { cn } from '@/lib/utils';

// Onglets de l'Intelligence IA : rail clair, onglet actif en carte blanche (comme le choix de période de l'accueil).
// Les panneaux arrivent déjà rendus par le serveur : seul le choix de l'onglet vit dans le navigateur.
export function IntelTabs({ tabs, label }: { tabs: { key: string; label: string; panel: React.ReactNode }[]; label: string }) {
  const [active, setActive] = useState(tabs[0]?.key);
  const id = useId();
  const move = (from: number, step: number) => {
    const next = tabs[(from + step + tabs.length) % tabs.length];
    setActive(next.key);
    document.getElementById(`${id}-tab-${next.key}`)?.focus();
  };
  return (
    <div>
      <div className="max-w-full overflow-x-auto [scrollbar-width:none]">
        <div role="tablist" aria-label={label} className="inline-flex gap-1 rounded-xl bg-bs-soft p-1 ring-1 ring-bs-line">
          {tabs.map((tab, i) => (
            <button
              key={tab.key}
              id={`${id}-tab-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={active === tab.key}
              aria-controls={`${id}-panel-${tab.key}`}
              tabIndex={active === tab.key ? 0 : -1}
              onClick={() => setActive(tab.key)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') move(i, 1);
                if (e.key === 'ArrowLeft') move(i, -1);
              }}
              className={cn(
                'h-9 shrink-0 rounded-lg px-4 text-[13.5px] whitespace-nowrap transition-colors sm:px-5',
                active === tab.key ? 'bg-white font-semibold text-bs-ink shadow-[0_1px_3px_rgb(23_23_43/0.12)]' : 'font-medium text-bs-ink-2 hover:text-bs-ink',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.key}
          id={`${id}-panel-${tab.key}`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${tab.key}`}
          hidden={active !== tab.key}
          className="mt-6"
        >
          {tab.panel}
        </div>
      ))}
    </div>
  );
}
