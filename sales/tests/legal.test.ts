import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COMPANY, FIELD_LABELS } from '../lib/legal/company.ts';
import { LEGAL_DOCUMENTS, LEGAL_SLUGS, isLegalSlug, isParagraphShown, tokenize, type LegalBlock } from '../lib/legal/documents.ts';

// Tous les textes d'un document, listes et tableaux compris.
function texts(block: LegalBlock): string[] {
  if (typeof block === 'string') return [block];
  if ('ul' in block) return block.ul;
  if ('control' in block) return [];
  return [...block.table.head, ...block.table.rows.flat()];
}

test('pages légales : chaque jeton renvoie à un champ de la société ou à un document existant', () => {
  for (const slug of LEGAL_SLUGS) {
    const doc = LEGAL_DOCUMENTS[slug];
    assert.equal(doc.slug, slug);
    for (const section of doc.sections) {
      for (const text of section.blocks.flatMap(texts)) {
        assert.doesNotMatch(text.replace(/\{\{(doc:)?[a-zA-Z]+\}\}/g, ''), /\{\{|\}\}/, `jeton mal formé dans ${slug}#${section.id}`);
        for (const token of tokenize(text)) {
          if (token.kind === 'field') assert.ok(token.name in COMPANY && token.name in FIELD_LABELS, `champ inconnu ${token.name} dans ${slug}`);
          if (token.kind === 'doc') assert.ok(isLegalSlug(token.slug), `document inconnu ${token.slug} dans ${slug}`);
        }
      }
    }
  }
});

test('pages légales : ancres de section uniques dans chaque document', () => {
  for (const slug of LEGAL_SLUGS) {
    const ids = LEGAL_DOCUMENTS[slug].sections.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length, slug);
  }
});

test('pages légales : le découpage garde le texte autour des jetons', () => {
  assert.deepEqual(tokenize('Write to {{email}}, see {{doc:privacy}}.'), [
    { kind: 'text', value: 'Write to ' },
    { kind: 'field', name: 'email' },
    { kind: 'text', value: ', see ' },
    { kind: 'doc', slug: 'privacy' },
    { kind: 'text', value: '.' },
  ]);
});

test('pages légales : le représentant UE absent masque son paragraphe, un autre champ vide reste signalé', () => {
  const text = LEGAL_DOCUMENTS.privacy.sections.flatMap((s) => s.blocks).find((b) => typeof b === 'string' && b.includes('{{euRepresentative}}')) as string;
  assert.equal(isParagraphShown(text, { ...COMPANY, euRepresentative: null }), false);
  assert.equal(isParagraphShown(text, { ...COMPANY, euRepresentative: 'Example SAS, Paris, France' }), true);
  assert.equal(isParagraphShown('For any question, write to {{email}}.', { ...COMPANY, email: null }), true);
});

test('pages légales : les cookies listés correspondent à ceux posés par le code', async () => {
  const { LOCALE_COOKIE } = await import('../lib/i18n/index.ts');
  const cookieRows = LEGAL_DOCUMENTS.cookies.sections.flatMap((s) => s.blocks).flatMap((b) => (typeof b === 'object' && 'table' in b ? b.table.rows.map((r) => r[0]) : []));
  const { VISITOR_KEY, SESSION_KEY, OFF_KEY } = await import('../lib/analytics/measurement.ts');
  for (const name of ['bs_session', LOCALE_COOKIE, 'bs_demo', VISITOR_KEY, SESSION_KEY, OFF_KEY]) assert.ok(cookieRows.includes(name), name);
  // Les deux interrupteurs sont dans la politique de cookies : mesure du navigateur, puis accord du compte connecté.
  const controls = LEGAL_DOCUMENTS.cookies.sections
    .flatMap((s) => s.blocks)
    .flatMap((b) => (typeof b === 'object' && 'control' in b ? [b.control] : []));
  assert.deepEqual(controls, ['visit-measurement', 'visit-consent']);
});

test('pages légales : le suivi des visites relié au compte repose sur le consentement', () => {
  const purposes = LEGAL_DOCUMENTS.privacy.sections.find((s) => s.id === 'purposes')!;
  const rows = purposes.blocks.flatMap((b) => (typeof b === 'object' && 'table' in b ? b.table.rows : []));
  const account = rows.filter(([purpose]) => /with your account/.test(purpose));
  assert.equal(account.length, 1);
  assert.match(account[0][1], /consent \(Art\. 6\(1\)\(a\)\)/);
  // Les statistiques anonymes restent exemptées, et rien d'autre ne s'appuie sur l'intérêt légitime pour les visites.
  assert.ok(rows.some(([purpose, basis]) => /anonymous statistics/.test(purpose) && /exempt from consent/.test(basis)));
});
