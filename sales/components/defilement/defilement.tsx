'use client';

import { useEffect } from 'react';

// Animations au défilement (demande d'albino du 2026-12-24 : « des animations sur chaque scroll sur le SaaS »).
//
// Les blocs gardent leur entrée en CSS (bs-defile sur l'accueil, bs-enter et les cartes de l'application, et les
// graphiques qu'ils contiennent : tracés, anneaux, fondus). Ce composant retient l'entrée des blocs qui ne sont pas à
// l'écran à l'ouverture de la page : ils attendent, invisibles, et font leur entrée quand on arrive dessus en faisant
// défiler, l'un après l'autre. Ce qui est visible à l'ouverture n'est pas touché.
//
// Sans risque pour la page : il ne change aucune classe ni aucun attribut (rien que l'état des animations CSS, par
// l'API Web Animations), donc rien ne gêne React ; sans JavaScript, sans IntersectionObserver ou si l'utilisateur
// réduit les animations (les entrées sont alors supprimées en CSS), tout reste visible normalement. À l'impression,
// app/bs-defilement.css supprime les entrées : rien ne reste transparent.
const BLOCS = '.bs-defile, .bs-enter, .bs-arrive-carte';
// Animations d'entrée de nos feuilles de style (toutes commencent par bs-), à l'exclusion des deux mouvements continus
// voulus par albino (bande du public visé, vague du tableau de bord) : ceux-là ne sont jamais retenus.
const ENTREE = /^bs-(?!marquee)/;
// Décalage entre deux blocs qui entrent ensemble, et au plus 6 pas.
const PAS = 70;

type Retenu = { anims: CSSAnimation[]; propres: Set<CSSAnimation> };

function entrees(el: Element, sousArbre: boolean) {
  return el
    .getAnimations({ subtree: sousArbre })
    .filter((a): a is CSSAnimation => typeof CSSAnimation !== 'undefined' && a instanceof CSSAnimation && ENTREE.test(a.animationName) && a.effect?.getTiming().iterations !== Infinity);
}

export function Defilement() {
  useEffect(() => {
    if (typeof IntersectionObserver !== 'function' || typeof CSSAnimation === 'undefined' || typeof document.getAnimations !== 'function') return;
    const retenus = new Map<Element, Retenu>();
    const vus = new WeakSet<Element>();

    const montre = (liste: IntersectionObserverEntry[]) => {
      const arrivent = liste
        .filter((e) => e.isIntersecting && retenus.has(e.target))
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left);
      arrivent.forEach((e, rang) => {
        const r = retenus.get(e.target)!;
        retenus.delete(e.target);
        oeil.unobserve(e.target);
        const decale = Math.min(rang, 6) * PAS;
        for (const a of r.anims) {
          const base = r.propres.has(a) ? 0 : Number(a.effect?.getTiming().delay ?? 0);
          a.effect?.updateTiming({ delay: base + decale });
          a.play();
        }
      });
    };
    const oeil = new IntersectionObserver(montre, { rootMargin: '0px 0px -6% 0px', threshold: 0.08 });

    const retiens = (el: Element) => {
      if (vus.has(el)) return;
      vus.add(el);
      // Un bloc dans un bloc déjà retenu : le parent s'en occupe.
      for (let p = el.parentElement; p; p = p.parentElement) if (retenus.has(p)) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      if (r.top < window.innerHeight && r.bottom > 0) return;
      const propres = new Set(entrees(el, false));
      const anims = entrees(el, true);
      if (!anims.length) return;
      for (const a of anims) {
        a.pause();
        a.currentTime = 0;
      }
      retenus.set(el, { anims, propres });
      oeil.observe(el);
    };
    const parcourt = (racine: ParentNode) => {
      if (racine instanceof Element && racine.matches(BLOCS)) retiens(racine);
      racine.querySelectorAll(BLOCS).forEach(retiens);
    };

    parcourt(document);
    // Pages ouvertes ensuite sans rechargement (navigation de l'application) : leurs blocs arrivent dans le document.
    const ajout = new MutationObserver((changes) => {
      for (const c of changes) c.addedNodes.forEach((n) => n instanceof Element && parcourt(n));
    });
    ajout.observe(document.body, { childList: true, subtree: true });

    return () => {
      ajout.disconnect();
      oeil.disconnect();
      // Rien ne doit rester caché si le composant disparaît.
      retenus.forEach((r) => r.anims.forEach((a) => a.finish()));
      retenus.clear();
    };
  }, []);
  return null;
}
