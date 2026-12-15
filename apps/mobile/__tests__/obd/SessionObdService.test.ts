import { CommandPolicy, ObdSession } from '@carcheck/obd-core';
import { MockTransport, VirtualClock, findScenario } from '@carcheck/obd-sim';

import type { ObdViewState } from '@/obd/ObdService';
import { SessionObdService } from '@/obd/SessionObdService';

/** Sessão real do núcleo sobre o ELM327 simulado, com relógio virtual (sem tempo real). */
function build(scenarioId: string) {
  const clock = new VirtualClock();
  const transport = new MockTransport(findScenario(scenarioId), clock);
  const service = new SessionObdService(new ObdSession(transport, clock), 'DEMO');
  const until = async (done: (s: ObdViewState) => boolean, maxMs = 60_000) => {
    for (let t = 0; t <= maxMs; t += 50) {
      if (done(service.getState())) return service.getState();
      await clock.advance(50);
    }
    throw new Error(`condição não atingida; estado: ${JSON.stringify(service.getState())}`);
  };
  return { clock, transport, service, until };
}

async function connect(h: ReturnType<typeof build>) {
  h.service.startScan();
  await h.until((s) => s.connection.step === 'DEVICE_FOUND');
  h.service.connect('sim-obdii');
  return h.until((s) => s.connection.step === 'READY' || s.connection.step === 'ERROR');
}

describe('SessionObdService sobre o simulador', () => {
  it('fluxo completo sem falhas: pronto, verificação, resultado SIMULATED', async () => {
    const h = build('sem-falhas');
    expect(h.service.getState()).toMatchObject({ mode: 'DEMO', origin: 'SIMULATED' });
    await connect(h);
    h.service.runDiagnostic();
    expect(h.service.getState().diagnostic.status).toBe('RUNNING');
    const s = await h.until((st) => st.diagnostic.status === 'DONE');
    expect(s.lastResult?.origin).toBe('SIMULATED');
    expect(s.lastResult?.assessment).toMatchObject({
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    });
    expect(h.transport.writtenLines.every((l) => CommandPolicy.isAllowedLine(l))).toBe(true);
    h.service.dispose();
  });

  it('não começa verificação antes de estar pronto', () => {
    const h = build('sem-falhas');
    h.service.runDiagnostic();
    expect(h.service.getState().diagnostic.status).toBe('IDLE');
    expect(h.transport.writtenLines).toEqual([]);
  });

  it('cancelar no meio guarda o que foi lido e marca CANCELLED, sem dizer que não há códigos', async () => {
    const h = build('falha-combustao');
    await connect(h);
    h.service.runDiagnostic();
    await h.until((s) => s.diagnostic.status === 'RUNNING' && s.diagnostic.progress.done >= 1);
    h.service.cancel();
    const s = await h.until((st) => st.diagnostic.status !== 'RUNNING');
    const a = s.lastResult?.assessment;
    expect(a?.execution).toBe('CANCELLED');
    expect(a?.severity).not.toBe('NO_CODES_DETECTED');
    expect(a?.milOnWithoutCodes).toBe(false);
    const writes = h.transport.writtenLines.length;
    await h.clock.advance(10_000);
    expect(h.transport.writtenLines.length).toBe(writes);
  });

  it('queda de conexão durante a leitura: FAILED preservando o resultado parcial', async () => {
    const h = build('desconexao');
    await connect(h);
    h.service.runDiagnostic();
    const s = await h.until((st) => st.diagnostic.status === 'FAILED');
    if (s.diagnostic.status !== 'FAILED') throw new Error('esperado FAILED');
    expect(s.diagnostic.result?.assessment.execution).toBe('FAILED');
    expect(s.lastResult).toBe(s.diagnostic.result);
  });

  it('scanner incompatível vira erro de conexão com código', async () => {
    const h = build('sem-falhas');
    h.service.startScan();
    await h.until((s) => s.connection.step === 'DEVICE_FOUND');
    h.service.connect('sim-fone');
    const s = await h.until((st) => st.connection.step === 'ERROR');
    expect(s.connection).toMatchObject({ step: 'ERROR', code: 'ADAPTER_INCOMPATIBLE' });
  });

  it('desconectar volta ao início e para de escrever', async () => {
    const h = build('sem-falhas');
    await connect(h);
    h.service.disconnect();
    await h.clock.advance(100);
    const writes = h.transport.writtenLines.length;
    await h.clock.advance(10_000);
    expect(h.transport.writtenLines.length).toBe(writes);
    expect(h.service.getState().diagnostic.status).toBe('IDLE');
    expect(h.service.getState().connection.step).not.toBe('READY');
  });
});
