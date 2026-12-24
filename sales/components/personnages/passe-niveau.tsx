'use client';

import { useEffect, useRef } from 'react';
import { animationsReduites, apresIntro } from './intro';
import type { Personnages } from './moteur';

// Tableau de bord : « attraper un ballon » (demande d'albino du 2026-12-23). Deux personnes se font une passe ; le ballon
// part de votre niveau et s'arrête où en est votre XP vers le niveau suivant (part, de 0 à 1). Chaque point cyan du trajet
// est un dixième du chemin parcouru. Au niveau Expert, le ballon est attrapé et la scène fête la réussite.
// Même scène que le tableau de bord du CRM (bsPersonnages.jouerPasse). Le lancer se rejoue à chaque retour à l'écran ;
// « Réduire les animations » montre directement le ballon à sa place. À 0 XP, jouerPasse ne bouge pas (le ballon reste
// dans les mains) : la personne arme alors son lancer et le trajet apparaît en gris, sans inventer de progrès.
export function PasseNiveau({ part, label, className }: { part: number; label: string; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    let arret: (() => void) | undefined;
    let fini = false;
    let vu = false;
    const lance = async () => {
      const [moteur] = await Promise.all([import('./moteur'), apresIntro()]);
      if (fini || !vu) return;
      arret?.();
      const valeur = Math.max(0, Math.min(1, part));
      const calme = animationsReduites();
      arret = valeur > 0 || calme ? moteur.personnages().jouerPasse(svg, { part: valeur, pas: 10, calme }) : armer(svg, moteur.personnages());
    };
    const oeil = new IntersectionObserver(
      (entrees) => {
        const e = entrees[entrees.length - 1];
        // Le lancer part quand un tiers de la scène est visible ; sortie tout à fait de l'écran, elle le rejouera.
        if (e.intersectionRatio >= 0.35 && !vu) {
          vu = true;
          void lance();
        } else if (!e.isIntersecting) {
          vu = false;
        }
      },
      { threshold: [0, 0.35] },
    );
    oeil.observe(svg);
    return () => {
      fini = true;
      oeil.disconnect();
      arret?.();
    };
  }, [part]);

  return <svg ref={ref} viewBox="-30 -752 1460 790" data-sans-teinte="" role="img" aria-label={label} focusable="false" className={className} style={{ overflow: 'visible' }} />;
}

// Le geste d'avant la passe, joué une fois : le ballon monte des mains au point de lancer (0,9 s), puis la scène reste
// immobile. La largeur suit celle de l'élément, comme dans jouerPasse.
function armer(svg: SVGSVGElement, moteur: Personnages) {
  let image = 0;
  let debut = 0;
  let lance = 0;
  const dessine = () => {
    const r = svg.getBoundingClientRect();
    const largeur = Math.round(Math.max(1120, Math.min(1760, (790 * (r.width || 1180)) / (r.height || 790))));
    svg.setAttribute('viewBox', `-30 -752 ${largeur + 20} 790`);
    svg.innerHTML = moteur.passe({ part: 0, lance, largeur, pas: 10 });
  };
  const pas = (t: number) => {
    debut = debut || t;
    lance = Math.min(1, (t - debut) / 900);
    dessine();
    image = lance < 1 ? requestAnimationFrame(pas) : 0;
  };
  image = requestAnimationFrame(pas);
  const taille = new ResizeObserver(() => {
    if (!image) dessine();
  });
  taille.observe(svg);
  return () => {
    cancelAnimationFrame(image);
    taille.disconnect();
  };
}
