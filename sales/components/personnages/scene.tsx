'use client';

import { useEffect, useRef } from 'react';
import { CADRES, CADRE_GESTE } from './cadres';
import { apresIntro } from './intro';
import type { Allure, NomScene, Suite } from './moteur';

// Un personnage BlackStart dans la page : une vraie animation SVG dessinée en direct par le navigateur (ni vidéo ni
// image), nette à toutes les tailles. Demande d'albino du 2026-12-24 : « une animation vraie », qui démarre seule et
// reprend seule, sans bouton ; le même personnage avec un geste différent selon la section.
//
// - nom : une des 13 scènes (passe, simulation, loupe, trophee…) ; suite : une même personne qui enchaîne des gestes.
// - Le moteur (components/personnages/moteur.ts) n'est chargé qu'à l'approche de l'écran.
// - La scène se construit quand elle entre à l'écran, puis vit doucement tant qu'on la voit, et s'arrête hors de l'écran.
//   Chaque retour à l'écran la reconstruit (animation à chaque défilement, demande d'albino du 2026-12-24).
// - « Réduire les animations » : la scène posée, immobile.
export function Scene({
  nom,
  suite,
  allure,
  duree,
  label,
  className,
}: {
  nom?: NomScene;
  suite?: Suite;
  allure?: Allure;
  // Secondes avant de se poser ; sans durée, la scène vit tant qu'on la voit.
  duree?: number;
  // Sans label, la scène est décorative (cachée aux lecteurs d'écran).
  label?: string;
  className?: string;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const cle = JSON.stringify([nom, suite, allure, duree]);
  const cadre = (nom ? CADRES[nom] : CADRE_GESTE).join(' ');

  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const quoi: NomScene | Suite = nom ?? suite ?? [[0, 'montre']];
    let arret: (() => void) | undefined;
    let fini = false;
    let pret = false;
    const demarre = async () => {
      const [moteur] = await Promise.all([import('./moteur'), apresIntro()]);
      if (fini || !pret) return;
      arret?.();
      arret = moteur.scenes().vit(svg, quoi, { duree, joue: allure });
    };
    // Le moteur se charge un peu avant l'écran ; quand la scène s'en éloigne tout à fait, elle sera reconstruite au
    // prochain passage.
    const oeil = new IntersectionObserver(
      (entrees) => {
        const proche = entrees[entrees.length - 1].isIntersecting;
        if (proche && !pret) {
          pret = true;
          void demarre();
        } else if (!proche && pret) {
          pret = false;
          arret?.();
          arret = undefined;
        }
      },
      { rootMargin: '240px 0px' },
    );
    oeil.observe(svg);
    return () => {
      fini = true;
      oeil.disconnect();
      arret?.();
    };
    // cle résume nom, suite, allure et duree.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);

  return (
    <svg
      ref={ref}
      viewBox={cadre}
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      data-scene={nom ?? 'gestes'}
      data-sans-teinte=""
      style={{ overflow: 'visible' }}
    />
  );
}
