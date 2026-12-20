import { describe, expect, it } from 'vitest';

import { ConversationRecorder, MAX_TRACE_STEPS, summarizeTrace, type TraceStep } from '../src';
import { ScriptedTransport, TestClock } from './support';

const enc = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

function setup(script: (line: string) => string | null = () => 'OK\r\r>', delay = 10) {
  const clock = new TestClock();
  const inner = new ScriptedTransport(clock, script, delay);
  return { clock, inner, rec: new ConversationRecorder(inner, clock) };
}

describe('gravação da conversa com o scanner', () => {
  it('P0: o gravador bloqueia comandos livres, 04, fragmentos e transmissão real', async () => {
    const { inner, rec } = setup();
    await rec.connect('d');
    for (const line of ['04\r', '1902FF\r', '0100\r04\r', 'AT', '\r', '']) {
      expect(() => rec.write(enc(line))).toThrow();
    }
    expect(inner.written).toEqual([]);
    Object.defineProperty(inner, 'origin', { value: 'REAL' });
    expect(() => rec.connect('d')).toThrow();
    expect(() => rec.write(enc('0100\r'))).toThrow();
    expect(inner.written).toEqual([]);
  });
  it('grava cada linha enviada com as respostas e o tempo, e guarda a origem', async () => {
    const { clock, rec } = setup((l) => (l === '0100' ? '41 00 BE 3E B8 11\r\r>' : 'OK\r\r>'));
    await rec.connect('d');
    // Como a fila: uma linha por vez, a próxima só depois da resposta.
    await rec.write(enc('ATE0\r'));
    await clock.advance(50);
    await rec.write(enc('0100\r'));
    await clock.advance(50);
    const trace = rec.toTrace({ id: 'scanner', name: 'OBDII' }, 'teste');
    expect(trace).toMatchObject({ format: 'carcheck-trace', version: 1, origin: 'SIMULATED' });
    expect(trace.steps.map((s) => s.tx)).toEqual(['ATE0', '0100']);
    expect(trace.steps[1]?.rx).toEqual([{ afterMs: 10, data: '41 00 BE 3E B8 11\r\r>' }]);
  });

  it('nova conexão começa uma gravação nova; a cópia entregue não muda depois', async () => {
    const { clock, rec } = setup();
    await rec.connect('d');
    await rec.write(enc('ATZ\r'));
    await clock.advance(20);
    const before = rec.toTrace({ id: 'scanner', name: 'x' }, '');
    await rec.connect('d');
    expect(rec.stepCount).toBe(0);
    await rec.write(enc('ATI\r'));
    expect(before.steps.map((s) => s.tx)).toEqual(['ATZ']);
  });

  it('tem teto: os passos mais antigos saem e a contagem fica registrada', async () => {
    const { rec } = setup(() => null);
    await rec.connect('d');
    for (let i = 0; i < MAX_TRACE_STEPS + 5; i++) await rec.write(enc('010C\r'));
    expect(rec.stepCount).toBe(MAX_TRACE_STEPS);
    expect(rec.droppedSteps).toBe(5);
  });
});

const step = (tx: string, data: string, afterMs = 50): TraceStep => ({
  tx,
  rx: data ? [{ afterMs, data }] : [],
});

describe('resumo da gravação', () => {
  it('conta pedidos à central, NO DATA, erros, sem resposta e tempos', () => {
    const s = summarizeTrace({
      steps: [
        step('ATZ', 'ELM327 v1.5\r\r>', 900),
        step('ATH1', '?\r\r>'),
        step('0100', 'SEARCHING...\r41 00 BE 3E B8 11\r\r>', 2400),
        step('0105', '41 05 7B\r\r>', 60),
        step('0142', 'NO DATA\r\r>', 120),
        step('010C', '41 0C 0B 40\r\r>', 80),
        step('0104', 'CAN ERROR\r\r>', 300),
        step('010D', ''),
      ],
    });
    expect(s).toEqual({
      commands: 8,
      ecuRequests: 6,
      noData: 1,
      errors: 2, // "?" do ATH1 e CAN ERROR
      unanswered: 1,
      firstEcuMs: 2400,
      ecuMedianMs: 100, // 60, 80, 120, 300
      ecuMaxMs: 300,
    });
  });

  it('BUS INIT OK não é erro; conversa vazia não inventa tempos', () => {
    expect(
      summarizeTrace({ steps: [step('0100', 'BUS INIT: ...OK\r41 00 BE 1F A8 13\r\r>')] }).errors,
    ).toBe(0);
    expect(summarizeTrace({ steps: [step('0100', 'BUS INIT: ...ERROR\r\r>')] }).errors).toBe(1);
    expect(summarizeTrace({ steps: [] })).toMatchObject({
      firstEcuMs: null,
      ecuMedianMs: null,
      ecuMaxMs: null,
    });
  });
});
