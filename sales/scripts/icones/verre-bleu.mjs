// Images de verre de la version bleue (Réglages > Apparence, demande d'albino du 2026-12-24) : les mêmes images
// (onde de l'accueil, souffle, orgue, anneaux de voix, gemme), recolorées pixel par pixel du bleu-violet-rose vers le
// bleu-cyan, à saturation et transparence égales (un peu plus sombres : le bleu paraît plus clair que le violet). Écrit public/verre/v1/bleu/<nom>.webp.
// Lancer : node scripts/icones/verre-bleu.mjs
import { readdirSync } from 'node:fs';
import sharp from 'sharp';

const DOSSIER = 'public/verre/v1';
// Plus la gemme de la carte « À retenir » (components/cockpit/charts.tsx).
const NOMS = [...readdirSync(DOSSIER).filter((n) => /^(onde|souffle|orgue|voix)-.*\.webp$/.test(n)), 'i/gem-384.webp'];

// Teinte cible, continue : bleu (200° à 222°) gardé, puis violet et rose (222° à 360°, et le rose rouge jusqu'à 30°)
// ramenés de 218° à 190°.
function cible(h) {
  if (h >= 222) return 218 - ((h - 222) * 28) / 138;
  if (h < 30) return 190;
  return null;
}

function recolore(data) {
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const R = data[i] / 255, G = data[i + 1] / 255, B = data[i + 2] / 255;
    const max = Math.max(R, G, B), min = Math.min(R, G, B), d = max - min;
    if (d < 0.01) continue;
    let h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
    const n = cible(h);
    if (n === null) continue;
    // Le bleu et le cyan paraissent plus clairs que le violet à luminosité égale : on assombrit un peu les pixels
    // colorés (pas les blancs ni les reflets gris) pour garder la profondeur du verre.
    const l0 = (max + min) / 2;
    const sat = Math.min(1, d / (1 - Math.abs(2 * l0 - 1) || 1));
    const l = l0 * (1 - 0.16 * sat);
    const c = (1 - Math.abs(2 * l - 1)) * sat;
    const x = c * (1 - Math.abs(((n / 60) % 2) - 1));
    const m = l - c / 2;
    // 180° à 240° : bleu dominant, vert intermédiaire.
    data[i] = Math.round(m * 255);
    data[i + 1] = Math.round((n < 240 ? x + m : m) * 255);
    data[i + 2] = Math.round((c + m) * 255);
  }
}

for (const nom of NOMS) {
  const { data, info } = await sharp(`${DOSSIER}/${nom}`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  recolore(data);
  await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .webp({ quality: 88, alphaQuality: 100, effort: 5 })
    .toFile(`${DOSSIER}/bleu/${nom.replace(/^i\//, '')}`);
  console.log(nom, `${info.width}×${info.height}`);
}
