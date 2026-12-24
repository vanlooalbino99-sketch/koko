// Avatars des prospects : la même pastille ronde en dégradé (initiales blanches, teinte tirée du nom de l'entreprise)
// sur toutes les pages du CRM qui montrent un prospect, et la même couleur pour une même entreprise d'une page à
// l'autre (prospects, pipeline, fiche, clients, Aujourd'hui, carte, simulations, messages, devis).
// BS_SHOTS=dossier : captures d'écran.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';

const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const SHOTS = process.env.BS_SHOTS || '';
let server, base, dir, db, hub, browser, ctx, page;
const errors = [];

// Même calcul que le CRM : ((h × 31 + code du caractère) modulo 360).
function teinte(s) { let h = 0; s = String(s || ''); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }

const shot = async (name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) }); };
// Va sur une page et attend qu'elle soit affichée : au moins n éléments visibles propres à cette page (le CI peut être
// lent, une attente fixe ne suffit pas), puis un court temps pour les animations d'entrée.
const aller = async (hash, marqueur, n = 1) => {
  await page.evaluate((h) => { location.hash = '#/' + h; }, hash);
  await page.waitForFunction(([s, n]) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent).length >= n, [marqueur, n], { timeout: 30000 });
  await page.waitForTimeout(700);
};

// Avatars visibles : forme, fond, couleur des initiales, teinte, et l'entreprise du CRM affichée à côté (le plus petit
// bloc qui contient l'avatar et un nom d'entreprise, sans autre avatar).
const avatars = () => page.evaluate(() => {
  const noms = window.__bsStore.get().prospects.map((p) => p.entreprise).filter(Boolean).sort((a, b) => b.length - a.length);
  return [...document.querySelectorAll('.avatar, .bs-av')].filter((el) => el.offsetParent && el.offsetWidth).map((el) => {
    const cs = getComputedStyle(el);
    let p = el.parentElement, nom = null;
    for (let i = 0; i < 3 && p && !nom; i++, p = p.parentElement) {
      if (p.querySelectorAll('.avatar, .bs-av').length > 1) break;
      const t = p.textContent || '';
      nom = noms.find((n) => t.includes(n)) || null;
    }
    return { cls: el.className, w: el.offsetWidth, h: el.offsetHeight, rayon: cs.borderTopLeftRadius, fond: cs.backgroundImage, couleur: cs.color, teinte: el.style.getPropertyValue('--h').trim(), nom };
  });
});

const vus = new Map(); // entreprise → { teinte → pages }
async function verifier(pageNom, { min = 1 } = {}) {
  const liste = await avatars();
  assert.ok(liste.length >= min, `${pageNom} : ${liste.length} avatar(s), au moins ${min} attendu(s)`);
  for (const a of liste) {
    const quoi = `${pageNom} (${a.cls}${a.nom ? ', ' + a.nom : ''})`;
    assert.equal(a.rayon, '50%', `${quoi} : avatar rond`);
    assert.equal(a.w, a.h, `${quoi} : aussi haut que large`);
    assert.match(a.fond, /^linear-gradient\(/, `${quoi} : fond en dégradé`);
    assert.equal(a.couleur, 'rgb(255, 255, 255)', `${quoi} : initiales blanches`);
    assert.match(a.teinte, /^\d{1,3}$/, `${quoi} : teinte posée`);
    if (!a.nom) continue;
    assert.equal(a.teinte, String(teinte(a.nom)), `${quoi} : teinte tirée du nom de l'entreprise`);
    const parTeinte = vus.get(a.nom) || new Map();
    parTeinte.set(a.teinte, [...(parTeinte.get(a.teinte) || []), pageNom]);
    vus.set(a.nom, parTeinte);
  }
  return liste;
}

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-avatars-'));
  const made = await createApp({ dataDir: dir });
  ({ db, hub } = made);
  await new Promise((res) => { server = made.app.listen(0, res); });
  base = `http://127.0.0.1:${server.address().port}`;
  const executablePath = process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined);
  browser = await chromium.launch({ executablePath });
  ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'fr-FR', deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.addInitScript(() => { localStorage.setItem('blackstart-ui-v4', JSON.stringify({ scheme: 'light' })); });
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '/');
  await page.fill('input[name=name]', 'Vanloo Albino');
  await page.fill('input[name=email]', 'albino@exemple.fr');
  await page.fill('input[name=password]', 'motdepasse1');
  // Inscription : premier chargement complet du CRM, lent quand le CI fait tourner plusieurs navigateurs à la fois.
  await page.click('button[type=submit]', { timeout: 60000 });
  await page.waitForURL(base + '/', { timeout: 60000 });
  await page.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded, null, { timeout: 60000 });
  await page.evaluate(() => document.getElementById('splash')?.remove());
  await page.getByText('Charger la démo').first().click();
  await page.waitForFunction(() => window.__bsStore.get().prospects.length > 5);
});
after(async () => { await browser?.close(); hub?.close(); server?.close(); await db?.close(); rmSync(dir, { recursive: true, force: true }); });

test('Avatars des prospects : même pastille ronde en dégradé sur toutes les pages, même couleur par entreprise', async () => {
  await aller('prospects', 'tbody .avatar', 8);
  await verifier('Prospects', { min: 8 });
  await shot('01-prospects');

  // Pipeline : chaque carte a maintenant son avatar.
  await aller('pipeline', '.kb-card .avatar', 6);
  const cartes = await page.locator('.kb-card').count();
  assert.ok(cartes > 5, `${cartes} cartes dans le pipeline`);
  assert.equal(await page.locator('.kb-card .avatar').count(), cartes, 'un avatar sur chaque carte du pipeline');
  await verifier('Pipeline', { min: 8 });
  await shot('02-pipeline');

  // Fiche du prospect (ouverte depuis le pipeline) : grand avatar de 52 px.
  const titre = (await page.locator('.kb-card .kb-card-title').first().textContent()).trim();
  await page.locator('.kb-card').first().click();
  const grand = page.locator('.p-hero .avatar');
  await grand.waitFor();
  assert.equal(await grand.evaluate((el) => el.offsetWidth), 52);
  assert.equal(await grand.evaluate((el) => el.style.getPropertyValue('--h')), String(teinte(titre)), 'fiche : même couleur que sa carte');
  await verifier('Fiche');
  await shot('03-fiche');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);

  await aller('clients', '.layout-2b .avatar', 3);
  await verifier('Clients', { min: 3 });
  await shot('04-clients');

  await aller('today', '.auj-table .avatar', 5);
  await page.locator('.auj-table .avatar').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await verifier('Aujourd’hui', { min: 5 });
  await shot('05-aujourdhui');

  await aller('carte', '.bsc-place');
  await page.locator('.bsc-place').first().click();
  await page.locator('.bsc-person .bsc-av').first().waitFor();
  await page.waitForTimeout(700);
  await verifier('Carte', { min: 2 });
  await shot('06-carte');

  // Simulations IA : le personnage du scénario, puis les prospects du CRM (onglet « Vos prospects »).
  await aller('entrainement', '.bsent-photo');
  const perso = page.locator('.bsent-photo').first();
  await perso.waitFor();
  const nomPerso = (await page.locator('.bsent-pp b').first().evaluate((el) => el.firstChild.textContent)).trim();
  assert.equal(await perso.evaluate((el) => el.style.getPropertyValue('--h')), String(teinte(nomPerso)), 'simulation : teinte tirée du nom du personnage');
  await verifier('Simulations');
  await shot('07-simulations');
  await page.getByRole('button', { name: 'Vos prospects', exact: true }).click();
  await page.locator('.bsent-sc[data-prospect] .bsent-tuile').first().waitFor();
  await verifier('Simulations › Vos prospects', { min: 3 });

  // Messages : conversation liée à un prospect (fiche à droite), nom en encre foncée sur la carte claire.
  await aller('messages', '.bsm-conv');
  const lien = await page.evaluate(() => {
    const conv = document.querySelector('.bsm-conv');
    const p = window.__bsStore.get().prospects.find((x) => x.statut === 'rdv_pris') || window.__bsStore.get().prospects[0];
    localStorage.setItem('bsm-liens', JSON.stringify({ [conv.getAttribute('data-conv')]: p.id }));
    return p.entreprise;
  });
  await aller('today', '.auj-table .avatar');
  await aller('messages', '.bsm-conv');
  await page.locator('.bsm-conv').first().click();
  await page.locator('.bsm-pc-av').waitFor();
  assert.equal(await page.locator('.bsm-pc-av').evaluate((el) => el.style.getPropertyValue('--h')), String(teinte(lien)));
  assert.equal(await page.locator('.bsm-pc-logo').evaluate((el) => el.style.getPropertyValue('--h')), String(teinte(lien)));
  assert.equal(await page.locator('.bsm-pc-id b').first().evaluate((el) => getComputedStyle(el).color), 'rgb(11, 28, 52)', 'nom du prospect lisible');
  await verifier('Messages', { min: 2 });
  await shot('08-messages');

  await aller('devis', 'tbody .avatar');
  await verifier('Devis', { min: 1 });

  // Une entreprise = une seule couleur, sur toutes les pages où elle apparaît.
  let plusieursPages = 0;
  for (const [nom, parTeinte] of vus) {
    assert.equal(parTeinte.size, 1, `${nom} : une seule couleur (${JSON.stringify([...parTeinte])})`);
    if (new Set([...parTeinte.values()][0]).size > 1) plusieursPages++;
  }
  assert.ok(plusieursPages >= 5, `${plusieursPages} entreprise(s) vue(s) sur plusieurs pages`);
  assert.deepEqual(errors, []);
});
