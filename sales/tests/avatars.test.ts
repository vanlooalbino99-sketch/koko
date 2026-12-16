import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { after, before, test } from 'node:test';
import type { Db } from '../lib/db/client.ts';
import { prospectFaces } from '../lib/db/schema.ts';
import { prospectFaceId, resolveFaceIds, storedFaceId } from '../lib/avatars/assign.ts';
import { reserveCatalogFaces } from '../lib/avatars/catalog-faces.ts';
import { allFaces, FACE_COUNT, faceSrcSet, faceUrl, findFaces, getFace, HD_FIRST_ID, isFaceId } from '../lib/avatars/faces.ts';
import { legacyAvatarGender } from '../lib/avatars/legacy.ts';
import { PERSONA_ORDER, PERSONAS, personaOf } from '../lib/avatars/personas.ts';
import { facePool, faceRequest, faceTiers, fallbackFaceId } from '../lib/avatars/prospect.ts';
import { agesForRole } from '../lib/avatars/situation.ts';
import { storedFaceRequest } from '../lib/avatars/stored.ts';
import { CATALOG } from '../lib/scenarios/catalog.ts';
import { publicContent, ScenarioContentSchema } from '../lib/scenarios/content.ts';
import { cardProspects, listScenarios } from '../lib/scenarios/service.ts';
import { newUser, testDb } from './helpers.ts';

let db: Db;
let close: () => Promise<void>;
before(async () => ({ db, close } = await testDb()));
after(() => close());

const FACES_DIR = new URL('../public/faces/v1/', import.meta.url);
const HD_DIR = new URL('../public/faces/hd1/', import.meta.url);
const HD_SMALL_DIR = new URL('../public/faces/hd1-160/', import.meta.url);
const MOSAIC = 540;
const HD = 64;

// Largeur et hauteur d'une image WebP simple (bloc « VP8 », comme les écrit scripts/faces/crop-hd.py).
function webpSize(file: URL): [number, number] {
  const b = readFileSync(file);
  assert.equal(b.toString('latin1', 12, 16), 'VP8 ', `${file.pathname} : WebP simple`);
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

test('photos : chaque visage du catalogue a son fichier, et rien de plus', () => {
  assert.equal(FACE_COUNT, HD + MOSAIC);
  // Photos HD des personas d'abord (ce sont elles que l'éditeur montre en premier), puis la mosaïque.
  assert.deepEqual(
    allFaces().map((f) => f.id),
    [...Array.from({ length: HD }, (_, i) => HD_FIRST_ID + i), ...Array.from({ length: MOSAIC }, (_, i) => i + 1)],
  );
  const files = readdirSync(FACES_DIR).filter((f) => f.endsWith('.webp'));
  assert.equal(files.length, MOSAIC, 'un fichier par visage de la mosaïque');
  for (const f of allFaces().filter((f) => f.persona === null)) {
    const file = new URL(`${f.id}.webp`, FACES_DIR);
    assert.ok(existsSync(file), `photo ${f.id}`);
    const size = statSync(file).size;
    assert.ok(size > 800 && size < 30_000, `taille de la photo ${f.id} : ${size}`);
  }
  // Photos HD : 480 px et 160 px pour les petites tailles, nettes sans peser lourd.
  for (const [dir, px, min, max] of [[HD_DIR, 480, 8_000, 45_000], [HD_SMALL_DIR, 160, 1_500, 8_000]] as const) {
    assert.equal(readdirSync(dir).filter((f) => f.endsWith('.webp')).length, HD, `${px} px : un fichier par photo HD`);
    for (const f of allFaces().filter((f) => f.persona !== null)) {
      const file = new URL(`${f.id}.webp`, dir);
      assert.ok(existsSync(file), `photo HD ${f.id} (${px} px)`);
      assert.deepEqual(webpSize(file), [px, px], `photo HD ${f.id} carrée de ${px} px`);
      const size = statSync(file).size;
      assert.ok(size > min && size < max, `taille de la photo HD ${f.id} (${px} px) : ${size}`);
    }
  }
  // Le manifeste du découpage décrit les mêmes photos, avec le même persona.
  const manifest = JSON.parse(readFileSync(new URL('../scripts/faces/hd1.json', import.meta.url), 'utf8')) as { id: number; persona: string; faceDetected: boolean }[];
  assert.deepEqual(
    manifest.map((m) => [m.id, m.persona]),
    allFaces()
      .filter((f) => f.persona !== null)
      .map((f) => [f.id, f.persona]),
  );
  assert.ok(manifest.every((m) => m.faceDetected), 'chaque photo HD est cadrée sur un visage détecté');

  assert.equal(faceUrl(42), '/faces/v1/42.webp');
  assert.equal(faceUrl(1001), '/faces/hd1/1001.webp');
  assert.equal(faceSrcSet(1001), '/faces/hd1-160/1001.webp 160w, /faces/hd1/1001.webp 480w');
  assert.equal(faceSrcSet(42), undefined);
  for (const id of [1, MOSAIC, HD_FIRST_ID, HD_FIRST_ID + HD - 1]) assert.equal(isFaceId(id), true, `${id}`);
  for (const id of [0, MOSAIC + 1, HD_FIRST_ID - 1, HD_FIRST_ID + HD, 1.5, '12']) assert.equal(isFaceId(id), false, `${id}`);
  assert.equal(getFace(0).id, 1, 'un numéro hors catalogue retombe sur le premier visage');
});

test('photos HD : 16 par persona, des deux genres, avec les photos des exemples en premier', () => {
  for (const persona of PERSONAS) {
    const faces = findFaces({ persona });
    assert.equal(faces.length, 16, persona);
    for (const gender of ['female', 'male'] as const) {
      assert.ok(faces.filter((f) => f.gender === gender && f.skin !== 'deep').length >= 5, `${persona} : ${gender} clair ou mat`);
      assert.ok(faces.filter((f) => f.gender === gender && f.skin === 'deep').length >= 2, `${persona} : ${gender} peau foncée`);
    }
  }
  assert.equal(findFaces({ persona: 'mosaic' }).length, MOSAIC);
  // Les exemples d'albino : The Friendly Buyer, The Skeptic et The Busy CEO sont des hommes (le dernier, senior),
  // The Negotiator une femme.
  assert.deepEqual(
    [1001, 1017, 1033, 1049].map((id) => [getFace(id).persona, getFace(id).gender, getFace(id).age]),
    [
      ['friendly', 'male', 'adult'],
      ['skeptic', 'male', 'adult'],
      ['busy', 'male', 'senior'],
      ['negotiator', 'female', 'adult'],
    ],
  );
  // Persona de chaque personnalité, et des personas voisins quand les siens sont tous pris : jamais de grand sourire
  // pour un prospect qui doute, jamais de téléphone à l'oreille pour un prospect qui n'est pas pressé.
  assert.deepEqual(
    ['friendly', 'undecided', 'skeptical', 'loyal_to_competitor', 'busy', 'price_sensitive', 'analytical'].map(personaOf),
    ['friendly', 'friendly', 'skeptic', 'skeptic', 'busy', 'negotiator', 'negotiator'],
  );
  assert.equal(personaOf('inconnue'), null);
  assert.equal(personaOf(undefined), null);
  assert.equal(personaOf('toString'), null);
  for (const persona of PERSONAS) assert.equal(PERSONA_ORDER[persona][0], persona);
  assert.ok(!PERSONA_ORDER.skeptic.includes('friendly') && !PERSONA_ORDER.negotiator.includes('friendly'));
  assert.ok(PERSONAS.filter((p) => p !== 'busy').every((p) => !PERSONA_ORDER[p].includes('busy')));
});

test('photos : assez de choix dans chaque case des filtres de l\'éditeur et des postes', () => {
  for (const gender of ['female', 'male'] as const) {
    assert.ok(findFaces({ gender }).length >= 150, gender);
    assert.ok(findFaces({ gender, age: 'young' }).length >= 20, `${gender} jeunes`);
    assert.ok(findFaces({ gender, age: 'senior' }).length >= 4, `${gender} seniors`);
    for (const skin of ['light', 'medium', 'deep'] as const) assert.ok(findFaces({ gender, skin }).length >= 5, `${gender}/${skin}`);
  }
  assert.equal(findFaces({ gender: 'female', age: 'adult', skin: 'light' }).every((f) => f.gender === 'female' && f.age === 'adult' && f.skin === 'light'), true);
});

test('photos : demande de visage d\'après le prénom, le poste et l\'ancien visage dessiné', () => {
  const sophie = faceRequest('fr', { name: 'Sophie Martin', role: 'Responsable achats', company: 'Batiplus' });
  assert.deepEqual(sophie, { key: 'fr:sophie martin|batiplus', chosen: null, gender: 'female', ages: null, skins: null, persona: null, scope: null });
  assert.equal(faceRequest('fr', { name: 'Sophie Martin', role: 'Acheteuse', personality: 'skeptical' }).persona, 'skeptic', 'personnalité de la fiche');
  assert.equal(faceRequest('fr', { name: 'Sophie Martin', role: 'Acheteuse' }, '', 'org-1').scope, 'org-1', 'organisation du scénario');
  assert.equal(faceRequest('fr', { name: 'SOPHIE  Martin', role: 'Autre poste', company: 'batiplus' }).key, sophie.key, 'même clé que la voix et la mémoire');
  assert.equal(faceRequest('fr', { name: 'Marc Leroy', role: 'Gérant' }).gender, 'male');
  assert.equal(faceRequest('fr', { name: 'Zorg Xyl', role: 'Acheteur' }).gender, 'male', 'prénom inconnu : masculin, comme la voix');
  assert.deepEqual(faceRequest('fr', { name: 'Paul Petit', role: 'Stagiaire marketing' }).ages, ['young']);
  assert.deepEqual(agesForRole('Directrice générale'), ['adult', 'senior']);
  assert.equal(agesForRole('Comptable'), null);
  // Photo choisie dans le scénario ; ancien visage dessiné : seul son genre compte (pair : femme).
  assert.equal(faceRequest('fr', { name: 'Sophie Martin', role: 'PDG', faceId: 12 }).chosen, 12);
  assert.equal(faceRequest('fr', { name: 'Sophie Martin', role: 'PDG', faceId: 1049 }).chosen, 1049);
  assert.equal(faceRequest('fr', { name: 'Sophie Martin', role: 'PDG', faceId: MOSAIC + 1 }).chosen, null);
  assert.equal(faceRequest('fr', { name: 'Dominique Roy', role: 'PDG', avatarId: 1234 }).gender, 'female');
  assert.equal(faceRequest('fr', { name: 'Sophie Martin', role: 'PDG', avatarId: 7 }).gender, 'male');
  assert.equal(legacyAvatarGender(2001), null);
  // Visages possibles : du bon genre et de l'âge du poste ; sans visage de cet âge, du bon genre seulement.
  assert.ok(facePool({ gender: 'female', ages: ['young'], skins: null, persona: null }).every((f) => f.gender === 'female' && f.age === 'young'));
  assert.ok(facePool({ gender: 'male', ages: ['adult', 'senior'], skins: null, persona: null }).every((f) => f.gender === 'male' && f.age !== 'young'));
  // Prospect de Douala, Dakar ou Lagos (même lieu que l'accent de sa voix) : peau foncée ; l'âge cède avant le teint.
  const serge = faceRequest('fr', { name: 'Serge Ndongo', role: 'Directeur général', company: 'Hôtel Le Wouri' }, 'Un hôtel de Douala.');
  assert.deepEqual(serge.skins, ['deep']);
  assert.ok(facePool(serge).every((f) => f.gender === 'male' && f.skin === 'deep' && f.age !== 'young'));
  assert.equal(faceRequest('fr', { name: 'Awa Diop', role: 'Gérante', company: 'Boutique Awa, Dakar' }).skins?.[0], 'deep');
  assert.equal(faceRequest('fr', { name: 'Awa Diop', role: 'Gérante', company: 'Boutique Awa', publicProfile: 'Installée à Lyon.' }).skins, null);
  const youngDeep = facePool({ gender: 'female', ages: ['senior'], skins: ['deep'], persona: null });
  assert.ok(youngDeep.length > 0 && youngDeep.every((f) => f.gender === 'female' && f.skin === 'deep'));
  // Réserves : un prospect d'Afrique ne quitte jamais la peau foncée ; les autres prennent d'abord les teints clairs
  // et moyens (les visages à peau foncée, plus rares, leur restent), puis tous les visages de leur genre.
  assert.ok(faceTiers(serge).flat().every((f) => f.skin === 'deep'));
  const anywhere = faceTiers({ gender: 'female', ages: ['young'], skins: null, persona: null });
  assert.ok(anywhere[0]!.every((f) => f.age === 'young' && f.skin !== 'deep'));
  assert.ok(anywhere[1]!.every((f) => f.skin !== 'deep'));
  assert.equal(anywhere.at(-1)!.length, findFaces({ gender: 'female', persona: 'mosaic' }).length, 'en dernier, toute la mosaïque');
  // Persona : ses photos HD d'abord, puis celles des personas voisins, puis la mosaïque ; les photos à peau foncée
  // après tous les teints clairs et mats (mosaïque comprise) pour un prospect qui ne vit pas en Afrique.
  const doubter = faceTiers({ gender: 'male', ages: ['adult', 'senior'], skins: null, persona: 'skeptic' });
  assert.ok(doubter[0]!.length > 0 && doubter[0]!.every((f) => f.persona === 'skeptic' && f.gender === 'male' && f.age !== 'young' && f.skin !== 'deep'));
  // Ensuite, son persona à une tranche d'âge près, avant les autres personas : un dirigeant d'une trentaine
  // d'années qui doute, plutôt qu'un autre caractère ; jamais un senior pour un poste de stagiaire.
  assert.ok(doubter[1]!.some((f) => f.age === 'young') && doubter[1]!.every((f) => f.persona === 'skeptic' && f.skin !== 'deep'));
  const intern = faceTiers({ gender: 'female', ages: ['young'], skins: null, persona: 'friendly' });
  assert.ok(intern[0]!.every((f) => f.persona === 'friendly' && f.age === 'young'));
  assert.ok(intern[1]!.some((f) => f.age === 'adult') && intern[1]!.every((f) => f.persona === 'friendly' && f.age !== 'senior'));
  const firstMosaic = doubter.findIndex((t) => t.some((f) => f.persona === null));
  assert.ok(firstMosaic > 0 && doubter.slice(0, firstMosaic).flat().every((f) => f.persona === 'skeptic' || f.persona === 'negotiator'));
  assert.ok(doubter.findIndex((t) => t.some((f) => f.skin === 'deep')) > firstMosaic);
  assert.ok(doubter.flat().every((f) => f.persona !== 'friendly' && f.persona !== 'busy'), 'ni sourire ni téléphone pour un sceptique');
  // Prospect d'Afrique avec un persona : les photos HD à peau foncée de son persona d'abord.
  const kwame = faceRequest('en', { name: 'Kwame Asante', role: 'General manager', company: 'The Osu Palm Hotel', personality: 'analytical' }, 'A hotel in Lagos.');
  assert.deepEqual(kwame.skins, ['deep']);
  assert.ok(facePool(kwame).length > 0 && facePool(kwame).every((f) => f.persona === 'negotiator' && f.skin === 'deep' && f.gender === 'male'));
  // Sans la base : toujours le même visage possible pour le même prospect.
  assert.equal(fallbackFaceId(sophie), fallbackFaceId({ ...sophie }));
  assert.equal(getFace(fallbackFaceId(sophie)).gender, 'female');
  assert.equal(fallbackFaceId({ ...sophie, chosen: 99 }), 99);
});

test('photos : un visage différent par prospect, le même à chaque fois, du bon genre et de l\'âge du poste', async () => {
  await db.delete(prospectFaces);
  const women = Array.from({ length: 40 }, (_, i) => faceRequest('fr', { name: `Sophie Test${i}`, role: 'Acheteuse', company: `Société ${i}` }));
  const men = Array.from({ length: 40 }, (_, i) => faceRequest('fr', { name: `Marc Test${i}`, role: 'Directeur', company: `Groupe ${i}` }));
  const interns = Array.from({ length: 10 }, (_, i) => faceRequest('fr', { name: `Paul Test${i}`, role: 'Stagiaire', company: `Agence ${i}` }));
  const all = [...women, ...men, ...interns];
  const faces = await resolveFaceIds(db, all);
  assert.equal(new Set(faces).size, all.length, 'aucun visage en double');
  faces.forEach((id, i) => assert.equal(getFace(id).gender, all[i]!.gender));
  faces.forEach((id) => assert.notEqual(getFace(id).skin, 'deep', 'visages à peau foncée gardés pour les prospects d\'Afrique'));
  faces.slice(40, 80).forEach((id) => assert.notEqual(getFace(id).age, 'young', 'un directeur n\'a pas vingt ans'));
  faces.slice(80).forEach((id) => assert.equal(getFace(id).age, 'young', 'un stagiaire est jeune'));
  // Deuxième passage, dans un autre ordre et un par un : les mêmes visages, sans rien réécrire.
  const again = await resolveFaceIds(db, [...all].reverse());
  assert.deepEqual(again, [...faces].reverse());
  assert.equal((await db.select().from(prospectFaces)).length, all.length);
  assert.equal(await prospectFaceId(db, 'fr', { name: 'SOPHIE Test3', role: 'Autre', company: 'société 3' }), faces[3]);
  // Photo choisie : elle passe avant, sans toucher au visage du prospect.
  assert.equal(await prospectFaceId(db, 'fr', { name: 'Sophie Test3', role: 'Acheteuse', company: 'Société 3', faceId: 7 }), 7);
  assert.equal(await prospectFaceId(db, 'fr', { name: 'Sophie Test3', role: 'Acheteuse', company: 'Société 3' }), faces[3]);
  // Même prospect deux fois dans une liste : une seule photo.
  const twice = await resolveFaceIds(db, [faceRequest('fr', { name: 'Léa Duo', role: 'Acheteuse' }), faceRequest('fr', { name: 'Léa Duo', role: 'Gérante' })]);
  assert.equal(twice[0], twice[1]);
});

// Prospectes de Dakar : peau foncée, une petite réserve (une quinzaine de visages).
const dakar = (i: number, scope: string | null, name = 'Sophie Ndiaye') =>
  faceRequest('fr', { name: `${name}${i}`, role: 'Gérante', company: `Boutique ${i}, Dakar` }, '', scope);
const DEEP_WOMEN = new Set(faceTiers(dakar(0, null)).flat().map((f) => f.id)).size;

test('photos : une équipe ne voit jamais deux fois le même visage tant qu\'il en reste un libre', async () => {
  await db.delete(prospectFaces);
  const { auth: a } = await newUser(db, 'Equipe A');
  const { auth: b } = await newUser(db, 'Equipe B');
  const orgA = a.organization.id;
  const orgB = b.organization.id;
  // Le catalogue public (vu de tous) en prend 3 ; chaque équipe a assez de prospectes pour prendre tout le reste.
  const catalog = await resolveFaceIds(db, [0, 1, 2].map((i) => dakar(i, null, 'Sophie Catalogue')));
  const mine = Array.from({ length: DEEP_WOMEN - 3 }, (_, i) => i);
  const inA = await resolveFaceIds(db, mine.map((i) => dakar(i, orgA, 'Sophie Alpha')));
  const inB = await resolveFaceIds(db, mine.map((i) => dakar(i, orgB, 'Sophie Beta')));
  for (const [team, faces] of [['A', inA], ['B', inB]] as const) {
    assert.equal(new Set([...catalog, ...faces]).size, DEEP_WOMEN, `équipe ${team} : aucun visage en double`);
    for (const id of faces) assert.equal(getFace(id).skin, 'deep');
  }
  // Une équipe ne voit pas les prospects de l'autre : ses visages peuvent resservir ailleurs.
  assert.deepEqual(new Set(inA), new Set(inB));
  // Plus aucun visage libre dans l'équipe A : un visage à peau foncée quand même, parmi les moins utilisés.
  const [extra] = await resolveFaceIds(db, [dakar(99, orgA, 'Sophie Alpha')]);
  assert.equal(getFace(extra!).skin, 'deep');
  // Prospect du catalogue apparu plus tard, quand tous ces visages servent : le moins utilisé sur la plateforme (pris
  // une fois au catalogue, pas deux fois par les équipes).
  const [late] = await resolveFaceIds(db, [faceRequest('fr', { name: 'Sophie Tardive', role: 'Gérante', company: 'Atelier, Dakar' })]);
  assert.ok(catalog.includes(late!));
  const rows = await db.select().from(prospectFaces);
  assert.equal(rows.filter((r) => r.organizationId === orgA).length, mine.length + 1, 'organisation enregistrée avec le visage');
  assert.equal(rows.filter((r) => r.organizationId === null).length, 4);
});

test('photos : quand tous les visages possibles sont pris, les moins utilisés reviennent d\'abord', async () => {
  await db.delete(prospectFaces);
  const { auth } = await newUser(db, 'Equipe pleine');
  const faces = await resolveFaceIds(db, Array.from({ length: DEEP_WOMEN * 2 + 1 }, (_, i) => dakar(i, auth.organization.id)));
  const uses = new Map<number, number>();
  for (const id of faces) uses.set(id, (uses.get(id) ?? 0) + 1);
  assert.equal(uses.size, DEEP_WOMEN, 'tous les visages possibles servent');
  assert.ok(Math.max(...uses.values()) - Math.min(...uses.values()) <= 1, 'répartis au plus juste');
});

test('photos : le catalogue public prend ses photos au démarrage, celles de son persona, avant les équipes', async () => {
  await db.delete(prospectFaces);
  const faces = await reserveCatalogFaces(db);
  assert.equal(faces.length, CATALOG.length);
  CATALOG.forEach((entry, i) => {
    const face = getFace(faces[i]!);
    const persona = personaOf(entry.content.prospect.personality)!;
    assert.ok(face.persona !== null && PERSONA_ORDER[persona].includes(face.persona), `${entry.slug} : ${persona}, photo ${face.id} (${face.persona})`);
    // Les prospects pressés du catalogue ont tous une photo de The Busy CEO, téléphone à l'oreille.
    if (persona === 'busy') assert.equal(face.persona, 'busy', entry.slug);
  });
  // Démarrage suivant : rien ne change, rien n'est réécrit.
  assert.deepEqual(await reserveCatalogFaces(db), faces);
  const keys = new Set(CATALOG.map((e) => faceRequest(e.meta.language, e.content.prospect, e.content.context).key));
  assert.equal((await db.select().from(prospectFaces)).length, keys.size, 'une photo par prospect du catalogue');
  assert.equal(new Set(faces).size, keys.size, 'aucune photo en double dans le catalogue');
  // Une équipe arrivée ensuite ne voit aucune photo du catalogue chez ses propres prospects tant qu'il en reste.
  const { auth } = await newUser(db, 'Equipe apres catalogue');
  const team = await resolveFaceIds(
    db,
    Array.from({ length: 10 }, (_, i) => faceRequest('fr', { name: `Julie Equipe${i}`, role: 'Acheteuse', company: `Equipe ${i}`, personality: 'busy' }, '', auth.organization.id)),
  );
  assert.equal(new Set(team).size, 10);
  assert.ok(team.every((id) => !faces.includes(id)), 'aucune photo du catalogue');
  assert.ok(team.slice(0, 5).every((id) => getFace(id).persona === 'busy'), 'les photos de The Busy CEO d\'abord');
});

test('photos : base injoignable, un visage quand même, toujours le même', async () => {
  const broken = {
    select: () => {
      throw new Error('base injoignable');
    },
  } as unknown as Db;
  const sophie = faceRequest('fr', { name: 'Sophie Martin', role: 'Acheteuse' });
  assert.deepEqual(await resolveFaceIds(broken, [sophie, { ...sophie, chosen: 5 }]), [fallbackFaceId(sophie), 5]);
  assert.deepEqual(await resolveFaceIds(db, []), []);
});

test('photos : champ facultatif du scénario, lu dans les versions enregistrées et les cartes du catalogue', async () => {
  const base = {
    objective: 'Obtenir un rendez-vous',
    context: '',
    offer: { name: 'Offre', description: '', price: '' },
    prospect: { name: 'Léa Dupont', role: 'Directrice', company: 'Clinique du Parc', companySize: '', personality: 'friendly', decisionPower: 'decider', publicProfile: '' },
    need: 'Besoin',
    budget: 'Budget',
    objections: ['Trop cher'],
    constraints: [],
    hiddenFacts: [],
    successCriteria: ['RDV'],
    endConditions: [],
    skillWeights: { opening: 2 },
  };
  const withFace = (faceId: unknown) => ScenarioContentSchema.safeParse({ ...base, prospect: { ...base.prospect, faceId } });
  assert.equal(withFace(12).success, true);
  assert.equal(withFace(1033).success, true, 'photo HD d\'un persona');
  assert.equal(withFace(0).success, false);
  assert.equal(withFace(MOSAIC + 1).success, false);
  assert.equal(withFace(HD_FIRST_ID - 1).success, false);
  assert.equal(withFace(HD_FIRST_ID + HD).success, false);
  assert.equal(withFace(12.5).success, false);
  assert.equal(ScenarioContentSchema.safeParse(base).success, true, 'facultatif : les anciennes versions n\'en ont pas');
  const legacy = ScenarioContentSchema.safeParse({ ...base, prospect: { ...base.prospect, avatarId: 1500 } });
  assert.equal(legacy.success, true, 'un ancien visage dessiné reste lisible');
  const content = withFace(12);
  assert.ok(content.success);
  assert.equal(publicContent(content.data).prospect.faceId, 12);

  assert.equal(storedFaceRequest('fr', { ...base.prospect, faceId: 12, traits: ['bluffer'] })?.chosen, 12);
  assert.equal(storedFaceRequest('fr', base.prospect)?.persona, 'friendly', 'personnalité lue dans la version');
  assert.equal(storedFaceRequest('fr', { name: 42 }), null);
  assert.equal(storedFaceRequest('de', base.prospect), null);
  assert.equal(await storedFaceId(db, 'fr', { ...base.prospect, faceId: 12 }), 12);
  assert.equal(await storedFaceId(db, 'fr', { name: 42 }), null);

  // Cartes de scénarios : nom, poste, société et une photo différente pour chaque prospect du catalogue.
  await db.delete(prospectFaces);
  const { auth } = await newUser(db, 'Avatars');
  const rows = await listScenarios(db, auth, { language: 'fr' });
  const prospects = await cardProspects(db, rows);
  assert.equal(prospects.size, rows.length);
  const faces = [...prospects.values()].map((p) => p.face);
  for (const p of prospects.values()) assert.ok(p.name && isFaceId(p.face));
  // Chaque prospect du catalogue a une photo HD de son persona (ou d'un persona voisin).
  for (const row of rows) {
    const card = prospects.get(row.id)!;
    const face = getFace(card.face!);
    const persona = personaOf(CATALOG.find((e) => e.slug === row.slug)?.content.prospect.personality);
    assert.ok(persona, `${row.slug} : scénario du catalogue avec une personnalité`);
    assert.ok(face.persona !== null && PERSONA_ORDER[persona].includes(face.persona), `${card.name} : ${persona}, photo ${face.id} (${face.persona})`);
  }
  const keys = new Set([...prospects.values()].map((p) => `${p.name}|${p.company}`));
  assert.equal(new Set(faces).size, keys.size, 'un visage par prospect du catalogue');
  // Deuxième affichage : les mêmes photos.
  const again = await cardProspects(db, rows);
  assert.deepEqual(
    [...again.values()].map((p) => p.face),
    faces,
  );
});
