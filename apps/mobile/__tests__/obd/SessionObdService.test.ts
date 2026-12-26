import { CancelToken, CommandPolicy, ObdSession, type Reading } from '@carcheck/obd-core';
import { MockTransport, VirtualClock, findScenario, type SimScenario } from '@carcheck/obd-sim';

import { liveMotion } from '@/obd/motion';
import type { ObdViewState } from '@/obd/ObdService';
import { mergeLiveSnapshot, SessionObdService } from '@/obd/SessionObdService';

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

  it('ADR 0011: apaga os códigos com o motor desligado e para o Ao vivo antes', async () => {
    const h = build('apagar-codigos');
    await connect(h);
    h.service.startLive();
    await h.until((s) => s.live.status === 'RUNNING' && s.live.snapshot !== null);
    h.service.clearTroubleCodes();
    expect(h.service.getState().clear.status).toBe('RUNNING');
    expect(h.service.getState().live.status).toBe('IDLE');
    const s = await h.until((st) => st.clear.status === 'DONE');
    expect(s.clear).toMatchObject({ status: 'DONE', outcome: { status: 'CLEARED' } });
    expect(h.transport.writtenLines.filter((l) => l === '04')).toHaveLength(1);
    // Tudo o mais continua só leitura.
    expect(
      h.transport.writtenLines
        .filter((l) => l !== '04')
        .every((l) => CommandPolicy.isAllowedLine(l)),
    ).toBe(true);
    h.service.resetClear();
    expect(h.service.getState().clear.status).toBe('IDLE');
    h.service.dispose();
  });

  it('ADR 0011: a verificação só vale para apagar na mesma conexão e até apagar', async () => {
    const h = build('apagar-codigos');
    const check = async () => {
      h.service.runDiagnostic();
      await h.until((s) => s.diagnostic.status === 'DONE');
    };
    await connect(h);
    expect(h.service.getState().checkedNow).toBeFalsy();
    await check();
    expect(h.service.getState().checkedNow).toBe(true);
    // Reconectou: o scanner pode estar em outro carro. O resultado continua na tela.
    h.service.disconnect();
    await h.until((s) => s.connection.step === 'IDLE');
    await connect(h);
    expect(h.service.getState()).toMatchObject({ checkedNow: false });
    expect(h.service.getState().lastResult).not.toBeNull();
    await check();
    h.service.clearTroubleCodes();
    await h.until((s) => s.clear.status === 'DONE');
    expect(h.service.getState().checkedNow).toBe(false);
    h.service.dispose();
  });

  it('descartado, deixa de constar como conectado (o monitoramento encerra)', async () => {
    const h = build('sem-falhas');
    await connect(h);
    expect(h.service.getState().connection.step).toBe('READY');
    h.service.dispose();
    expect(h.service.getState().connection.step).toBe('IDLE');
    expect(await h.service.readWatchRound(0)).toBeNull();
  });

  it('ADR 0011: com o motor ligado, recusa sem enviar 04', async () => {
    const h = build('falha-combustao');
    await connect(h);
    h.service.clearTroubleCodes();
    const s = await h.until((st) => st.clear.status === 'DONE');
    expect(s.clear).toMatchObject({ outcome: { status: 'ENGINE_RUNNING' } });
    expect(h.transport.writtenLines).not.toContain('04');
    h.service.dispose();
  });

  it('teste de bateria: lê a tensão em sequência, só com ATRV', async () => {
    const h = build('bateria-partida');
    await connect(h);
    const before = h.transport.writtenLines.length;
    const first = h.service.readVoltage();
    await h.clock.advance(2000);
    expect(await first).toMatchObject({ status: 'OK', origin: 'SIMULATED' });
    expect(h.transport.writtenLines.slice(before)).toEqual(['ATRV']);
    h.service.dispose();
  });

  it('duas leituras ao mesmo tempo não fazem o pedido de apagar sumir', async () => {
    const h = build('apagar-codigos');
    await connect(h);
    const slow = h.service.readFreezeFrame();
    await h.clock.advance(10);
    const second = h.service.readTripSample(); // na fila: o apagar passa na frente
    h.service.clearTroubleCodes();
    const s = await h.until((st) => st.clear.status !== 'RUNNING');
    expect(s.clear).toMatchObject({ status: 'DONE', outcome: { status: 'CLEARED' } });
    await Promise.all([slow, second]);
    h.service.dispose();
  });

  it('ADR 0028: pedido da pessoa espera a rodada do monitoramento, e o "cancelar" vale para ele', async () => {
    const h = build('modulos-kia');
    await connect(h);
    const round = h.service.readWatchRound(0);
    const probe = h.service.probeModules();
    const trip = h.service.readTripSample(); // não toma o lugar da busca no "cancelar"
    await h.clock.advance(1_000);
    h.service.cancel();
    await h.clock.advance(20_000);
    expect(await round).toMatchObject({ stop: null });
    expect(await probe).toMatchObject({ status: 'CANCELLED' });
    expect(await trip).toMatchObject({ status: 'OK' });
    h.service.dispose();
  });

  it('ADR 0104: trocar de carro durante a espera recusa a leitura expandida real', async () => {
    let allowed = true;
    const clock = new VirtualClock();
    const transport = new MockTransport(findScenario('diagnostico-expandido'), clock);
    Object.defineProperty(transport, 'origin', { value: 'REAL' });
    const session = new ObdSession(transport, clock);
    session.allowExpandedReal();
    const service = new SessionObdService(session, 'LIVE', { clock, expandedReal: () => allowed });
    await clock.drive(session.scan());
    await clock.drive(session.connect('sim-obdii', new CancelToken()));
    expect(await clock.drive(service.readExpanded('ENGINE_OIL_TEMP'))).toMatchObject({
      status: 'DONE',
    });
    const sent = transport.writtenLines.length;
    const late = service.readExpanded('ENGINE_OIL_TEMP');
    allowed = false;
    expect(await clock.drive(late)).toEqual({ status: 'REVIEW_REQUIRED' });
    expect(transport.writtenLines).toHaveLength(sent);
    service.dispose();
  });

  it('ADR 0012: descoberta de módulos acha airbag e ABS e devolve o scanner ao padrão', async () => {
    const h = build('modulos-kia');
    await connect(h);
    const p = h.service.probeModules();
    await h.clock.advance(20_000);
    const out = await p;
    expect(out).toMatchObject({ status: 'DONE', restored: true });
    expect(h.service.getState().connection.step).toBe('READY');
    expect(h.transport.writtenLines.slice(-2)).toEqual(['ATCRA', 'ATSH7DF']);
    h.service.dispose();
  });

  it('ADR 0013: foto da falha e testes da central pelo serviço', async () => {
    const h = build('apagar-codigos');
    await connect(h);
    const f = h.service.readFreezeFrame();
    await h.clock.advance(20_000);
    expect(await f).toMatchObject({ status: 'DONE', dtc: 'P0301' });
    const t = h.service.readMonitorTests();
    await h.clock.advance(20_000);
    expect(await t).toMatchObject({ status: 'DONE' });
    expect(h.service.getState().connection.step).toBe('READY');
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

    it('parar e voltar no meio de uma leitura (troca de tela): continua lendo', async () => {
      const h = build('sensores-variaveis');
      await connect(h);
      h.service.startLive();
      await h.until((s) => s.live.status === 'RUNNING' && s.live.snapshot !== null);
      // Uma rodada está no scanner agora; a tela sai e outra entra logo em seguida.
      const sent = h.transport.writtenLines.length;
      await h.until(() => h.transport.writtenLines.length > sent);
      h.service.stopLive();
      h.service.startLive();
      const restarted = await h.until(
        (s) => s.live.status === 'RUNNING' && s.live.snapshot !== null,
      );
      if (restarted.live.status !== 'RUNNING' || !restarted.live.snapshot) throw new Error('parou');
      const at = restarted.live.snapshot.at;
      await h.until((s) => s.live.status === 'RUNNING' && (s.live.snapshot?.at ?? 0) > at);
      h.service.stopLive();
    });

    it('ADR 0010: extras pedidos pela tela entram no rodízio; sem pedido, não', async () => {
      const h = build('sem-falhas');
      await connect(h);
      h.service.startLive();
      await h.clock.advance(8000);
      expect(h.transport.writtenLines).not.toContain('010F');
      h.service.setLiveExtras(['INTAKE_AIR_TEMP', 'MAF_FLOW']);
      const s = await h.until(
        (st) =>
          st.live.status === 'RUNNING' && st.live.snapshot?.readings.INTAKE_AIR_TEMP !== undefined,
      );
      if (s.live.status !== 'RUNNING') throw new Error('parou');
      expect(s.live.snapshot?.readings.INTAKE_AIR_TEMP).toMatchObject({ status: 'OK', value: 30 });
      // MAF não está na tabela deste carro: nunca é pedido.
      expect(h.transport.writtenLines).not.toContain('0110');
      expect(h.transport.writtenLines.every((l) => CommandPolicy.isAllowedLine(l))).toBe(true);
      h.service.stopLive();
    });

    it('ADR 0010: extra que não responde 3 vezes sai do rodízio até reconectar', async () => {
      // Carro que declara MAF (0x10) mas não responde a ele.
      const base = findScenario('sem-falhas');
      if (!base.vehicle.reachable) throw new Error('cenário');
      const engine = base.vehicle.ecus[0]!;
      const scenario: SimScenario = {
        ...base,
        id: 'maf-mudo',
        vehicle: {
          ...base.vehicle,
          ecus: [{ ...engine, supportedPids: [...engine.supportedPids, 0x10] }],
        },
      };
      const h = build(scenario);
      await connect(h);
      h.service.setLiveExtras(['MAF_FLOW']);
      h.service.startLive();
      await h.until(() => h.service.droppedLiveExtras().includes('MAF_FLOW'));
      const asked = h.transport.writtenLines.filter((l) => l === '0110').length;
      expect(asked).toBe(3);
      await h.clock.advance(10_000);
      expect(h.transport.writtenLines.filter((l) => l === '0110').length).toBe(asked);
      h.service.stopLive();
    });

    it('carro andando: segue lendo e lembra que andava ao fechar (ADR 0025)', async () => {
      const base = findScenario('sem-falhas');
      if (!('ecus' in base.vehicle)) throw new Error('cenário sem ECU');
      let speed = 40;
      const moving: SimScenario = {
        ...base,
        id: 'andando',
        vehicle: {
          ...base.vehicle,
          ecus: base.vehicle.ecus.map((e) => ({
            ...e,
            values: { ...e.values, 0x0d: () => speed },
          })),
        },
      };
      const h = build(moving);
      await connect(h);
      h.service.startLive();
      const moving40 = (st: ObdViewState) =>
        st.live.status === 'RUNNING' &&
        st.live.snapshot?.readings.VEHICLE_SPEED?.status === 'OK' &&
        st.live.snapshot.readings.VEHICLE_SPEED.value === 40;
      const s = await h.until(moving40);
      expect(liveMotion(s.live)).toBe('MOVING');
      // Andando, segue lendo rotação e temperatura.
      const before = h.transport.writtenLines.length;
      await h.clock.advance(6000);
      const sent = h.transport.writtenLines.slice(before);
      expect(sent).toEqual(expect.arrayContaining(['010D', '010C', '0105']));
      expect(h.service.getState().live.status).toBe('RUNNING');
      // Fechado andando: o app lembra, para não pedir atenção de quem dirige.
      h.service.stopLive();
      expect(h.service.getState().live).toEqual({ status: 'IDLE', movingAt: h.clock.now() });
      // Parou: a leitura seguinte já diz que está parado, e fechar não deixa lembrança.
      speed = 0;
      h.service.startLive();
      await h.until((st) => liveMotion(st.live) === 'STOPPED', 10_000);
      h.service.stopLive();
      expect(h.service.getState().live).toEqual({ status: 'IDLE' });
      expect(h.transport.writtenLines.every((l) => CommandPolicy.isAllowedLine(l))).toBe(true);
    });

    it('rodadas curtas: rotação sempre, uma leitura lenta por vez, últimos valores mantidos', async () => {
      const h = build('sensores-variaveis');
      await connect(h);
      h.service.startLive();
      await h.until((s) => s.live.status === 'RUNNING' && s.live.snapshot !== null);
      const start = h.transport.writtenLines.length;
      await h.clock.advance(6000);
      const lines = h.transport.writtenLines.slice(start);
      const rpm = lines.filter((l) => l === '010C').length;
      const coolant = lines.filter((l) => l === '0105').length;
      expect(rpm).toBeGreaterThan(coolant);
      const st = h.service.getState();
      if (st.live.status !== 'RUNNING' || !st.live.snapshot) throw new Error('sem leitura');
      // Leituras lentas que não vieram na última rodada continuam na tela.
      expect(st.live.snapshot.readings.COOLANT_TEMP?.status).toBe('OK');
      expect(st.live.snapshot.readings.ENGINE_RPM?.status).toBe('OK');
      h.service.stopLive();
    });

    it('carro sem velocidade (PID 0D): o ao vivo roda sem dizer que está parado (ADR 0025)', async () => {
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
      const s = await h.until((st) => st.live.status === 'RUNNING' && st.live.snapshot !== null);
      expect(liveMotion(s.live)).toBe('UNKNOWN');
      const sent = h.transport.writtenLines.slice(before);
      expect(sent).toContain('010C');
      expect(sent).not.toContain('010D');
      h.service.stopLive();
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

describe('mergeLiveSnapshot', () => {
  const ok = (value: number, at: number): Reading<number> => ({
    status: 'OK',
    value,
    unit: 'rpm',
    kind: 'MEASURED',
    at,
    origin: 'REAL',
    ecu: '7E8',
    raw: '',
  });
  const noData: Reading<number> = { status: 'NO_DATA', at: 2, origin: 'REAL' };
  it('mantém o que não veio na rodada e troca o que veio', () => {
    const a = mergeLiveSnapshot(null, {
      at: 1,
      readings: { ENGINE_RPM: ok(800, 1), COOLANT_TEMP: ok(90, 1) },
    });
    const b = mergeLiveSnapshot(a, { at: 2, readings: { ENGINE_RPM: ok(900, 2) } });
    expect(b.at).toBe(2);
    expect(b.readings.ENGINE_RPM).toMatchObject({ status: 'OK', value: 900 });
    expect(b.readings.COOLANT_TEMP).toMatchObject({ status: 'OK', value: 90 });
  });
  it('falha depois de um valor vira valor antigo (nunca zero)', () => {
    const a = mergeLiveSnapshot(null, { at: 1, readings: { ENGINE_RPM: ok(800, 1) } });
    const b = mergeLiveSnapshot(a, {
      at: 2,
      readings: { ENGINE_RPM: noData },
    });
    expect(b.readings.ENGINE_RPM).toMatchObject({ status: 'STALE', lastValue: 800, lastAt: 1 });
    const c = mergeLiveSnapshot(b, {
      at: 3,
      readings: { ENGINE_RPM: noData },
    });
    expect(c.readings.ENGINE_RPM).toMatchObject({ status: 'STALE', lastValue: 800, lastAt: 1 });
  });
});
