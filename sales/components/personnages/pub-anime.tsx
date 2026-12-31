'use client';

import { useEffect, useRef, useState } from 'react';
import { BsMark } from '@/components/landing/mark';
import { cn } from '@/lib/utils';
import { CADRES } from './cadres';
import { animationsReduites, apresIntro } from './intro';
import type { NomScene } from './moteur';

// Pub BlackStart de l'accueil, en vraie animation (demande d'albino du 2026-12-24 : « pas en MP4 mais en une animation
// vraie », « que l'animation se fasse automatiquement, pas besoin de relancer »). Quatre temps, chacun avec sa scène
// dessinée en direct par le navigateur (personnages du CRM, components/personnages) et son texte en vraie page :
// le prospect IA décroche (simulation), il renvoie chaque objection (passe), le score par compétence (graphique),
// puis le slogan et la signature (signature).
//
// Elle démarre seule quand elle arrive à l'écran, enchaîne les quatre temps et recommence seule, sans bouton. Elle
// s'arrête hors de l'écran et repart du début au retour. « Réduire les animations » : le premier temps, posé.
export type TempsPub = { kicker: string; start: string; accent: string; text: string };

const SCENES: NomScene[] = ['simulation', 'passe', 'graphique', 'signature'];
// Durée de chaque temps, en secondes : le temps de construire la scène, puis de la voir vivre un peu.
const DUREES = [5.6, 5.8, 5.4, 6.4];
const TOTAL = DUREES.reduce((a, b) => a + b, 0);

function moment(t: number): [number, number] {
  let reste = ((t % TOTAL) + TOTAL) % TOTAL;
  for (let i = 0; i < DUREES.length; i++) {
    if (reste < DUREES[i]) return [i, reste];
    reste -= DUREES[i];
  }
  return [0, 0];
}

export function PubAnime({ temps, product, className }: { temps: TempsPub[]; product: string; className?: string }) {
  const [actif, setActif] = useState(0);
  const boite = useRef<HTMLDivElement>(null);
  const dessins = useRef<(SVGSVGElement | null)[]>([]);
  const barres = useRef<(HTMLElement | null)[]>([]);

  useEffect(() => {
    const racine = boite.current;
    if (!racine) return;
    let fini = false;
    let image = 0;
    let dernier = 0;
    let t = 0;
    let courant = -1;
    let visible = false;
    let moteur: typeof import('./moteur') | null = null;

    const peint = (i: number, local: number | undefined) => {
      const svg = dessins.current[i];
      if (moteur && svg) moteur.scenes().peint(svg, moteur.scenes().dessine(SCENES[i], local));
    };
    const avance = (i: number, k: number) => {
      barres.current.forEach((b, j) => {
        if (b) b.style.transform = `scaleX(${j < i ? 1 : j === i ? k : 0})`;
      });
    };
    const pas = (maintenant: number) => {
      image = 0;
      if (fini || !visible || !moteur) {
        dernier = 0;
        return;
      }
      if (dernier) t += Math.min(0.1, (maintenant - dernier) / 1000);
      dernier = maintenant;
      const [i, local] = moment(t);
      if (i !== courant) {
        courant = i;
        setActif(i);
      }
      peint(i, local);
      avance(i, local / DUREES[i]);
      image = requestAnimationFrame(pas);
    };
    const relance = () => {
      if (!image && visible && moteur && !fini) {
        dernier = 0;
        image = requestAnimationFrame(pas);
      }
    };

    const oeil = new IntersectionObserver(
      (entrees) => {
        const e = entrees[entrees.length - 1];
        if (e.intersectionRatio >= 0.3) {
          visible = true;
          relance();
        } else if (!e.isIntersecting) {
          // Sortie de l'écran : elle repartira du premier temps au retour.
          visible = false;
          t = 0;
        } else {
          visible = false;
        }
      },
      { threshold: [0, 0.3] },
    );

    void (async () => {
      const [m] = await Promise.all([import('./moteur'), apresIntro()]);
      if (fini) return;
      moteur = m;
      if (animationsReduites()) {
        peint(0, undefined);
        return;
      }
      peint(0, 0);
      oeil.observe(racine);
    })();

    return () => {
      fini = true;
      oeil.disconnect();
      cancelAnimationFrame(image);
    };
  }, []);

  return (
    <div ref={boite} className={cn('bs-pub grid overflow-hidden lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]', className)}>
      {/* Pour les lecteurs d'écran : les quatre temps, sans le mouvement. */}
      <ol className="sr-only">
        {temps.map((x) => (
          <li key={x.kicker}>
            {x.kicker}. {x.start}
            {x.accent} {x.text}
          </li>
        ))}
      </ol>

      <div className="bs-pub-scene relative order-1 aspect-[1.22] lg:order-2 lg:aspect-auto lg:min-h-[520px]" aria-hidden="true" data-sans-teinte="">
        {SCENES.map((nom, i) => (
          <svg
            key={nom}
            ref={(el) => {
              dessins.current[i] = el;
            }}
            viewBox={CADRES[nom].join(' ')}
            focusable="false"
            data-actif={i === actif ? '' : undefined}
            className="bs-pub-dessin absolute inset-[5%] size-[90%] overflow-visible"
          />
        ))}
      </div>

      <div className="relative order-2 flex flex-col p-6 sm:p-9 lg:order-1 lg:p-11" aria-hidden="true">
        <span className="flex items-center gap-2.5">
          <BsMark className="size-7" />
          <span className="font-display text-[19px] leading-none font-bold tracking-[-0.02em] text-bs-ink">
            BlackStart <span className="text-[#0468ff]">{product}</span>
          </span>
        </span>
        <div className="mt-7 grid flex-1 content-center lg:mt-0">
          {temps.map((x, i) => (
            <div key={x.kicker} className="bs-pub-temps [grid-area:1/1]" data-actif={i === actif ? '' : undefined}>
              <p className="text-[12.5px] font-bold tracking-[0.14em] text-[#0468ff] uppercase">
                <span className="tabular-nums">{String(i + 1).padStart(2, '0')}</span> · {x.kicker}
              </p>
              <p className="mt-3 font-display text-[clamp(30px,3.6vw,46px)] leading-[1.04] font-bold tracking-[-0.035em] text-[#0b1c34] text-balance">
                {x.start}
                <span className="text-[#0468ff]">{x.accent}</span>
              </p>
              <p className="mt-4 max-w-[44ch] text-[16.5px] leading-relaxed text-[#3f4d66] text-pretty">{x.text}</p>
            </div>
          ))}
        </div>
        <div className="bs-pub-barres mt-8 flex gap-2">
          {temps.map((x, i) => (
            <i key={x.kicker} className="relative block h-[5px] flex-1 overflow-hidden rounded-full bg-[#dfe7f3]">
              <b
                ref={(el) => {
                  barres.current[i] = el;
                }}
                className="absolute inset-0 origin-left rounded-full bg-[linear-gradient(90deg,#0468ff,#04cffd)]"
                style={{ transform: 'scaleX(0)' }}
              />
            </i>
          ))}
        </div>
      </div>
    </div>
  );
}
