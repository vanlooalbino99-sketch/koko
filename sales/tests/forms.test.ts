import assert from 'node:assert/strict';
import { test } from 'node:test';
import { requestHosts, safeNext, sameOrigin, sameOriginPath } from '../lib/forms.ts';

test('retour après un formulaire : chemin interne seulement', () => {
  assert.equal(safeNext('/dashboard?period=30'), '/dashboard?period=30');
  assert.equal(safeNext('//autre-site.com'), null);
  assert.equal(safeNext('https://autre-site.com'), null);
});

const SITE = 'blackstart-sales.onrender.com';

test('hôtes de la requête : celui du proxy (premier de la liste) puis celui de la connexion', () => {
  assert.deepEqual(requestHosts(new Headers({ 'x-forwarded-host': `${SITE}, interne`, host: '10.0.0.5:10000' })), [SITE, '10.0.0.5:10000']);
  assert.deepEqual(requestHosts(new Headers({ host: SITE })), [SITE]);
});

test('changement de langue : retour sur la page d’origine du même site', () => {
  const hosts = ['10.0.0.5:10000', SITE];
  assert.equal(sameOriginPath(`https://${SITE}/dashboard?period=30`, hosts), '/dashboard?period=30');
  // Une requête inhabituelle ne fait pas perdre la page : on garde le chemin.
  assert.equal(sameOriginPath(`https://${SITE}/scenarios?q=caf%C3%A9`, hosts), '/scenarios');
  assert.equal(sameOriginPath('https://autre-site.com/dashboard', hosts), null);
  assert.equal(sameOriginPath(null, hosts), null);
  assert.equal(sameOriginPath('pas une adresse', hosts), null);
});

test('changement de langue : formulaire envoyé depuis un autre site refusé', () => {
  const hosts = [SITE];
  assert.equal(sameOrigin(`https://${SITE}`, hosts), true);
  assert.equal(sameOrigin(null, hosts), true);
  assert.equal(sameOrigin('https://autre-site.com', hosts), false);
  assert.equal(sameOrigin('n’importe quoi', hosts), false);
});
