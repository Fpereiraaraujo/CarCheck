import type { ConnectionStep, DiagnosticResult } from '@carcheck/obd-core';

import { DemoObdService, type Scheduler } from '@/obd/demo/DemoObdService';
import { DEMO_SCENARIOS, findScenario } from '@/obd/demo/scenarios';

/** Relógio manual: cada `tick()` executa o próximo passo agendado. */
function manualScheduler() {
  let queue: { fn: () => void; id: number }[] = [];
  let nextId = 1;
  let clock = 1_700_000_000_000;
  const scheduler: Scheduler = {
    setTimeout: (fn) => {
      const id = nextId++;
      queue.push({ fn, id });
      return id;
    },
    clearTimeout: (id) => {
      queue = queue.filter((t) => t.id !== id);
    },
    now: () => clock,
  };
  const tick = () => {
    const task = queue.shift();
    clock += 700;
    task?.fn();
    return task !== undefined;
  };
  const flush = () => {
    let guard = 0;
    while (tick() && guard++ < 100);
  };
  return { scheduler, tick, flush };
}

function setup(scenarioId: string) {
  const s = manualScheduler();
  const service = new DemoObdService(findScenario(scenarioId), { scheduler: s.scheduler });
  const steps: ConnectionStep[] = [];
  service.subscribe(() => {
    const step = service.getState().connection.step;
    if (steps.at(-1) !== step) steps.push(step);
  });
  return { service, steps, ...s };
}

function connectAndRun(scenarioId: string): DiagnosticResult {
  const { service, flush } = setup(scenarioId);
  service.startScan();
  flush();
  service.connect('demo-obdii');
  flush();
  service.runDiagnostic();
  flush();
  const { diagnostic } = service.getState();
  if (diagnostic.status !== 'DONE') throw new Error(`esperava DONE, veio ${diagnostic.status}`);
  return diagnostic.result;
}

describe('DemoObdService', () => {
  it('percorre os estados de conexão em ordem, sem pular nenhum', () => {
    const { service, steps, flush } = setup('no-faults');
    service.startScan();
    flush();
    service.connect('demo-obdii');
    flush();
    expect(steps).toEqual([
      'SCANNING',
      'DEVICE_FOUND',
      'LINK_CONNECTED',
      'ADAPTER_RESPONDING',
      'ECU_RESPONDING',
      'READY',
    ]);
  });

  it('não inicia verificação sem estar pronto', () => {
    const { service } = setup('no-faults');
    service.runDiagnostic();
    expect(service.getState().diagnostic.status).toBe('IDLE');
  });

  it('o progresso conta só consultas concluídas', () => {
    const { service, flush, tick } = setup('no-faults');
    service.startScan();
    flush();
    service.connect('demo-obdii');
    flush();
    service.runDiagnostic();
    const seen: number[] = [];
    do {
      const d = service.getState().diagnostic;
      if (d.status === 'RUNNING') seen.push(d.progress.done);
    } while (tick());
    expect(seen).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it.each([
    ['no-faults', 'NO_FAULTS_FOUND'],
    ['misfire', 'ATTENTION'],
    ['multiple', 'ATTENTION'],
    ['pending', 'ATTENTION'],
    ['unavailable-sensors', 'NO_FAULTS_FOUND'],
    ['partial', 'PARTIAL'],
    ['inconclusive', 'INCONCLUSIVE'],
  ])('cenário %s termina como %s', (id, outcome) => {
    expect(connectAndRun(id).outcome).toBe(outcome);
  });

  it('todo resultado da demonstração é marcado como SIMULATED', () => {
    for (const id of ['no-faults', 'misfire', 'partial']) {
      const r = connectAndRun(id);
      expect(r.origin).toBe('SIMULATED');
      expect(r.mil.origin).toBe('SIMULATED');
      for (const reading of Object.values(r.readings)) expect(reading?.origin).toBe('SIMULATED');
    }
  });

  it('sensor sem suporte fica UNSUPPORTED, nunca zero', () => {
    const r = connectAndRun('unavailable-sensors');
    expect(r.readings.CONTROL_MODULE_VOLTAGE).toEqual({
      status: 'UNSUPPORTED',
      at: expect.any(Number),
      origin: 'SIMULATED',
    });
  });

  it('separa falha confirmada, pendente e permanente', () => {
    const r = connectAndRun('multiple');
    expect(r.dtcs.find((d) => d.code === 'P0420')?.states).toEqual(['STORED', 'PERMANENT']);
    expect(connectAndRun('pending').dtcs[0]?.states).toEqual(['PENDING']);
  });

  it('cancelar durante a verificação gera resultado parcial marcado como cancelado', () => {
    const { service, flush, tick } = setup('no-faults');
    service.startScan();
    flush();
    service.connect('demo-obdii');
    flush();
    service.runDiagnostic();
    tick();
    tick();
    service.cancel();
    const d = service.getState().diagnostic;
    expect(d.status).toBe('DONE');
    if (d.status !== 'DONE') return;
    expect(d.result.cancelled).toBe(true);
    expect(d.result.limitations).toContain('CANCELLED_BY_USER');
    expect(d.result.outcome).not.toBe('NO_FAULTS_FOUND');
    expect(tick()).toBe(false);
  });

  it('escolher um aparelho que não é scanner dá erro de incompatível', () => {
    const { service, flush } = setup('no-faults');
    service.startScan();
    flush();
    service.connect('demo-fone');
    flush();
    expect(service.getState().connection).toEqual({
      step: 'ERROR',
      code: 'ADAPTER_INCOMPATIBLE',
      recoverable: true,
    });
  });

  const errorScenarios = DEMO_SCENARIOS.filter((s) => s.failure);
  it.each(errorScenarios.map((s) => [s.id, s.failure?.code]))(
    'cenário de erro %s mostra %s',
    (id) => {
      const scenario = findScenario(id);
      const { service, flush } = setup(id);
      service.startScan();
      flush();
      if (service.getState().connection.step === 'DEVICE_FOUND') {
        service.connect('demo-obdii');
        flush();
      }
      if (service.getState().connection.step === 'READY') {
        service.runDiagnostic();
        flush();
      }
      expect(service.getState().connection).toEqual({
        step: 'ERROR',
        code: scenario.failure?.code,
        recoverable: true,
      });
    },
  );

  it('dispose cancela passos pendentes', () => {
    const { service, tick } = setup('no-faults');
    service.startScan();
    service.dispose();
    expect(tick()).toBe(false);
  });
});
