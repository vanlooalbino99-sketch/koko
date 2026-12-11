'use client';

import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';

// Recherche de scénarios, ouverte au clavier avec ⌘K (Mac) ou Ctrl K.
export function SearchBox({ label }: { label: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [mac, setMac] = useState(true);
  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent));
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <form action="/scenarios" role="search" className="relative w-full max-w-[340px]">
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-bs-ink-2" aria-hidden="true" />
      <input
        ref={input}
        name="q"
        type="search"
        placeholder={label}
        aria-label={label}
        className="h-10 w-full rounded-xl border border-bs-line bg-bs-soft pr-16 pl-10 text-[13.5px] text-bs-ink outline-none transition-[border-color,box-shadow,background-color] placeholder:text-bs-ink-3 hover:border-[#dcdce8] focus-visible:border-bs-blue/50 focus-visible:bg-white focus-visible:ring-[3px] focus-visible:ring-bs-blue/15"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md border border-bs-line bg-white px-1.5 py-0.5 font-sans text-[11px] font-medium text-bs-ink-2">
        {mac ? '⌘K' : 'Ctrl K'}
      </kbd>
    </form>
  );
}
