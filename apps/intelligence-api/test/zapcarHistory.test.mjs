import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import { createZapcarHistoryProvider, HistoryError } from '../src/zapcarHistory.mjs';
import { createGateway } from '../src/server.mjs';

const KEY = 'zc_test_fixture1234';

/**
 * Imita o sandbox com os formatos conferidos em 21/12/2026: só `consulta` traz `veiculo`;
 * roubo/furto, leilão e km vêm em `dados`. Valores sintéticos.
 */
function sandbox({
  scenario = 'LIMPO',
  pendingPolls = 0,
  ambiente = 'test',
  theft,
  auctions = 0,
  kmDrop = false,
} = {}) {
  const calls = [];
  const polls = new Map();
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    assert.equal(init.headers.Authorization, `Bearer ${KEY}`);
    if (init.method === 'POST') {
      const body = JSON.parse(init.body);
      assert.match(init.headers['Idempotency-Key'], /^carcheck-[0-9a-f]{40}$/);
      return new Response(
        JSON.stringify({ id: `q-${body.servico}`, status: 'processando', ambiente }),
        { status: 201 },
      );
    }
    const service = url.split('/q-')[1];
    const seen = (polls.get(service) ?? 0) + 1;
    polls.set(service, seen);
    if (seen <= pendingPolls || scenario === 'NUNCA_CONCLUI')
      return new Response(JSON.stringify({ id: `q-${service}`, status: 'processando' }));
    if (scenario === 'NAO_ENCONTRADO')
      return new Response(
        JSON.stringify({ status: 'erro', erro_codigo: 'QUERY_NOT_FOUND', retryable: false }),
      );
    const done = { status: 'concluido', ambiente, valor_cobrado: 0 };
    if (service === 'consulta')
      return new Response(
        JSON.stringify({
          ...done,
          dados: { proprietario_s_: { proprietario_atual: 'Fulano' } },
          proprietario: { nome: 'Fulano', documento: '000' },
          veiculo: {
            placa: 'TST0001',
            restricoes: [
              { tipo: 'FINANCEIRA', ativa: scenario === 'GRAVAME', descricao: 'Banco X' },
              { tipo: 'RENAJUD', ativa: scenario === 'RENAJUD', descricao: null },
            ],
            debitos:
              scenario === 'DEBITOS'
                ? [{ tipo: 'IPVA', valor_centavos: 0, valor_informado: false }]
                : [],
            debitos_total_centavos: 0,
            baixado: false,
            // O sandbox preenche sinistro/leilão aqui mesmo na consulta simples: não vale.
            sinistro: false,
            leilao: { consta: false, ocorrencias: 0 },
            proprietario: { nome: 'Fulano', documento: '000' },
          },
        }),
      );
    if (service === 'roubo-furto')
      return new Response(
        JSON.stringify({
          ...done,
          dados: {
            veiculo: null,
            rouboFurto: theft ?? {
              constaOcorrencia: false,
              ocorrenciaAtiva: false,
              ocorrencias: [],
            },
          },
        }),
      );
    if (service === 'leilao')
      return new Response(
        JSON.stringify({
          ...done,
          dados: {
            leilao: {
              baseDisponivel: true,
              ocorrencias: Array.from({ length: auctions }, () => ({ lote: '1', patio: 'P' })),
            },
          },
        }),
      );
    return new Response(
      JSON.stringify({
        ...done,
        dados: {
          historicoKm: {
            registros: [{ km: 10 }, { km: kmDrop ? 5 : 20 }],
            inconsistente: kmDrop,
          },
        },
      }),
    );
  };
  return { calls, fetchImpl };
}

const provider = (fake, extra = {}) =>
  createZapcarHistoryProvider({
    apiKey: KEY,
    fetchImpl: fake.fetchImpl,
    sleep: async () => {},
    ...extra,
  });
const status = (result, category) => result.categories.find((item) => item.category === category);

test('chave real exige autorização explícita e chave inválida é recusada', () => {
  assert.throws(() => createZapcarHistoryProvider({ apiKey: 'zc_live_fixture1234' }), {
    code: 'LIVE_NOT_AUTHORIZED',
  });
  assert.equal(
    createZapcarHistoryProvider({ apiKey: 'zc_live_fixture1234', allowLive: true }).environment,
    'live',
  );
  assert.throws(() => createZapcarHistoryProvider({ apiKey: 'sk-abc' }), { code: 'CONFIG' });
  assert.throws(
    () => createZapcarHistoryProvider({ apiKey: KEY, services: ['historico-proprietarios'] }),
    { code: 'CONFIG' },
  );
});

test('placa limpa vira "nada consta" só nas categorias consultadas, sem dados pessoais', async () => {
  const fake = sandbox({ pendingPolls: 1 });
  const result = await provider(fake).lookup('owner', 'tst-0001');
  assert.equal(result.environment, 'test');
  assert.equal(result.complete, true);
  assert.equal(status(result, 'THEFT').status, 'NO_RECORD_IN_SOURCE');
  assert.equal(status(result, 'RESTRICTIONS').status, 'NO_RECORD_IN_SOURCE');
  assert.equal(status(result, 'AUCTION').status, 'NO_RECORD_IN_SOURCE');
  assert.equal(status(result, 'MILEAGE').status, 'NO_RECORD_IN_SOURCE');
  assert.equal(status(result, 'MILEAGE').count, 2);
  // Sinistro e leilão do bloco `veiculo` da consulta simples não são aceitos como "nada consta".
  assert.equal(status(result, 'ACCIDENT').status, 'NOT_INCLUDED');
  assert.equal(status(result, 'DEBTS').status, 'NOT_INCLUDED');
  assert.equal(status(result, 'RECALL').status, 'NOT_REQUESTED');
  assert.doesNotMatch(JSON.stringify(result), /Fulano|TST0001|Banco/);
  const posts = fake.calls.filter((c) => c.init.method === 'POST');
  assert.deepEqual(posts.map((c) => JSON.parse(c.init.body).servico).sort(), [
    'consulta',
    'historico-km',
    'leilao',
    'roubo-furto',
  ]);
  assert(posts.every((c) => c.url === 'https://api.zapcarconsulta.com.br/v1/consultas'));
});

test('roubo encerrado, gravame, Renajud, débitos, leilão e queda de km viram apontamentos', async () => {
  const closed = await provider(
    sandbox({ theft: { constaOcorrencia: true, ocorrenciaAtiva: false, ocorrencias: [{}] } }),
  ).lookup('o', 'TST0001');
  assert.deepEqual(status(closed, 'THEFT').codes, ['ROUBO_FURTO_ENCERRADO']);
  const active = await provider(
    sandbox({ theft: { constaOcorrencia: true, ocorrenciaAtiva: true, ocorrencias: [{}] } }),
  ).lookup('o', 'TST0001');
  assert.deepEqual(status(active, 'THEFT').codes, ['ROUBO_FURTO']);
  const renajud = await provider(sandbox({ scenario: 'RENAJUD' })).lookup('o', 'TST0003');
  assert.deepEqual(status(renajud, 'RESTRICTIONS').codes, ['RENAJUD']);
  const debts = await provider(sandbox({ scenario: 'DEBITOS' })).lookup('o', 'TST0004');
  assert.deepEqual(status(debts, 'DEBTS').codes, ['IPVA']);
  const risk = await provider(sandbox({ auctions: 2, kmDrop: true })).lookup('o', 'TST0005');
  assert.equal(status(risk, 'AUCTION').count, 2);
  assert.deepEqual(status(risk, 'MILEAGE').codes, ['KM_QUEDA']);
});

test('gravame ativo aparece como financiamento', async () => {
  const gravame = await provider(sandbox({ scenario: 'GRAVAME' })).lookup('o', 'TST0002');
  assert.equal(status(gravame, 'RESTRICTIONS').status, 'FOUND');
  assert.deepEqual(status(gravame, 'RESTRICTIONS').codes, ['FINANCEIRA']);
});

test('placa não encontrada, demora e ambiente trocado não viram "nada consta"', async () => {
  await assert.rejects(provider(sandbox({ scenario: 'NAO_ENCONTRADO' })).lookup('o', 'TST0404'), {
    code: 'NOT_FOUND',
  });
  let clock = 0;
  await assert.rejects(
    provider(sandbox({ scenario: 'NUNCA_CONCLUI' }), {
      now: () => (clock += 5000),
      maxWaitMs: 20000,
    }).lookup('o', 'TST9999'),
    { code: 'UNAVAILABLE' },
  );
  await assert.rejects(provider(sandbox({ ambiente: 'live' })).lookup('o', 'TST0001'), {
    code: 'UNAVAILABLE',
  });
  await assert.rejects(provider(sandbox()).lookup('o', '12345'), { code: 'INVALID' });
});

test('mesma placa no mesmo dia repete a chave de idempotência (sem cobrar de novo)', async () => {
  const fake = sandbox();
  const p = provider(fake, { now: () => Date.UTC(2026, 11, 21, 12) });
  await p.lookup('o', 'TST0001');
  await p.lookup('o', 'TST0001');
  const keys = fake.calls
    .filter((c) => c.init.method === 'POST' && JSON.parse(c.init.body).servico === 'consulta')
    .map((c) => c.init.headers['Idempotency-Key']);
  assert.equal(keys.length, 2);
  assert.equal(keys[0], keys[1]);
});

test('gateway expõe a consulta com consentimento, limite diário e erros normalizados', async (t) => {
  const tokenHash = createHash('sha256').update('test').digest('hex');
  let lookups = 0;
  const gateway = createGateway({
    accounts: [{ id: 'a', tokenHash }],
    provider: {},
    historyProvider: {
      environment: 'test',
      capabilities: () => ({ available: true, environment: 'test', categories: [] }),
      lookup: async (_owner, plate) => {
        lookups += 1;
        if (plate === 'TST0404') throw new HistoryError('NOT_FOUND');
        return { environment: 'test', categories: [] };
      },
    },
    config: { historyDaily: 3 },
  });
  await new Promise((resolve) => gateway.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => gateway.close(resolve)));
  const base = `http://127.0.0.1:${gateway.address().port}`;
  const call = (body) =>
    fetch(base + '/v1/vehicle-history/lookup', {
      method: 'POST',
      headers: { Authorization: 'Bearer test', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  assert.equal((await call({ plate: 'TST0001' })).status, 400);
  assert.equal((await call({ plate: 'TST0001', consent: true })).status, 200);
  assert.equal((await call({ plate: 'TST0404', consent: true })).status, 404);
  assert.equal((await call({ plate: 'TST0001', consent: true })).status, 200);
  assert.equal((await call({ plate: 'TST0001', consent: true })).status, 429);
  assert.equal(lookups, 3);
  const caps = await (
    await fetch(base + '/v1/vehicle-history/capabilities', {
      method: 'POST',
      headers: { Authorization: 'Bearer test' },
      body: '{}',
    })
  ).json();
  assert.equal(caps.available, true);
});
