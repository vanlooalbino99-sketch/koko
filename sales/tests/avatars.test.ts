import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { Db } from '../lib/db/client.ts';
import { allAvatars, AVATAR_COUNT, autoAvatarId, findAvatars, getAvatar, isAvatarId } from '../lib/avatars/catalog.ts';
import { prospectAvatarId, prospectLook } from '../lib/avatars/prospect.ts';
import { avatarUrl, MOODS, OUTFITS, renderAvatar } from '../lib/avatars/render.ts';
import { agesForRole, outfitFor, restMood, toneMood } from '../lib/avatars/situation.ts';
import { lookFromStored } from '../lib/avatars/stored.ts';
import { publicContent, ScenarioContentSchema } from '../lib/scenarios/content.ts';
import { cardProspects, listScenarios } from '../lib/scenarios/service.ts';
import { newUser, testDb } from './helpers.ts';

let db: Db;
let close: () => Promise<void>;
before(async () => ({ db, close } = await testDb()));
after(() => close());

test('avatars : 2000 visages tous différents, moitié femmes, moitié hommes, toujours les mêmes', () => {
  const list = allAvatars();
  assert.equal(list.length, AVATAR_COUNT);
  assert.deepEqual(
    list.map((a) => a.id),
    Array.from({ length: AVATAR_COUNT }, (_, i) => i + 1),
  );
  const faces = new Set(list.map((a) => [a.gender, a.age, a.skin, a.face, a.hair, a.hairColor, a.eyes, a.brows, a.beard, a.glasses, a.earrings].join('.')));
  assert.equal(faces.size, AVATAR_COUNT, 'aucun visage en double');
  assert.equal(findAvatars({ gender: 'female' }).length, AVATAR_COUNT / 2);
  // Assez de choix dans chaque case du filtre de l'éditeur.
  for (const gender of ['female', 'male'] as const)
    for (const age of ['young', 'adult', 'senior'] as const)
      for (const skin of ['light', 'medium', 'deep'] as const) assert.ok(findAvatars({ gender, age, skin }).length >= 20, `${gender}/${age}/${skin}`);
  assert.equal(list.filter((a) => a.gender === 'female' && a.beard !== 'none').length, 0);
  assert.deepEqual(getAvatar(17), getAvatar(17));
  assert.equal(getAvatar(0).id, 1, 'un numéro hors catalogue retombe sur le premier visage');
  assert.equal(isAvatarId(2000), true);
  assert.equal(isAvatarId(2001), false);
  assert.equal(isAvatarId(1.5), false);
});

test('avatars : visage attribué du genre de la voix et de l\'âge du poste, stable pour le même prospect', () => {
  const sophie = prospectAvatarId('fr', { name: 'Sophie Martin', role: 'Responsable achats', company: 'Batiplus' });
  assert.equal(getAvatar(sophie).gender, 'female');
  assert.equal(prospectAvatarId('fr', { name: 'Sophie Martin', role: 'Responsable achats', company: 'Batiplus' }), sophie);
  assert.equal(prospectAvatarId('fr', { name: 'SOPHIE  Martin', role: 'Autre poste', company: 'batiplus' }), sophie, 'même clé que la voix et la mémoire');
  assert.equal(getAvatar(prospectAvatarId('fr', { name: 'Marc Leroy', role: 'Gérant', company: 'Garage Leroy' })).gender, 'male');
  // Prénom inconnu : masculin, comme la voix par défaut.
  assert.equal(getAvatar(prospectAvatarId('fr', { name: 'Zorg Xyl', role: 'Acheteur' })).gender, 'male');
  for (let i = 0; i < 30; i++) {
    assert.equal(getAvatar(prospectAvatarId('fr', { name: `Paul ${i}`, role: 'Stagiaire marketing' })).age, 'young');
    assert.notEqual(getAvatar(prospectAvatarId('fr', { name: `Paul ${i}`, role: 'PDG' })).age, 'young');
  }
  assert.deepEqual(agesForRole('Directrice générale'), ['adult', 'senior']);
  assert.equal(agesForRole('Comptable'), null);
  // Un visage choisi dans le scénario passe avant tout.
  assert.equal(prospectAvatarId('fr', { name: 'Sophie Martin', role: 'PDG', avatarId: 1234 }), 1234);
  assert.equal(autoAvatarId('cle', 'female', ['senior']) % 2, 0, 'les visages pairs sont des femmes');
});

test('avatars : la tenue suit le métier, l\'humeur suit la personnalité puis le ton de l\'appel', () => {
  const man = { id: 11, gender: 'male' as const, age: 'adult' as const };
  const woman = { id: 12, gender: 'female' as const, age: 'adult' as const };
  assert.equal(outfitFor(man, 'Médecin généraliste'), 'coat');
  assert.equal(outfitFor(woman, 'Infirmière coordinatrice'), 'coat');
  assert.equal(outfitFor(man, 'Plombier chauffagiste'), 'workwear');
  assert.equal(outfitFor(man, 'Gérant', 'Restauration traditionnelle, restaurant'), 'chef');
  assert.equal(outfitFor(man, 'Chef cuisinier'), 'chef');
  assert.notEqual(outfitFor(man, 'Chef de projet digital'), 'chef', '« chef de projet » n\'est pas cuisinier');
  assert.equal(outfitFor(man, 'Chef de chantier'), 'workwear');
  assert.equal(outfitFor(man, 'Avocat associé'), 'suit');
  assert.equal(outfitFor(man, 'Développeur full stack'), 'hoodie');
  assert.equal(outfitFor(woman, 'Agent immobilier'), 'polo');
  assert.equal(outfitFor(woman, 'DRH'), 'sweater');
  // La directrice d'une clinique ne porte pas la blouse médicale ; son équipe, si.
  assert.notEqual(outfitFor(woman, 'Directrice', 'Clinique privée'), 'coat');
  assert.equal(outfitFor(woman, 'Secrétaire médicale', 'Clinique privée'), 'coat');
  assert.ok(['suit', 'shirt', 'blouse'].includes(outfitFor(man, 'Directeur commercial adjoint')));
  // Ceux qui tiennent leur affaire en portent la tenue, d'après le secteur ou, à défaut, le nom de l'entreprise.
  assert.equal(outfitFor(man, 'Gérant', 'Artisanat du bâtiment'), 'workwear');
  assert.equal(outfitFor(man, 'Owner', 'Auto repair'), 'workwear');
  assert.equal(outfitFor(man, 'Gérant', 'Réparation automobile'), 'workwear');
  assert.equal(outfitFor(man, 'Gérant', 'Services', 'Plomberie Dupont'), 'workwear');
  assert.equal(outfitFor(man, 'Fondateur', 'SaaS'), 'hoodie');
  // Les dirigeants salariés et les métiers de bureau, non.
  assert.notEqual(outfitFor(man, 'Directeur des opérations', 'Transport et logistique', 'Transports Diop & Fils'), 'workwear');
  assert.notEqual(outfitFor(woman, 'Directrice marketing', 'Logiciel marketing'), 'hoodie');
  assert.notEqual(outfitFor(woman, 'Responsable achats', 'Restauration'), 'chef');
  assert.notEqual(outfitFor(woman, 'Designer and founder', 'Fashion and e-commerce'), 'hoodie', 'styliste, pas développeuse');
  // Accents en début et en fin de mot.
  assert.equal(outfitFor(man, 'Électricien'), 'workwear');
  assert.equal(outfitFor(man, 'Associé'), 'suit');
  assert.equal(outfitFor(woman, 'Kiné'), 'coat');
  assert.deepEqual(agesForRole('Étudiante en alternance'), ['young']);
  assert.deepEqual(agesForRole('General manager'), ['adult', 'senior']);
  assert.deepEqual(agesForRole('Dirigeant'), ['adult', 'senior']);

  assert.equal(restMood('friendly'), 'smile');
  assert.equal(restMood('busy'), 'busy');
  assert.equal(restMood('skeptical'), 'skeptical');
  assert.equal(restMood('friendly', 'abusive'), 'annoyed', 'un prospect insultant n\'a pas l\'air aimable');
  assert.equal(toneMood('shouts', 'smile'), 'angry');
  assert.equal(toneMood('laughs', 'skeptical'), 'laugh');
  assert.equal(toneMood('sighs', 'neutral'), 'tired');
  assert.equal(toneMood(undefined, 'busy'), 'busy', 'sans ton, l\'humeur au repos');

  const look = prospectLook('fr', { name: 'Marc Leroy', role: 'Plombier', company: 'Leroy & Fils', personality: 'busy' }, 'BTP');
  assert.equal(look.outfit, 'workwear');
  assert.equal(look.mood, 'busy');
  assert.equal(look.avatar.gender, 'male');
});

test('avatars : chaque dessin est un SVG propre, sans valeur manquante, animable pendant l\'appel', () => {
  for (const id of [1, 2, 3, 777, 1234, 1999, 2000]) {
    const a = getAvatar(id);
    for (const outfit of OUTFITS)
      for (const mood of MOODS) {
        const svg = renderAvatar(a, { outfit, mood });
        assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 200 200"/);
        assert.ok(svg.endsWith('</svg>'));
        assert.doesNotMatch(svg, /NaN|undefined|null|Infinity/, `${id} ${outfit} ${mood}`);
        assert.doesNotMatch(svg, /<script|on\w+=/i);
      }
  }
  const live = renderAvatar(getAvatar(5), { outfit: 'suit', mood: 'neutral', live: true, prefix: 'live', title: 'Léa <Dupont> & "fils"' });
  assert.match(live, /data-talk=""/);
  assert.match(live, /data-lids=""/);
  assert.match(live, /<title>Léa &lt;Dupont&gt; &amp; &quot;fils&quot;<\/title>/);
  assert.doesNotMatch(live, /id="a5/, 'préfixe des identifiants respecté');
  assert.equal(avatarUrl(42, 'chef', 'laugh'), '/api/avatars/42?outfit=chef&mood=laugh&v=1');
});

test('avatars : visage choisi dans le scénario, gardé pour l\'apprenant, lu pour les listes et le rapport', async () => {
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
  const withAvatar = (avatarId: unknown) => ScenarioContentSchema.safeParse({ ...base, prospect: { ...base.prospect, avatarId } });
  assert.equal(withAvatar(1500).success, true);
  assert.equal(withAvatar(0).success, false);
  assert.equal(withAvatar(2001).success, false);
  assert.equal(withAvatar(12.5).success, false);
  assert.equal(ScenarioContentSchema.safeParse(base).success, true, 'facultatif : les anciennes versions n\'en ont pas');
  const content = withAvatar(1500);
  assert.ok(content.success);
  assert.equal(publicContent(content.data).prospect.avatarId, 1500);

  assert.deepEqual(lookFromStored('fr', { ...base.prospect, avatarId: 1500, traits: ['bluffer'] }, 'Santé'), { id: 1500, outfit: 'blouse', mood: 'smile' });
  assert.equal(lookFromStored('fr', { name: 42 }), null);
  assert.equal(lookFromStored('de', base.prospect), null);

  // Cartes de scénarios : nom, poste, société et visage de chaque prospect du catalogue.
  const { auth } = await newUser(db, 'Avatars');
  const rows = await listScenarios(db, auth, { language: 'fr' });
  const prospects = await cardProspects(db, rows);
  assert.equal(prospects.size, rows.length);
  for (const p of prospects.values()) {
    assert.ok(p.name && p.look && isAvatarId(p.look.id));
    assert.ok(OUTFITS.includes(p.look.outfit) && MOODS.includes(p.look.mood));
  }
});
