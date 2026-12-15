import {
  assessDiagnostic,
  type ConnectionErrorCode,
  type ConnectionState,
  type DeviceCandidate,
  type DiagnosticResult,
  type EcuRequestId,
  type ExecutionStatus,
  type QueryStatus,
} from '@carcheck/obd-core';

import type { ObdService, ObdViewState } from '../ObdService';
import {
  DIAGNOSTIC_REQUESTS,
  readingFor,
  type DemoFailurePoint,
  type DemoScenario,
} from './scenarios';

export interface Scheduler {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  now(): number;
}

const defaultScheduler: Scheduler = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  now: () => Date.now(),
};

const DEMO_DEVICES: DeviceCandidate[] = [
  { id: 'demo-obdii', name: 'OBDII (simulado)' },
  { id: 'demo-fone', name: 'Fone de ouvido (simulado)' },
];

const RULES_VERSION = 'm1-avaliacao-3d';

/**
 * Serviço de demonstração do M1: percorre os estados reais de conexão e diagnóstico com
 * dados fictícios marcados como SIMULATED. Não envia nada a lugar nenhum. Será substituído
 * pela sessão do obd-core sobre o simulador de bytes brutos no M2.
 */
export class DemoObdService implements ObdService {
  private state: ObdViewState = {
    mode: 'DEMO',
    origin: 'SIMULATED',
    connection: { step: 'IDLE' },
    diagnostic: { status: 'IDLE' },
    lastResult: null,
  };
  private readonly listeners = new Set<() => void>();
  private pending: unknown = null;
  private device: DeviceCandidate | null = null;
  private startedAt: number | null = null;

  constructor(
    private readonly scenario: DemoScenario,
    private readonly options: { stepMs?: number; scheduler?: Scheduler; isDev?: boolean } = {},
  ) {
    // Segunda barreira, além de createObdService: a demonstração não nasce fora do desenvolvimento.
    if (!(options.isDev ?? __DEV__)) {
      throw new Error('DemoObdService só pode ser usado em build de desenvolvimento (D8).');
    }
  }

  getState = (): ObdViewState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  startScan(): void {
    this.clearPending();
    this.setConnection({ step: 'SCANNING' });
    this.after(() => {
      if (this.fails('SCAN')) return;
      this.setConnection({ step: 'DEVICE_FOUND', devices: DEMO_DEVICES });
    });
  }

  connect(deviceId: string): void {
    const device = DEMO_DEVICES.find((d) => d.id === deviceId);
    if (!device) return;
    this.clearPending();
    this.device = device;
    this.after(() => {
      if (this.fails('CONNECT') || device.id !== 'demo-obdii') {
        this.fail('ADAPTER_INCOMPATIBLE');
        return;
      }
      this.setConnection({ step: 'LINK_CONNECTED', device });
      this.after(() => {
        if (this.fails('ADAPTER')) return;
        this.setConnection({
          step: 'ADAPTER_RESPONDING',
          device,
          adapter: { reportedId: 'ELM327 v1.5 (simulado)', supportsVoltage: true },
        });
        this.after(() => {
          if (this.fails('ECU')) return;
          this.setConnection({ step: 'ECU_RESPONDING', device, protocol: 'ISO 15765-4 (CAN)' });
          this.after(() => {
            this.setConnection({
              step: 'READY',
              device,
              capabilities: {
                protocol: 'ISO 15765-4 (CAN)',
                supportedRequests: DIAGNOSTIC_REQUESTS,
              },
            });
          });
        });
      });
    });
  }

  runDiagnostic(): void {
    if (this.state.connection.step !== 'READY') return;
    this.clearPending();
    const startedAt = this.now();
    this.startedAt = startedAt;
    const done: EcuRequestId[] = [];
    const total = DIAGNOSTIC_REQUESTS.length;

    const next = () => {
      const current = DIAGNOSTIC_REQUESTS[done.length];
      if (current === undefined) {
        this.finish(startedAt, done, 'COMPLETED');
        return;
      }
      this.setDiagnostic({ status: 'RUNNING', progress: { done: done.length, total, current } });
      this.after(() => {
        if (this.scenario.failure?.at === 'DIAGNOSTIC' && done.length === 4) {
          const { code } = this.scenario.failure;
          const result = this.buildResult(startedAt, done, 'FAILED');
          this.state = {
            ...this.state,
            connection: { step: 'ERROR', code, recoverable: true },
            diagnostic: { status: 'FAILED', code, result },
            lastResult: result,
          };
          this.emit();
          return;
        }
        done.push(current);
        next();
      });
    };
    this.setDiagnostic({ status: 'RUNNING', progress: { done: 0, total, current: null } });
    next();
  }

  cancel(): void {
    const { diagnostic, connection } = this.state;
    this.clearPending();
    if (diagnostic.status === 'RUNNING') {
      const done = DIAGNOSTIC_REQUESTS.slice(0, diagnostic.progress.done);
      this.finish(this.startedAt ?? this.now(), done, 'CANCELLED');
      return;
    }
    if (connection.step !== 'READY' && connection.step !== 'IDLE') {
      this.setConnection({ step: 'IDLE' });
    }
  }

  disconnect(): void {
    this.clearPending();
    this.device = null;
    this.state = { ...this.state, connection: { step: 'IDLE' }, diagnostic: { status: 'IDLE' } };
    this.emit();
  }

  dispose(): void {
    this.clearPending();
    this.listeners.clear();
  }

  private finish(startedAt: number, done: EcuRequestId[], execution: ExecutionStatus): void {
    const result = this.buildResult(startedAt, done, execution);
    this.state = { ...this.state, diagnostic: { status: 'DONE', result }, lastResult: result };
    this.emit();
  }

  private buildResult(
    startedAt: number,
    done: EcuRequestId[],
    execution: ExecutionStatus,
  ): DiagnosticResult {
    const at = this.now();
    const s = this.scenario;
    const status = (r: EcuRequestId): QueryStatus => s.queryStatus?.[r] ?? 'ANSWERED';
    const queries = done.map((request) => ({ request, status: status(request) }));
    const answered = (r: EcuRequestId) => done.includes(r) && status(r) === 'ANSWERED';

    // Só aparecem códigos de consultas que de fato responderam.
    const dtcs = s.dtcs
      .map((d) => ({
        ...d,
        states: d.states.filter((st) =>
          answered(
            st === 'STORED' ? 'STORED_DTCS' : st === 'PENDING' ? 'PENDING_DTCS' : 'PERMANENT_DTCS',
          ),
        ),
      }))
      .filter((d) => d.states.length > 0);

    const mil: DiagnosticResult['mil'] = answered('MONITOR_STATUS')
      ? {
          status: 'OK',
          value: {
            on: s.milOn,
            dtcCount: s.dtcs.filter((d) => d.states.includes('STORED')).length,
          },
          unit: 'none',
          kind: 'MEASURED',
          at,
          origin: 'SIMULATED',
          ecu: '7E8',
          raw: 'SIMULADO',
        }
      : { status: 'NOT_REQUESTED', at: null, origin: 'SIMULATED' };

    const readings: DiagnosticResult['readings'] = {};
    for (const request of ['COOLANT_TEMP', 'ENGINE_RPM', 'CONTROL_MODULE_VOLTAGE'] as const) {
      readings[request] = (done.includes(request) ? readingFor(s, request, at) : undefined) ?? {
        status: 'NOT_REQUESTED',
        at: null,
        origin: 'SIMULATED',
      };
    }

    const planned = [...DIAGNOSTIC_REQUESTS];
    return {
      id: `demo-${at}`,
      origin: 'SIMULATED',
      rulesVersion: RULES_VERSION,
      startedAt,
      finishedAt: at,
      planned,
      queries,
      assessment: assessDiagnostic({ planned, queries, dtcs, mil, execution }),
      systemsNotQueried: (['ABS', 'AIRBAG', 'TRANSMISSION', 'BODY'] as const).map((system) => ({
        system,
        reason: 'OUT_OF_SCOPE' as const,
      })),
      mil,
      dtcs,
      readings,
      limitations: [...s.limitations],
    };
  }

  private fails(point: DemoFailurePoint): boolean {
    const failure = this.scenario.failure;
    if (failure?.at !== point) return false;
    this.fail(failure.code);
    return true;
  }

  private fail(code: ConnectionErrorCode): void {
    this.setConnection({ step: 'ERROR', code, recoverable: true });
  }

  private setConnection(connection: ConnectionState): void {
    this.state = { ...this.state, connection };
    this.emit();
  }

  private setDiagnostic(diagnostic: ObdViewState['diagnostic']): void {
    this.state = { ...this.state, diagnostic };
    this.emit();
  }

  private after(fn: () => void): void {
    this.pending = this.scheduler.setTimeout(() => {
      this.pending = null;
      fn();
    }, this.options.stepMs ?? 700);
  }

  private clearPending(): void {
    if (this.pending !== null) this.scheduler.clearTimeout(this.pending);
    this.pending = null;
  }

  private now(): number {
    return this.scheduler.now();
  }

  private get scheduler(): Scheduler {
    return this.options.scheduler ?? defaultScheduler;
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }
}
