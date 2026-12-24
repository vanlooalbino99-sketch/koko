// Devises : taux du jour (/api/devises/taux) et liens de paiement dans la devise et la langue de la facture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testApp } from './helpers.js';

const JSONH = { 'Content-Type': 'application/json', 'X-Requested-With': 'blackstart' };
const CLE = 'sk_test_' + 'a'.repeat(30);
const BCE = "<Cube time='2026-12-23'><Cube currency='USD' rate='1.0700'/><Cube currency='GBP' rate='0.8400'/></Cube>";
const json = (b, status = 200) => new Response(JSON.stringify(b), { status });

async function ouvrir(options, corps) {
  const made = await testApp(options);
  let server; await new Promise((res) => { server = made.app.listen(0, res); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const r = await fetch(base + '/api/auth/setup', { method: 'POST', headers: JSONH, body: JSON.stringify({ name: 'Albino', email: 'albino@exemple.fr', password: 'motdepasse-solide-1' }) });
  const Cookie = r.headers.get('set-cookie').split(';')[0];
  const appel = (methode, chemin, b, connecte = true) => fetch(base + chemin, { method: methode, headers: { ...JSONH, ...(connecte ? { Cookie } : {}) }, body: b ? JSON.stringify(b) : undefined });
  try { await corps(appel); } finally { server.close(); await made.cleanup(); }
}

test('taux du jour : une seule lecture par jour, les derniers taux connus restent si la source tombe', async () => {
  let lectures = 0, panne = false, heure = Date.parse('2026-12-24T08:00:00Z');
  const faux = async (url) => {
    if (panne) return new Response('', { status: 503 });
    if (/ecb\.europa\.eu/.test(url)) { lectures++; return new Response(BCE); }
    return json({ eur: { mad: 11.02, kes: 139.2 } });
  };
  await ouvrir({ devises: { fetch: faux, maintenant: () => heure } }, async (appel) => {
    assert.equal((await appel('GET', '/api/devises/taux', null, false)).status, 401);
    const [a, b] = await Promise.all([appel('GET', '/api/devises/taux'), appel('GET', '/api/devises/taux')]);
    const taux = await a.json();
    assert.equal(taux.date, '2026-12-23');
    assert.deepEqual([taux.valeurs.USD, taux.valeurs.GBP, taux.valeurs.MAD, taux.valeurs.XOF], [1.07, 0.84, 11.02, 655.957]);
    assert.deepEqual(await b.json(), taux);
    assert.equal(lectures, 1);
    panne = true; heure += 25 * 3600 * 1000;
    assert.deepEqual(await (await appel('GET', '/api/devises/taux')).json(), taux);
  });
});

test('Stripe : prix dans la devise de la facture, texte dans sa langue, un lien par devise', async () => {
  const appels = []; let n = 0;
  const faux = async (url, o = {}) => {
    const u = new URL(url), corps = o.body ? Object.fromEntries(new URLSearchParams(String(o.body))) : {};
    appels.push({ chemin: u.pathname, corps });
    if (u.pathname === '/v1/account') return json({ id: 'acct_1', settings: { dashboard: { display_name: 'Blackstart AI' } } });
    if (u.pathname === '/v1/prices') return json({ id: 'price_' + ++n });
    if (u.pathname === '/v1/payment_links') return json({ id: 'plink_' + n, url: 'https://buy.stripe.com/test_' + n });
    if (u.pathname === '/v1/checkout/sessions') return json({ data: [{ payment_status: 'paid', amount_total: 150000, created: 1760918400 }] });
    return json({ id: u.pathname.split('/').pop(), active: false });
  };
  const prix = () => appels.filter((x) => x.chemin === '/v1/prices').at(-1).corps;
  await ouvrir({ paiements: { fetch: faux } }, async (appel) => {
    assert.equal((await appel('PUT', '/api/paiements/stripe', { cle: CLE })).status, 200);
    const lien = async (b) => (await appel('POST', '/api/paiements/stripe/lien', { factureId: 'f1', numero: 'INV-2026-001', client: 'Acme', montant: 202000, ...b })).json();
    const dollars = await lien({ devise: 'USD', langue: 'en' });
    assert.equal(dollars.devise, 'USD');
    assert.deepEqual([prix().currency, prix().unit_amount, prix()['product_data[name]']], ['usd', '202000', 'Invoice INV-2026-001 · Acme']);
    assert.match(appels.filter((x) => x.chemin === '/v1/payment_links').at(-1).corps['after_completion[hosted_confirmation][custom_message]'], /^Thank you! Your payment for invoice INV-2026-001/);
    assert.equal((await lien({ devise: 'USD', langue: 'en' })).url, dollars.url, 'même montant, même devise : même lien');
    const euros = await lien({});
    assert.notEqual(euros.url, dollars.url, 'même nombre dans une autre devise : nouveau lien');
    assert.deepEqual([euros.devise, prix().currency, prix()['product_data[name]']], ['EUR', 'eur', 'Facture INV-2026-001 · Acme']);
    // Le franc CFA n'a pas de centimes : 150 000 F partent comme 150 000, et reviennent dans l'unité du CRM.
    await lien({ devise: 'XOF', montant: 15000000 });
    assert.deepEqual([prix().currency, prix().unit_amount], ['xof', '150000']);
    const releve = (await (await appel('GET', '/api/paiements/stripe/liens?verifier=1')).json()).liens.f1;
    assert.deepEqual([releve.payee, releve.montantPaye], [true, 15000000]);
  });
});
