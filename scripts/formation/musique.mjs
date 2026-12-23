// Musique de la Formation : composée et jouée ici, note par note. Aucun échantillon, aucun morceau existant : rien à payer,
// rien à déclarer. Fa majeur, 104 battements par minute, 32 mesures qui se répètent sans couture.
//   node scripts/formation/musique.mjs            → app/formation/musique.mp3 (demande ffmpeg)
//   node scripts/formation/musique.mjs essai.wav  → un fichier WAV, pour l'écouter ou le mesurer
//
// Un seul fichier, trois morceaux : la boucle (avec une demi-seconde répétée avant et après, pour que le petit décalage du
// MP3 ne s'entende pas), la chute qui conclut un film, et le souffle du volet bleu entre deux scènes. Les repères affichés
// à la fin sont ceux de l'objet PISTE, dans app/modules/bs-formation.js.
import { writeFileSync, unlinkSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SR = 44100, BPM = 104, PAS = 60 / BPM / 4, MESURES = 32, MARGE = 0.5;
const DEUX_PI = Math.PI * 2;

/* ---------------- Outils ---------------- */
let graine = 20261223;
const hasard = () => { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296; };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
// Le studio : N échantillons et quatre pistes. sec : direct ; pompe : s'efface sous la grosse caisse ; salle et echo : envois.
let N = 0, sec, pompe, salle, echo, coups;
const piste = () => [new Float32Array(N), new Float32Array(N)];
function studio(duree) { N = Math.round(duree * SR); sec = piste(); pompe = piste(); salle = piste(); echo = piste(); coups = []; }
// Chaque note s'écrit en rond : ce qui dépasse la fin résonne au début, donc la boucle n'a pas de couture.
const instant = (mesure, pas) => Math.round((mesure * 16 + pas) * PAS * SR);
const panoramique = (p) => [Math.cos((p + 1) * Math.PI / 4), Math.sin((p + 1) * Math.PI / 4)];

// Correction des angles d'une dent de scie, pour éviter le repliement (sons métalliques dans l'aigu).
function angle(p, d) { if (p < d) { p /= d; return p + p - p * p - 1; } if (p > 1 - d) { p = (p - 1) / d; return p * p + p + p + 1; } return 0; }
// Filtre à état variable (passe-bas, passe-bande, passe-haut), stable même quand sa fréquence bouge.
class Filtre {
  constructor(f, q = 0.7) { this.a = 0; this.b = 0; this.regle(f, q); }
  regle(f, q = this.q) { const g = Math.tan(Math.PI * Math.min(f, SR * 0.45) / SR), k = 1 / q; this.q = q; this.k = k; this.a1 = 1 / (1 + g * (g + k)); this.a2 = g * this.a1; this.a3 = g * this.a2; }
  passe(x) { const v3 = x - this.b, v1 = this.a1 * this.a + this.a2 * v3, v2 = this.b + this.a2 * this.a + this.a3 * v3; this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.bas = v2; this.bande = v1; this.haut = x - this.k * v1 - v2; return v2; }
}
// Une source écrite dans une ou plusieurs pistes : envois = [[piste, niveau], …].
function pose(debut, duree, p, envois, son) {
  const [g, d] = panoramique(p), n = Math.round(duree * SR);
  for (let i = 0; i < n; i++) {
    const v = son(i / SR, i) * Math.min(1, (n - i) / 260), j = (debut + i + N * 2) % N;
    for (const [t, niveau] of envois) { t[0][j] += v * g * niveau; t[1][j] += v * d * niveau; }
  }
}

/* ---------------- Instruments ---------------- */
// Corde pincée brillante : deux dents de scie, un filtre qui se referme vite.
function pince(m, t, v, p = 0, tenue = 0.2, eclat = 1) {
  const f = hz(m), d1 = f * 1.0025 / SR, d2 = f * 0.9975 / SR, filtre = new Filtre(3000, 0.9);
  let a = hasard(), b = hasard();
  pose(t, tenue * 5 + 0.1, p, [[pompe, v], [salle, v * 0.3], [echo, v * 0.34]], (s, i) => {
    if (i % 16 === 0) filtre.regle(500 + f * 1.6 + 5200 * eclat * v ** 0.3 * Math.exp(-s / 0.07));
    a += d1; if (a >= 1) a -= 1; b += d2; if (b >= 1) b -= 1;
    const x = (2 * a - 1 - angle(a, d1)) + (2 * b - 1 - angle(b, d2)) + 1.1 * Math.sin(DEUX_PI * f * s);
    return filtre.passe(x) * 0.34 * Math.min(1, s / 0.002) * Math.exp(-s / tenue);
  });
}
// Marimba de verre : partiels 1, 4 et 10, comme une lame accordée.
function lame(m, t, v, p = 0, envoi = 0.42) {
  const f = hz(m), w = DEUX_PI * f;
  pose(t, 1.5, p, [[sec, v], [salle, v * envoi], [echo, v * 0.3]], (s) =>
    (Math.sin(w * s) * Math.exp(-s / 0.34) + 0.3 * Math.sin(w * 3.99 * s) * Math.exp(-s / 0.09) + 0.1 * Math.sin(w * 9.7 * s) * Math.exp(-s / 0.03) + 0.16 * Math.sin(w * 2 * s) * Math.exp(-s / 0.2)) * 0.62 * Math.min(1, s / 0.0015));
}
// Voix douce qui double la mélodie : presque un sifflement, avec un vibrato qui arrive tard.
function souffle(m, t, duree, v, p = 0) {
  const f = hz(m); let a = 0;
  pose(t, duree + 0.25, p, [[sec, v], [salle, v * 0.5], [echo, v * 0.22]], (s) => {
    a += f * (1 + 0.006 * Math.min(1, Math.max(0, s - 0.18) * 4) * Math.sin(DEUX_PI * 5.4 * s) - 0.03 * Math.exp(-s / 0.02)) / SR;
    const e = Math.min(1, s / 0.03) * (s < duree ? 1 : Math.exp(-(s - duree) / 0.06));
    return (Math.sin(DEUX_PI * a) + 0.22 * Math.sin(DEUX_PI * 2 * a) + 0.1 * Math.sin(DEUX_PI * 3 * a)) * 0.42 * e;
  });
}
// Piano électrique (modulation de fréquence) : accords brefs à contretemps, ou tenus dans le passage calme.
function piano(m, t, tenue, v, p = 0) {
  const f = hz(m), w = DEUX_PI * f;
  pose(t, tenue * 4 + 0.05, p, [[pompe, v], [salle, v * 0.35]], (s) =>
    (Math.sin(w * s + 1.5 * Math.exp(-s / (tenue * 0.8)) * Math.sin(w * s)) + 0.14 * Math.sin(w * 13.98 * s) * Math.exp(-s / 0.035)) * 0.4 * Math.min(1, s / 0.003) * Math.exp(-s / tenue));
}
// Nappe : cinq dents de scie légèrement désaccordées par note, de chaque côté, sous un filtre qui respire.
function nappe(notes, t, duree, v, clarte) {
  for (const cote of [-1, 1]) {
    const voix = notes.flatMap((m) => [-9, -4, 0, 5, 10].map((c) => ({ d: hz(m + (c + cote * 1.5) / 100) / SR, a: hasard() })));
    const filtre = new Filtre(clarte, 0.8);
    pose(t, duree + 0.7, cote * 0.85, [[pompe, v], [salle, v * 0.4]], (s, i) => {
      if (i % 32 === 0) filtre.regle(clarte * (1 + 0.28 * Math.sin(DEUX_PI * 0.11 * (t / SR + s) + cote)));
      let x = 0;
      for (const o of voix) { o.a += o.d; if (o.a >= 1) o.a -= 1; x += 2 * o.a - 1 - angle(o.a, o.d); }
      return filtre.passe(x) * 0.07 * Math.min(1, s / 0.22) * (s < duree ? 1 : Math.exp(-(s - duree) / 0.2));
    });
  }
}
function basse(m, t, duree, v) {
  const f = hz(m), d = f / SR, filtre = new Filtre(420, 0.9); let a = 0;
  pose(t, duree + 0.12, 0, [[pompe, v]], (s, i) => {
    if (i % 16 === 0) filtre.regle(210 + 760 * Math.exp(-s / 0.07));
    a += d; if (a >= 1) a -= 1;
    const x = Math.sin(DEUX_PI * a) * 0.95 + filtre.passe(2 * a - 1 - angle(a, d)) * 0.55 + 0.12 * Math.sin(DEUX_PI * 2 * a);
    return Math.tanh(x * 1.25) * 0.62 * Math.min(1, s / 0.004) * (s < duree ? Math.exp(-s / 0.9) : Math.exp(-duree / 0.9) * Math.exp(-(s - duree) / 0.025));
  });
}

/* ---------------- Percussions ---------------- */
function caisse(t, v) {
  coups.push([t, v]);
  let a = 0;
  pose(t, 0.42, 0, [[sec, v]], (s) => { a += (47 + 95 * Math.exp(-s / 0.028)) / SR; return (Math.tanh(Math.sin(DEUX_PI * a) * 1.7) * Math.exp(-s / 0.13) + 0.3 * (hasard() * 2 - 1) * Math.exp(-s / 0.0025)) * Math.min(1, s / 0.0008); });
}
function bruit(t, duree, v, p, f, q, type, env, envois) { const x = new Filtre(f, q); pose(t, duree, p, envois || [[sec, v]], (s) => { x.passe(hasard() * 2 - 1); return x[type] * env(s); }); }
function claque(t, v) {
  for (const [p, f] of [[-0.35, 1500], [0.35, 1900]]) bruit(t, 0.32, v, p, f, 0.9, 'bande', (s) => (s < 0.011 ? Math.exp(-s / 0.004) : s < 0.022 ? Math.exp(-(s - 0.011) / 0.004) : Math.exp(-(s - 0.022) / 0.06)) * 1.2, [[sec, v], [salle, v * 0.5]]);
}
const doigts = (t, v) => { bruit(t, 0.09, v, 0.3, 2500, 3.2, 'bande', (s) => Math.exp(-s / 0.014) * 2.1, [[sec, v], [salle, v * 0.6]]); };
const grain = (t, v, p) => bruit(t, 0.07, v, p, 7200, 0.7, 'haut', (s) => Math.min(1, s / 0.008) * Math.exp(-s / 0.018));
const charleston = (t, v) => bruit(t, 0.2, v, -0.25, 8600, 0.7, 'haut', (s) => Math.min(1, s / 0.001) * Math.exp(-s / 0.045));
const cymbale = (t, v) => { for (const p of [-0.7, 0.7]) bruit(t, 2.6, v, p, 5200, 0.6, 'haut', (s) => Math.min(1, s / 0.002) * Math.exp(-s / 0.55), [[sec, v], [salle, v * 0.4]]); };
// Le ballon : un rebond accordé, qui répond aux accords.
function rebond(m, t, v, p) { const f = hz(m); let a = 0; pose(t, 0.3, p, [[sec, v], [salle, v * 0.35]], (s) => { a += f * (1 + 0.5 * Math.exp(-s / 0.012)) / SR; return Math.sin(DEUX_PI * a) * Math.min(1, s / 0.0015) * Math.exp(-s / 0.07); }); }
function montee(mesure, mesures, v) {
  const duree = mesures * 16 * PAS;
  for (const p of [-0.6, 0.6]) { const x = new Filtre(400, 1.4); pose(instant(mesure, 0), duree, p, [[sec, v], [salle, v * 0.4]], (s, i) => { const k = s / duree; if (i % 32 === 0) x.regle(350 * 22 ** k); x.passe(hasard() * 2 - 1); return x.bande * k * k * Math.min(1, (duree - s) / 0.01); }); }
}

/* ---------------- La partition ---------------- */
// Un accord par mesure : basse, accord tenu, notes de l'arpège.
const A = {
  sib: [34, [53, 58, 60, 62, 65], [65, 70, 72, 74, 77]], fa_la: [33, [53, 57, 60, 65, 67], [65, 69, 72, 77, 79]], sol: [31, [53, 58, 62, 65, 69], [67, 70, 74, 77, 81]],
  fa: [29, [53, 57, 60, 64, 67], [65, 69, 72, 76, 79]], dosus: [36, [55, 60, 65, 67], [67, 72, 74, 77, 79]], do: [36, [55, 60, 64, 67], [67, 72, 74, 76, 79]], re: [38, [53, 57, 60, 62, 65], [65, 69, 72, 74, 77]], do_mi: [40, [55, 60, 64, 67, 72], [67, 72, 76, 79, 84]],
};
const COUPLET = ['sib', 'fa_la', 'sol', 'fa', 'sib', 'fa_la', 'dosus', 'do'], CALME = ['re', 'sib', 'fa_la', 'do'], ELAN = ['sib', 'do', 're', 'do_mi'];
// Ouverture pleine (le générique du film), couplet léger sous la voix, refrain, passage calme, puis l'élan qui ramène au début.
const GRILLE = [...COUPLET.slice(0, 4), ...COUPLET, ...COUPLET.slice(4), ...COUPLET, ...CALME, ...ELAN].map((n) => A[n]);
// Mélodie : [pas, note, durée en pas]. Une phrase de deux mesures qui monte, sa réponse, puis la suspension.
const PHRASE = [
  [[0, 74, 3], [3, 77, 3], [6, 81, 4], [10, 79, 2], [12, 77, 2], [14, 79, 2]], [[0, 81, 6], [6, 84, 2], [8, 81, 3], [11, 79, 3], [14, 77, 2]],
  [[0, 74, 3], [3, 77, 3], [6, 81, 4], [10, 79, 2], [12, 77, 2], [14, 74, 2]], [[0, 72, 7], [8, 76, 3], [11, 79, 3], [14, 81, 2]],
  [[0, 74, 3], [3, 77, 3], [6, 81, 4], [10, 79, 2], [12, 77, 2], [14, 79, 2]], [[0, 81, 6], [6, 84, 2], [8, 86, 3], [11, 84, 3], [14, 81, 2]],
  [[0, 79, 3], [3, 77, 3], [6, 79, 2], [8, 81, 3], [11, 79, 3], [14, 77, 2]], [[0, 79, 7], [8, 76, 2], [10, 79, 2], [12, 84, 4]],
];
const REPONSE = [[[0, 81, 7], [8, 79, 6]], [[0, 77, 7], [8, 74, 6]], [[0, 72, 7], [8, 77, 6]], [[0, 79, 11], [12, 76, 4]]];
const ARPEGE = [0, 2, 4, 1, 3, -1, 4, 2, 0, 2, 4, 1, 3, 4, 3, 2], ACCENT = [1, 0.5, 0.62, 0.92, 0.5, 0, 0.95, 0.5, 0.9, 0.5, 0.6, 0.92, 0.5, 0.62, 0.85, 0.55];

studio(MESURES * 16 * PAS);
for (let m = 0; m < MESURES; m++) {
  const [grave, accord, notes] = GRILLE[m], T = (p, jeu = 0) => instant(m, p) + Math.round((hasard() - 0.5) * jeu * SR);
  const plein = m < 4 || (m >= 16 && m < 24), couplet = m >= 4 && m < 16, calme = m >= 24 && m < 28, elan = m >= 28, e = m - 28, large = m < 4 || (m >= 20 && m < 24);

  nappe(accord, T(0), 16 * PAS - 0.02, calme ? 0.5 : plein ? 0.38 : 0.42, couplet ? 1050 + (m - 4) * 45 : calme ? 1000 : elan ? 1200 + e * 380 : 1700);

  // Arpège : la signature du morceau. Plus discret quand la mélodie chante.
  ARPEGE.forEach((n, i) => {
    if (n < 0 || (calme && i % 2)) return;
    const haut = elan && e >= 2 ? 12 : 0, v = ACCENT[i] * (plein ? 0.17 : calme ? 0.14 : elan ? 0.2 + e * 0.015 : 0.24);
    pince(notes[n] + haut, T(i, 0.004), v, i % 2 ? 0.42 : -0.42, 0.17, couplet ? 0.7 : calme ? 0.45 : 0.95);
  });

  // Basse
  if (couplet) { basse(grave, T(0), 7 * PAS, 0.72); basse(grave, T(8), 5 * PAS, 0.62); basse(grave + 12, T(14), 1.6 * PAS, 0.34); }
  if (plein) [[0, 0, 2.6], [3, 0, 2.4], [6, 12, 1.4], [8, 0, 2.6], [11, 0, 2.4], [14, m % 2 ? 7 : 12, 1.6]].forEach(([p, saut, d], i) => basse(grave + saut, T(p), d * PAS, [0.8, 0.6, 0.34, 0.76, 0.58, 0.38][i]));
  if (calme) basse(grave, T(0), 14 * PAS, 0.62);
  if (elan) for (let p = 0; p < 16; p += 2) basse(grave + (p % 8 === 6 ? 12 : 0), T(p), 1.3 * PAS, 0.5 + e * 0.04);

  // Accords de piano
  if (plein) for (const [p, v] of [[3, 0.15], [6, 0.12], [11, 0.15], [14, 0.11]]) accord.slice(1).forEach((n, i) => piano(n + 12, T(p) + i * 90, 0.11, v, -0.3 + i * 0.2));
  if (calme || couplet) accord.slice(calme ? 0 : 1).forEach((n, i) => piano(n + (calme ? 0 : 12), T(0) + i * 1300, calme ? 0.75 : 0.4, calme ? 0.2 : 0.11, -0.35 + i * 0.18));

  // Mélodie
  const chant = plein ? PHRASE[m % 8] : calme ? REPONSE[m - 24] : [];
  for (const [p, n, d] of chant) {
    lame(n, T(p, 0.003), calme ? 0.17 : 0.18, 0.12);
    souffle(n - (calme ? 12 : 0), T(p), d * PAS * 0.88, calme ? 0.055 : large ? 0.06 : 0.042, -0.1);
    if (large) lame(n + 12, T(p), 0.05, 0.5); // l'octave s'ajoute à l'ouverture et à la fin du refrain
  }
  if (large && m % 2) for (const [p, i] of [[7, 4], [9, 3], [13, 4], [15, 2]]) lame(notes[i], T(p), 0.07, -0.55);

  // Batterie
  if (couplet) { caisse(T(0), 0.62); caisse(T(8), m < 8 ? 0.4 : 0.54); if (m >= 12 && m % 2) caisse(T(14), 0.36); doigts(T(4), 0.3); doigts(T(12), 0.32); if (m >= 12) claque(T(12), 0.12 + (m - 12) * 0.05); }
  if (plein) { caisse(T(0), 0.86); caisse(T(8), 0.82); caisse(T(6), 0.44); if (m % 2) caisse(T(14), 0.5); claque(T(4), 0.42); claque(T(12), 0.44); doigts(T(12), 0.16); }
  if (calme) { doigts(T(4), 0.2); doigts(T(12), 0.22); }
  if (elan) for (let p = 0; p < 16; p += 4) caisse(T(p), 0.56 + e * 0.07);
  if (e >= 1) for (let p = 0; p < 16; p += [0, 4, 2, 1][e]) claque(T(p), 0.1 + (e - 1) * 0.05 + p * 0.004);
  if (!calme) for (let p = 0; p < 16; p++) grain(T(p, 0.003), [0.11, 0.045, 0.075, 0.05][p % 4] * (couplet ? 0.75 : 1), p % 2 ? 0.5 : -0.35);
  if (plein || (couplet && m >= 12)) for (const p of [2, 6, 10, 14]) charleston(T(p), plein ? 0.075 : 0.045);
  // Rebonds du ballon : trois temps qui se resserrent, à la fin d'une mesure sur deux
  if (m % 2 && !elan) [[9, 0.2], [12, 0.16], [14, 0.12], [15, 0.09]].forEach(([p, v], i) => rebond(accord[i], T(p), v * (plein ? 1 : 0.8), 0.6 - i * 0.3));
  if (m === 15 || m === 23) [12, 13, 14, 15].forEach((p, i) => claque(T(p), 0.12 + i * 0.06));
}
[[0, 0.15], [4, 0.06], [16, 0.13], [24, 0.09]].forEach(([m, v]) => cymbale(instant(m, 0), v));
montee(14, 2, 0.12); montee(28, 4, 0.2);

/* ---------------- Effets et mélange ---------------- */
let niveau = 0; // réglé sur la boucle, repris pour les deux autres morceaux
function melange() {
  // La grosse caisse fait respirer la nappe, la basse et l'arpège.
  const creux = new Float32Array(N).fill(1);
  for (const [t, v] of coups) for (let i = 0; i < 0.34 * SR; i++) { const j = (t + i) % N, s = i / SR; creux[j] = Math.min(creux[j], 1 - 0.62 * v * Math.min(1, s / 0.006) * Math.exp(-s / 0.1)); }
  for (const c of [0, 1]) for (let i = 0; i < N; i++) pompe[c][i] *= creux[i];

  // Écho qui passe d'un côté à l'autre, à la croche pointée ; deux tours, pour que la boucle soit exacte.
  const retour = piste();
  {
    const d = Math.round(3 * PAS * SR), lignes = [new Float32Array(d), new Float32Array(d)], filtres = [new Filtre(3200), new Filtre(3200)];
    for (let tour = 0; tour < 2; tour++) for (let i = 0, j = 0; i < N; i++, j = (j + 1) % d) {
      const g = lignes[0][j], r = lignes[1][j];
      retour[0][i] = g; retour[1][i] = r;
      lignes[0][j] = filtres[0].passe((echo[0][i] + echo[1][i]) * 0.6 + r * 0.42);
      lignes[1][j] = filtres[1].passe(g * 0.86);
    }
  }
  // Pièce claire : huit lignes à retard mélangées (réverbération à matrice de Householder).
  const ambiance = piste();
  {
    const longueurs = [1123, 1301, 1553, 1789, 2017, 2311, 2621, 2903], lignes = longueurs.map((l) => new Float32Array(l)), tete = longueurs.map(() => 0), bas = longueurs.map(() => 0);
    const gain = longueurs.map((l) => 10 ** (-3 * l / SR / 1.7)), haut = [new Filtre(220), new Filtre(220)], avant = Math.round(0.018 * SR);
    for (let tour = 0; tour < 2; tour++) for (let i = 0; i < N; i++) {
      const j = (i - avant + N) % N, eg = salle[0][j] + retour[0][j] * 0.25, ed = salle[1][j] + retour[1][j] * 0.25;
      haut[0].passe(eg); haut[1].passe(ed);
      let somme = 0; const s = [];
      for (let k = 0; k < 8; k++) { const v = lignes[k][tete[k]]; bas[k] += (v - bas[k]) * 0.55; s[k] = bas[k] * gain[k]; somme += s[k]; }
      somme *= 0.25;
      for (let k = 0; k < 8; k++) { lignes[k][tete[k]] = s[k] - somme + (k % 2 ? haut[1].haut : haut[0].haut) * 0.35; tete[k] = (tete[k] + 1) % longueurs[k]; }
      ambiance[0][i] = s[0] - s[2] + s[4] - s[6]; ambiance[1][i] = s[1] - s[3] + s[5] - s[7];
    }
  }
  const sortie = [0, 1].map((c) => { const x = new Float32Array(N); for (let i = 0; i < N; i++) x[i] = sec[c][i] + pompe[c][i] + retour[c][i] * 0.7 + ambiance[c][i] * 0.62; return x; });

  // Égalisation : un peu d'air, moins de boue ; puis compression douce, commune aux deux côtés, et un plafond arrondi.
  for (const x of sortie) {
    const grave = new Filtre(32, 0.7), boue = new Filtre(430, 0.6), air = new Filtre(6500, 0.7), voile = new Filtre(12500, 0.6);
    for (let tour = 0; tour < 2; tour++) for (let i = 0; i < N; i++) { const v = x[i]; grave.passe(v); boue.passe(v); air.passe(v); const y = voile.passe(grave.haut - boue.bande * 0.5 + air.haut * 0.55); if (tour) x[i] = y; }
  }
  {
    let e = 0;
    const seuil = 0.2, monte = Math.exp(-1 / (0.012 * SR)), descend = Math.exp(-1 / (0.16 * SR));
    for (let tour = 0; tour < 2; tour++) for (let i = 0; i < N; i++) {
      const v = Math.max(Math.abs(sortie[0][i]), Math.abs(sortie[1][i])); e = v > e ? v + (e - v) * monte : v + (e - v) * descend;
      if (tour) { const g = e > seuil ? (seuil / e) ** 0.42 : 1; sortie[0][i] *= g; sortie[1][i] *= g; }
    }
  }
  if (!niveau) { let carre = 0; for (let i = 0; i < N; i++) carre += (sortie[0][i] ** 2 + sortie[1][i] ** 2) / 2; niveau = 0.135 / Math.sqrt(carre / N); }
  for (const x of sortie) for (let i = 0; i < N; i++) { const v = x[i] * niveau; x[i] = Math.abs(v) < 0.6 ? v : Math.sign(v) * (0.6 + 0.32 * Math.tanh((Math.abs(v) - 0.6) / 0.32)); }
  return sortie;
}

/* ---------------- Les trois morceaux, dans un seul fichier ---------------- */
const boucle = melange(), marge = Math.round(MARGE * SR), silence = Math.round(0.3 * SR);

// La chute : l'arpège monte d'un trait, puis l'accord s'ouvre et s'éteint.
studio(6);
{
  const [grave, , notes] = A.fa, t = (s) => Math.round(s * SR);
  [notes[0] - 12, ...notes, 84].forEach((n, i) => pince(n, t(0.02 + i * 0.066), 0.2 + i * 0.012, i % 2 ? 0.35 : -0.35, 0.2, 1));
  const ouvre = t(0.5);
  caisse(ouvre, 0.8); cymbale(ouvre, 0.1); basse(grave, ouvre, 2.5, 0.66); nappe([53, 60, 67, 69, 72], ouvre, 2.5, 0.48, 1900);
  [77, 81, 84, 89].forEach((n, i) => lame(n, ouvre + i * 220, 0.2 - i * 0.025, -0.4 + i * 0.27)); [72, 77, 81, 84].forEach((n, i) => pince(n, t(1.02 + i * 0.144), 0.09, i % 2 ? 0.4 : -0.4, 0.25, 0.7)); rebond(65, t(1.08), 0.16, 0.3); rebond(72, t(1.37), 0.1, -0.2);
}
const chute = melange().map((x) => x.map((v, i) => v * Math.min(1, Math.max(0, (4.4 * SR - i) / (1.2 * SR)))).slice(0, Math.round(4.4 * SR)));

// Le volet : un souffle court qui traverse de gauche à droite.
studio(1.4);
for (const p of [-1, 1]) { const x = new Filtre(600, 1.1); pose(0, 0.62, p, [[sec, 0.3], [salle, 0.12]], (s, i) => { const k = s / 0.62; if (i % 16 === 0) x.regle(420 + 2600 * Math.sin(Math.PI * k ** 0.8) ** 1.5); x.passe(hasard() * 2 - 1); return x.bande * Math.sin(Math.PI * k) ** 2 * (0.5 + p * (k - 0.5)); }); }
const souffleVolet = melange().map((x) => x.slice(0, Math.round(0.9 * SR)));

const morceaux = [boucle.map((x) => { const y = new Float32Array(x.length + 2 * marge); for (let i = 0; i < y.length; i++) y[i] = x[(i - marge + x.length) % x.length]; return y; }), chute, souffleVolet];
const total = morceaux.reduce((s, m) => s + m[0].length + silence, 0), octets = Buffer.alloc(44 + total * 4), reperes = [];
octets.write('RIFF', 0); octets.writeUInt32LE(36 + total * 4, 4); octets.write('WAVEfmt ', 8); octets.writeUInt32LE(16, 16); octets.writeUInt16LE(1, 20); octets.writeUInt16LE(2, 22); octets.writeUInt32LE(SR, 24); octets.writeUInt32LE(SR * 4, 28); octets.writeUInt16LE(4, 32); octets.writeUInt16LE(16, 34); octets.write('data', 36); octets.writeUInt32LE(total * 4, 40);
let place = 0;
for (const m of morceaux) {
  reperes.push([place / SR, m[0].length / SR]);
  for (let i = 0; i < m[0].length; i++) for (const c of [0, 1]) octets.writeInt16LE(Math.round(Math.max(-1, Math.min(1, m[c][i])) * 32767), 44 + (place + i) * 4 + c * 2);
  place += m[0].length + silence;
}
const essai = process.argv[2], dossier = join(RACINE, 'app', 'formation'), wav = essai || join(dossier, 'musique.wav');
if (!essai) mkdirSync(dossier, { recursive: true });
writeFileSync(wav, octets);
if (!essai) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '128k', '-map_metadata', '-1', join(dossier, 'musique.mp3')]);
  unlinkSync(wav);
}
const r = (x) => x.toFixed(3);
console.log(`boucle : [${MARGE}, ${r(MARGE + boucle[0].length / SR)}], chute : [${r(reperes[1][0])}, ${r(reperes[1][1])}], volet : [${r(reperes[2][0])}, ${r(reperes[2][1])}]`);
