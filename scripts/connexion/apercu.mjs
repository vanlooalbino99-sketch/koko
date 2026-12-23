// Aperçu du CRM montré sur la page de connexion : une vraie capture du tableau de bord, avec les données de la démo.
//
// Démarre un CRM vide, charge la démo, photographie le tableau de bord en français et en anglais, puis écrit
//   app/apercu/connexion-fr.webp   app/apercu/connexion-en.webp
//
//   npm run apercu        À relancer quand le tableau de bord ou le menu change.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createApp } from '../../server/src/app.js';

const SORTIE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'app', 'apercu');
const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const dir = mkdtempSync(join(tmpdir(), 'bs-apercu-'));
const { app, db, hub } = await createApp({ dataDir: dir });
const serveur = await new Promise((res) => { const s = app.listen(0, () => res(s)); });
const base = `http://127.0.0.1:${serveur.address().port}`;
const navigateur = await chromium.launch({ executablePath: process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined) });

const ctx = await navigateur.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5, serviceWorkers: 'block' });
const page = await ctx.newPage();
await page.goto(base + '/');
await page.fill('input[name=name]', 'Alex Martin');
await page.fill('input[name=email]', 'alex@exemple.fr');
await page.fill('input[name=password]', 'motdepasse1');
await page.click('button[type=submit]');
await page.waitForURL(base + '/');
await page.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded);
const avant = await page.evaluate(() => window.bsEquipe.etat().version);
await page.getByText('Charger la démo').first().click();
await page.waitForFunction((v) => { const e = window.bsEquipe.etat(); return e.version > v && !e.enAttente; }, avant); // démo enregistrée sur le serveur

mkdirSync(SORTIE, { recursive: true });
for (const langue of ['fr', 'en']) {
  await page.evaluate((l) => { localStorage.setItem('bs-langue', l); location.hash = '#/dashboard'; }, langue);
  await page.reload();
  await page.locator('.tdb-etapes .flux').waitFor();
  await page.locator('#main .page-head .seg').nth(2).click(); // 30 jours : toutes les étapes, jusqu'au client signé
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => !document.getElementById('splash') && document.getAnimations().every((a) => a.playState !== 'running'));
  const png = join(dir, langue + '.png'), webp = join(SORTIE, `connexion-${langue}.webp`);
  await page.screenshot({ path: png });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-c:v', 'libwebp', '-quality', '84', '-compression_level', '6', webp]);
  console.log(`✔ app/apercu/connexion-${langue}.webp : ${(statSync(webp).size / 1024).toFixed(0)} Ko`);
}
await navigateur.close(); hub.close(); serveur.close(); await db.close();
rmSync(dir, { recursive: true, force: true });
