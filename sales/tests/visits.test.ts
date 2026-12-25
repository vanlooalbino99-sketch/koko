import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import type { Db } from '../lib/db/client.ts';
import { accountVisitorId, recordSignal, purgeOldVisits, type Signal, type SignalContext } from '../lib/analytics/collect.ts';
import { setVisitConsent, trackedUserId } from '../lib/analytics/consent.ts';
import { asnOf, DATACENTER_ASNS, datacenterOf, isPublicIp, locateIp } from '../lib/analytics/geo.ts';
import { checkAnalyticsKey, analyticsKeyStatus } from '../lib/analytics/key.ts';
import { ipBytes, Mmdb } from '../lib/analytics/mmdb.ts';
import { liveVisitors, overview, people, person, validTimeZone } from '../lib/analytics/report.ts';
import { cleanPath, cleanTitle, isBot, parseUserAgent, sourceOf } from '../lib/analytics/ua.ts';
import { and, eq } from 'drizzle-orm';
import { getAuthContext } from '../lib/auth/service.ts';
import { auditLog, sitePageviews, siteVisitors, users } from '../lib/db/schema.ts';
import { newUser, testDb } from './helpers.ts';

let db: Db;
let close: () => Promise<void>;
before(async () => ({ db, close } = await testDb()));
after(() => close());

const CHROME_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const PARIS = { country: 'FR', region: 'Ile-de-France', city: 'Paris', lat: 48.86, lon: 2.35 };
const NAIROBI = { country: 'KE', region: 'Nairobi County', city: 'Nairobi', lat: -1.29, lon: 36.82 };

function ctx(over: Partial<SignalContext> = {}): SignalContext {
  return { userId: null, demo: false, userAgent: CHROME_MAC, geo: PARIS, host: 'blackstart-sales.onrender.com', appName: 'AI Closer Pro', ...over };
}
const sig = (s: Partial<Signal> & Pick<Signal, 'e' | 'v' | 's'>): Signal => ({ p: '/', ...s });

test('agent utilisateur, robots, provenance, chemins et titres', () => {
  assert.deepEqual(parseUserAgent(CHROME_MAC), { device: 'desktop', browser: 'Chrome', os: 'macOS' });
  assert.deepEqual(parseUserAgent(IPHONE), { device: 'mobile', browser: 'Safari', os: 'iOS' });
  assert.equal(parseUserAgent('Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/131 Safari/537.36').device, 'tablet');
  assert.equal(parseUserAgent('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/131 Safari/537.36 Edg/131.0').browser, 'Edge');
  assert.ok(isBot('Googlebot/2.1 (+http://www.google.com/bot.html)'));
  assert.ok(isBot('Mozilla/5.0 HeadlessChrome/131.0'));
  assert.ok(isBot(''));
  assert.ok(!isBot(IPHONE));

  const own = 'blackstart-sales.onrender.com';
  assert.equal(sourceOf('https://www.google.fr/', null, own), 'Google');
  assert.equal(sourceOf('https://lnkd.in/abc', null, own), 'LinkedIn');
  assert.equal(sourceOf('https://l.facebook.com/l.php?u=x', null, own), 'Facebook');
  assert.equal(sourceOf('https://blog.exemple.com/article', null, own), 'blog.exemple.com');
  assert.equal(sourceOf('https://blackstart-sales.onrender.com/pricing', null, own), null);
  assert.equal(sourceOf(undefined, null, own), 'Accès direct');
  assert.equal(sourceOf('https://www.google.fr/', 'newsletter', own), 'Newsletter');

  assert.equal(cleanPath('/simulations/1b4e28ba-2fa1-41d2-883f-0016d3cca427/report?x=1#a'), '/simulations/:id/report');
  assert.equal(cleanPath('/invite/k3J9xQ2mN8pL5vR7tY1wZ4aB6'), '/invite/:jeton');
  assert.equal(cleanPath('/dashboard'), '/dashboard');
  assert.equal(cleanPath(''), '/');
  assert.equal(cleanTitle('Tableau de bord · AI Closer Pro', 'AI Closer Pro'), 'Tableau de bord');
  assert.equal(cleanTitle('  ', 'AI Closer Pro'), null);
});

test('adresses IP : lecture, adresses privées, localisation sans base', () => {
  assert.deepEqual(ipBytes('81.2.69.142'), [81, 2, 69, 142]);
  assert.deepEqual(ipBytes('::ffff:81.2.69.142'), [81, 2, 69, 142]);
  assert.equal(ipBytes('2a01:cb00::1')?.length, 16);
  assert.equal(ipBytes('300.1.1.1'), null);
  assert.equal(ipBytes('pas une adresse'), null);
  assert.equal(ipBytes('1:2:3:4:5:6:7:8:9'), null);
  assert.ok(isPublicIp('81.2.69.142'));
  assert.ok(isPublicIp('2a01:cb00::1'));
  for (const ip of ['10.0.0.1', '192.168.1.4', '172.20.1.1', '127.0.0.1', '100.64.0.1', '::1', 'fe80::1', 'fd00::1', 'local']) assert.ok(!isPublicIp(ip), ip);
  // Adresse locale : rien à chercher, le pays de l'hébergeur est gardé s'il est valable.
  assert.deepEqual(locateIp('127.0.0.1', 'FR'), { country: 'FR', region: null, city: null, lat: null, lon: null });
  assert.equal(locateIp('10.1.1.1', 'XX').country, null);
});

test('base de localisation réelle (si téléchargée)', { skip: !existsSync('.geoip/dbip-city-ipv4.mmdb') && 'base .geoip absente' }, () => {
  const v4 = new Mmdb('.geoip/dbip-city-ipv4.mmdb');
  const rec = v4.get('81.2.69.142') as Record<string, unknown>;
  assert.equal(rec.country_code, 'GB');
  assert.equal(typeof rec.city, 'string');
  v4.close();
  const geo = locateIp('81.2.69.142');
  assert.equal(geo.country, 'GB');
  assert.ok(geo.lat != null && geo.lon != null);
  // Coordonnées arrondies au centième (centre de la ville, pas l'adresse).
  assert.equal(Math.round(geo.lat! * 100) / 100, geo.lat);
});

test('réseaux des centres de données : liste', () => {
  assert.equal(DATACENTER_ASNS.get(32934), 'Meta');
  assert.equal(DATACENTER_ASNS.get(16509), 'Amazon AWS');
  // Réseaux qui portent de vrais internautes : jamais filtrés.
  for (const asn of [13335, 20940, 36183, 54113, 3215, 33657]) assert.equal(DATACENTER_ASNS.has(asn), false, String(asn));
  assert.equal(datacenterOf('127.0.0.1'), null);
  assert.equal(asnOf('10.0.0.1'), null);
});

test('réseaux des centres de données : base réelle (si téléchargée)', { skip: !existsSync('.geoip/dbip-asn-ipv4.mmdb') && 'base .geoip absente' }, () => {
  // Robots de Meta (IPv4 et IPv6), hébergeur, puis un abonné Orange : seul ce dernier est un visiteur.
  assert.equal(datacenterOf('157.240.1.1'), 'Meta');
  assert.equal(datacenterOf('57.141.0.10'), 'Meta');
  assert.equal(datacenterOf('2a03:2880:f000::1'), 'Meta');
  assert.equal(datacenterOf('52.10.1.1'), 'Amazon AWS');
  assert.equal(datacenterOf('90.0.0.1'), null);
});

test('clé de lecture du CRM', () => {
  const key = 'k'.repeat(32);
  assert.equal(analyticsKeyStatus(undefined), 'missing');
  assert.equal(analyticsKeyStatus('court'), 'short');
  assert.ok(checkAnalyticsKey(`Bearer ${key}`, key));
  assert.ok(!checkAnalyticsKey(`Bearer ${'x'.repeat(32)}`, key));
  assert.ok(!checkAnalyticsKey(key, key));
  assert.ok(!checkAnalyticsKey(null, key));
  assert.ok(!checkAnalyticsKey('Bearer court', 'court'));
  assert.equal(validTimeZone('Africa/Nairobi'), 'Africa/Nairobi');
  assert.equal(validTimeZone('Pas/UnFuseau'), 'UTC');
});

test('visites : présence en direct, compte connecté, historique et chiffres', async () => {
  const t0 = new Date();
  const anon = 'visiteurAnonyme000001';
  const vid = 'visiteurCompte0000001';
  const { auth } = await newUser(db, 'Nadia');

  // Un visiteur anonyme arrive de Google à Paris, puis lit les offres.
  assert.equal(await recordSignal(db, sig({ e: 'view', v: anon, s: 'sessionA1', p: '/', t: 'AI Closer Pro', r: 'https://www.google.com/', f: true }), ctx({ now: t0 })), 'recorded');
  await recordSignal(db, sig({ e: 'view', v: anon, s: 'sessionA1', p: '/pricing', t: 'Offres · AI Closer Pro' }), ctx({ now: new Date(t0.getTime() + 20_000) }));
  // Une cliente, sur iPhone à Nairobi : anonyme d'abord (LinkedIn), puis connectée.
  await recordSignal(db, sig({ e: 'view', v: vid, s: 'sessionB1', p: '/', r: 'https://lnkd.in/x', f: true }), ctx({ now: t0, userAgent: IPHONE, geo: NAIROBI }));
  await recordSignal(db, sig({ e: 'view', v: vid, s: 'sessionB1', p: '/dashboard', t: 'Tableau de bord · AI Closer Pro' }), ctx({ now: new Date(t0.getTime() + 30_000), userAgent: IPHONE, geo: NAIROBI, userId: auth.user.id }));
  await recordSignal(db, sig({ e: 'view', v: vid, s: 'sessionB1', p: '/scenarios', t: 'Scénarios · AI Closer Pro' }), ctx({ now: new Date(t0.getTime() + 40_000), userAgent: IPHONE, geo: NAIROBI, userId: auth.user.id }));
  await recordSignal(db, sig({ e: 'ping', v: vid, s: 'sessionB1', p: '/scenarios' }), ctx({ now: new Date(t0.getTime() + 55_000), userId: auth.user.id, userAgent: IPHONE, geo: NAIROBI }));

  // En direct : l'anonyme de Paris et la cliente connectée. Le même iPhone, encore anonyme juste avant la connexion,
  // n'est pas compté deux fois.
  const live = await liveVisitors(db, new Date(t0.getTime() + 60_000));
  assert.equal(live.total, 2);
  assert.equal(live.loggedIn, 1);
  const nadia = live.visitors.find((v) => v.user)!;
  assert.equal(nadia.user!.name, 'Nadia');
  assert.equal(nadia.user!.email, auth.user.email);
  assert.equal(nadia.city, 'Nairobi');
  assert.equal(nadia.device, 'mobile');
  assert.equal(nadia.path, '/scenarios');
  assert.equal(nadia.title, 'Scénarios');
  // Visite du compte commencée par une navigation interne : provenance inconnue, pas « accès direct ».
  assert.equal(nadia.source, null);
  assert.equal(nadia.sessionPages, 2);
  const anonLive = live.visitors.find((v) => !v.user)!;
  assert.equal(anonLive.source, 'Google');
  assert.equal(anonLive.city, 'Paris');

  // Onglet fermé : l'anonyme quitte aussitôt la liste ; sans signal pendant 70 s, la cliente aussi.
  await recordSignal(db, sig({ e: 'leave', v: anon, s: 'sessionA1', p: '/pricing' }), ctx({ now: new Date(t0.getTime() + 61_000) }));
  assert.equal((await liveVisitors(db, new Date(t0.getTime() + 62_000))).total, 1);
  assert.equal((await liveVisitors(db, new Date(t0.getTime() + 200_000))).total, 0);

  // Historique de la cliente : seulement ses pages connectée ; la page vue avant la connexion reste anonyme
  // (mesure d'audience jamais recoupée avec un compte).
  const hist = await person(db, auth.user.id);
  assert.ok(hist);
  assert.equal(hist.user!.name, 'Nadia');
  assert.equal(hist.devices.length, 1);
  assert.equal(hist.devices[0].id, accountVisitorId(auth.user.id, IPHONE));
  assert.ok(!hist.devices.some((d) => d.id === vid));
  assert.equal(hist.devices[0].firstSource, null);
  assert.deepEqual(hist.views.map((v) => v.path), ['/scenarios', '/dashboard']);
  assert.ok(hist.views.every((v) => !v.anonymous));
  // Durée du tableau de bord : jusqu'à la page suivante (10 s) ; des scénarios : jusqu'au dernier signal.
  assert.equal(hist.views[1].seconds, 10);
  assert.equal(hist.views[0].seconds, 15);
  // Les anonymes, par l'identifiant de leur navigateur : l'iPhone garde sa page d'accueil et sa source LinkedIn.
  const anonHist = await person(db, anon);
  assert.equal(anonHist!.user, null);
  assert.equal(anonHist!.views.length, 2);
  const iphone = await person(db, vid);
  assert.equal(iphone!.user, null);
  assert.deepEqual(iphone!.views.map((v) => v.path), ['/']);
  assert.equal(iphone!.devices[0].firstSource, 'LinkedIn');
  assert.equal(await person(db, 'inconnu-mais-valide-123'), null);
  assert.equal(await person(db, "x' or 1=1 --"), null);

  // Liste des personnes : recherche par nom, filtre comptes / anonymes.
  assert.equal((await people(db, { q: 'nadia' })).people.length, 1);
  assert.equal((await people(db, { kind: 'members' })).people[0].key, auth.user.id);
  assert.deepEqual((await people(db, { kind: 'anonymous' })).people.map((p) => p.key).sort(), [vid, anon].sort());
  assert.equal((await people(db, { q: '100%_' })).people.length, 0);

  // Chiffres du jour : l'iPhone anonyme et le compte comptent pour deux visiteurs.
  const o = await overview(db, 1, 'UTC', new Date(t0.getTime() + 120_000));
  assert.equal(o.totals.visitors, 3);
  assert.equal(o.totals.pageviews, 5);
  assert.equal(o.totals.sessions, 3);
  assert.equal(o.totals.members, 1);
  assert.ok(o.totals.signups >= 1);
  assert.deepEqual(o.sources.map((s) => s.source).sort(), ['Google', 'LinkedIn']);
  assert.deepEqual(o.countries.map((c) => c.country).sort(), ['FR', 'KE']);
  assert.equal(o.cities.length, 2);
  assert.equal(o.series.reduce((a, d) => a + d.pageviews, 0), 5);
  assert.ok(o.pages.some((p) => p.path === '/pricing' && p.title === 'Offres'));

  // Compte supprimé : ses visites partent avec lui ; les visites anonymes restent.
  await db.delete(users).where(eq(users.id, auth.user.id));
  assert.equal(await person(db, auth.user.id), null);
  assert.ok(await person(db, vid));
});

test('refus de suivi, nouvelle visite après 30 minutes, démo et effacement après 13 mois', async () => {
  const t0 = new Date('2026-01-10T10:00:00Z');
  // Global Privacy Control : un anonyme n'est pas compté ; un compte connecté, si.
  assert.equal(await recordSignal(db, sig({ e: 'view', v: 'refusDeSuivi000000001', s: 'sessionG1', g: true }), ctx({ now: t0 })), 'ignored');
  assert.equal((await person(db, 'refusDeSuivi000000001')), null);
  const { auth } = await newUser(db, 'Omar');
  assert.equal(await recordSignal(db, sig({ e: 'view', v: 'refusDeSuivi000000002', s: 'sessionG2', g: true }), ctx({ now: t0, userId: auth.user.id })), 'recorded');
  assert.equal(await person(db, 'refusDeSuivi000000002'), null);
  // Le compte : une nouvelle visite après 30 minutes sans activité, même onglet.
  await recordSignal(db, sig({ e: 'view', v: 'refusDeSuivi000000002', s: 'sessionG2', p: '/dashboard', g: true }), ctx({ now: new Date(t0.getTime() + 10 * 60_000), userId: auth.user.id }));
  await recordSignal(db, sig({ e: 'view', v: 'refusDeSuivi000000002', s: 'sessionG2', p: '/scenarios', g: true }), ctx({ now: new Date(t0.getTime() + 50 * 60_000), userId: auth.user.id }));
  const omar = await person(db, auth.user.id);
  assert.equal(omar!.devices[0].sessions, 2);
  assert.equal(omar!.devices[0].pageviews, 3);
  assert.equal(new Set(omar!.views.map((x) => x.session)).size, 2);
  // Un signal de présence pour un visiteur inconnu est ignoré.
  assert.equal(await recordSignal(db, sig({ e: 'ping', v: 'jamaisVu0000000000001', s: 'sessionX1' }), ctx({ now: t0 })), 'ignored');

  const v = 'retourApres30min00001';
  await recordSignal(db, sig({ e: 'view', v, s: 'sessionR1' }), ctx({ now: t0 }));
  await recordSignal(db, sig({ e: 'view', v, s: 'sessionR1', p: '/pricing' }), ctx({ now: new Date(t0.getTime() + 45 * 60_000) }));
  const h = await person(db, v);
  assert.equal(h!.devices[0].sessions, 2);
  assert.equal(h!.devices[0].pageviews, 2);

  // Visite de la démo : comptée en direct mais pas dans la liste des personnes.
  await recordSignal(db, sig({ e: 'view', v: 'visiteDeDemo000000001', s: 'sessionD1', p: '/dashboard' }), ctx({ now: t0, demo: true }));
  assert.ok(!(await people(db, { q: '' })).people.some((p) => p.key === 'visiteDeDemo000000001'));

  await purgeOldVisits(db, new Date(t0.getTime() + 400 * 86_400_000));
  assert.equal(await person(db, v), null);
});

test('accord du client : compte relié à ses visites seulement avec son accord, historique effacé au retrait', async () => {
  const { auth, token } = await newUser(db, 'Lina');
  // Nouveau compte : la question n'a pas encore été posée, et la collecte ne le relie à rien.
  assert.equal(auth.user.visitConsent, null);
  assert.equal(trackedUserId(auth), null);
  assert.equal(trackedUserId({ ...auth, user: { ...auth.user, visitConsent: false } }), null);
  assert.equal(trackedUserId({ ...auth, demo: true, user: { ...auth.user, visitConsent: true } }), null);
  assert.equal(trackedUserId(null), null);

  const t0 = new Date();
  await setVisitConsent(db, { userId: auth.user.id, organizationId: auth.organization.id, accept: true, now: t0 });
  const accepted = (await getAuthContext(db, token))!;
  assert.equal(accepted.user.visitConsent, true);
  assert.equal(trackedUserId(accepted), auth.user.id);
  const [row] = await db.select({ at: users.visitConsentAt }).from(users).where(eq(users.id, auth.user.id));
  assert.equal(row.at?.getTime(), t0.getTime());

  // Accord donné : les pages sont rangées sous le compte. Un autre visiteur anonyme passe en même temps.
  const browser = 'accordClient000000001';
  await recordSignal(db, sig({ e: 'view', v: browser, s: 'sessionL1', p: '/dashboard', f: true }), ctx({ now: t0, userId: trackedUserId(accepted) }));
  await recordSignal(db, sig({ e: 'view', v: browser, s: 'sessionL1', p: '/scenarios' }), ctx({ now: new Date(t0.getTime() + 10_000), userId: trackedUserId(accepted) }));
  await recordSignal(db, sig({ e: 'view', v: 'autreAnonyme000000001', s: 'sessionL2' }), ctx({ now: t0 }));
  assert.equal((await person(db, auth.user.id))!.views.length, 2);

  // Retrait : plus aucun lien, et l'historique déjà relié au compte est effacé, pages vues comprises.
  await setVisitConsent(db, { userId: auth.user.id, organizationId: auth.organization.id, accept: false, now: new Date(t0.getTime() + 20_000) });
  const withdrawn = (await getAuthContext(db, token))!;
  assert.equal(withdrawn.user.visitConsent, false);
  assert.equal(trackedUserId(withdrawn), null);
  assert.equal((await db.select().from(siteVisitors).where(eq(siteVisitors.userId, auth.user.id))).length, 0);
  assert.equal((await db.select().from(sitePageviews).where(eq(sitePageviews.userId, auth.user.id))).length, 0);
  assert.equal((await person(db, auth.user.id))!.views.length, 0);
  // Les statistiques anonymes ne bougent pas, et la suite de la visite y est comptée, sans lien avec le compte.
  assert.ok(await person(db, 'autreAnonyme000000001'));
  await recordSignal(db, sig({ e: 'view', v: browser, s: 'sessionL1', p: '/simulations' }), ctx({ now: new Date(t0.getTime() + 30_000), userId: trackedUserId(withdrawn) }));
  const anonymous = (await person(db, browser))!;
  assert.equal(anonymous.user, null);
  assert.deepEqual(anonymous.views.map((x) => x.path), ['/simulations']);

  // Chaque réponse est tracée, pour pouvoir démontrer l'accord.
  const trail = await db
    .select({ metadata: auditLog.metadata, organizationId: auditLog.organizationId })
    .from(auditLog)
    .where(and(eq(auditLog.action, 'user.visit_consent'), eq(auditLog.actorUserId, auth.user.id)))
    .orderBy(auditLog.createdAt);
  assert.deepEqual(
    trail.map((r) => r.metadata.accepted),
    [true, false],
  );
  assert.ok(trail.every((r) => r.organizationId === auth.organization.id));
});

test('langue du site : anglais par défaut, choix manuel prioritaire, pays en option', async () => {
  const { localeForCountry, resolveLocale } = await import('../lib/i18n/index.ts');
  // Par défaut : anglais pour tout visiteur sans choix, même depuis la France avec un navigateur français.
  assert.equal(resolveLocale({}), 'en');
  assert.equal(resolveLocale({ country: 'FR', acceptLanguage: 'fr-FR', byCountry: false }), 'en');
  // Choix manuel (cookie) et préférence du compte passent avant tout.
  assert.equal(resolveLocale({ cookie: 'fr', byCountry: false }), 'fr');
  assert.equal(resolveLocale({ user: 'fr', cookie: 'en' }), 'fr');
  // Option LOCALE_BY_COUNTRY=1 : choix selon le pays.
  assert.equal(resolveLocale({ country: 'FR', acceptLanguage: 'en-US', byCountry: true }), 'fr');
  assert.equal(resolveLocale({ country: 'US', acceptLanguage: 'fr-FR', byCountry: true }), 'en');
  assert.equal(resolveLocale({ country: null, acceptLanguage: 'fr-FR', byCountry: true }), 'fr');
  assert.equal(resolveLocale({ country: null, byCountry: true }), 'en');
  assert.equal(localeForCountry('SN'), 'fr');
  assert.equal(localeForCountry('CA', 'en-CA'), 'en');
  assert.equal(localeForCountry('GB'), 'en');
});
