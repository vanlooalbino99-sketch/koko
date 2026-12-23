// Géométrie du symbole BlackStart : une courbe de croissance dont le trait s'épaissit, terminée par une flèche.
// Tout le chargement (tracé, cadence, version réduite) est calculé ici ; gen.mjs l'écrit dans app/.
export const LARGEUR = 400, HAUTEUR = 300;
const S = [34, 262], C1 = [172, 262], C2 = [283, 186], E = [345, 62]; // ligne médiane (Bézier cubique)

const f = (v) => String(Math.round(v * 100) / 100);
const bez = (t, i) => { const u = 1 - t; return u * u * u * S[i] + 3 * u * u * t * C1[i] + 3 * u * t * t * C2[i] + t * t * t * E[i]; };
const der = (t, i) => { const u = 1 - t; return 3 * u * u * (C1[i] - S[i]) + 6 * u * t * (C2[i] - C1[i]) + 3 * t * t * (E[i] - C2[i]); };
const point = (t) => [bez(t, 0), bez(t, 1)];
const direction = (t) => { const x = der(t, 0), y = der(t, 1), n = Math.hypot(x, y); return [x / n, y / n]; };

// Longueur d'arc : s va de 0 (départ) à 1 (col de la flèche).
const N = 400, arcs = [0];
for (let i = 1; i <= N; i++) { const a = point((i - 1) / N), b = point(i / N); arcs[i] = arcs[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]); }
const tDe = (s) => {
  const c = Math.max(0, Math.min(1, s)) * arcs[N]; let lo = 0, hi = N;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arcs[m] < c) lo = m; else hi = m; }
  return (lo + (c - arcs[lo]) / ((arcs[hi] - arcs[lo]) || 1)) / N;
};
// Hors de 0 à 1, le trait file tout droit (sous la flèche : il reste caché quand elle dépasse puis se pose).
const enS = (s) => {
  const d = direction(tDe(s)), p = point(tDe(s)), reste = (Math.max(0, s - 1) + Math.min(0, s)) * arcs[N];
  return { p: [p[0] + d[0] * reste, p[1] + d[1] * reste], d };
};
const cote = (s, ecart) => { const { p, d } = enS(s); return [p[0] + d[1] * ecart, p[1] - d[0] * ecart]; }; // écart > 0 : au-dessus

// Courbe lisse passant par une suite de points (Catmull-Rom vers Bézier).
const lisse = (P) => {
  let d = `M${f(P[0][0])} ${f(P[0][1])}`;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i - 1] || P[i], b = P[i], c = P[i + 1], e = P[i + 2] || c;
    d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
  }
  return d;
};
// Ruban à largeur variable. part : fraction de la largeur ; decalage : du centre (0) vers le bord haut (1).
const ruban = (epaisseur, { part = 1, decalage = 0, de = 0, a = 1, n = 16 } = {}) => {
  const haut = [], bas = [];
  for (let i = 0; i <= n; i++) {
    const s = de + (a - de) * i / n, w = epaisseur(Math.min(1, s)) / 2;
    haut.push(cote(s, w * (decalage + part))); bas.push(cote(s, w * (decalage - part)));
  }
  bas.reverse();
  const r = epaisseur(de) / 2 * part;
  return `${lisse(haut)}L${f(bas[0][0])} ${f(bas[0][1])}${lisse(bas).replace(/^M[^C]*/, '')}A${f(r)} ${f(r)} 0 0 1 ${f(haut[0][0])} ${f(haut[0][1])}Z`;
};
// Trajectoire voisine de la courbe, de plus en plus proche ou lointaine.
const voisine = (e0, e1, de, a, n = 10) => {
  const P = [];
  for (let i = 0; i <= n; i++) P.push(cote(de + (a - de) * i / n, e0 + (e1 - e0) * i / n));
  return { d: lisse(P), debut: P[0].map((v) => +f(v)), fin: P[n].map((v) => +f(v)) };
};
// Flèche, pointe vers la droite, repère au col (0,0) : flancs à peine bombés, dos creusé, coins adoucis.
const fleche = (k = 1) => {
  const pointe = 45 * k, aile = 24.5 * k, arriere = -9.5 * k, creux = -1.5 * k;
  const coin = (p, a, b, r) => [a, b].map((q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return `${f(p[0] + (q[0] - p[0]) * r * k / l)} ${f(p[1] + (q[1] - p[1]) * r * k / l)}`; });
  const T = [pointe, 0], H = [arriere, -aile], K = [creux, 0], B = [arriere, aile];
  const t = coin(T, B, H, 4.6), h = coin(H, T, K, 3.8), b = coin(B, K, T, 3.8), m = (x, y) => `${f(x * k)} ${f(y * k)}`;
  return `M${t[0]}Q${f(pointe)} 0 ${t[1]}Q${m(17, -13.4)} ${h[0]}Q${f(arriere)} ${f(-aile)} ${h[1]}Q${m(-4.1, -9.5)} ${m(-1.5, -7.3)}L${m(-1.5, 7.3)}Q${m(-4.1, 9.5)} ${b[0]}Q${f(arriere)} ${f(aile)} ${b[1]}Q${m(17, 13.4)} ${t[0]}Z`;
};

const yEn = (x) => { let a = 0, b = 1; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (point(m)[0] < x) a = m; else b = m; } return point(a)[1]; };
const plein = (s) => 5.2 + 9.4 * Math.pow(s, 0.85), reduit = (s) => 40 + 12 * s;

export const dessin = {
  trait: ruban(plein, { a: 1.045 }),
  coeur: ruban(plein, { part: 0.36, decalage: -0.05, de: 0.06, a: 1.01 }),
  arete: ruban(plein, { part: 0.1, decalage: 0.62, de: 0.02, a: 0.985 }),
  haute: voisine(27, 23, 0.3, 0.755),
  basse: voisine(-25, -29, 0.5, 0.83),
  barres: [161, 204, 247, 290, 333].map((x, i) => { const y = yEn(x) + 42 + i * 4.4; return { x: x - 10.5, y: +f(y), h: +f(288 - y), d: 0 }; }),
  fleche: fleche(),
  eclatFleche: 'M35 -2.6Q15 -10.6 -4 -19.4',
  reduit: { trait: ruban(reduit, { a: 1.04, n: 10 }), fleche: fleche(2.55), mediane: lisse(Array.from({ length: 9 }, (_, i) => cote(-0.08 + i / 8 * 1.11, 0))) },
  fin: E, angle: +f(Math.atan2(direction(1)[1], direction(1)[0]) * 180 / Math.PI),
};

/* Cadence. La courbe se découvre derrière un volet incliné, et la flèche suit le bord du volet : tout est une
   translation, donc fluide même quand le navigateur est occupé à démarrer l'application. */
const courbeDeBezier = (x1, y1, x2, y2) => (x) => {
  let a = 0, b = 1; const c = (t, p, q) => 3 * (1 - t) ** 2 * t * p + 3 * (1 - t) * t * t * q + t ** 3;
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (c(m, x1, x2) < x) a = m; else b = m; }
  return c(a, y1, y2);
};
const elan = courbeDeBezier(0.46, 0.06, 0.14, 1);
const INCL = 34, rad = INCL * Math.PI / 180, axe = (p) => p[0] * Math.cos(rad) - p[1] * Math.sin(rad);
const U0 = axe(S) - 26, U1 = axe(E) + 14;
export const volet = { angle: -INCL, gauche: +f(U0), haut: 150, largeur: +f(U1 - U0), hauteur: 230 };

const PAS = 22, TRACE = 1150, POSE = 420;
// Chaque barre monte quand la flèche passe au-dessus d'elle.
for (const b of dessin.barres) {
  let t = 0; while (t < 1 && enS(elan(t)).p[0] < b.x + 4) t += 0.005;
  b.d = +f(0.12 + t * TRACE / 1000);
}
export const duree = { trace: TRACE, fleche: TRACE + POSE };
const etapes = Array.from({ length: PAS + 1 }, (_, i) => { const s = elan(i / PAS); return { t: i / PAS, s, ...enS(s) }; });
const pc = (v) => `${f(v * 100)}%`;
const images = (nom, lignes) => `@keyframes ${nom}{${lignes.join('')}}`;
const ouvert = (e, i) => (i === PAS ? 0 : i === 0 ? U0 - U1 : axe(e.p) + 3 - U1); // recul du volet : 0 = tout est découvert
export const cadences = [
  images('bscl-volet', etapes.map((e, i) => `${pc(e.t)}{transform:translateX(${f(ouvert(e, i))}px)}`)),
  images('bscl-contre', etapes.map((e, i) => `${pc(e.t)}{transform:translateX(${f(-ouvert(e, i))}px)}`)),
  images('bscl-fleche', [
    ...etapes.map((e) => `${pc(e.t * TRACE / (TRACE + POSE))}{transform:translate(${f(e.p[0])}px,${f(e.p[1])}px) rotate(${f(Math.atan2(e.d[1], e.d[0]) * 180 / Math.PI)}deg) scale(${f(0.42 + 0.58 * Math.pow(e.s, 0.7))});opacity:${e.t < 0.04 ? 0 : 1}}`),
    ...[[0.36, 7, 1.13], [0.7, -1.2, 0.985], [1, 0, 1]].map(([t, av, k]) => { const { p, d } = enS(1); return `${pc((TRACE + POSE * t) / (TRACE + POSE))}{transform:translate(${f(p[0] + d[0] * av)}px,${f(p[1] + d[1] * av)}px) rotate(${dessin.angle}deg) scale(${k})}`; }),
  ]),
];
