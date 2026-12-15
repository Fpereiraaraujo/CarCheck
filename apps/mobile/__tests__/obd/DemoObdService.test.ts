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
  const service = new DemoObdService(findScenario(scenarioId), {
    scheduler: s.scheduler,
    isDev: true,
  });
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
    ['no-faults', 'NO_CODES_DETECTED', 'COMPLETE'],
    ['misfire', 'ATTENTION', 'COMPLETE'],
    ['multiple', 'ATTENTION', 'COMPLETE'],
    ['pending', 'ATTENTION', 'COMPLETE'],
    ['unavailable-sensors', 'NO_CODES_DETECTED', 'COMPLETE'],
    ['partial', 'UNKNOWN', 'PARTIAL'],
    ['code-and-partial', 'ATTENTION', 'PARTIAL'],
    ['mil-no-codes', 'ATTENTION', 'COMPLETE'],
    ['inconclusive', 'UNKNOWN', 'INCONCLUSIVE'],
  ])('cenário %s termina com gravidade %s e completude %s', (id, severity, completeness) => {
    expect(connectAndRun(id).assessment).toMatchObject({
      severity,
      completeness,
      execution: 'COMPLETED',
    });
  });

  it('código encontrado não esconde a consulta que não respondeu', () => {
    expect(connectAndRun('code-and-partial').assessment.incomplete).toEqual([
      { request: 'PENDING_DTCS', status: 'NO_DATA' },
    ]);
  });

  it('todo resultado da demonstração é marcado como SIMULATED', () => {
    for (const id of DEMO_SCENARIOS.filter((sc) => !sc.failure).map((sc) => sc.id)) {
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
    expect(d.result.assessment.execution).toBe('CANCELLED');
    expect(d.result.assessment.completeness).not.toBe('COMPLETE');
    expect(d.result.assessment.severity).not.toBe('NO_CODES_DETECTED');
    expect(d.result.origin).toBe('SIMULATED');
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

  it('queda de conexão guarda o que foi lido, com execução FAILED e leitura parcial', () => {
    const { service, flush } = setup('connection-lost');
    service.startScan();
    flush();
    service.connect('demo-obdii');
    flush();
    service.runDiagnostic();
    flush();
    const d = service.getState().diagnostic;
    expect(d.status).toBe('FAILED');
    if (d.status !== 'FAILED') return;
    expect(d.result?.assessment).toMatchObject({
      execution: 'FAILED',
      completeness: 'INCONCLUSIVE',
    });
    expect(d.result?.origin).toBe('SIMULATED');
    expect(service.getState().lastResult).toBe(d.result);
  });

  it('não pode ser criado fora do desenvolvimento', () => {
    expect(() => new DemoObdService(findScenario('no-faults'), { isDev: false })).toThrow(
      /desenvolvimento/,
    );
  });

  it('o estado da demonstração se identifica como DEMO e SIMULATED', () => {
    const { service } = setup('no-faults');
    expect(service.getState()).toMatchObject({ mode: 'DEMO', origin: 'SIMULATED' });
  });

  it('dispose cancela passos pendentes', () => {
    const { service, tick } = setup('no-faults');
    service.startScan();
    service.dispose();
    expect(tick()).toBe(false);
  });
});
