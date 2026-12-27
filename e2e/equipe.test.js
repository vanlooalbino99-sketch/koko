// Test de bout en bout : le vrai CRM dans Chromium, servi par le serveur, avec deux sessions en parallèle.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';

const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
let server, base, dir, db, hub, browser;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-'));
  const made = await createApp({ dataDir: dir });
  ({ db, hub } = made);
  await new Promise((res) => { server = made.app.listen(0, res); });
  base = `http://127.0.0.1:${server.address().port}`;
  const executablePath = process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined);
  browser = await chromium.launch({ executablePath });
});
after(async () => { await browser?.close(); hub?.close(); server?.close(); await db?.close(); rmSync(dir, { recursive: true, force: true }); });

async function session() {
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  return page;
}
const prospects = (p) => p.evaluate(() => window.__bsStore.get().prospects.map((x) => x.entreprise));
// Enregistré : le serveur a ces fiches. La version de la page ne le dit pas : elle avance aussi quand la réponse d'un envoi
// précédent (celui des automatisations, par exemple) arrive avant le départ de l'ajout, que l'app regroupe 250 ms.
async function enregistre(...noms) {
  for (const fin = Date.now() + 15000; ;) {
    const kv = await db.get('SELECT value FROM kv WHERE key = ?', 'blackstart-data-v1');
    const manque = noms.filter((n) => !kv?.value.includes(JSON.stringify(n)));
    if (!manque.length) return;
    assert.ok(Date.now() < fin, 'pas enregistré : ' + manque.join(', '));
    await new Promise((r) => { setTimeout(r, 100); });
  }
}
// La page vérifie le serveur, comme au retour sur l'onglet, jusqu'à montrer ces fiches (elle attend la fin d'un envoi en cours).
const voit = (p, ...noms) => p.waitForFunction((n) => {
  document.dispatchEvent(new Event('visibilitychange'));
  const vus = window.__bsStore.get().prospects.map((x) => x.entreprise);
  return n.every((x) => vus.includes(x));
}, noms, { timeout: 15000, polling: 300 });
function addProspect(p, nom) {
  return p.evaluate((n) => window.__bsStore.set((s) => ({ prospects: [{ id: 'e2e-' + n, entreprise: n, statut: 'a_appeler', events: [], tags: [] }, ...s.prospects] })), nom);
}

test('premier compte, données partagées et fusion entre deux sessions', async () => {
  const a = await session();
  await a.goto(base + '/');
  assert.match(a.url(), /\/connexion$/);
  await a.fill('input[name=name]', 'Albino');
  await a.fill('input[name=email]', 'albino@exemple.fr');
  await a.fill('input[name=password]', 'motdepasse1');
  await a.click('button[type=submit]');
  await a.waitForURL(base + '/');
  await a.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded);
  assert.equal(await a.evaluate(() => !!window.BS_SERVER && window.bsEquipe.serveur), true);

  // Démo chargée dans la session A : enregistrée sur le serveur.
  await a.getByText('Charger la démo').first().click();
  await a.waitForFunction(() => window.__bsStore.get().prospects.length > 5);
  const demo = await prospects(a);
  await enregistre(...demo);

  // Session B (autre navigateur) : retrouve les mêmes données.
  const b = await session();
  await b.goto(base + '/connexion');
  await b.fill('input[name=email]', 'albino@exemple.fr');
  await b.fill('input[name=password]', 'motdepasse1');
  await b.click('button[type=submit]');
  await b.waitForURL(base + '/');
  await b.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded);
  assert.deepEqual(await prospects(b), demo);

  // Ajout dans A : B le voit à la vérification suivante.
  await addProspect(a, 'Société A1');
  await enregistre('Société A1');
  await voit(b, 'Société A1');

  // Ajouts simultanés (B ne connaît pas encore le second ajout de A) : le serveur fusionne, rien n'est perdu.
  await addProspect(a, 'Société A2');
  await addProspect(b, 'Société B1');
  await enregistre('Société A2', 'Société B1');
  await voit(a, 'Société A2', 'Société B1');
  await voit(b, 'Société A1', 'Société A2', 'Société B1');
  assert.equal((await prospects(a)).length, demo.length + 3);
  assert.deepEqual((await prospects(a)).slice().sort(), (await prospects(b)).slice().sort());

  // Rechargement : les données viennent bien du serveur.
  await b.reload();
  await b.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded);
  assert.equal((await prospects(b)).length, demo.length + 3);

  // Réglages › Équipe & compte.
  await a.evaluate(() => { location.hash = '#/settings'; });
  await a.getByText('Équipe & compte', { exact: true }).first().click();
  await a.getByText('Mon compte').waitFor();
  await a.getByText('Ajouter un membre').waitFor();
  await a.fill('form[data-form=add] input[name=name]', 'Marie Curie');
  await a.fill('form[data-form=add] input[name=email]', 'marie@exemple.fr');
  await a.click('form[data-form=add] button[type=submit]');
  await a.getByText(/Marie Curie peut se connecter/).waitFor();
  await a.getByText('marie@exemple.fr', { exact: true }).waitFor();

  // Ambiances et couleurs d'icônes : enregistrées sur le serveur, retrouvées par l'autre session.
  await a.evaluate(() => window.bsAmbiance.surprise());
  await a.waitForFunction(() => window.bsAmbiance.etat().images.length === 4, null, { timeout: 60000 });
  await a.evaluate(() => { location.hash = '#/settings'; });
  await a.getByText('Icônes du menu', { exact: true }).first().click();
  await a.locator('[data-navsel="prospects"]').click();
  await a.locator('[data-col="sel:#ec4899"]').click();
  await a.waitForTimeout(500);
  await b.reload();
  await b.waitForFunction(() => window.bsAmbiance.etat().pret && window.bsAmbiance.etat().images.length === 4, null, { timeout: 15000 });
  const color = await b.waitForFunction(() => {
    const ic = document.querySelector('.sidebar [data-nav="prospects"] .ic');
    return ic && getComputedStyle(ic).color === 'rgb(236, 72, 153)' && getComputedStyle(ic).color;
  }, null, { timeout: 15000 });
  assert.equal(await color.jsonValue(), 'rgb(236, 72, 153)');
  const img = await b.evaluate(() => fetch('/ambiance/images/' + window.bsAmbiance.etat().images[0].id + '?taille=mini').then((r) => r.status));
  assert.equal(img, 200);

  // Carte clients : les fiches de la démo sont localisées sur la planète.
  await a.evaluate(() => { location.hash = '#/carte'; });
  await a.locator('.bsc-canvas').waitFor();
  // Les compteurs défilent depuis 0 : lire la valeur une fois l'animation terminée.
  const kpi = await (await a.waitForFunction(() => {
    const b = document.querySelector('.bsc-root .kpi-value');
    return b && Number(b.innerText) >= 20 && b.innerText;
  }, null, { timeout: 10000 })).jsonValue();
  assert.match(kpi, /^\d+/);
  assert.ok(Number(kpi.match(/^\d+/)[0]) >= 20); // fiches de la démo, hors perdues et résiliées

  // Formations : module vu et quiz enregistrés sur le compte (suivi de l'équipe pour l'administrateur).
  await a.evaluate(() => { location.hash = '#/formations'; });
  await a.locator('.bsf-screen').waitFor();
  await a.click('[data-act="seen"]');
  await a.click('[data-act="quiz"]');
  for (let i = 0; i < 3; i++) { await a.click('.bsf-opt >> nth=0'); await a.click('[data-act="qnext"]'); }
  await a.locator('.bsf-score').waitFor();
  const prog = await a.evaluate(() => fetch('/api/formation').then((r) => r.json()));
  assert.equal(prog.mine['01-bien-demarrer'].vu, true);
  assert.ok(prog.equipe.some((u) => u.modules['01-bien-demarrer']));
  // Voix off ElevenLabs : carte réservée aux administrateurs, qui demande la clé tant qu'elle manque.
  await a.locator('.bsf-vx-card [data-vx="cle"]').waitFor();

  assert.deepEqual(a.errors, []);
  assert.deepEqual(b.errors, []);
});

test('modifié juste avant de quitter la page, ou à l’arrivée d’une autre modification : rien ne se perd, rien ne revient', async () => {
  const p = await session();
  await p.goto(base + '/connexion');
  await p.fill('input[name=email]', 'albino@exemple.fr');
  await p.fill('input[name=password]', 'motdepasse1');
  await p.click('button[type=submit]');
  await p.waitForURL(base + '/');
  for (const v of ['actuelle', 'classique']) {
    await p.context().addCookies([{ name: 'bs_version', value: v, url: base }]);
    await p.goto(base + '/');
    await p.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded);
    // Deux fiches créées : le serveur les enregistre, mais sa réponse n'arrive pas avant le départ.
    let retenu = false, ecrit;
    const recu = new Promise((r) => { ecrit = r; });
    await p.route('**/api/data/**', async (route) => {
      if (retenu || route.request().method() !== 'PUT') return route.continue();
      retenu = true;
      const reponse = await route.fetch();
      ecrit();
      await new Promise((r) => { setTimeout(r, 1200); });
      await route.fulfill({ response: reponse }).catch(() => {}); // la page est déjà partie
    });
    await p.evaluate((n) => window.__bsStore.set((s) => ({ prospects: [
      { id: 'depart-' + n, entreprise: 'Départ ' + n, statut: 'a_appeler', notes: '', tags: [], events: [{ id: 'e1', type: 'note', text: 'un' }, { id: 'e2', type: 'note', text: 'deux' }] },
      { id: 'erreur-' + n, entreprise: 'Erreur ' + n, statut: 'a_appeler', notes: '', tags: [], events: [] }, ...s.prospects] })), v);
    await recu;
    // Une note ajoutée, un événement et une fiche retirés, et la page est rechargée aussitôt.
    await p.evaluate((n) => {
      window.__avant = true;
      window.__bsStore.set((s) => ({ prospects: s.prospects.filter((x) => x.id !== 'erreur-' + n).map((x) => (x.id === 'depart-' + n ? { ...x, notes: 'à rappeler', events: x.events.slice(1) } : x)) }));
      location.reload();
    }, v);
    await p.waitForFunction(() => !window.__avant && window.__bsStore && window.__bsStore.get().loaded && !window.bsEquipe.etat().enAttente, null, { timeout: 15000 });
    assert.equal(await p.evaluate(() => document.documentElement.dataset.version || 'actuelle'), v);
    const lire = () => { const d = window.__bsStore.get().prospects; return fetch('/api/data/blackstart-data-v1').then((r) => r.json()).then((b) => [d, JSON.parse(b.value).prospects]); };
    for (const liste of await p.evaluate(lire)) {
      const fiche = liste.find((x) => x.id === 'depart-' + v);
      assert.deepEqual([fiche.notes, fiche.events.map((e) => e.id)], ['à rappeler', ['e2']]);
      assert.ok(!liste.some((x) => x.id === 'erreur-' + v), 'la fiche retirée ne revient pas');
    }
    await p.unroute('**/api/data/**');

    // Un collègue enregistre une fiche ; elle arrive juste après une autre ajoutée ici, pas encore partie : les deux restent.
    await p.evaluate(async (n) => {
      const url = '/api/data/blackstart-data-v1', b = await (await fetch(url)).json(), d = JSON.parse(b.value);
      d.prospects.unshift({ id: 'collegue-' + n, entreprise: 'Collègue ' + n, statut: 'a_appeler', events: [], tags: [] });
      await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'blackstart' }, body: JSON.stringify({ value: JSON.stringify(d), baseVersion: b.version }) });
    }, v);
    let demande, lacher;
    const verification = new Promise((r) => { demande = r; }), ajoutee = new Promise((r) => { lacher = r; });
    await p.route('**/api/data/**since=**', async (route) => { const reponse = await route.fetch(); demande(); await ajoutee; await route.fulfill({ response: reponse }); }, { times: 1 });
    const verifier = () => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))).catch(() => {});
    await verifier();
    const encore = setInterval(verifier, 1000); // la page ne vérifie pas pendant un envoi
    await verification;
    clearInterval(encore);
    await addProspect(p, 'Ici ' + v);
    lacher();
    await enregistre('Ici ' + v, 'Collègue ' + v);
    await voit(p, 'Ici ' + v, 'Collègue ' + v);
  }
  assert.deepEqual(p.errors, []);
});
