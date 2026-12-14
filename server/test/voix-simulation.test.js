// Voix ElevenLabs du prospect dans les Simulations IA (/api/ia/voix) : clé partagée avec la formation (celle du CRM
// passe avant celle du serveur), interrupteur, voix françaises réparties entre les prospects, voix fixées, garde-fous.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { testApp } from './helpers.js';
import { voixAuto } from '../src/routes/voix-simulation.js';
import { francais } from '../src/eleven.js';

const JSONH = { 'Content-Type': 'application/json', 'X-Requested-With': 'blackstart' };
const CLE = 'sk_' + 'a'.repeat(40), AUTRE = 'sk_' + 'c'.repeat(40), SERVEUR = 'sk_' + 'e'.repeat(40);
const ID_DE_CLE = 'f'.repeat(32);
// Deux comptes ElevenLabs : celui de CLE et du serveur, et un autre (AUTRE) avec d'autres voix.
const COMPTE_A = [
  { voice_id: 'premadeSarah01', name: 'Sarah', category: 'premade', labels: { gender: 'female', accent: 'american' }, verified_languages: [{ language: 'en' }, { language: 'fr' }] },
  { voice_id: 'frCamille0001', name: 'Camille', category: 'professional', labels: { gender: 'female', language: 'fr', accent: 'parisian' } },
  { voice_id: 'frClemence001', name: 'Clémence', category: 'professional', labels: { gender: 'female', language: 'fr' } },
  { voice_id: 'frLina0000001', name: 'Lina', category: 'professional', labels: { gender: 'female', language: 'fr' }, sharing: { live_moderation_enabled: true } },
  { voice_id: 'frHugo0000001', name: 'Hugo', category: 'professional', labels: { gender: 'male', language: 'fr', accent: 'standard french' } },
  { voice_id: 'clAlbino00001', name: 'Albino IA', category: 'cloned', labels: { gender: 'male', language: 'fr' } },
  { voice_id: 'premadeRoger1', name: 'Roger', category: 'premade', labels: { gender: 'male', accent: 'american' } },
];
const COMPTE_B = [{ voice_id: 'frVictor00001', name: 'Victor', category: 'professional', labels: { gender: 'male', language: 'fr' } }];
let server, base, made, admin, marie, paul;
const lus = [];
let epuise = false, retiree = null;
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
async function faux(url, opts) {
  const u = new URL(url), k = opts.headers['xi-api-key'];
  if (k === ID_DE_CLE) return json({ detail: { status: 'api_key_id_used_as_api_key', message: 'key id' } }, 401);
  const compte = k === CLE || k === SERVEUR ? COMPTE_A : k === AUTRE ? COMPTE_B : null;
  if (!compte) return json({ detail: { status: 'invalid_api_key', message: 'Invalid API key' } }, 401);
  if (u.pathname === '/v1/voices') return json({ voices: compte.filter((v) => v.voice_id !== retiree) });
  if (u.pathname === '/v1/user/subscription') return json({ character_count: 3200, character_limit: 40000, tier: 'starter', next_character_count_reset_unix: 1798000000 });
  if (u.pathname.startsWith('/v1/text-to-speech/')) {
    const voix = u.pathname.split('/')[3], b = JSON.parse(opts.body);
    if (epuise) return json({ detail: { status: 'quota_exceeded', message: 'quota' } }, 401);
    if (voix === retiree) return json({ detail: { status: 'voice_not_found', message: 'not found' } }, 404);
    lus.push({ cle: k, voix, texte: b.text, modele: b.model_id, langue: b.language_code, format: u.searchParams.get('output_format') });
    return new Response(Buffer.from('ID3' + voix + ':' + b.text), { status: 200, headers: { 'Content-Type': 'audio/mpeg' } });
  }
  return json({}, 404);
}
const call = (c, method, path, body) => fetch(base + path, { method, headers: { ...JSONH, Cookie: c }, body: body ? JSON.stringify(body) : undefined });
const dire = (c, body) => call(c, 'POST', '/api/ia/voix/dire', body);
async function connecter(email, password) {
  const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: JSONH, body: JSON.stringify({ email, password }) });
  return r.headers.get('set-cookie').split(';')[0];
}

before(async () => {
  process.env.ELEVENLABS_API_KEY = SERVEUR;
  made = await testApp({ voix: { appel: faux } });
  await new Promise((res) => { server = made.app.listen(0, res); });
  base = `http://127.0.0.1:${server.address().port}`;
  const r = await fetch(base + '/api/auth/setup', { method: 'POST', headers: JSONH, body: JSON.stringify({ name: 'Albino', email: 'albino@exemple.fr', password: 'motdepasse-solide-1' }) });
  admin = r.headers.get('set-cookie').split(';')[0];
  await call(admin, 'POST', '/api/users', { name: 'Marie', email: 'marie@exemple.fr', password: 'motdepasse-solide-2', role: 'membre' });
  const p = await (await call(admin, 'POST', '/api/users', { name: 'Paul', email: 'paul@exemple.fr', password: 'motdepasse-solide-3', role: 'membre' })).json();
  await call(admin, 'PATCH', '/api/users/' + p.user.id, { acces: ['prospects'] });
  marie = await connecter('marie@exemple.fr', 'motdepasse-solide-2');
  paul = await connecter('paul@exemple.fr', 'motdepasse-solide-3');
});
after(async () => { delete process.env.ELEVENLABS_API_KEY; server.close(); await made.cleanup(); });

test('voix françaises : étiquettes, langue vérifiée seule, voix anglaises qui lisent le français exclues', () => {
  assert.equal(francais(COMPTE_A[1]), 'france');
  assert.equal(francais(COMPTE_A[4]), 'france');
  assert.equal(francais(COMPTE_A[0]), null);
  assert.equal(francais({ name: 'Jean', labels: { gender: 'male' }, verified_languages: [{ language: 'fr', accent: 'quebecois' }] }), 'canada');
  assert.equal(francais({ name: 'Léo', labels: {}, verified_languages: [{ language: 'fr' }] }), 'france');
  const liste = COMPTE_A.map((v) => ({ id: v.voice_id, nom: v.name, categorie: v.category, genre: v.labels.gender, francais: francais(v), moderee: !!(v.sharing && v.sharing.live_moderation_enabled) }));
  assert.deepEqual(voixAuto(liste, 'f').map((v) => v.nom), ['Camille', 'Clémence']);
  assert.deepEqual(voixAuto(liste, 'h').map((v) => v.nom), ['Hugo']);
});

test('sans réglage : la clé du serveur est vue, mais les voix restent coupées tant qu’un administrateur ne les active pas', async () => {
  const e = await (await call(admin, 'GET', '/api/ia/voix/etat')).json();
  assert.equal(e.cle, true);
  assert.equal(e.source, 'env');
  assert.equal(e.actif, false);
  assert.equal(e.voulu, false);
  assert.deepEqual(e.credits, { utilises: 3200, limite: 40000, plan: 'starter', renouvellement: 1798000000 });
  const m = await (await call(marie, 'GET', '/api/ia/voix/etat')).json();
  assert.deepEqual(m, { cle: true, actif: false, admin: false });
  const r = await dire(marie, { texte: 'Allô ?', genre: 'f', graine: 'Julie Martin' });
  assert.equal(r.status, 409);
  assert.equal((await r.json()).code, 'SANS_VOIX');
  assert.equal(lus.length, 0);
});

test('la clé : réservée aux administrateurs, vérifiée, chiffrée, jamais renvoyée, et prioritaire sur celle du serveur', async () => {
  assert.equal((await call(marie, 'PUT', '/api/ia/voix/cle', { cle: CLE })).status, 403);
  let r = await call(admin, 'PUT', '/api/ia/voix/cle', { cle: 'pas une clé' });
  assert.equal(r.status, 400);
  assert.match((await r.json()).error, /sk_/);
  r = await call(admin, 'PUT', '/api/ia/voix/cle', { cle: 'sk_' + 'b'.repeat(40) });
  assert.equal(r.status, 400);
  assert.match((await r.json()).error, /refusée/);
  r = await call(admin, 'PUT', '/api/ia/voix/cle', { cle: ID_DE_CLE });
  assert.match((await r.json()).error, /identifiant de la clé/);
  r = await call(admin, 'PUT', '/api/ia/voix/cle', { cle: ' ' + CLE + '\n' });
  assert.equal(r.status, 200);
  const row = await made.db.get('SELECT value FROM settings WHERE key = ?', 'voix_eleven');
  assert.ok(!row.value.includes(CLE));
  const e = await (await call(admin, 'GET', '/api/ia/voix/etat')).json();
  assert.equal(e.source, 'crm');
  assert.equal(e.actif, true, 'coller une clé active les voix');
  assert.ok(!JSON.stringify(e).includes(CLE));
  // La formation lit la même clé.
  const f = await (await call(admin, 'GET', '/api/formation/voix/etat')).json();
  assert.equal(f.source, 'crm');
});

test('une réplique : voix française du genre du prospect, toujours la même pour un même prospect', async () => {
  let r = await dire(marie, { texte: 'Allô, oui ? C’est pour quoi ?', genre: 'f', graine: 'Julie Martin' });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'audio/mpeg');
  const voixJulie = decodeURIComponent(r.headers.get('x-voix'));
  assert.ok(['Camille', 'Clémence'].includes(voixJulie), voixJulie);
  const dernier = lus.at(-1);
  assert.equal(dernier.cle, CLE, 'la clé collée passe avant celle du serveur');
  assert.equal(dernier.modele, 'eleven_flash_v2_5');
  assert.equal(dernier.langue, 'fr');
  assert.equal(dernier.format, 'mp3_44100_64');
  assert.equal(Buffer.from(await r.arrayBuffer()).toString(), 'ID3' + dernier.voix + ':Allô, oui ? C’est pour quoi ?');
  r = await dire(marie, { texte: 'Je vous écoute.', genre: 'f', graine: 'Julie Martin' });
  assert.equal(decodeURIComponent(r.headers.get('x-voix')), voixJulie);
  // D'un prospect à l'autre, les deux voix de femme du compte servent ; jamais Sarah (anglaise), ni Lina (modérée).
  const vues = new Set();
  for (const nom of ['Claire', 'Sophie', 'Nathalie', 'Isabelle', 'Camille', 'Anne', 'Lucie', 'Manon']) vues.add(decodeURIComponent((await dire(marie, { texte: 'Oui ?', genre: 'f', graine: nom })).headers.get('x-voix')));
  assert.deepEqual([...vues].sort(), ['Camille', 'Clémence']);
  r = await dire(marie, { texte: 'Oui, bonjour.', genre: 'h', graine: 'Thomas Bernard' });
  assert.equal(decodeURIComponent(r.headers.get('x-voix')), 'Hugo', 'jamais la voix clonée');
  // Texte vide refusé, texte trop long coupé à 400 caractères ; rubrique fermée : refusé.
  assert.equal((await dire(marie, { texte: '   ', genre: 'f' })).status, 400);
  await dire(marie, { texte: 'a'.repeat(1000), genre: 'h', graine: 'x' });
  assert.equal(lus.at(-1).texte.length, 400);
  assert.equal((await dire(paul, { texte: 'Oui ?', genre: 'h' })).status, 403);
});

test('voix fixées par l’administrateur, écoute, et voix retirée du compte : on revient à l’automatique', async () => {
  const liste = await (await call(admin, 'GET', '/api/ia/voix/voix')).json();
  assert.ok(!liste.voix.some((v) => v.nom === 'Lina'), 'voix modérée jamais proposée');
  assert.deepEqual(liste.auto.f.map((v) => v.nom), ['Camille', 'Clémence']);
  assert.equal((await call(marie, 'GET', '/api/ia/voix/voix')).status, 403);
  assert.equal((await call(admin, 'PUT', '/api/ia/voix/reglage', { f: 'inconnue12345' })).status, 400);
  let b = await (await call(admin, 'PUT', '/api/ia/voix/reglage', { f: 'premadeSarah01' })).json();
  assert.deepEqual(b.voix.f, { id: 'premadeSarah01', nom: 'Sarah' });
  let r = await dire(marie, { texte: 'Oui ?', genre: 'f', graine: 'Claire' });
  assert.equal(decodeURIComponent(r.headers.get('x-voix')), 'Sarah');
  const ech = await call(admin, 'POST', '/api/ia/voix/echantillon', { voix: 'frHugo0000001' });
  assert.equal(ech.status, 200);
  assert.match(lus.at(-1).texte, /^Allô, oui \?/);
  // Sarah disparaît du compte : la réplique part quand même avec une voix française, et le réglage l'oublie.
  retiree = 'premadeSarah01';
  r = await dire(marie, { texte: 'Oui ?', genre: 'f', graine: 'Claire' });
  assert.equal(r.status, 200);
  assert.ok(['Camille', 'Clémence'].includes(decodeURIComponent(r.headers.get('x-voix'))));
  assert.equal((await (await call(admin, 'GET', '/api/ia/voix/etat')).json()).voix.f, null);
  retiree = null;
});

test('interrupteur, crédit épuisé, limite du jour', async () => {
  await call(admin, 'PUT', '/api/ia/voix/reglage', { actif: false });
  assert.equal((await (await call(marie, 'GET', '/api/ia/voix/etat')).json()).actif, false);
  assert.equal((await dire(marie, { texte: 'Oui ?', genre: 'h' })).status, 409);
  await call(admin, 'PUT', '/api/ia/voix/reglage', { actif: true });
  epuise = true;
  let r = await dire(marie, { texte: 'Oui ?', genre: 'h' });
  assert.equal(r.status, 409);
  assert.match((await r.json()).error, /Crédit ElevenLabs du mois épuisé/);
  epuise = false;
  // 200 répliques par membre et par jour, celles des tests précédents comprises.
  let n = 0;
  for (;;) { r = await dire(marie, { texte: 'Oui.', genre: 'h' }); if (r.status !== 200) break; n++; }
  assert.equal(r.status, 429);
  assert.equal((await r.json()).code, 'LIMITE');
  assert.ok(n > 150 && n < 200, String(n));
  assert.equal((await dire(admin, { texte: 'Oui.', genre: 'h' })).status, 200, 'la limite est par membre');
});

test('nouvelle clé d’un autre compte : les voix fixées absentes sont oubliées ; retirer la clé rend la main au serveur', async () => {
  await call(admin, 'PUT', '/api/ia/voix/reglage', { h: 'frHugo0000001' });
  assert.equal((await call(admin, 'PUT', '/api/ia/voix/cle', { cle: AUTRE })).status, 200);
  let e = await (await call(admin, 'GET', '/api/ia/voix/etat')).json();
  assert.equal(e.voix.h, null);
  const r = await dire(admin, { texte: 'Oui ?', genre: 'h', graine: 'Thomas' });
  assert.equal(decodeURIComponent(r.headers.get('x-voix')), 'Victor');
  assert.equal(lus.at(-1).cle, AUTRE);
  assert.equal((await call(marie, 'DELETE', '/api/ia/voix/cle')).status, 403);
  const d = await (await call(admin, 'DELETE', '/api/ia/voix/cle')).json();
  assert.deepEqual(d, { cle: true, source: 'env' });
  e = await (await call(admin, 'GET', '/api/ia/voix/etat')).json();
  assert.equal(e.source, 'env');
  await dire(admin, { texte: 'Oui ?', genre: 'h', graine: 'Thomas' });
  assert.equal(lus.at(-1).cle, SERVEUR);
});
