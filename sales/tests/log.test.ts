import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatLog, redact } from '../lib/log.ts';

test('journal structuré : une ligne JSON, erreur résumée, secrets masqués', () => {
  const line = formatLog('error', 'request_failed', { path: '/api/x', skip: undefined, error: new Error('clé sk_abcdefghijkl refusée') }, new Date('2026-11-30T00:00:00Z'));
  const entry = JSON.parse(line);
  assert.equal(entry.time, '2026-11-30T00:00:00.000Z');
  assert.equal(entry.level, 'error');
  assert.equal(entry.event, 'request_failed');
  assert.equal(entry.path, '/api/x');
  assert.ok(!('skip' in entry));
  assert.equal(entry.error.message, 'clé [masqué] refusée');
  assert.equal(redact('postgres://u:p@h:5432/db et sk-ant-api03-xyz123456'), '[masqué] et [masqué]');
});
