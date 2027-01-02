import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { boundedHistory } from '../src/gateway.mjs';
import { createGateway, validContext } from '../src/server.mjs';
import { validAnswer } from '../src/provider.mjs';

const fixture = {
  version: 1,
  vehicle: { make: 'Fiat', model: 'Argo', year: 2019, engine: '1.0', fuel: 'FLEX' },
  checkedAt: 1000,
  connected: false,
  completeness: 'PARTIAL',
  execution: 'COMPLETED',
  severity: 'UNKNOWN',
  evidence: [
    {
      id: 'sensor:ENGINE_RPM',
      label: 'Rotação',
      status: 'TIMEOUT',
      at: 1000,
      value: null,
      source: 'ECU',
      unit: null,
      kind: null,
    },
  ],
  limitations: ['Dados insuficientes'],
};
const answer = {
  summary: 'Não houve leitura válida da rotação.',
  findings: [],
  evidence: ['sensor:ENGINE_RPM'],
  possibleCauses: [],
  recommendedChecks: [],
  missingData: ['Rotação'],
  limitations: ['Dados insuficientes'],
  followUps: ['Como leio a rotação?'],
};
const tokenHash = (token) => createHash('sha256').update(token).digest('hex');

test('gateway isola veículos, exige consentimento, deduplica e aplica cota', async (t) => {
  let calls = 0;
  const server = createGateway({
    accounts: [
      { id: 'a', tokenHash: tokenHash('alpha') },
      { id: 'b', tokenHash: tokenHash('beta') },
    ],
    config: { monthly: 1 },
    provider: {
      async analyze(request) {
        calls++;
        assert.equal(request.consent, true);
        assert.equal(request.context.vehicle.extra, undefined);
        return { answer, usage: { input: 100, output: 50 } };
      },
    },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, token = 'alpha') =>
    fetch(`${url}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  assert.equal((await post('/v1/vehicles', { localId: 'car-1' }, 'wrong')).status, 401);
  const { id } = await (await post('/v1/vehicles', { localId: 'car-1' })).json();
  const input = {
    vehicleId: id,
    intent: 'question',
    question: 'Por que não leu?',
    context: { ...fixture, vehicle: { ...fixture.vehicle, extra: 'não encaminhar' } },
    consent: true,
  };
  assert.equal((await post('/v1/analyze', input, 'beta')).status, 404);
  assert.equal((await post('/v1/analyze', { ...input, consent: false })).status, 400);
  assert.equal((await post('/v1/analyze', { ...input, question: 'placa ABC1D23' })).status, 400);
  assert.equal(
    (await post('/v1/analyze', { ...input, question: 'token: exemplo-sintetico' })).status,
    400,
  );
  const first = await post('/v1/analyze', input);
  assert.equal(first.status, 200);
  const firstBody = await first.json();
  assert.equal(firstBody.summary, answer.summary);
  assert.equal((await post('/v1/analyze', input)).status, 200);
  const report = { requestId: firstBody.requestId, reason: 'DANGEROUS' };
  assert.equal((await post('/v1/report', { ...report, answer: 'Texto' })).status, 200);
  assert.equal((await post('/v1/report', { ...report, answer: 'Texto' }, 'beta')).status, 404);
  assert.equal((await post('/v1/report', report)).status, 400);
  assert.equal((await post('/v1/report', { ...report, reason: 'X', answer: 'a' })).status, 400);
  assert.equal(calls, 1);
  assert.equal((await post('/v1/analyze', { ...input, question: 'Outra pergunta' })).status, 429);
});

test('validação rejeita valores indisponíveis e referências inventadas', () => {
  assert.equal(validContext(fixture), true);
  assert.equal(
    validContext({ ...fixture, evidence: [{ ...fixture.evidence[0], value: 0 }] }),
    false,
  );
  assert.equal(validAnswer(answer, fixture.evidence), true);
  assert.equal(validAnswer({ ...answer, evidence: ['inventada'] }, fixture.evidence), false);
  assert.equal(validAnswer({ ...answer, summary: 'Carro 100% saudável' }, fixture.evidence), false);
});

test('falhas do provedor e respostas inválidas degradam para indisponível e abrem o circuito', async (t) => {
  let calls = 0;
  const server = createGateway({
    accounts: [{ id: 'a', tokenHash: tokenHash('alpha') }],
    provider: {
      async analyze() {
        if (++calls === 1) throw new Error('offline');
        return {
          answer: { ...answer, evidence: ['inventada'] },
          usage: { input: 100, output: 50 },
        };
      },
    },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const post = (path, body) =>
    fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method: 'POST',
      headers: { Authorization: 'Bearer alpha', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  const { id } = await (await post('/v1/vehicles', { localId: 'car-1' })).json();
  for (let i = 0; i < 4; i++) {
    const response = await post('/v1/analyze', {
      vehicleId: id,
      intent: 'question',
      question: `Consulta ${i}`,
      context: fixture,
      consent: true,
    });
    assert.equal(response.status, 503);
  }
  assert.equal(calls, 3);
});

test('limite do plano da conta, consumo por conta e pergunta sobre uma peça', async (t) => {
  const seen = [];
  const server = createGateway({
    accounts: [
      { id: 'a', tokenHash: tokenHash('alpha'), limits: { monthly: 1 } },
      { id: 'b', tokenHash: tokenHash('beta') },
    ],
    provider: {
      async analyze(request) {
        seen.push(request.intent);
        return { answer, usage: { input: 100, output: 50 } };
      },
    },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const post = (path, body, token = 'alpha') =>
    fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  const { id } = await (await post('/v1/vehicles', { localId: 'car-1' })).json();
  const input = {
    vehicleId: id,
    intent: 'component',
    question: 'O que os dados dizem desta peça?',
    context: fixture,
    consent: true,
  };
  assert.equal((await post('/v1/analyze', input)).status, 200);
  // Repetir a mesma pergunta usa o cache e não gasta a cota.
  assert.equal((await post('/v1/analyze', input)).status, 200);
  assert.deepEqual(seen, ['component']);
  assert.equal((await post('/v1/analyze', { ...input, question: 'Outra' })).status, 429);
  const mine = await (await post('/v1/usage', {})).json();
  assert.equal(mine.count, 1);
  assert.equal(mine.input, 100);
  assert.ok(mine.cost > 0);
  assert.equal(mine.limits.monthly, 1);
  const other = await (await post('/v1/usage', {}, 'beta')).json();
  assert.equal(other.count, 0);
  assert.equal(other.limits.monthly, 100);
});

test('conversa: turnos anteriores chegam limitados, sem dado pessoal, e mudam a resposta em cache', async (t) => {
  const seen = [];
  const server = createGateway({
    accounts: [{ id: 'a', tokenHash: tokenHash('alpha') }],
    provider: {
      async analyze(request) {
        seen.push(request.conversation);
        return { answer, usage: { input: 100, output: 50 } };
      },
    },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  assert.deepEqual(await (await fetch(`${url}/health`)).json(), { ok: true });
  const post = (path, body) =>
    fetch(url + path, {
      method: 'POST',
      headers: { Authorization: 'Bearer alpha', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  const { id } = await (await post('/v1/vehicles', { localId: 'car-1' })).json();
  const input = {
    vehicleId: id,
    intent: 'question',
    question: 'E isso é grave?',
    context: fixture,
    consent: true,
  };
  const turn = { question: 'O que é P0420?', answer: 'É sobre o catalisador.', extra: 'fora' };
  assert.equal((await post('/v1/analyze', { ...input, history: [turn] })).status, 200);
  assert.equal((await post('/v1/analyze', input)).status, 200);
  assert.equal((await post('/v1/analyze', { ...input, history: 'texto' })).status, 400);
  assert.deepEqual(seen, [[{ question: turn.question, answer: turn.answer }], []]);
});

test('histórico da conversa guarda os turnos mais novos que cabem', () => {
  const turn = (n, answer = 'ok') => ({ question: `Pergunta ${n}`, answer });
  assert.deepEqual(
    boundedHistory(Array.from({ length: 9 }, (_, n) => turn(n))).map((item) => item.question),
    ['Pergunta 3', 'Pergunta 4', 'Pergunta 5', 'Pergunta 6', 'Pergunta 7', 'Pergunta 8'],
  );
  assert.deepEqual(boundedHistory([turn(1), { ...turn(2), question: 'minha placa ABC1D23' }]), [
    turn(1),
  ]);
  const long = 'a'.repeat(1700);
  assert.equal(boundedHistory([1, 2, 3, 4, 5].map((n) => turn(n, long))).length, 3);
  assert.equal(boundedHistory([{ question: 1, answer: 'x' }]), null);
  assert.equal(boundedHistory([turn(1, 'a'.repeat(1801))]), null);
});

test('limites por dia valem por aparelho e no total; histórico pago exige conta', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { createHandler } = await import('../src/gateway.mjs');
  let lookups = 0;
  const build = (config) => {
    const handle = createHandler({
      db: new DatabaseSync(':memory:'),
      provider: {
        analyze: async () => ({ answer, usage: { input: 100, output: 50 } }),
      },
      historyProvider: { environment: 'live', lookup: async () => void lookups++ },
      config: { devicesEnabled: true, historyMonthlyLive: 10, ...config },
    });
    const call = (path, body, token) =>
      handle({
        method: 'POST',
        path,
        client: '203.0.113.1',
        authorization: token && `Bearer ${token}`,
        readBody: async () => JSON.stringify(body),
      });
    const device = async () => {
      const { token } = (await call('/v1/devices', {})).data;
      const { id } = (await call('/v1/vehicles', { localId: 'car-1' }, token)).data;
      const ask = (question) =>
        call(
          '/v1/analyze',
          { vehicleId: id, intent: 'question', question, context: fixture, consent: true },
          token,
        );
      return { token, ask };
    };
    return { call, device };
  };

  const perDevice = build({ daily: 1 });
  const first = await perDevice.device();
  const second = await perDevice.device();
  assert.equal((await first.ask('Um?')).status, 200);
  assert.equal((await first.ask('Dois?')).status, 429);
  assert.equal((await second.ask('Um?')).status, 200);

  // Uma pergunta reserva 1.900 e gasta 35: a segunda reserva não cabe mais no dia.
  const total = build({ dailyMicroUsd: 1_920 });
  assert.equal((await (await total.device()).ask('Um?')).status, 200);
  assert.equal((await (await total.device()).ask('Um?')).status, 429);

  const paid = await perDevice.call(
    '/v1/vehicle-history/lookup',
    { plate: 'TST0001', consent: true },
    first.token,
  );
  assert.equal(paid.status, 503);
  assert.equal(lookups, 0);
});
