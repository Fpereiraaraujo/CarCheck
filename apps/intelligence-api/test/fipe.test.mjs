import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createFipeProvider, brlMinor, requestMarketPrice } from '../src/fipe.mjs';
import { createGateway } from '../src/server.mjs';
import { normalizeHistoryCategories } from '../src/vehicleHistory.mjs';

const payload = {
  vehicleType: 1,
  price: 'R$ 40.500,00',
  brand: 'Marca de teste',
  model: 'Versão sintética',
  modelYear: 2019,
  fuel: 'Gasolina',
  codeFipe: '001234-5',
  referenceMonth: 'dezembro de 2026',
};

test('FIPE usa caminhos fechados, centavos, competência, cache e deduplicação autorizada', async () => {
  const urls = [];
  let clock = 1000;
  const provider = createFipeProvider({
    token: 'fixture',
    cacheEnabled: true,
    now: () => clock,
    fetchImpl: async (url, options) => {
      urls.push(url);
      assert.equal(options.method, 'GET');
      assert.equal(options.headers['X-Subscription-Token'], 'fixture');
      return new Response(JSON.stringify(payload));
    },
  });
  const request = {
    action: 'selection',
    brandId: '01',
    modelId: '02',
    yearId: '2019-1',
    reference: '300',
  };
  const results = await Promise.all([
    requestMarketPrice(provider, request),
    requestMarketPrice(provider, request),
  ]);
  assert.equal(urls.length, 1);
  assert.equal(
    urls[0],
    'https://fipe.parallelum.com.br/api/v2/cars/brands/01/models/02/years/2019-1?reference=300',
  );
  assert.equal(results[0].valueMinor, 4050000);
  assert.equal(results[0].fipeCode, '001234-5');
  assert.equal(results[0].referenceMonth, 'dezembro de 2026');
  assert.equal(results[0].retrievedAt, 1000);
  assert.equal(results[0].token, undefined);
  await assert.rejects(
    async () => requestMarketPrice(provider, { ...request, brandId: '../../outro' }),
    /INVALID/,
  );
  clock += 86400001;
  await requestMarketPrice(provider, request);
  assert.equal(urls.length, 2);
  assert.throws(() => brlMinor('sem valor'));
});

test('FIPE não converte falha em cotação, respeita 429 e orçamento', async () => {
  let calls = 0;
  const provider = createFipeProvider({
    maxDaily: 1,
    fetchImpl: async () => {
      calls++;
      return new Response('limite', { status: 429, headers: { 'Retry-After': '60' } });
    },
  });
  await assert.rejects(provider.listReferences(), /LIMIT/);
  await assert.rejects(provider.listReferences(), /LIMIT/);
  assert.equal(calls, 1);
});

test('histórico mantém categoria não consultada e exige proveniência de achado real', () => {
  const history = normalizeHistoryCategories([
    { category: 'AUCTION', status: 'FOUND', source: 'fixture', queriedAt: 123 },
  ]);
  assert.equal(history.find((item) => item.category === 'AUCTION').status, 'FOUND');
  assert.equal(history.find((item) => item.category === 'THEFT').status, 'NOT_REQUESTED');
  assert.throws(() =>
    normalizeHistoryCategories([{ category: 'THEFT', status: 'NO_RECORD_IN_SOURCE' }]),
  );
});

test('gateway mantém FIPE e histórico desabilitados sem autorização de operação', async (t) => {
  const tokenHash = createHash('sha256').update('test').digest('hex');
  const gateway = createGateway({ accounts: [{ id: 'a', tokenHash }], provider: {} });
  await new Promise((resolve) => gateway.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => gateway.close(resolve)));
  const base = `http://127.0.0.1:${gateway.address().port}`;
  const call = (path, body) =>
    fetch(base + path, {
      method: 'POST',
      headers: { Authorization: 'Bearer test', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  assert.equal((await call('/v1/market-prices', { action: 'references' })).status, 503);
  assert.equal((await call('/v1/vehicle-history/quotes', {})).status, 503);
  const result = await (await call('/v1/vehicle-history/capabilities', {})).json();
  assert.equal(result.available, false);
  assert(result.categories.every((item) => item.status === 'NOT_REQUESTED'));
});
