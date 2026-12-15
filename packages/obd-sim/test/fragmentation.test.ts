import { CancelToken, ObdSession, ResponseFramer } from '@carcheck/obd-core';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { MockTransport, SCENARIOS, VirtualClock } from '../src';
import { stripTimes } from './integration.test';
import { runScenario } from './helpers';

/** Grava todos os bytes que o simulador entrega numa execução completa do cenário. */
async function captureStream(scenarioId: string): Promise<number[]> {
  const scenario = SCENARIOS.find((s) => s.id === scenarioId)!;
  const clock = new VirtualClock();
  const transport = new MockTransport(scenario, clock);
  const bytes: number[] = [];
  transport.onData((chunk) => bytes.push(...chunk));
  const session = new ObdSession(transport, clock);
  await clock.drive(session.scan());
  if (session.state().step === 'DEVICE_FOUND')
    await clock.drive(session.connect('sim-obdii', new CancelToken()));
  if (session.state().step === 'READY')
    await clock.drive(session.runDiagnostic(new CancelToken(), () => undefined));
  return bytes;
}

function frames(stream: number[], cuts: number[]): string[] {
  const framer = new ResponseFramer();
  const out: string[] = [];
  let start = 0;
  for (const cut of [...cuts].sort((a, b) => a - b)) {
    out.push(...framer.push(Uint8Array.from(stream.slice(start, cut))));
    start = cut;
  }
  out.push(...framer.push(Uint8Array.from(stream.slice(start))));
  return out;
}

const withData = SCENARIOS.filter(
  (s) => s.expected.connection === 'READY' || s.id === 'ecu-sem-resposta',
);

describe('propriedade: fragmentação não muda o resultado', () => {
  it.each(withData.map((s) => s.id))(
    '%s: 1.000 fragmentações aleatórias dos bytes dão os mesmos quadros da resposta inteira',
    async (id) => {
      const stream = await captureStream(id);
      expect(stream.length).toBeGreaterThan(0);
      const whole = frames(stream, []);
      fc.assert(
        fc.property(
          fc.uniqueArray(fc.integer({ min: 1, max: stream.length - 1 }), { maxLength: 200 }),
          (cuts) => {
            expect(frames(stream, cuts)).toEqual(whole);
          },
        ),
        { numRuns: 1000, seed: 20261215 },
      );
    },
  );

  const happy = SCENARIOS.filter(
    (s) => s.expected.connection === 'READY' && !s.expected.cancelAtQuery,
  );
  it.each(happy.map((s) => [s.id, s] as const))(
    '%s: sessão inteira com 25 fragmentações (1 a 20 bytes) dá o mesmo resultado',
    async (_id, scenario) => {
      const baseline = stripTimes((await runScenario(scenario, { chunk: [64, 64] })).result);
      for (let seed = 1; seed <= 25; seed++) {
        const run = await runScenario(scenario, { chunk: [1, 20], seed });
        if (scenario.id === 'sensores-variaveis') {
          // Valores dependem do tempo, que muda com a fragmentação: compara a avaliação.
          expect(run.result?.assessment).toEqual((baseline as { assessment: unknown }).assessment);
        } else {
          expect(stripTimes(run.result)).toEqual(baseline);
        }
      }
    },
  );
});
