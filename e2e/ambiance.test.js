// Images d'ambiance dont le fichier a disparu du serveur (hébergement sans disque, avant qu'elles soient gardées en base) : le
// navigateur d'un administrateur les rend tout seul. L'image d'origine s'il l'a encore en mémoire, sinon la même ambiance
// redessinée par la galerie ; une photo introuvable est signalée dans Réglages › Ambiance.
// Et le voile posé sur l'image, qui monte tout seul quand elle gêne la lecture.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';

const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
let server, base, dir, db, hub, browser, etatConnecte;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-ambiance-'));
  const made = await createApp({ dataDir: dir });
  ({ db, hub } = made);
  await new Promise((r) => { server = made.app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined) });
  const ctx = await browser.newContext({ locale: 'fr-FR' }), page = await ctx.newPage();
  await page.goto(base + '/');
  await page.fill('input[name=name]', 'Vanloo Albino');
  await page.fill('input[name=email]', 'albino@exemple.fr');
  await page.fill('input[name=password]', 'motdepasse1');
  await page.click('button[type=submit]');
  await page.waitForURL(base + '/', { timeout: 60000 });
  await pret(page);
  etatConnecte = await ctx.storageState();
  await ctx.close();
});
after(async () => { await browser?.close(); hub?.close(); server?.close(); await db?.close(); rmSync(dir, { recursive: true, force: true }); });

const pret = (page) => page.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded && !document.getElementById('splash') && window.bsAmbiance.etat().pret, null, { timeout: 60000 });

// Un navigateur neuf (rien en mémoire), déjà connecté, dans la version voulue du CRM.
async function ouvrir(version, mode = 'light') {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 760 }, locale: 'fr-FR', reducedMotion: 'reduce', storageState: etatConnecte });
  if (version !== 'actuelle') await ctx.addCookies([{ name: 'bs_version', value: version, url: base }]);
  await ctx.addInitScript((scheme) => { if (!localStorage.getItem('blackstart-ui-v4')) localStorage.setItem('blackstart-ui-v4', JSON.stringify({ scheme })); }, mode);
  const page = await ctx.newPage(), erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.goto(base + '/'); await pret(page);
  return { page, erreurs, fermer: () => ctx.close() };
}
const envoyer = (page, noms, couleur = '#335577') => page.evaluate(async ([liste, teinte]) => {
  const ids = [];
  for (const nom of liste) {
    const c = document.createElement('canvas'); c.width = 320; c.height = 180;
    const x = c.getContext('2d'); x.fillStyle = teinte; x.fillRect(0, 0, 320, 180);
    const image = c.toDataURL('image/png');
    const r = await fetch('/api/ambiance/images', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'blackstart' }, body: JSON.stringify({ nom, largeur: 320, hauteur: 180, couleur: teinte, image, mini: image }) });
    ids.push((await r.json()).id);
  }
  return ids;
}, [noms, couleur]);
const retirer = (page, id) => page.evaluate((i) => fetch('/api/ambiance/images/' + i, { method: 'DELETE', headers: { 'X-Requested-With': 'blackstart' } }), id);
const affichee = (page, id) => page.waitForFunction((i) => { const s = document.querySelector('html.bs-amb-on #bs-amb .bs-amb-slide.on'); return s && s.style.backgroundImage.includes(i); }, id, { timeout: 15000 });
const enBase = async (id) => { const l = await db.get('SELECT mime, data FROM ambiance_fichiers WHERE image_id = ? AND mini = 0', id); return l && { mime: l.mime, data: Buffer.from(l.data) }; };
const rendue = (page, id) => page.waitForFunction((i) => window.bsAmbiance.etat().images.some((x) => x.id === i && !x.absente), id, { timeout: 60000 });

for (const version of ['actuelle', 'classique', 'violette']) {
  test(`version ${version} : une ambiance disparue est redessinée et rendue au serveur, une photo introuvable est signalée`, async () => {
    const un = await ouvrir(version);
    const [ambiance, photo] = await envoyer(un.page, ['Constellation de données', 'Ma boutique']);
    await un.fermer();
    await db.run('DELETE FROM ambiance_fichiers');

    const { page, erreurs, fermer } = await ouvrir(version);
    await rendue(page, ambiance);
    const f = await enBase(ambiance);
    assert.equal(f.mime, 'image/jpeg');
    assert.deepEqual(await page.evaluate(async (i) => { const im = new Image(); im.src = '/ambiance/images/' + i; await im.decode(); return [im.naturalWidth, im.naturalHeight]; }, ambiance), [2560, 1440]);
    // Le fond n'affiche que l'image qui existe.
    await affichee(page, ambiance);
    assert.equal(await page.evaluate(() => window.bsAmbiance.etat().courante), ambiance);
    // Réglages › Ambiance.
    await page.evaluate(() => { location.hash = '#/settings'; });
    await page.locator(':text-is("Ambiance")').first().click();
    const vignette = page.locator('.bsa-tile', { hasText: 'Ma boutique' });
    await vignette.getByText('Image perdue : ajoutez-la de nouveau').waitFor({ timeout: 15000 });
    assert.equal(await page.locator('.bsa-tile .bsa-note').count(), 1);
    assert.equal(await enBase(photo), undefined);
    assert.deepEqual(erreurs, []);
    for (const id of [ambiance, photo]) await retirer(page, id);
    await fermer();
  });
}

test('un navigateur qui a encore l’image en mémoire rend l’original, pas une copie', async () => {
  const { page, erreurs, fermer } = await ouvrir('actuelle');
  const [photo] = await envoyer(page, ['Ma boutique']);
  const original = (await enBase(photo)).data;
  await page.reload(); await pret(page);
  await affichee(page, photo);
  await db.run('DELETE FROM ambiance_fichiers');
  await page.reload(); await pret(page);
  await rendue(page, photo);
  const rendu = await enBase(photo);
  assert.equal(rendu.mime, 'image/png');
  assert.ok(rendu.data.equals(original));
  assert.deepEqual(erreurs, []);
  await retirer(page, photo);
  await fermer();
});

// Contraste du titre et du sous-titre de la page avec ce qui est peint derrière eux : une photo de la page sans ses textes.
async function contrastes(page) {
  const textes = await page.evaluate(() => [...document.querySelectorAll('.page-head :is(h1, .page-sub)')].map((e) => {
    const b = e.getBoundingClientRect();
    return { encre: getComputedStyle(e).color, x: b.left, y: b.top, l: b.width, h: b.height };
  }));
  const sansTexte = await page.addStyleTag({ content: '*{color:transparent!important;text-shadow:none!important;transition:none!important;animation:none!important}#bs-amb .bs-amb-slide.on{opacity:1!important}.bs-vie{display:none}' });
  const photo = (await page.screenshot()).toString('base64');
  await sansTexte.evaluate((e) => e.remove());
  return page.evaluate(async ([b64, l]) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
    const lum = (v) => v.slice(0, 3).map((n) => (n / 255 <= 0.03928 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4)).reduce((s, n, i) => s + n * [0.2126, 0.7152, 0.0722][i], 0);
    const fonds = l.map((t) => [0.05, 0.25, 0.5, 0.75, 0.95].map((k) => lum([...x.getImageData(Math.round(t.x + t.l * k), Math.round(t.y + t.h / 2), 1, 1).data])));
    return l.map((t, i) => {
      x.fillStyle = t.encre; x.fillRect(0, 0, 1, 1); // la couleur peut être écrite « color(srgb …) »
      const encre = lum([...x.getImageData(0, 0, 1, 1).data]);
      return Math.min(...fonds[i].map((f) => (Math.max(encre, f) + 0.05) / (Math.min(encre, f) + 0.05)));
    });
  }, [photo, textes]);
}

for (const version of ['actuelle', 'classique']) {
  test(`version ${version} : le voile monte tout seul quand l’image gêne la lecture, et suit le réglage sinon`, async () => {
    for (const [mode, teinte, gene] of [['light', '#05070c', true], ['light', '#f2f5fa', false], ['dark', '#f2f5fa', true], ['dark', '#05070c', false]]) {
      const { page, erreurs, fermer } = await ouvrir(version, mode);
      const [id] = await envoyer(page, ['Fond'], teinte);
      await page.evaluate(() => { location.hash = '#/tasks'; });
      await page.reload(); await pret(page); await affichee(page, id);
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-scheme')), mode);
      const mini = await page.evaluate(() => Number(getComputedStyle(document.documentElement).getPropertyValue('--bs-amb-mini')));
      assert.equal(mini > 0.5, gene, `${mode} ${teinte} : ${mini}`);
      const lus = await contrastes(page);
      assert.equal(lus.length, 2);
      assert.ok(Math.min(...lus) >= 4.5, `${mode} ${teinte} : ${lus}`);
      assert.deepEqual(erreurs, []);
      await retirer(page, id); await fermer();
    }
  });
}
