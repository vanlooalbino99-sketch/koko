// Matière « verre soufflé » des graphiques : dégradés de marque et filtres de lumière partagés par tous les SVG de la
// page (classes .bs-verre et .bs-verre-fin de app/bs-verre.css). Un trait ou une barre filtrée devient un tube de
// verre : reflet franc en haut à gauche, contre-jour doux en bas à droite, bord teinté, ombre portée de sa couleur.
// Les données restent du SVG vivant, net à toutes les tailles. Posé une seule fois, dans app/layout.tsx.
const STOPS = [
  ['0', '#2457ff'],
  ['0.22', '#4a35ff'],
  ['0.46', '#a030ff'],
  ['0.68', '#f547f0'],
  ['0.86', '#ff86b0'],
  ['1', '#ffbe86'],
] as const;

function Verre({ id, relief, bord, ombre }: { id: string; relief: number; bord: number; ombre: number }) {
  return (
    <filter id={id} x="-20%" y="-20%" width="140%" height="150%" colorInterpolationFilters="sRGB">
      <feGaussianBlur in="SourceAlpha" stdDeviation={relief} result="bosse" />
      <feSpecularLighting in="bosse" surfaceScale={relief * 2.1} specularConstant="1.2" specularExponent="26" lightingColor="#fff" result="reflet">
        <feDistantLight azimuth="245" elevation="48" />
      </feSpecularLighting>
      {/* Une surface plate renvoie toujours un peu de lumière : on retire ce voile pour garder la couleur pleine au cœur. */}
      <feColorMatrix in="reflet" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1.24 -.21" result="reflet0" />
      <feComposite in="reflet0" in2="SourceAlpha" operator="in" result="reflet1" />
      <feSpecularLighting in="bosse" surfaceScale={relief * 1.7} specularConstant="0.62" specularExponent="14" lightingColor="#fff" result="contre">
        <feDistantLight azimuth="70" elevation="40" />
      </feSpecularLighting>
      <feColorMatrix in="contre" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1.3 -.17" result="contre0" />
      <feComposite in="contre0" in2="SourceAlpha" operator="in" result="contre1" />
      <feMorphology in="SourceAlpha" operator="erode" radius={bord} result="coeur" />
      <feGaussianBlur in="coeur" stdDeviation={bord} result="coeur1" />
      <feComposite in="SourceGraphic" in2="coeur1" operator="out" result="lisere" />
      <feColorMatrix in="lisere" type="matrix" values=".62 0 0 0 0  0 .55 0 0 0  0 0 .8 0 0  0 0 0 .7 0" result="lisere1" />
      <feGaussianBlur in="SourceGraphic" stdDeviation={ombre} result="portee" />
      <feOffset in="portee" dy={ombre * 1.4} result="portee1" />
      <feColorMatrix in="portee1" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 .4 0" result="portee2" />
      <feMerge>
        <feMergeNode in="portee2" />
        <feMergeNode in="SourceGraphic" />
        <feMergeNode in="lisere1" />
        <feMergeNode in="contre1" />
        <feMergeNode in="reflet1" />
      </feMerge>
    </filter>
  );
}

// Cadre invisible, à poser dans un groupe .bs-verre-fin qui ne contient qu'une courbe. La zone d'un filtre est calculée sur
// ce qu'il éclaire : une courbe toute plate (scores égaux, compte encore vide) n'a aucune hauteur et serait effacée.
export function VerreCadre({ width, height }: { width: number; height: number }) {
  return <rect width={width} height={height} fill="none" />;
}

export function VerreDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" className="pointer-events-none absolute size-0 overflow-hidden">
      <defs>
        <Verre id="verre" relief={2.3} bord={1.3} ombre={4.6} />
        <Verre id="verre-fin" relief={1.1} bord={0.7} ombre={2.4} />
        <linearGradient id="verre-marque" x1="0" y1="0" x2="1" y2="0">
          {STOPS.map(([offset, color]) => (
            <stop key={offset} offset={offset} stopColor={color} />
          ))}
        </linearGradient>
        <linearGradient id="verre-marque-biais" x1="0" y1="1" x2="1" y2="0">
          {STOPS.map(([offset, color]) => (
            <stop key={offset} offset={offset} stopColor={color} />
          ))}
        </linearGradient>
        <radialGradient id="bille-fond" cx="0.5" cy="0.44" r="0.56">
          <stop offset="0.5" stopColor="#14063c" stopOpacity="0" />
          <stop offset="1" stopColor="#14063c" stopOpacity="0.4" />
        </radialGradient>
        <radialGradient id="bille-reflet" cx="0.34" cy="0.26" r="0.42">
          <stop offset="0" stopColor="#fff" stopOpacity="0.96" />
          <stop offset="0.4" stopColor="#fff" stopOpacity="0.42" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  );
}
