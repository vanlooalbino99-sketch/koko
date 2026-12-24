// Voix réalistes des Simulations IA dans le vrai CRM : un administrateur branche sa clé ElevenLabs depuis la
// rubrique, choisit ou écoute les voix, puis le prospect parle avec une voix ElevenLabs de son genre ; quand
// ElevenLabs refuse (crédit épuisé), la voix du navigateur prend le relais sans couper l'appel.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';

const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const SHOTS = process.env.BS_SHOTS;
const CLE = 'sk_' + 'e2e'.repeat(12);
let server, base, dir, db, hub, browser, epuise = false;
const lus = [];

// 0,3 s de silence en WAV : un vrai fichier audio, que le navigateur lit jusqu'au bout.
function silence() {
  const n = 2400, h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + n, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(8000, 24); h.writeUInt32LE(8000, 28); h.writeUInt16LE(1, 32); h.writeUInt16LE(8, 34);
  h.write('data', 36); h.writeUInt32LE(n, 40);
  return Buffer.concat([h, Buffer.alloc(n, 0x80)]);
}
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
async function eleven(url, opts) {
  const u = new URL(url);
  if (opts.headers['xi-api-key'] !== CLE) return json({ detail: { status: 'invalid_api_key', message: 'Invalid API key' } }, 401);
  if (u.pathname === '/v1/voices') return json({ voices: [
    { voice_id: 'frCamille0001', name: 'Camille', category: 'professional', labels: { gender: 'female', language: 'fr', accent: 'parisian' } },
    { voice_id: 'frHugo0000001', name: 'Hugo', category: 'professional', labels: { gender: 'male', language: 'fr' } },
    { voice_id: 'premadeSarah01', name: 'Sarah', category: 'premade', labels: { gender: 'female', accent: 'american' } },
  ] });
  if (u.pathname === '/v1/user/subscription') return json({ character_count: 3200, character_limit: 40000, tier: 'starter', next_character_count_reset_unix: 1798000000 });
  if (u.pathname.startsWith('/v1/text-to-speech/')) {
    if (epuise) return json({ detail: { status: 'quota_exceeded', message: 'quota' } }, 401);
    lus.push({ voix: u.pathname.split('/')[3], texte: JSON.parse(opts.body).text });
    return new Response(silence(), { status: 200, headers: { 'Content-Type': 'audio/wav' } });
  }
  return json({}, 404);
}

before(async () => {
  delete process.env.ELEVENLABS_API_KEY;
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-voix-'));
  const made = await createApp({ dataDir: dir, voix: { appel: eleven } });
  ({ db, hub } = made);
  await new Promise((res) => { server = made.app.listen(0, res); });
  base = `http://127.0.0.1:${server.address().port}`;
  const executablePath = process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined);
  browser = await chromium.launch({ executablePath, args: ['--autoplay-policy=no-user-gesture-required'] });
});
after(async () => { await browser?.close(); hub?.close(); server?.close(); await db?.close(); rmSync(dir, { recursive: true, force: true }); });

const shot = (page, nom) => (SHOTS ? page.screenshot({ path: join(SHOTS, nom + '.png') }) : null);
async function repondre(page, texte) {
  await page.waitForFunction(() => { const c = document.querySelector('input[name=reponse]'); return c && !c.disabled; }, null, { timeout: 20000 });
  await page.fill('input[name=reponse]', texte);
  await page.press('input[name=reponse]', 'Enter');
}

test('voix réalistes : clé collée dans Simulations IA, voix de femme pour Julie, relais du navigateur si le crédit manque', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1536, height: 1024 } });
  // Réponses au clavier, son allumé : le prospect parle avec la voix ElevenLabs.
  await ctx.addInitScript(() => { if (!localStorage.getItem('bs-entrainement')) localStorage.setItem('bs-entrainement', JSON.stringify({ mode: 'clavier' })); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Cette réponse redessine la page : elle arrive quand on le décide, pendant la frappe d'une clé.
  let cadre; const cadreDemande = new Promise((r) => { cadre = r; });
  await page.route('**/api/integrations/cadre/pitchbase', (r) => cadre(r));
  await page.goto(base + '/');
  await page.fill('input[name=name]', 'Albino Vanloo');
  await page.fill('input[name=email]', 'albino@exemple.fr');
  await page.fill('input[name=password]', 'motdepasse1');
  await page.click('button[type=submit]');
  await page.waitForURL(base + '/');
  await page.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded);
  await page.evaluate(() => { const s = document.getElementById('splash'); if (s) s.remove(); });
  await page.locator('aside').getByText('Simulations IA').first().click();
  await page.locator('.bsent-3').waitFor();

  // Pas encore de clé : une ligne discrète pour brancher ElevenLabs.
  const vx = page.locator('.bsent-c .bsent-vx');
  await vx.locator('text=Voix réalistes du prospect').waitFor();
  await vx.locator('text=Branchez ElevenLabs').waitFor();
  assert.equal(await vx.locator('[role=switch]').count(), 0);
  await vx.locator('[data-act=vx-ouvrir]').click();
  await vx.locator('a[href="https://elevenlabs.io/app/developers/api-keys"]').waitFor();
  await shot(page, 'voix-1-brancher');
  await vx.locator('input[name=vxcle]').fill('sk_mauvaise_cle_0000000000000000');
  await vx.locator('button[type=submit]').click();
  await vx.locator('.bsent-msg.warn', { hasText: 'Clé ElevenLabs refusée' }).waitFor();
  await vx.locator('input[name=vxcle]').fill(CLE);
  // La page se redessine : la clé tapée reste, le curseur aussi.
  await vx.locator('input[name=vxcle]').evaluate((c) => { window.avantRedessin = c; });
  await (await cadreDemande).fulfill({ json: { integrable: false } });
  await page.waitForFunction(() => !window.avantRedessin.isConnected);
  assert.equal(await vx.locator('input[name=vxcle]').inputValue(), CLE, 'la clé tapée est effacée par le redessin');
  assert.ok(await vx.locator('input[name=vxcle]').evaluate((c) => c === document.activeElement));
  await vx.locator('button[type=submit]').click();
  await vx.locator('.bsent-msg.ok', { hasText: 'ElevenLabs est branché' }).waitFor();
  await vx.locator('[role=switch][aria-checked=true]').waitFor();
  await vx.locator('text=Activées pour toute l’équipe · 3 200 / 40 000 crédits utilisés ce mois-ci.').waitFor();
  // Réglage : voix automatiques (françaises seulement), écoute d'un essai.
  await vx.locator('select[name=vx-f] option', { hasText: 'Automatique : Camille' }).waitFor({ state: 'attached' });
  assert.deepEqual(await vx.locator('select[name=vx-f] optgroup[label="Voix françaises"] option').allTextContents(), ['Camille · France']);
  await vx.locator('text=Clé collée dans le CRM le').waitFor();
  const essai = page.waitForResponse((r) => r.url().endsWith('/api/ia/voix/echantillon'));
  await vx.locator('[data-act=vx-ecouter][data-genre=f]').click();
  assert.equal((await essai).status(), 200);
  await shot(page, 'voix-2-reglage');
  lus.length = 0;

  // Julie Moreau (agence) : sa voix est Camille, lue par ElevenLabs.
  await page.click('[data-scenario=agence]');
  await page.locator('.bsent-d', { hasText: 'Julie Moreau' }).waitFor();
  const premiere = page.waitForResponse((r) => r.url().endsWith('/api/ia/voix/dire'));
  await page.click('[data-act=demarrer]');
  const r1 = await premiere;
  assert.equal(r1.status(), 200);
  assert.equal(decodeURIComponent(r1.headers()['x-voix']), 'Camille');
  await page.locator('[data-z=voix-nom]', { hasText: 'Camille · ElevenLabs' }).waitFor();
  assert.equal(lus[0].voix, 'frCamille0001');
  await repondre(page, 'Bonjour Madame Moreau, je suis Albino de Blackstart AI. Comment trouvez-vous vos nouveaux clients aujourd’hui ?');
  await page.locator('.bsent-fil .bsent-bulle.lui').nth(1).waitFor();
  await page.waitForFunction(() => { const c = document.querySelector('input[name=reponse]'); return c && !c.disabled; }, null, { timeout: 20000 });
  assert.equal(lus.length, 2, 'une lecture par réplique du prospect');
  await shot(page, 'voix-3-appel');

  // Crédit épuisé : un message, puis la voix du navigateur, et l'appel continue.
  epuise = true;
  await repondre(page, 'Combien de demandes de devis perdez-vous chaque mois, à votre avis ?');
  await page.locator('[data-z=alerte]', { hasText: 'Crédit ElevenLabs du mois épuisé' }).waitFor();
  assert.match(await page.locator('[data-z=alerte]').textContent(), /La voix du navigateur prend le relais\./);
  await page.waitForFunction(() => { const c = document.querySelector('input[name=reponse]'); return c && !c.disabled; }, null, { timeout: 30000 });
  epuise = false;
  const avant = lus.length;
  await repondre(page, 'Je vous propose un rendez-vous de 20 minutes mardi à 10 h, ça vous va ?');
  await page.locator('.bsent-fil .bsent-bulle.lui').nth(3).waitFor();
  await page.waitForTimeout(400);
  assert.equal(lus.length, avant, 'le reste de l’appel garde la voix du navigateur');
  await page.click('.bsent-barre [data-act=raccrocher]');
  await page.locator('.bsent-onglets [data-pane=analyse]:not([hidden]) .bsent-score').waitFor();

  // Interrupteur coupé : plus de lecture ElevenLabs.
  await page.locator('.bsent-c .bsent-vx [role=switch]').click();
  await page.locator('.bsent-c .bsent-vx [role=switch][aria-checked=false]').waitFor();
  await page.locator('.bsent-c .bsent-vx', { hasText: 'Désactivées' }).waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});
