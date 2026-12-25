'use client';

import { createContext, useCallback, useContext, useState } from 'react';
import { PanelLeft } from 'lucide-react';
import { MENU_COOKIE } from '@/lib/menu';
import { cn } from '@/lib/utils';

const Menu = createContext<{ replie: boolean; basculer: () => void }>({ replie: false, basculer: () => {} });

// Le menu replié est une colonne d'icônes de 68 px (app/bs-menu.css, à partir de 1024 px de large : en dessous, le menu
// s'ouvre par le bouton ☰). Rien n'est animé. Le choix est gardé un an sur l'appareil.
export function CoqueRepliable({ initial, className, children }: { initial: boolean; className?: string; children: React.ReactNode }) {
  const [replie, setReplie] = useState(initial);
  const basculer = useCallback(() => {
    const apres = !replie;
    const securise = window.location.protocol === 'https:' ? '; secure' : '';
    document.cookie = `${MENU_COOKIE}=${apres ? 'replie' : ''}; path=/; max-age=${apres ? 365 * 24 * 60 * 60 : 0}; samesite=lax${securise}`;
    setReplie(apres);
  }, [replie]);
  return (
    <Menu.Provider value={{ replie, basculer }}>
      <div data-menu={replie ? 'replie' : undefined} className={cn('bs-coque', className)}>
        {children}
      </div>
    </Menu.Provider>
  );
}

export function useMenuReplie() {
  return useContext(Menu).replie;
}

// Tout à gauche de la barre du haut, juste après le menu (même place que dans le CRM). Sans fond, sans bord et sans
// effet au survol, comme albino l'a demandé ; seul le contour du clavier reste visible au focus.
export function BoutonMenu({ labels, controle }: { labels: { collapse: string; expand: string }; controle: string }) {
  const { replie, basculer } = useContext(Menu);
  const libelle = replie ? labels.expand : labels.collapse;
  return (
    <button
      type="button"
      onClick={basculer}
      aria-label={libelle}
      aria-expanded={!replie}
      aria-controls={controle}
      className="hidden size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-bs-ink-2 outline-none focus-visible:ring-2 focus-visible:ring-bs-blue/40 lg:grid"
    >
      <PanelLeft className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />
    </button>
  );
}
