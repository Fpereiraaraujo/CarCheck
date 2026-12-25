import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import worker, { Gateway } from '../src/worker.mjs';

/** SqlStorage do Durable Object imitado com node:sqlite. */
function fakeStorage() {
  const db = new DatabaseSync(':memory:');
  return {
    sql: {
      exec(query, ...values) {
        if (!values.length && !/^\s*(SELECT|INSERT|DELETE|UPDATE)/i.test(query)) {
          db.exec(query);
          return { toArray: () => [] };
        }
        const rows = db.prepare(query).all(...values);
        return { toArray: () => rows };
      },
    },
  };
}

function environment(over = {}) {
  const env = {
    CARCHECK_AI_ACCOUNTS: JSON.stringify([
      { id: 'a', tokenHash: createHash('sha256').update('codigo').digest('hex') },
    ]),
    ...over,
  };
  let object;
  let wakes = 0;
  env.GATEWAY = {
    idFromName: (name) => name,
    get: () => ({
      fetch: (request) => {
        wakes++;
        object ??= new Gateway({ storage: fakeStorage() }, env);
        return object.fetch(request);
      },
    }),
  };
  return { env, wakes: () => wakes };
}

const post = (path, body, code = 'codigo') =>
  new Request(`https://servidor.example${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${code}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

test('worker responde saúde e barra quem não tem código sem acordar o objeto', async () => {
  const { env, wakes } = environment();
  assert.deepEqual(
    await (await worker.fetch(new Request('https://servidor.example/health'), env)).json(),
    { ok: true },
  );
  assert.equal((await worker.fetch(new Request('https://servidor.example/'), env)).status, 404);
  assert.equal((await worker.fetch(post('/v1/usage', {}, 'errado'), env)).status, 401);
  assert.equal(wakes(), 0);
});

test('worker guarda veículo e consumo no SQLite do objeto', async () => {
  const { env } = environment();
  const first = await (await worker.fetch(post('/v1/vehicles', { localId: 'car-1' }), env)).json();
  const again = await (await worker.fetch(post('/v1/vehicles', { localId: 'car-1' }), env)).json();
  assert.equal(first.id, again.id);
  const usage = await (await worker.fetch(post('/v1/usage', {}), env)).json();
  assert.equal(usage.count, 0);
  assert.equal((await worker.fetch(post('/v1/usage', 'x'.repeat(33000)), env)).status, 400);
});

test('sem contas configuradas o worker fica indisponível, nunca aberto', async () => {
  const { env } = environment({ CARCHECK_AI_ACCOUNTS: undefined });
  assert.equal((await worker.fetch(post('/v1/usage', {}), env)).status, 503);
});

test('aparelho se registra sozinho, usa a própria credencial e tem limite por rede', async () => {
  const { env, wakes } = environment({
    CARCHECK_AI_ACCOUNTS: undefined,
    CARCHECK_DEVICES_ENABLED: '1',
  });
  const register = (ip) =>
    worker.fetch(
      new Request('https://servidor.example/v1/devices', {
        method: 'POST',
        headers: { 'cf-connecting-ip': ip },
        body: '{}',
      }),
      env,
    );
  const response = await register('203.0.113.1');
  assert.equal(response.status, 201);
  const { token } = await response.json();
  const other = await (await register('203.0.113.1')).json();
  assert.notEqual(token, other.token);

  const mine = await (
    await worker.fetch(post('/v1/vehicles', { localId: 'car-1' }, token), env)
  ).json();
  const theirs = await (
    await worker.fetch(post('/v1/vehicles', { localId: 'car-1' }, other.token), env)
  ).json();
  assert.notEqual(mine.id, theirs.id);

  // Forma certa, mas nunca emitida: recusa. Forma errada nem acorda o objeto.
  assert.equal(
    (await worker.fetch(post('/v1/usage', {}, `rx_${'a'.repeat(43)}`), env)).status,
    401,
  );
  const before = wakes();
  assert.equal((await worker.fetch(post('/v1/usage', {}, 'qualquer'), env)).status, 401);
  assert.equal(wakes(), before);

  for (let i = 0; i < 18; i++) assert.equal((await register('203.0.113.1')).status, 201);
  assert.equal((await register('203.0.113.1')).status, 429);
  assert.equal((await register('203.0.113.2')).status, 201);
  for (let i = 0; i < 20; i++) await register(`2001:db8:1:2:${i}::1`);
  assert.equal((await register('2001:db8:1:2:ffff::1')).status, 429);
});

test('sem o cadastro ligado, ninguém se registra', async () => {
  const { env } = environment();
  const request = new Request('https://servidor.example/v1/devices', { method: 'POST' });
  assert.equal((await worker.fetch(request, env)).status, 401);
});
