// Le chargement BlackStart de la première page (components/arrivee) couvre l'écran pendant près de deux secondes et
// pose data-bs-intro sur <html>. Les personnages attendent qu'il s'efface pour commencer, sinon leur entrée se jouerait
// derrière lui.
export function apresIntro(): Promise<void> {
  const html = document.documentElement;
  if (!html.hasAttribute('data-bs-intro')) return Promise.resolve();
  return new Promise((resolve) => {
    const fin = () => {
      observe.disconnect();
      window.clearTimeout(secours);
      resolve();
    };
    const observe = new MutationObserver(() => {
      if (!html.hasAttribute('data-bs-intro')) fin();
    });
    observe.observe(html, { attributes: true, attributeFilter: ['data-bs-intro'] });
    // Par sécurité : jamais plus de 4 secondes d'attente.
    const secours = window.setTimeout(fin, 4000);
  });
}

export function animationsReduites() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
