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
