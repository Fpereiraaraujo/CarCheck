import type { WatchOutcome } from '@carcheck/obd-core';

import {
  getMonitorState,
  monitorHeadlessTask,
  NO_DATA_STOP_MS,
  RECONNECT_DELAYS_MS,
  resetMonitorForTests,
  startMonitoring,
  stopMonitoring,
  type MonitorDeps,
  type MonitorEnd,
} from '@/monitor/monitor';
import type { MonitorNativeModule } from '@/monitor/nativeMonitor';
import type { ObdService, ObdViewState } from '@/obd/ObdService';
import { claimScanner, resetScannerClaimsForTests } from '@/obd/scannerLoops';

import { ok } from '../alerts/helpers';

type Step = ObdViewState['connection']['step'];

function fakeService(rounds: (slot: number) => WatchOutcome | null) {
  let step: Step = 'READY';
  let code = 'CONNECTION_LOST';
  let live: ObdViewState['live'] = { status: 'IDLE' };
  let inspecting = false;
  const reads: number[] = [];
  const service = {
    getState: () =>
      ({
        mode: 'LIVE',
        origin: 'REAL',
        connection: { step, code },
        diagnostic: { status: 'IDLE' },
        clear: { status: 'IDLE' },
        live,
        purchaseInspection: inspecting ? { requestAt: 1, candidateId: 'purchase-1' } : null,
      }) as unknown as ObdViewState,
    readWatchRound: (slot: number) => {
      reads.push(slot);
      return Promise.resolve(rounds(slot));
    },
  } as unknown as ObdService;
  return {
    service,
    reads,
    setStep: (s: Step, c = 'CONNECTION_LOST') => {
      step = s;
      code = c;
    },
    setLive: (l: ObdViewState['live']) => (live = l),
    setInspecting: (on: boolean) => (inspecting = on),
  };
}

const round = (speed: number, coolant?: number): WatchOutcome => ({
  snapshot: {
    at: 1,
    readings: {
      VEHICLE_SPEED: ok(speed, 'km/h'),
      ENGINE_RPM: ok(2000, 'rpm'),
      ...(coolant === undefined ? {} : { COOLANT_TEMP: ok(coolant, 'celsius') }),
    },
  },
  mil: null,
  stop: null,
});

function makeDeps(native: MonitorNativeModule | null, ticks: { t: number }) {
  const ingested: WatchOutcome[] = [];
  const ended: MonitorEnd[] = [];
  let waits = 0;
  const deps: MonitorDeps = {
    now: () => ticks.t,
    wait: (ms) => {
      ticks.t += ms;
      waits++;
      return waits > 200 ? new Promise((r) => setTimeout(r, 5)) : Promise.resolve();
    },
    native: () => native,
    ingest: (o) => ingested.push(o),
    notifyEnded: (e) => ended.push(e),
    carName: () => 'Kia Cerato',
    clockText: () => '10:00',
    texts: {
      title: 't',
      titleDemo: 'd',
      text: (c) => c,
      textAt: (c, t) => `${c} ${t}`,
      stop: 'Parar',
      channel: 'Monitoramento',
    },
  };
  return { deps, ingested, ended };
}

function fakeNative() {
  const calls: string[] = [];
  let listener: ((e: { reason: 'notification' | 'task_removed' | 'start_failed' }) => void) | null =
    null;
  const mod: MonitorNativeModule = {
    start: () => {
      calls.push('start');
      return Promise.resolve(true);
    },
    update: () => {
      calls.push('update');
      return Promise.resolve(true);
    },
    stop: () => {
      calls.push('stop');
      return Promise.resolve(true);
    },
    isRunning: () => true,
    lastError: () => null,
    ignoresBatteryOptimizations: () => true,
    addListener: (_e, l) => {
      listener = l;
      return { remove: () => (listener = null) };
    },
  };
  return { mod, calls, fire: (r: 'notification' | 'task_removed') => listener?.({ reason: r }) };
}

const flush = () => new Promise<void>((r) => setImmediate(() => r()));

beforeEach(() => {
  resetMonitorForTests();
  resetScannerClaimsForTests();
});

describe('monitoramento em segundo plano (ADR 0019)', () => {
  it('não começa sem scanner conectado (nada é simulado)', async () => {
    const f = fakeService(() => round(0));
    f.setStep('IDLE');
    const { deps } = makeDeps(null, { t: 0 });
    expect(await startMonitoring(f.service, deps)).toBe('NOT_CONNECTED');
    expect(f.reads).toHaveLength(0);
  });

  it('lê com o carro andando, entrega à central e para quando o scanner cai', async () => {
    const f = fakeService(() => round(80, 95));
    const native = fakeNative();
    const ticks = { t: 0 };
    const { deps, ingested, ended } = makeDeps(native.mod, ticks);
    expect(await startMonitoring(f.service, deps)).toBe('STARTED');
    const task = monitorHeadlessTask();
    await flush();
    expect(ingested.length).toBeGreaterThan(0);
    const st = getMonitorState();
    expect(st.status === 'RUNNING' && st.moving).toBe(true);
    f.setStep('ERROR');
    await task;
    expect(getMonitorState()).toEqual({ status: 'OFF', lastEnd: 'DISCONNECTED' });
    expect(ended).toEqual(['DISCONNECTED']);
    expect(native.calls[0]).toBe('start');
    expect(native.calls).toContain('stop');
  });

  it('espera enquanto outra tela usa o scanner', async () => {
    const f = fakeService(() => round(0));
    f.setLive({ status: 'RUNNING', snapshot: null });
    claimScanner('trip');
    const { deps } = makeDeps(null, { t: 0 });
    await startMonitoring(f.service, deps);
    await flush();
    expect(f.reads).toHaveLength(0);
    await stopMonitoring();
  });

  it('carro desligado (sem resposta válida) encerra sozinho', async () => {
    const f = fakeService(() => ({
      snapshot: {
        at: 1,
        readings: { VEHICLE_SPEED: { status: 'NO_DATA', at: 1, origin: 'REAL' } },
      },
      mil: null,
      stop: null,
    }));
    const ticks = { t: 0 };
    const { deps, ended } = makeDeps(null, ticks);
    await startMonitoring(f.service, deps);
    await monitorHeadlessTask();
    expect(ended).toEqual(['NO_DATA']);
    expect(ticks.t).toBeGreaterThanOrEqual(NO_DATA_STOP_MS);
  });

  it('o botão "Parar" da notificação encerra sem avisar de novo', async () => {
    const f = fakeService(() => round(0, 90));
    const native = fakeNative();
    const { deps, ended } = makeDeps(native.mod, { t: 0 });
    await startMonitoring(f.service, deps);
    const task = monitorHeadlessTask();
    native.fire('notification');
    await task;
    expect(getMonitorState()).toEqual({ status: 'OFF', lastEnd: 'NOTIFICATION' });
    expect(ended).toEqual([]);
    expect(native.calls).not.toContain('stop');
  });

  it('Android recusou o serviço: não lê nada', async () => {
    const f = fakeService(() => round(0));
    const native = fakeNative();
    native.mod.start = () => Promise.reject(new Error('ForegroundServiceStartNotAllowed'));
    const { deps } = makeDeps(native.mod, { t: 0 });
    expect(await startMonitoring(f.service, deps)).toBe('START_FAILED');
    expect(f.reads).toHaveLength(0);
  });

  it('pré-compra: não começa, e para sem aviso se a inspeção começar no meio', async () => {
    const f = fakeService(() => round(0, 90));
    const { deps, ended } = makeDeps(null, { t: 0 });
    f.setInspecting(true);
    expect(await startMonitoring(f.service, deps)).toBe('NOT_CONNECTED');
    expect(f.reads).toEqual([]);
    f.setInspecting(false);
    expect(await startMonitoring(f.service, deps)).toBe('STARTED');
    f.setInspecting(true);
    await monitorHeadlessTask();
    const reads = f.reads.length;
    expect(getMonitorState()).toEqual({ status: 'OFF', lastEnd: 'USER' });
    await new Promise((r) => setTimeout(r, 10));
    expect(f.reads).toHaveLength(reads);
    expect(ended).toEqual([]);
  });

  it('queda no caminho: reconecta e continua a mesma sessão', async () => {
    const f = fakeService(() => round(80, 90));
    const { deps, ended } = makeDeps(null, { t: 0 });
    let tries = 0;
    deps.reconnect = () => {
      if (++tries < 2) return Promise.resolve(false);
      f.setStep('READY');
      return Promise.resolve(true);
    };
    const ingest = deps.ingest;
    const resumed = new Promise<void>((resolve) => {
      deps.ingest = (...args) => {
        ingest(...args);
        if (tries === 2) resolve();
      };
    });
    await startMonitoring(f.service, deps, true);
    await flush();
    const before = f.reads.length;
    f.setStep('ERROR');
    await resumed;
    expect(tries).toBe(2);
    expect(f.reads.length).toBeGreaterThan(before);
    const st = getMonitorState();
    expect(st.status === 'RUNNING' && st.reconnecting).toBeFalsy();
    expect(st.status).toBe('RUNNING');
    expect(ended).toEqual([]);
    await stopMonitoring();
  });

  it('sem conseguir voltar, encerra e avisa uma vez', async () => {
    const f = fakeService(() => round(80, 90));
    const { deps, ended } = makeDeps(null, { t: 0 });
    let tries = 0;
    deps.reconnect = () => Promise.resolve(++tries < 0);
    await startMonitoring(f.service, deps, true);
    await flush();
    f.setStep('ERROR');
    await monitorHeadlessTask();
    expect(tries).toBe(RECONNECT_DELAYS_MS.length);
    expect(ended).toEqual(['DISCONNECTED']);
  });

  it('carro desligado não é retomado nem gera aviso quando ligou sozinho', async () => {
    const f = fakeService(() => round(0, 90));
    const { deps, ended } = makeDeps(null, { t: 0 });
    const reconnect = jest.fn(() => Promise.resolve(true));
    deps.reconnect = reconnect;
    await startMonitoring(f.service, deps, true);
    await flush();
    f.setStep('ERROR', 'VEHICLE_OFF');
    await monitorHeadlessTask();
    expect(reconnect).not.toHaveBeenCalled();
    expect(getMonitorState()).toEqual({ status: 'OFF', lastEnd: 'NO_DATA' });
    expect(ended).toEqual([]);
  });

  it('rodadas perdidas para outra leitura não contam como carro desligado', async () => {
    const f = fakeService(() => null);
    const ticks = { t: 0 };
    const { deps } = makeDeps(null, ticks);
    await startMonitoring(f.service, deps);
    await new Promise((r) => setTimeout(r, 50));
    expect(ticks.t).toBeGreaterThan(NO_DATA_STOP_MS * 2);
    expect(getMonitorState().status).toBe('RUNNING');
    await stopMonitoring();
  });
});
