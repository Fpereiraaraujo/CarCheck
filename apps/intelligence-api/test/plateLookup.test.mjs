import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

import { createHandler } from '../src/gateway.mjs';
import { createPlateProvider, readPlate } from '../src/plateLookup.mjs';

/** Formato documentado em consultadeplaca.net/desenvolvedores (25/12/2026). Valores sintéticos. */
const found = {
  object: 'lookup',
  status: 'completed',
  plate: 'TST0001',
  result: 'found',
  vehicle: {
    plate: 'TST0001',
    brand: 'FIAT',
    model: 'UNO',
    version: 'Uno Mille Economy 1.0 Flex 4p',
    manufacture_year: 2012,
    model_year: 2013,
    color: 'PRATA',
    fuel: 'ALCOOL/GASOLINA',
    city: 'FORTALEZA',
    state: 'CE',
    theft: false,
    restrictions: { lien: true },
    fipe: {
      code: '001177-0',
      amount: '18000.00',
      versions: [
        { code: '001177-0', version: 'Uno Mille Economy 1.0 Flex 4p', amount: '18000.00' },
        { code: '001235-1', version: 'Uno Mille Way Economy 1.0 Flex 4p', amount: '19500.00' },
      ],
    },
  },
};
const reply = (status, body) => async () => new Response(JSON.stringify(body), { status });

test('fica só com o que a FIPE precisa: nada de cidade, cor, roubo ou restrição', () => {
  assert.deepEqual(readPlate(found), {
    description: 'FIAT Uno Mille Economy 1.0 Flex 4p',
    modelYear: 2013,
    fuel: 'ALCOOL/GASOLINA',
    versions: [
      { fipeCode: '001177-0', name: 'Uno Mille Economy 1.0 Flex 4p' },
      { fipeCode: '001235-1', name: 'Uno Mille Way Economy 1.0 Flex 4p' },
    ],
  });
});

test('carro sem FIPE devolve lista vazia; resposta estranha é recusada', () => {
  const none = structuredClone(found);
  none.vehicle.fipe = { code: null, amount: null, versions: [] };
  assert.deepEqual(readPlate(none).versions, []);
  assert.throws(() => readPlate({ status: 'completed', result: 'not_found', vehicle: null }), { code: 'NOT_FOUND' }); // prettier-ignore
  for (const bad of [null, {}, { ...found, vehicle: { brand: 'FIAT' } }])
    assert.throws(() => readPlate(bad), { code: 'INVALID_RESPONSE' });
});

test('a chave vai no cabeçalho, a placa só no corpo, e placa inválida nem sai', async () => {
  const calls = [];
  const provider = createPlateProvider({
    apiKey: 'fixture',
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(found), { status: 201 });
    },
  });
  await provider.lookup('tst-0001');
  assert.equal(calls[0].url, 'https://consultadeplaca.net/api/v1/lookups');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer fixture');
  assert.equal(calls[0].init.body, '{"plate":"TST0001"}');
  await assert.rejects(provider.lookup('123'), { code: 'INVALID' });
  assert.equal(calls.length, 1);
  for (const [status, code] of [
    [402, 'NO_BALANCE'],
    [429, 'LIMIT'],
    [401, 'UNAVAILABLE'],
    [503, 'UNAVAILABLE'],
  ])
    // prettier-ignore
    await assert.rejects(
      createPlateProvider({ apiKey: 'x', fetchImpl: reply(status, {}) }).lookup('TST0001'),
      { code },
    );
});

test('servidor: exige consentimento, limita por aparelho e no total, e não grava a placa', async () => {
  const db = new DatabaseSync(':memory:');
  let calls = 0;
  const build = (over) => {
    const handle = createHandler({
      db,
      provider: {},
      config: { devicesEnabled: true, plateDaily: 2, plateMonthly: 3 },
      plateProvider: { lookup: async () => (calls++, readPlate(found)) },
      ...over,
    });
    return (path, body, token) =>
      handle({
        method: 'POST',
        path,
        client: '203.0.113.1',
        authorization: token && `Bearer ${token}`,
        readBody: async () => JSON.stringify(body),
      });
  };
  const call = build();
  const token = async () => (await call('/v1/devices', {})).data.token;
  const [a, b] = [await token(), await token()];
  const ask = (t, over) => call('/v1/plate-fipe', { plate: 'TST0001', consent: true, ...over }, t);
  assert.equal((await ask(undefined)).status, 401);
  assert.equal((await ask(a, { consent: false })).status, 400);
  assert.deepEqual([(await ask(a)).status, (await ask(a)).status, (await ask(a)).status], [200, 200, 429]); // prettier-ignore
  // O terceiro fecha o teto de todos.
  assert.deepEqual([(await ask(b)).status, (await ask(b)).status], [200, 429]);
  assert.equal(calls, 3);
  const columns = db.prepare('SELECT * FROM plate_lookups').get();
  assert.deepEqual(Object.keys(columns).sort(), ['at', 'owner']);

  const off = build({ plateProvider: undefined });
  assert.equal((await off('/v1/plate-fipe', { plate: 'TST0001', consent: true }, a)).status, 503);
});
