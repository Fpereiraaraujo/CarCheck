import { CommandPolicy, ObdSession } from '@carcheck/obd-core';
import { MockTransport, VirtualClock, findScenario, type SimScenario } from '@carcheck/obd-sim';

import type { ObdViewState } from '@/obd/ObdService';
import { SessionObdService } from '@/obd/SessionObdService';

/** Sessão real do núcleo sobre o ELM327 simulado, com relógio virtual (sem tempo real). */
function build(scenarioOrId: string | SimScenario) {
  const clock = new VirtualClock();
  const scenario = typeof scenarioOrId === 'string' ? findScenario(scenarioOrId) : scenarioOrId;
  const transport = new MockTransport(scenario, clock);
  const service = new SessionObdService(new ObdSession(transport, clock), 'DEMO', { clock });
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

  describe('dados ao vivo', () => {
    it('atualiza em ciclo com dados SIMULATED e para quando pedido', async () => {
      const h = build('sensores-variaveis');
      await connect(h);
      h.service.startLive();
      const first = await h.until((s) => s.live.status === 'RUNNING' && s.live.snapshot !== null);
      if (first.live.status !== 'RUNNING' || !first.live.snapshot) throw new Error('sem leitura');
      expect(first.live.snapshot.readings.ENGINE_RPM?.origin).toBe('SIMULATED');
      const firstAt = first.live.snapshot.at;
      await h.until((s) => s.live.status === 'RUNNING' && (s.live.snapshot?.at ?? 0) > firstAt);
      h.service.stopLive();
      expect(h.service.getState().live.status).toBe('IDLE');
      const writes = h.transport.writtenLines.length;
      await h.clock.advance(5000);
      expect(h.transport.writtenLines.length).toBeLessThanOrEqual(writes + 1);
      expect(h.transport.writtenLines.every((l) => CommandPolicy.isAllowedLine(l))).toBe(true);
    });

    it('carro andando: a leitura ao vivo para sozinha', async () => {
      const base = findScenario('sem-falhas');
      if (!('ecus' in base.vehicle)) throw new Error('cenário sem ECU');
      const moving: SimScenario = {
        ...base,
        id: 'andando',
        vehicle: {
          ...base.vehicle,
          ecus: base.vehicle.ecus.map((e) => ({ ...e, values: { ...e.values, 0x0d: 40 } })),
        },
      };
      const h = build(moving);
      await connect(h);
      h.service.startLive();
      const s = await h.until((st) => st.live.status === 'PAUSED_MOVING');
      expect(s.live.status).toBe('PAUSED_MOVING');
      const writes = h.transport.writtenLines.length;
      await h.clock.advance(5000);
      expect(h.transport.writtenLines.length).toBe(writes);
    });

    it('carro sem velocidade (PID 0D): o ao vivo não roda e não lê rotação (P1-03)', async () => {
      const base = findScenario('sem-falhas');
      if (!('ecus' in base.vehicle)) throw new Error('cenário sem ECU');
      const noSpeed: SimScenario = {
        ...base,
        id: 'sem-velocidade',
        vehicle: {
          ...base.vehicle,
          ecus: base.vehicle.ecus.map((e) => ({
            ...e,
            supportedPids: e.supportedPids.filter((p) => p !== 0x0d),
          })),
        },
      };
      const h = build(noSpeed);
      await connect(h);
      const before = h.transport.writtenLines.length;
      h.service.startLive();
      const s = await h.until((st) => st.live.status === 'PAUSED_NO_SPEED');
      expect(s.live.status).toBe('PAUSED_NO_SPEED');
      await h.clock.advance(5000);
      expect(h.transport.writtenLines.slice(before)).not.toContain('010C');
    });

    it('não começa a verificação enquanto o ao vivo roda', async () => {
      const h = build('sem-falhas');
      await connect(h);
      h.service.startLive();
      h.service.runDiagnostic();
      expect(h.service.getState().diagnostic.status).toBe('IDLE');
      h.service.stopLive();
    });
  });
});
