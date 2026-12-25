// Tracés lisses pour les graphiques SVG de l'aperçu (Catmull-Rom converti en courbes de Bézier).

export type Pt = { x: number; y: number };

export function smoothPath(points: Pt[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M${points[0].x},${points[0].y}`;
  let d = `M${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const t = 0.18;
    const c1 = { x: p1.x + (p2.x - p0.x) * t, y: p1.y + (p2.y - p0.y) * t };
    const c2 = { x: p2.x - (p3.x - p1.x) * t, y: p2.y - (p3.y - p1.y) * t };
    d += ` C${c1.x.toFixed(2)},${c1.y.toFixed(2)} ${c2.x.toFixed(2)},${c2.y.toFixed(2)} ${p2.x.toFixed(2)},${p2.y.toFixed(2)}`;
  }
  return d;
}

export function areaPath(points: Pt[], bottom: number): string {
  if (points.length === 0) return '';
  const last = points[points.length - 1];
  return `${smoothPath(points)} L${last.x.toFixed(2)},${bottom} L${points[0].x.toFixed(2)},${bottom} Z`;
}

// Place des valeurs dans un cadre : x réparti de left à right, y de min (en bas) à max (en haut).
export function project(values: number[], box: { left: number; right: number; top: number; bottom: number }, min: number, max: number): Pt[] {
  const n = values.length;
  return values.map((v, i) => ({
    x: n === 1 ? (box.left + box.right) / 2 : box.left + ((box.right - box.left) * i) / (n - 1),
    y: box.bottom - ((v - min) / (max - min)) * (box.bottom - box.top),
  }));
}
