import assert from 'node:assert/strict';
import { test } from 'node:test';
// Les voix de la démo rangent leurs propres refus sur globalThis : chargées en premier, elles ne doivent pas casser
// le registre du prospect vocal (vu en CI le 7 décembre 2026 : « e.get is not a function » sur la page d'appel).
import '../lib/demo/voices.ts';
import { VoiceProviderError } from '../lib/voice/provider.ts';
import { isRefusedVoice, refuseVoice, voiceRejected } from '../lib/voice/refused.ts';

test('voix refusées : registre à part de celui de la démo', () => {
  assert.equal(isRefusedVoice('voixRegistre01'), false);
  refuseVoice('voixRegistre01');
  assert.equal(isRefusedVoice('voixRegistre01'), true);
  assert.equal(isRefusedVoice(undefined), false);
});

test('voix refusées : seules les erreurs qui visent la voix comptent', () => {
  const err = (status: number, body: string) => new VoiceProviderError(`ElevenLabs POST /v1/convai/agents/create → ${status} ${body}`, status);
  // Réponses vues en production : voix absente du compte, voix à modération en direct (message tronqué à 300 signes).
  assert.equal(voiceRejected(err(400, '{"detail":{"type":"not_found","code":"voice_not_found","message":"A voice for the voice_id Om0Rk6FnvoV02akbMPq4 was not found.","status":"voice_not_found"}}')), true);
  assert.equal(
    voiceRejected(err(400, `{"detail":{"type":"invalid_request","code":"bad_request","message":"Voice 'nIrAvmS0cICU7mF3itpD' has live moderation enabled and cannot be used for agents. Please choose a voice without live moderation.","status":"voice_live_moderated_not_allowed","request_id":"1d79124ae48b7426160d6e56781c347d","par`)),
    true,
  );
  // Configuration refusée, clé refusée, panne : pas un refus de voix.
  assert.equal(voiceRejected(err(422, '{"detail":"extra fields not permitted"}')), false);
  assert.equal(voiceRejected(err(400, '{"detail":{"type":"authentication_error","code":"invalid_api_key","status":"voice_not_found"}}')), false);
  assert.equal(voiceRejected(err(503, 'Service Unavailable')), false);
  assert.equal(voiceRejected(new Error('voice_not_found')), false);
});
