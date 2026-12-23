// Assemble app/ de deux façons, à partir du même app/index.html :
//  - version autonome : UN SEUL fichier HTML (dist/Blackstart_CRM_App.html), tout est recopié dedans ;
//  - version serveur (assemble({ separe: true })) : les scripts restent des fichiers séparés, versionnés par leur
//    contenu (?v=…) et gardés par le navigateur. La page pèse quelques dizaines de Ko et s'affiche tout de suite.
// Dans les deux cas, chaque script lu fait avancer la vraie progression du chargement (app/core/chargeur.js).
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const APP = join(ROOT, 'app');
const read = (p) => readFileSync(join(APP, p), 'utf8');
const SCRIPT = /<script( id="[^"]+")? src="([^"]+)" data-inline><\/script>/g;
const empreinte = (texte) => createHash('sha256').update(texte).digest('hex').slice(0, 10);

// Police : un fichier gardé par le navigateur dans la version serveur, recopiée dans la page dans la version autonome.
const police = (nom) => readFileSync(join(APP, 'polices', nom));
const adressePolice = (nom) => `/app/polices/${nom}?v=${empreinte(police(nom))}`;
function polices(css, separe) {
  return css.replace(/url\("\.\.\/polices\/([\w-]+\.woff2)"\)/g, (_, nom) =>
    `url("${separe ? adressePolice(nom) : `data:font/woff2;base64,${police(nom).toString('base64')}`}")`);
}

/** Adresses versionnées des polices de la version serveur. */
export function adressesPolices() {
  return readdirSync(join(APP, 'polices')).filter((n) => n.endsWith('.woff2')).map(adressePolice);
}

/** Feuille de style telle que la version serveur la sert, polices versionnées (pages hors du CRM). */
export const feuille = (href) => polices(read(href), true);

/** Adresses des scripts de la version serveur (la page de connexion les demande d'avance). */
export function scripts() {
  return [...read('index.html').matchAll(SCRIPT)].map((m) => ({ src: m[2], adresse: `/app/${m[2]}?v=${empreinte(read(m[2]))}` }));
}

export function assemble({ separe = false } = {}) {
  const page = read('index.html');
  const poids = (src) => Buffer.byteLength(read(src));
  const total = [...page.matchAll(SCRIPT)].reduce((n, m) => n + poids(m[2]), 0);
  const lu = (src) => `window.BlackStartLoader&&BlackStartLoader.demarrage.charge(${poids(src)})`;
  return page
    // Toujours dans la page : le pré-thème et le chargement, visibles avant tout le reste.
    .replace(/<script src="([^"]+)" data-toujours><\/script>/g, (_, src) => `<script>${read(src)}</script>`)
    .replace('<!--bs:police-->', separe ? `<link rel="preload" as="font" type="font/woff2" crossorigin href="${adressePolice('inter-latin.woff2')}">` : '')
    .replace('/*bs:poids*/', `BlackStartLoader.demarrage.attendu(${total});`)
    .replace(SCRIPT, (_, id, src) => {
      const js = read(src);
      if (/<\/script/i.test(js)) throw new Error(`${src} contient « </script » : écrivez <\\/script.`);
      if (separe) return `<script${id || ''} src="/app/${src}?v=${empreinte(js)}" defer onload="${lu(src)}"></script>`;
      return `<script${id || ''}>${js}\n;${lu(src)}</script>`;
    })
    .replace(/<link rel="stylesheet"( id="[^"]+")? href="([^"]+)" data-inline>/g, (_, id, href) => {
      const css = polices(read(href), separe);
      if (/<\/style/i.test(css)) throw new Error(`${href} contient « </style ».`);
      return `<style${id || ''}>${css}</style>`;
    });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = process.argv[2] || join(ROOT, 'dist', 'Blackstart_CRM_App.html');
  const html = assemble();
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  console.log(`✔ ${out.replace(ROOT + '/', '')} — ${(Buffer.byteLength(html) / 1024).toFixed(0)} Ko`);
}
