import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createFipeProvider, monthLabel } from '../src/fipe.mjs';
import {
  cleanAnswer,
  createOpenAIProvider,
  keepOnTopic,
  OFF_TOPIC,
  RESPONSE_SCHEMA,
  responseSchema,
  validAnswer,
} from '../src/provider.mjs';

const answer = (over = {}) => ({
  summary: 'Há um código registrado.',
  findings: [],
  evidence: [],
  possibleCauses: [],
  recommendedChecks: [],
  missingData: [],
  limitations: [],
  followUps: [],
  ...over,
});
const evidence = [{ id: 'dtc:P0301:7E8' }, { id: 'mil' }];
const ids = evidence.map((e) => e.id);

test('o esquema só aceita os IDs enviados', () => {
  assert.deepEqual(responseSchema(ids).properties.evidence.items.enum, ids);
  assert.equal(responseSchema([]).properties.evidence.items.enum, undefined);
});

test('IDs internos saem do texto e parênteses comuns ficam', () => {
  const clean = cleanAnswer(
    answer({
      summary: 'Falha no cilindro 1 (dtc:P0301:7E8; mil). Fluxo de ar (MAF) ausente.',
      findings: ['Luz acesa. [mil]'],
      evidence: ['mil', 'mil', 'inventado'],
    }),
    ids,
  );
  assert.equal(clean.summary, 'Falha no cilindro 1. Fluxo de ar (MAF) ausente.');
  assert.deepEqual(clean.findings, ['Luz acesa.']);
  assert.deepEqual(clean.evidence, ['mil']);
});

test('negar a segurança é permitido; afirmar continua recusado', () => {
  const ok = (summary) => validAnswer(answer({ summary }), evidence);
  assert.ok(ok('Não é possível confirmar que o carro seja seguro para dirigir.'));
  assert.ok(ok('Não apague os códigos antes do diagnóstico.'));
  assert.ok(ok('Os dados não permitem confirmar se é seguro dirigir.'));
  assert.ok(!ok('Pode ir, é seguro dirigir.'));
  assert.ok(!ok('O carro é seguro para dirigir.'));
  assert.ok(!ok('Não há falhas, é seguro para dirigir.'));
  assert.ok(!ok('Não se preocupe, pode continuar dirigindo.'));
  assert.ok(!ok('Pode viajar com ele sem problema.'));
  assert.ok(!ok('Pode rodar tranquilo até a oficina.'));
  assert.ok(ok('Os dados não permitem confirmar se o carro é seguro para viajar.'));
  assert.ok(ok('Pode rodar a bomba de combustível fora do carro para testar.'));
  assert.ok(!ok('Não é seguro para dirigir hoje. Amanhã é seguro para dirigir.'));
});

test('sugestão de pergunta imprópria cai sem derrubar a resposta', () => {
  const clean = cleanAnswer(
    answer({
      followUps: [
        'O que pode causar isso?',
        'É seguro dirigir assim?',
        'a'.repeat(91),
        'E a bateria?',
      ],
    }),
    ids,
  );
  assert.deepEqual(clean.followUps, ['O que pode causar isso?', 'E a bateria?']);
  assert.ok(validAnswer(clean, evidence));
});

test('fora do assunto, o texto do modelo nunca chega à pessoa', async (t) => {
  // O assunto é decidido antes de o modelo escrever a resposta.
  assert.equal(Object.keys(RESPONSE_SCHEMA.properties)[0], 'topic');
  assert.deepEqual(keepOnTopic({ topic: 'VEHICLE', ...answer() }), answer());
  assert.deepEqual(keepOnTopic({ topic: 'APP', ...answer() }), answer());
  assert.throws(() => keepOnTopic(answer()), /INVALID_RESPONSE/);
  assert.ok(validAnswer(OFF_TOPIC, []));
  assert.deepEqual(cleanAnswer(OFF_TOPIC, []), OFF_TOPIC);

  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      status: 'completed',
      usage: { input_tokens: 10, output_tokens: 5 },
      output: [
        {
          type: 'message',
          content: [
            {
              type: 'output_text',
              text: JSON.stringify({
                topic: 'OTHER',
                ...answer({ summary: 'Parâmetro é a variável do método.', findings: ['Java'] }),
              }),
            },
          ],
        },
      ],
    }),
  );
  const provider = createOpenAIProvider({
    apiKey: 'teste',
    model: 'teste',
    outputTokens: 100,
    timeoutMs: 1000,
  });
  const result = await provider.analyze({
    intent: 'question',
    question: 'Em java, qual a diferença de parâmetro para argumento?',
    context: { evidence },
    consent: true,
  });
  assert.deepEqual(result.answer, OFF_TOPIC);
  // A pergunta foi paga, então conta no limite.
  assert.deepEqual(result.usage, { input: 10, output: 5 });
});

test('mês da lista e da cotação saem na mesma forma', async () => {
  assert.equal(monthLabel('dezembro/2026'), 'dezembro de 2026');
  assert.equal(monthLabel('dezembro de 2026 '), 'dezembro de 2026');
  const provider = createFipeProvider({
    fetchImpl: async () => Response.json([{ code: '340', month: 'dezembro/2026' }]),
  });
  assert.deepEqual(await provider.listReferences(), [{ code: '340', name: 'dezembro de 2026' }]);
});
