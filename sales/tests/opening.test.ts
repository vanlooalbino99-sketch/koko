import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locale } from '../lib/domain.ts';
import { CATALOG } from '../lib/scenarios/catalog.ts';
import type { ScenarioContent, ScenarioMeta } from '../lib/scenarios/content.ts';
import { callMoment, openingLine, openingLines, rotate } from '../lib/voice/opening.ts';

const QUEBEC = /\b(pis|char|magasiner|c'est correct|tantôt|présentement|allo)\b/i;

test('phrases pour décrocher : au moins cinq par prospect du catalogue, courtes, sans variable, adaptées à l’appel', () => {
  for (const entry of CATALOG) {
    const meta = entry.meta as ScenarioMeta;
    const content = entry.content as ScenarioContent;
    const lines = openingLines(meta, content);
    const where = `${entry.slug} (${content.prospect.name})`;
    assert.ok(lines.length >= 5, `${where} : ${lines.length} phrases`);
    assert.equal(new Set(lines).size, lines.length, `${where} : pas de doublon`);
    const firstName = content.prospect.name.split(' ')[0]!;
    for (const line of lines) {
      assert.ok(line.length > 0 && line.length <= 200, `${where} : ${line}`);
      assert.ok(!line.includes('{{') && !line.includes('\n'), `${where} : ${line}`);
      if (meta.language === 'fr') assert.doesNotMatch(line, QUEBEC, `${where} : ${line}`);
      // Prospect déjà en contact : il dit son nom ; jamais de rendez-vous supposé (une relance arrive sans prévenir).
      const traits = content.prospect.traits ?? [];
      if (meta.family !== 'cold_call' && !traits.some((t) => t === 'bad_line' || t === 'distracted')) assert.ok(line.includes(firstName), `${where} : ${line}`);
      assert.doesNotMatch(line, /rendez-vous|meeting|calendar|attendais|expecting|l'heure|on time/, `${where} : ${line}`);
    }
  }
});

test('phrases pour décrocher : au volant, distrait ou grossier, ça s’entend dès le « Allô »', () => {
  const base = CATALOG.find((e) => e.meta.family === 'cold_call' && e.meta.language === 'fr')!;
  const meta = base.meta as ScenarioMeta;
  const withProspect = (p: Partial<ScenarioContent['prospect']>) => ({ ...base.content, prospect: { ...base.content.prospect, ...p } }) as ScenarioContent;
  for (const line of openingLines(meta, withProspect({ traits: ['bad_line'] }))) assert.match(line, /voiture|route|conduis|mains libres/);
  for (const line of openingLines(meta, withProspect({ traits: ['distracted'] }))) assert.match(line, /…/);
  for (const line of openingLines(meta, withProspect({ manners: 'abusive', traits: [] }))) assert.match(line, /Ouais|Quoi|C'est qui/);
  for (const line of openingLines({ ...meta, language: 'en' }, withProspect({ traits: ['bad_line'] }))) assert.match(line, /driving|road|car|hands-free/);
  // Texte d'un scénario privé : une variable ElevenLabs dans la société est neutralisée, une société trop longue ignorée.
  const tricky = openingLines(meta, withProspect({ company: 'Atelier {{system__time}}', traits: [] })).join(' ');
  assert.ok(!tricky.includes('{{'));
  const long = openingLines(meta, withProspect({ company: 'Société Anonyme des Établissements Martin et Fils Réunis', traits: [] })).join(' ');
  assert.ok(!long.includes('Réunis'));
});

test('tirage : aucun début répété d’un appel au suivant, toute la liste avant de recommencer, un ordre par vendeur', () => {
  for (const entry of CATALOG) {
    const meta = entry.meta as ScenarioMeta;
    const content = entry.content as ScenarioContent;
    const lines = openingLines(meta, content);
    const seed = `vendeur-1:${entry.slug}`;
    const seen = Array.from({ length: lines.length * 2 + 1 }, (_, n) => openingLine(meta, content, seed, n));
    assert.equal(new Set(seen.slice(0, lines.length)).size, lines.length, `${entry.slug} : toutes les phrases avant de recommencer`);
    for (let n = 1; n < seen.length; n++) assert.notEqual(seen[n], seen[n - 1], `${entry.slug} : appels ${n - 1} et ${n}`);
    const moments = Array.from({ length: 6 }, (_, n) => callMoment(meta, content, seed, n));
    assert.equal(new Set(moments).size, 6, `${entry.slug} : six moments différents`);
    for (const m of moments) assert.match(m, /^(Just before this call|Right now), you .+\.$/);
  }
  const driving = CATALOG.find((e) => (e.content.prospect.traits ?? []).includes('bad_line'));
  if (driving) assert.match(callMoment(driving.meta as ScenarioMeta, driving.content as ScenarioContent, 's', 0), /^Right now, you .*hands-free/);
  const entry = CATALOG.find((e) => (e.meta.language as Locale) === 'fr' && e.meta.family === 'cold_call')!;
  const firsts = new Set(Array.from({ length: 12 }, (_, i) => openingLine(entry.meta as ScenarioMeta, entry.content as ScenarioContent, `vendeur-${i}:x`, 0)));
  assert.ok(firsts.size >= 4, `premiers appels de 12 vendeurs : ${firsts.size} phrases différentes`);
  assert.equal(rotate(['a', 'b', 'c'], 's', 3), rotate(['a', 'b', 'c'], 's', 0));
  assert.throws(() => rotate([], 's', 0));
});
