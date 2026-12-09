import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitTones } from '../lib/voice/emotion.ts';

test('ton du prospect : balises retirées du texte, ponctuation française intacte, tons du plus fort au plus doux', () => {
  assert.deepEqual(splitTones('[sighs] Écoutez… [shouts] NON, je vous ai dit que ça ne m’intéressait pas !'), {
    text: 'Écoutez… NON, je vous ai dit que ça ne m’intéressait pas !',
    tones: ['shouts', 'sighs'],
  });
  assert.deepEqual(splitTones('[low, threatening] Ah oui ? [mad]'), { text: 'Ah oui ?', tones: ['angry'] });
  // Des crochets ordinaires ne sont pas des balises.
  assert.deepEqual(splitTones('Voir la clause [3] du contrat [Société X].'), { text: 'Voir la clause [3] du contrat [Société X].', tones: [] });
  // Une balise inconnue sort du texte sans donner de ton.
  assert.deepEqual(splitTones('[gulp] Bon.'), { text: 'Bon.', tones: [] });
  assert.deepEqual(splitTones('[sighs]'), { text: '', tones: ['sighs'] });
  // Le prospect qui hésite ou réfléchit avant de répondre.
  assert.deepEqual(splitTones('[hesitant] Euh… [thoughtful] je dirais trois ans.'), { text: 'Euh… je dirais trois ans.', tones: ['doubt', 'calm'] });
});

test('bruits humains : rires, souffles, voix basse retirés du texte, avec le bon ton', () => {
  assert.deepEqual(splitTones('[laughs] Ah non mais là vous me tuez… [clears throat] Sérieusement ?'), {
    text: 'Ah non mais là vous me tuez… Sérieusement ?',
    tones: ['laughs'],
  });
  assert.deepEqual(splitTones('[starts laughing] Ah ouais ? [snorts]'), { text: 'Ah ouais ?', tones: ['laughs'] });
  assert.deepEqual(splitTones('[gasps] Combien ? [exhales] Ouh là…'), { text: 'Combien ? Ouh là…', tones: ['sighs'] });
  assert.deepEqual(splitTones('[inhales deeply] Bon. [nervous] Euh…'), { text: 'Bon. Euh…', tones: ['sighs', 'doubt'] });
  assert.deepEqual(splitTones('[whispers] Entre nous…'), { text: 'Entre nous…', tones: ['calm'] });
});
