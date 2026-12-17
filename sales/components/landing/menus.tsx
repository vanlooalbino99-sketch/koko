'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { BookOpen, ChevronDown, CircleHelp, CirclePlay, Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';

// Menus de l'en-tête public : « Ressources » (liste déroulante) et le menu des petits écrans.
// Ils se ferment au clic extérieur, avec Échap et quand on choisit un lien.

export type ResourceItem = { href: string; title: string; text: string; icon: 'demo' | 'how' | 'faq' };
const ICONS = { demo: CirclePlay, how: BookOpen, faq: CircleHelp } as const;
const TONES = { demo: 'violet', how: 'blue', faq: 'pink' } as const;

function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) closeRef.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return ref;
}

function ResourceLinks({ items, onPick }: { items: ResourceItem[]; onPick: () => void }) {
  return (
    <ul className="grid gap-1">
      {items.map((item) => {
        const Icon = ICONS[item.icon];
        return (
          <li key={item.href}>
            <Link href={item.href} onClick={onPick} className="flex items-start gap-3 rounded-xl p-3 transition-colors hover:bg-bs-soft">
              <span className="bs-chip mt-0.5" data-tone={TONES[item.icon]}>
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-[14.5px] font-semibold text-bs-ink">{item.title}</span>
                <span className="mt-0.5 block text-[13px] leading-snug text-bs-ink-2">{item.text}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function ResourcesMenu({ label, items }: { label: string; items: ResourceItem[] }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const ref = useDismiss(open, () => setOpen(false));
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 rounded-lg py-2 text-[15px] font-medium text-bs-ink transition-colors hover:text-bs-blue"
      >
        {label}
        <ChevronDown className={cn('size-4 transition-transform duration-200', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <div id={panelId} className="bs-card absolute top-full left-1/2 z-50 mt-3 w-[340px] -translate-x-1/2 p-2 shadow-[0_24px_60px_-20px_rgb(23_23_43/0.25)]">
          <ResourceLinks items={items} onPick={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

export function MobileMenu({
  label,
  closeLabel,
  links,
  resourcesLabel,
  resources,
  children,
}: {
  label: string;
  closeLabel: string;
  links: { href: string; label: string }[];
  resourcesLabel: string;
  resources: ResourceItem[];
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const ref = useDismiss(open, () => setOpen(false));
  return (
    <div ref={ref} className="xl:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? closeLabel : label}
        onClick={() => setOpen((v) => !v)}
        className="grid size-11 place-items-center rounded-xl border border-bs-line bg-white text-bs-ink shadow-[0_1px_2px_rgb(23_23_43/0.05)]"
      >
        {open ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
      </button>
      {open && (
        <div id={panelId} className="absolute inset-x-0 top-full z-50 border-b border-bs-line bg-white shadow-[0_30px_60px_-30px_rgb(23_23_43/0.3)]">
          <div className="mx-auto max-w-[1280px] px-4 pt-3 pb-6 sm:px-6">
            <ul className="grid gap-1">
              {links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-3 text-[16px] font-semibold text-bs-ink hover:bg-bs-soft">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-4 px-3 text-[12.5px] font-bold tracking-[0.08em] text-bs-violet uppercase">{resourcesLabel}</p>
            <div className="mt-1">
              <ResourceLinks items={resources} onPick={() => setOpen(false)} />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-bs-line px-1 pt-5">{children}</div>
          </div>
        </div>
      )}
    </div>
  );
}
