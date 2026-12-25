// Version violette (menu sombre, Réglages › Apparence) : toutes ses pages s'ouvrent, et rien n'y change sous la souris. Ni
// couleur, ni ombre, ni mouvement sur un bouton, un lien ou une rubrique survolé ou pressé.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';

const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
let server, base, dir, db, hub, browser, page;
const erreurs = [];
const pret = () => page.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded && !document.getElementById('splash'));
const aller = async (id) => {
  await page.evaluate((i) => { location.hash = '#/' + i; }, id);
  await page.waitForFunction((i) => document.querySelector(`.sidebar .active[data-nav=${i}]`) && document.querySelector('#main').innerText.trim().length > 20, id);
};
// Hors de tout bouton : le haut du menu, à côté du logo.
const ecarter = () => page.mouse.move(6, 6);

// Dans la page : les éléments à essayer, et l'écart entre leur apparence au repos et maintenant.
function outils() {
  // Le réglage le plus remuant des autres versions, gardé dans le navigateur : il ne doit rien animer ici.
  try { localStorage.setItem('bs-icones-anim', 'fun'); } catch { /* page vide, avant la première */ }
  const PROPRIETES = ['background-color', 'background-image', 'color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'box-shadow', 'filter', 'backdrop-filter',
    'transform', 'translate', 'rotate', 'scale', 'opacity', 'visibility', 'text-decoration-line', 'outline-style', 'outline-color', 'fill', 'stroke', 'animation-name', 'width', 'height'];
  const deja = new Set();
  let liste = [];
  const lire = (el) => {
    const r = new Map();
    [el, ...[...el.querySelectorAll('*')].slice(0, 60)].forEach((x, i) => ['', '::before', '::after'].forEach((p) => {
      const s = getComputedStyle(x, p || null);
      if (!p || s.content !== 'none') PROPRIETES.forEach((n) => r.set(`${i ? x.tagName.toLowerCase() + '.' + (x.getAttribute('class') || '') : ''}${p} ${n}`, s.getPropertyValue(n)));
    }));
    return r;
  };
  // Un champ où l'on écrit garde le contour qui montre qu'il est actif : il est essayé au survol, pas à l'appui.
  const CHAMP = 'input:not([type=checkbox],[type=radio],[type=file],[type=range],[type=color]), select, textarea';
  const nom = (el) => `${el.tagName.toLowerCase()}.${(el.getAttribute('class') || '').trim().split(/\s+/).join('.')} « ${(el.getAttribute('aria-label') || el.textContent).trim().slice(0, 30)} »`;
  const centre = (el) => {
    const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
    if (!el.isConnected || b.width < 4 || b.height < 4 || x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return null;
    for (let p = el; p; p = p.parentElement) if (getComputedStyle(p).opacity === '0') return null; // commande encore cachée
    const dessus = document.elementFromPoint(x, y);
    return dessus && el.contains(dessus) ? { x, y } : null;
  };
  window.essai = {
    // Un exemplaire de chaque sorte de bouton : même balise, mêmes classes, même parent.
    choisir(racine) {
      liste = [...document.querySelectorAll(racine + ' :is(button, a[href], [role=button], [role=tab], [role=option], label, .clickable, .nav-item)')].filter((el) => {
        const cle = [el, el.parentElement].map((x) => x.tagName + '.' + x.getAttribute('class')).join('<') + (el.getAttribute('aria-selected') || el.getAttribute('aria-pressed') || '') + el.disabled;
        return !deja.has(cle) && centre(el) && deja.add(cle);
      }).map((el) => ({ el }));
      return liste.length;
    },
    avant(i) {
      const o = liste[i], c = centre(o.el);
      if (c) { o.avant = lire(o.el); o.repos = o.repos || o.avant; o.anime = new Set(o.el.getAnimations({ subtree: true })); }
      return c && { ...c, champ: Boolean(o.el.querySelector(CHAMP)) };
    },
    async ecart(i) {
      const o = liste[i];
      await new Promise(requestAnimationFrame);
      void getComputedStyle(o.el).opacity;
      const neuves = o.el.getAnimations({ subtree: true }).filter((a) => !o.anime.has(a));
      const l = neuves.map((a) => 'animation ' + (a.transitionProperty || a.animationName));
      neuves.forEach((a) => { try { a.finish(); } catch { a.cancel(); } });
      lire(o.el).forEach((v, k) => { if (o.avant.get(k) !== v) l.push(`${k} : ${o.avant.get(k)} → ${v}`); });
      return l.slice(0, 2).map((x) => `${nom(o.el)} ${x}`); // deux suffisent pour savoir quoi corriger
    },
    // La souris partie, l'élément n'a pas repris son apparence du début (une ligne restée choisie, par exemple).
    reste: (i) => [...liste[i].repos].some(([k, v]) => liste[i].avant.get(k) !== v),
  };
}
// Survole, puis presse, chaque sorte de bouton de « racine ». La souris est relâchée ailleurs : aucun clic.
async function essayer(ou, racine, presser = true) {
  const n = await page.evaluate((r) => window.essai.choisir(r), racine), ecarts = [];
  const noter = async (i, l, quand) => { for (const e of await page.evaluate((k) => window.essai.ecart(k), i)) l.push(`${ou}, ${quand} : ${e}`); };
  const essai = async (i) => {
    const l = [];
    await ecarter();
    const c = await page.evaluate((k) => window.essai.avant(k), i);
    if (!c) return l;
    await page.mouse.move(c.x, c.y);
    await noter(i, l, 'survol');
    if (!presser || c.champ) return l;
    await page.mouse.down();
    await noter(i, l, 'appui');
    await ecarter();
    await page.mouse.up();
    return l;
  };
  for (let i = 0; i < n; i++) {
    const un = await essai(i);
    if (!un.length) continue;
    // Une page qui se redessine à cet instant n'est pas un effet de la souris : seul compte l'écart qui se répète, ou qui reste.
    await ecarter();
    await page.waitForTimeout(300);
    const deux = await essai(i);
    if (deux.length || await page.evaluate((k) => window.essai.reste(k), i)) ecarts.push(...(deux.length ? deux : un));
  }
  await ecarter();
  return { n, ecarts };
}

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-violette-'));
  const made = await createApp({ dataDir: dir });
  ({ db, hub } = made);
  await new Promise((res) => { server = made.app.listen(0, res); });
  base = `http://127.0.0.1:${server.address().port}`;
  const executablePath = process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined);
  browser = await chromium.launch({ executablePath });
  const contexte = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await contexte.addCookies([{ name: 'bs_version', value: 'violette', url: base }]);
  await contexte.addInitScript(outils);
  page = await contexte.newPage();
  page.setDefaultTimeout(60000);
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(base) && !/ambiance/.test(r.url())) erreurs.push(`${r.status()} ${r.url().slice(base.length)}`); });
  await page.goto(base + '/');
  await page.fill('input[name=name]', 'Alex Martin');
  await page.fill('input[name=email]', 'alex@exemple.fr');
  await page.fill('input[name=password]', 'motdepasse1');
  await page.click('button[type=submit]');
  await page.waitForURL(base + '/');
  await pret();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.version), 'violette');
  await page.getByText('Charger la démo').first().click();
  await page.waitForFunction(() => window.__bsStore.get().prospects.length > 5);
  await page.waitForTimeout(1500); // l'enregistrement de la démo part vers le serveur
});
after(async () => { await browser?.close(); hub?.close(); server?.close(); await db?.close(); rmSync(dir, { recursive: true, force: true }); });

test('toutes les pages de la version violette s’ouvrent', async () => {
  const pages = await page.evaluate(() => [...document.querySelectorAll('.sidebar [data-nav]')].map((a) => a.getAttribute('data-nav')));
  assert.ok(pages.length >= 25, pages.join(' '));
  for (const id of pages) await aller(id);
  assert.deepEqual(erreurs, []);
});

// Une image d'ambiance rend le menu translucide et clair dans les autres versions : ici, ses textes blancs disparaissaient.
test('avec une image d’ambiance, le menu reste sombre et les textes se lisent, en clair comme en sombre', async () => {
  await aller('tasks');
  await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 320; c.height = 180;
    const x = c.getContext('2d'); x.fillStyle = '#05070c'; x.fillRect(0, 0, 320, 180); // le pire cas en clair : une image presque noire
    const image = c.toDataURL('image/jpeg'), entetes = { 'Content-Type': 'application/json', 'X-Requested-With': 'blackstart' };
    const r = await fetch('/api/ambiance/images', { method: 'POST', headers: entetes, body: JSON.stringify({ nom: 'Nuit', largeur: 320, hauteur: 180, image, mini: image }) });
    if (!r.ok) throw new Error('image refusée : ' + r.status);
    await fetch('/api/ambiance/config', { method: 'PUT', headers: entetes, body: JSON.stringify({ fond: true, banniere: true, voile: 58 }) });
  });
  await page.reload(); await pret(); await aller('tasks');
  // Contraste de chaque texte avec ce qui est peint derrière lui : une photo de la page sans ses textes.
  const lire = async (scheme) => {
    await page.evaluate((v) => document.documentElement.setAttribute('data-scheme', v), scheme);
    await page.waitForFunction(() => document.querySelector('html.bs-amb-fond #bs-amb .bs-amb-slide.on'));
    const textes = await page.evaluate(() => {
      document.getAnimations().forEach((a) => { try { a.finish(); } catch { /* sans fin */ } });
      return [...document.querySelectorAll('.sidebar :is(.brand-name, .brand-sub, .nav-group-label > span:first-child, .nav-label, .nav-count, .nm b, .nm small), .page-head :is(h1, .page-sub), .tabs .tab')].map((e) => {
        const r = e.getBoundingClientRect(), x = r.left + 1, y = r.top + r.height / 2, dessus = document.elementFromPoint(x, y);
        // Hors de la vue, ou sous le bas du menu : rien à lire.
        return r.width && dessus && (e.contains(dessus) || dessus.contains(e)) && { mot: e.textContent.trim(), encre: getComputedStyle(e).color.match(/[\d.]+/g).slice(0, 3).map(Number), x: Math.round(x), y: Math.round(y) };
      }).filter(Boolean);
    });
    const cache = await page.addStyleTag({ content: '*{color:transparent!important;text-shadow:none!important;transition:none!important}#bs-amb .bs-amb-slide.on{opacity:1!important}.bs-vie{display:none}' });
    const photo = (await page.screenshot()).toString('base64');
    await cache.evaluate((e) => e.remove());
    return page.evaluate(async ([b64, l]) => {
      const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode();
      const c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0);
      const lum = (v) => { const [r, g, b] = v.map((n) => (n / 255 <= 0.03928 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      return l.map((t) => {
        const encre = lum(t.encre), fond = lum([...x.getImageData(t.x, t.y, 1, 1).data].slice(0, 3));
        return { mot: t.mot, contraste: Math.round((Math.max(encre, fond) + 0.05) / (Math.min(encre, fond) + 0.05) * 100) / 100 };
      });
    }, [photo, textes]);
  };
  for (const scheme of ['light', 'dark']) {
    const lus = await lire(scheme);
    assert.ok(lus.length > 15, `${lus.length} textes lus`);
    assert.deepEqual(lus.filter((t) => t.contraste < 4.5), [], scheme);
  }
  await page.evaluate(async () => {
    document.documentElement.setAttribute('data-scheme', 'light');
    const etat = window.bsAmbiance.etat(), entetes = { 'Content-Type': 'application/json', 'X-Requested-With': 'blackstart' };
    await fetch('/api/ambiance/images/' + etat.images[0].id, { method: 'DELETE', headers: entetes });
  });
  await page.reload(); await pret();
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('bs-amb-fond')), false);
  assert.deepEqual(erreurs, []);
});

test('un bouton, un lien ou une rubrique garde son apparence sous la souris, survolé comme pressé', async () => {
  const ecarts = [];
  let essais = 0;
  const noter = (r) => { essais += r.n; ecarts.push(...r.ecarts); };
  for (const id of ['dashboard', 'today', 'agenda', 'prospects', 'pipeline', 'telephone', 'devis', 'campagnes', 'assistants', 'messages', 'reports', 'marche', 'settings']) {
    await aller(id);
    await page.waitForTimeout(600); // fin des apparitions
    noter(await essayer(id, 'body'));
  }
  // Dans ce qui s'ouvre par-dessus la page.
  await page.click('.tb-creer .btn');
  await page.waitForSelector('.menu-item');
  await page.waitForTimeout(300);
  const menu = await essayer('menu « Créer »', '.menu', false);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  await page.waitForSelector('[role=option]');
  await page.waitForTimeout(300);
  const recherche = await essayer('recherche', '.palette', false);
  await page.keyboard.press('Escape');
  noter(menu);
  noter(recherche);
  assert.ok(menu.n > 0 && recherche.n > 1, 'le menu et la recherche sont ouverts pendant l’essai');
  assert.deepEqual(ecarts, []);
  assert.ok(essais > 90, `${essais} sortes de boutons essayées`);
  assert.deepEqual(erreurs, []);
});

test('la barre du haut et le menu sont les mêmes au pixel près, avec ou sans la souris dessus', async () => {
  await aller('dashboard');
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('.sidebar .ic')].filter((x) => x.getAnimations().length).length), 0, 'aucune icône du menu n’est animée');
  // La bulle qui nomme un bouton réduit à son icône est une information, pas un effet : elle est vérifiée à part.
  const photo = () => Promise.all(['.topbar', '.sidebar'].map((s) => page.locator(s).screenshot({ style: '.bulle{visibility:hidden!important}' })));
  for (const cible of ['.sidebar .nav-item.active', '.sidebar .nav-item:not(.active)', '.sb-objectif .btn', '.sidebar .bs-moi', '.tb-replier', '.topbar-search', '.tb-cloche', '.tb-theme', '.tb-creer .btn', '.tb-moi']) {
    await ecarter();
    await page.waitForTimeout(80);
    const repos = await photo();
    await page.locator(cible).first().hover();
    await page.waitForTimeout(600);
    const dessus = await photo();
    ['la barre du haut', 'le menu'].forEach((ou, i) => assert.ok(repos[i].equals(dessus[i]), `${ou} change quand la souris est sur ${cible}`));
    if (/active|btn|moi/.test(cible)) assert.equal(await page.locator('.bulle').count(), 0, `une bulle s’ouvre sur ${cible}`);
  }
  await ecarter();
});

test('restent le repère du clavier, les commandes cachées d’un bloc et l’infobulle des graphiques ; une feuille ajoutée plus tard suit la règle', async () => {
  await page.locator('.tb-replier').focus();
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => { const a = document.activeElement, s = getComputedStyle(a); return a.matches(':focus-visible') && (s.outlineStyle !== 'none' || s.boxShadow !== 'none'); }), 'le bouton atteint au clavier est entouré');
  await page.evaluate(() => document.activeElement.blur());

  // Un message : ses commandes n'apparaissent que sous la souris. Et la feuille d'un module, dont le contenu change ensuite.
  await page.evaluate(() => {
    const d = document.createElement('div');
    d.id = 'essai'; d.style.cssText = 'position:fixed;left:400px;top:300px;z-index:999;padding:20px;background:#fff';
    d.innerHTML = '<div class="bsm-msg" style="padding:10px"><span class="mot">Bonjour</span> <button type="button" class="bsm-suppr">x</button></div><button type="button" class="essai-b">Essai</button>';
    document.body.appendChild(d);
    const s = document.createElement('style'); s.id = 'essai-css'; s.textContent = '.essai-b:hover{color:rgb(1,2,3)}';
    document.head.appendChild(s);
  });
  const style = (sel, p) => page.locator(sel).evaluate((el, n) => { el.getAnimations().forEach((a) => a.finish()); return getComputedStyle(el).getPropertyValue(n); }, p);
  assert.equal(await style('#essai .bsm-suppr', 'opacity'), '0');
  await page.hover('#essai .mot');
  assert.equal(await style('#essai .bsm-suppr', 'opacity'), '1');
  await page.hover('#essai .essai-b');
  assert.notEqual(await style('#essai .essai-b', 'color'), 'rgb(1, 2, 3)');
  await page.evaluate(() => { document.getElementById('essai-css').textContent = '@media (min-width:1px){.essai-b:is(:hover,:focus-visible),.essai-b:active{color:rgb(1,2,3)}}'; });
  assert.notEqual(await style('#essai .essai-b', 'color'), 'rgb(1, 2, 3)');
  await page.mouse.down();
  assert.notEqual(await style('#essai .essai-b', 'color'), 'rgb(1, 2, 3)');
  await page.mouse.up();
  await page.locator('#essai .essai-b').focus();
  await page.keyboard.press('Shift');
  assert.equal(await style('#essai .essai-b', 'color'), 'rgb(1, 2, 3)'); // le clavier garde sa règle
  await page.evaluate(() => { document.getElementById('essai').remove(); document.getElementById('essai-css').remove(); });

  await page.locator('.funnel-dessin').first().scrollIntoViewIfNeeded();
  await page.locator('.funnel-dessin').first().hover();
  assert.equal(await page.locator('.funnel .chart-tip').count(), 1);
  await ecarter();
  assert.deepEqual(erreurs, []);
});
