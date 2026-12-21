import { decodeSupportedPids } from '../decoder/obd';
import { familyFromDescription, parseFrames } from '../decoder/frames';
import { DEFAULT_TIMEOUTS, Elm327Protocol, type ProtocolTimeouts } from '../elm327/protocol';
import { CommandQueue } from '../elm327/queue';
import type { ClearOutcome } from '../diagnostic/clear';
import type { ProbeOutcome } from '../diagnostic/probe';
import { runDiagnostic, type EngineContext, type EngineOutcome } from '../diagnostic/engine';
import { readFreezeFrame, type FreezeFrameOutcome } from '../diagnostic/freezeFrame';
import { readMonitorTests, type MonitorTestsOutcome } from '../diagnostic/monitorTests';
import { readTripSample, type TripSampleOutcome } from '../diagnostic/trip';
import { readLiveSnapshot, type LiveOutcome, type LiveRoundPlan } from '../diagnostic/live';
import type {
  AdapterProfile,
  ConnectionErrorCode,
  ConnectionState,
  DataOrigin,
  DeviceCandidate,
  DiagnosticProgress,
  EcuRequestId,
} from '../model/types';
import { CommandPolicy, ECU_REQUESTS } from '../policy/commands';
import { safetySessionStatus, type SafetySessionStatus } from '../policy/compatibility';
import {
  canReadTransport,
  errorCodeOf,
  isOfflineOrigin,
  type Cancel,
  type CancelToken,
  type Clock,
  type Transport,
  type Unsubscribe,
} from '../transport/types';

/** Uma leitura de tensão do ATRV. UNAVAILABLE: sem resposta válida (ex.: clone sem ATRV). */
export type VoltageOutcome =
  | { status: 'OK'; volts: number; at: number; origin: DataOrigin }
  | { status: 'UNAVAILABLE'; at: number }
  | { status: 'CANCELLED' }
  | { status: 'CONNECTION_LOST' };

interface ReadyContext {
  profile: AdapterProfile;
  profileReadAt: number;
  protocolDescription: string | null;
  supportedPids: Set<number>;
}

/**
 * Sessão OBD (plano técnico, seção 7.7): conexão em etapas que não pulam umas às outras
 * e verificação. A origem dos dados vem do transporte.
 */
/** Tempo de inatividade exclusivamente da sessão offline. Perfil físico permanece bloqueado. */
export const OFFLINE_IDLE_TIMEOUT_MS = 60_000;
export const EXPERIMENTAL_SESSION_TIMEOUT_MS = 120_000;

export class ObdSession {
  private current: ConnectionState = { step: 'IDLE' };
  private readonly listeners = new Set<(s: ConnectionState) => void>();
  private devices: DeviceCandidate[] = [];
  private queue: CommandQueue | null = null;
  private protocol: Elm327Protocol | null = null;
  private ready: ReadyContext | null = null;
  private busy = false;
  private generation = 0;
  private stopping = false;
  private disposed = false;
  private cleanup: Promise<void> = Promise.resolve();
  private cleanupFailed = false;
  private idleTimer: Cancel | null = null;
  private experimentalTimer: Cancel | null = null;
  private purchaseReadOnly = false;
  private readonly offTransport: Unsubscribe;

  constructor(
    private readonly transport: Transport,
    private readonly clock: Clock,
    private readonly timeouts: ProtocolTimeouts = DEFAULT_TIMEOUTS,
  ) {
    this.offTransport = transport.onStateChange((state) => {
      if (
        state === 'DISCONNECTED' &&
        !this.stopping &&
        !this.disposed &&
        this.current.step !== 'IDLE' &&
        this.current.step !== 'ERROR' &&
        !this.busy
      ) {
        this.fail('CONNECTION_LOST');
      }
    });
  }

  get origin() {
    return this.transport.origin;
  }

  safetyStatus(): SafetySessionStatus {
    return safetySessionStatus(
      this.current,
      this.origin,
      this.stopping,
      this.transport.physicalReadAccess?.available === true,
    );
  }

  authorizeExperimentalRead(): boolean {
    return this.transport.physicalReadAccess?.authorize() ?? false;
  }

  restrictToPurchaseReadOnly(): boolean {
    if (this.busy || this.stopping || this.disposed) return false;
    this.purchaseReadOnly = true;
    this.queue?.restrictToReadOnly();
    return true;
  }

  state(): ConnectionState {
    return this.current;
  }

  subscribe(listener: (s: ConnectionState) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async scan(): Promise<DeviceCandidate[]> {
    if (!canReadTransport(this.transport)) {
      this.fail('ADAPTER_NOT_VALIDATED');
      return [];
    }
    if (this.busy || this.stopping || this.disposed || this.current.step === 'READY') return [];
    const generation = this.generation;
    this.busy = true;
    this.clearIdleTimer();
    try {
      await this.cleanup;
      if (generation !== this.generation) return [];
      if (this.cleanupFailed) {
        this.set({ step: 'ERROR', code: 'CONNECTION_LOST', recoverable: true });
        return [];
      }
      this.set({ step: 'SCANNING' });
      const devices = await this.transport.scan();
      if (generation !== this.generation) return [];
      if (this.cleanupFailed) {
        this.set({ step: 'ERROR', code: 'CONNECTION_LOST', recoverable: true });
        return [];
      }
      this.devices = devices;
      if (devices.length === 0) this.fail('NO_DEVICE_FOUND');
      else this.set({ step: 'DEVICE_FOUND', devices });
      return devices;
    } catch (error) {
      if (generation === this.generation) this.fail(errorCodeOf(error, 'NO_DEVICE_FOUND'));
      return [];
    } finally {
      this.busy = false;
      this.armIdleTimer();
    }
  }
  async connect(deviceId: string, token: CancelToken): Promise<ConnectionState> {
    if (!canReadTransport(this.transport)) return this.fail('ADAPTER_NOT_VALIDATED');
    if (this.busy || this.stopping || this.disposed || this.current.step !== 'DEVICE_FOUND')
      return this.current;
    const device = this.devices.find((d) => d.id === deviceId);
    if (!device) return this.fail('NO_DEVICE_FOUND');
    const generation = this.generation;
    this.busy = true;
    this.clearIdleTimer();
    try {
      await this.cleanup;
      if (generation !== this.generation) return this.current;
      try {
        await this.transport.connect(deviceId);
      } catch (error) {
        if (generation !== this.generation) return this.current;
        return this.fail(errorCodeOf(error, 'ADAPTER_INCOMPATIBLE'));
      }
      if (generation !== this.generation) {
        await this.transport.disconnect().catch(() => undefined);
        return this.current;
      }
      if (token.cancelled) return this.abortConnect();
      this.set({ step: 'LINK_CONNECTED', device });
      if (this.origin === 'REAL') {
        this.experimentalTimer?.();
        this.experimentalTimer = this.clock.schedule(EXPERIMENTAL_SESSION_TIMEOUT_MS, () => {
          void this.disconnect().catch(() => this.fail('CONNECTION_LOST'));
        });
      }

      this.queue?.close();
      this.queue = new CommandQueue(this.transport, this.clock, this.timeouts.commandMs);
      this.queue.onFault((reason) => {
        if (reason !== 'CLOSED' && !this.busy && !this.stopping && generation === this.generation)
          this.fail('CONNECTION_LOST');
      });
      if (this.purchaseReadOnly) this.queue.restrictToReadOnly();
      this.protocol = new Elm327Protocol(this.queue, this.timeouts);

      const init = await this.protocol.initialize(token);
      if (generation !== this.generation) return this.current;
      if (!init.ok) return init.code === 'CANCELLED' ? this.abortConnect() : this.fail(init.code);
      this.protocol.setResponseContext(init.profile.headersEnabled, null);
      const profileReadAt = this.clock.now();
      this.set({ step: 'ADAPTER_RESPONDING', device, adapter: init.profile });

      // Primeiro pedido à central: o adaptador procura o protocolo.
      const first = await this.protocol.request(
        CommandPolicy.ecu('PIDS_01_20'),
        token,
        this.timeouts.searchMs,
      );
      if (generation !== this.generation) return this.current;
      if (first.kind === 'CANCELLED') return this.abortConnect();
      if (first.kind === 'DISCONNECTED') return this.fail('CONNECTION_LOST');
      if (first.kind === 'TIMEOUT') return this.fail('TIMEOUT');
      if (first.reply.kind !== 'DATA') return this.fail('VEHICLE_NOT_RESPONDING');

      const description = await this.protocol.describeProtocol(token);
      if (generation !== this.generation) return this.current;
      if (description.kind === 'CANCELLED') return this.abortConnect();
      if (description.kind === 'DISCONNECTED') return this.fail('CONNECTION_LOST');
      const protocolDescription = description.kind === 'DESCRIPTION' ? description.text : null;
      const profile: AdapterProfile = {
        ...init.profile,
        supportsProtocolDescription: protocolDescription !== null,
      };
      const family = familyFromDescription(protocolDescription);
      this.protocol.setResponseContext(profile.headersEnabled, family);
      const frames = parseFrames(first.reply.lines, { headers: profile.headersEnabled, family });
      const supported = frames.ok ? decodeSupportedPids(frames.messages, 0x00) : null;
      if (!supported) return this.fail('VEHICLE_NOT_RESPONDING');
      this.set({ step: 'ECU_RESPONDING', device, protocol: protocolDescription });

      // Tabelas seguintes, só se a anterior disser que existem.
      for (const [base, request] of [
        [0x20, 'PIDS_21_40'],
        [0x40, 'PIDS_41_60'],
      ] as const) {
        if (!supported.has(base)) break;
        const r = await this.protocol.request(CommandPolicy.ecu(request), token);
        if (generation !== this.generation) return this.current;
        if (r.kind === 'CANCELLED') return this.abortConnect();
        if (r.kind === 'DISCONNECTED') return this.fail('CONNECTION_LOST');
        if (r.kind !== 'REPLY' || r.reply.kind !== 'DATA') break;
        const parsed = parseFrames(r.reply.lines, { headers: profile.headersEnabled, family });
        const more = parsed.ok ? decodeSupportedPids(parsed.messages, base) : null;
        if (!more) break;
        for (const pid of more) supported.add(pid);
      }

      this.ready = { profile, profileReadAt, protocolDescription, supportedPids: supported };
      if (this.origin === 'REAL' && !(await this.confirmStationary(token))) {
        if (generation !== this.generation) return this.current;
        return this.fail('VEHICLE_NOT_STATIONARY');
      }
      if (generation !== this.generation) return this.current;
      return this.set({
        step: 'READY',
        device,
        capabilities: {
          protocol: protocolDescription,
          supportedRequests: supportedRequests(supported),
        },
      });
    } finally {
      this.busy = false;
      this.armIdleTimer();
    }
  }

  async runDiagnostic(
    token: CancelToken,
    onProgress: (p: DiagnosticProgress) => void,
  ): Promise<EngineOutcome | null> {
    if (
      this.current.step !== 'READY' ||
      !this.ready ||
      !this.protocol ||
      this.busy ||
      this.stopping ||
      this.disposed
    )
      return null;
    const generation = this.generation;
    this.busy = true;
    this.clearIdleTimer();
    try {
      if (this.origin === 'REAL' && !(await this.confirmStationary(token))) {
        if (generation === this.generation) this.fail('VEHICLE_NOT_STATIONARY');
        return null;
      }
      if (generation !== this.generation || !this.ready || !this.protocol) return null;
      const outcome = await runDiagnostic(
        {
          protocol: this.protocol,
          clock: this.clock,
          origin: this.transport.origin,
          ...this.ready,
        },
        token,
        onProgress,
      );
      if (generation !== this.generation) return null;
      if (outcome.error) this.fail(outcome.error);
      return outcome;
    } finally {
      this.busy = false;
      this.armIdleTimer();
    }
  }

  /** Uma rodada de dados ao vivo. Null se não estiver pronto ou se outra leitura estiver em curso. */
  async readLive(token: CancelToken, plan: LiveRoundPlan = 'FULL'): Promise<LiveOutcome | null> {
    if (
      this.current.step !== 'READY' ||
      !this.ready ||
      !this.protocol ||
      this.busy ||
      this.stopping ||
      this.disposed
    )
      return null;
    const generation = this.generation;
    this.busy = true;
    this.clearIdleTimer();
    try {
      const outcome = await readLiveSnapshot(
        {
          protocol: this.protocol,
          clock: this.clock,
          origin: this.transport.origin,
          ...this.ready,
        },
        token,
        plan,
      );
      if (generation !== this.generation) return null;
      if (outcome.stop === 'CONNECTION_LOST') this.fail('CONNECTION_LOST');
      else if (
        this.origin === 'REAL' &&
        (outcome.stop === 'MOVING' || outcome.stop === 'SPEED_UNAVAILABLE')
      )
        this.fail('VEHICLE_NOT_STATIONARY');
      return outcome;
    } finally {
      this.busy = false;
      this.armIdleTimer();
    }
  }

  /** Operação suspensa pelo Safety Engine, independentemente do contexto. */
  async clearTroubleCodes(_token: CancelToken): Promise<ClearOutcome | null> {
    return null;
  }

  /** A descoberta proprietária está suspensa até validação de escopo. */
  async probeModules(_token: CancelToken): Promise<ProbeOutcome | null> {
    return null;
  }
  /** Foto da falha (modo 02, ADR 0013). Null se não estiver pronto ou ocupado. */
  async readFreezeFrame(token: CancelToken): Promise<FreezeFrameOutcome | null> {
    return this.exclusive((ctx) => readFreezeFrame(ctx, token), token);
  }

  /** Autotestes da central (modo 06, ADR 0013), só com o carro parado. */
  async readMonitorTests(token: CancelToken): Promise<MonitorTestsOutcome | null> {
    return this.exclusive((ctx) => readMonitorTests(ctx, token), token);
  }

  /** Uma rodada de leituras para o consumo, com o carro andando (ADR 0016). */
  async readTripSample(token: CancelToken): Promise<TripSampleOutcome | null> {
    if (this.origin === 'REAL') return null;
    return this.exclusive((ctx) => readTripSample(ctx, token), token);
  }

  private async exclusive<T extends { status: string }>(
    run: (ctx: EngineContext) => Promise<T>,
    token: CancelToken,
  ): Promise<T | null> {
    if (
      this.current.step !== 'READY' ||
      !this.ready ||
      !this.protocol ||
      this.busy ||
      this.stopping ||
      this.disposed
    )
      return null;
    const generation = this.generation;
    this.busy = true;
    this.clearIdleTimer();
    try {
      if (this.origin === 'REAL' && !(await this.confirmStationary(token))) {
        if (generation === this.generation) this.fail('VEHICLE_NOT_STATIONARY');
        return null;
      }
      if (generation !== this.generation || !this.ready || !this.protocol) return null;
      const outcome = await run({
        protocol: this.protocol,
        clock: this.clock,
        origin: this.transport.origin,
        ...this.ready,
      });
      if (generation !== this.generation) return null;
      if (outcome.status === 'CONNECTION_LOST') this.fail('CONNECTION_LOST');
      return outcome;
    } finally {
      this.busy = false;
      this.armIdleTimer();
    }
  }

  /**
   * Uma leitura da tensão no conector (ATRV, já na allowlist), para o teste de bateria e
   * partida. Null se não estiver pronto ou se outra leitura estiver em curso.
   */
  async readBatteryVoltage(token: CancelToken): Promise<VoltageOutcome | null> {
    if (
      this.current.step !== 'READY' ||
      !this.protocol ||
      this.busy ||
      this.stopping ||
      this.disposed
    )
      return null;
    const generation = this.generation;
    this.busy = true;
    this.clearIdleTimer();
    try {
      if (this.origin === 'REAL' && !(await this.confirmStationary(token))) {
        if (generation === this.generation) this.fail('VEHICLE_NOT_STATIONARY');
        return null;
      }
      if (generation !== this.generation || !this.protocol) return null;
      const r = await this.protocol.readVoltage(token);
      if (generation !== this.generation) return null;
      const at = this.clock.now();
      if (r.kind === 'CANCELLED') return { status: 'CANCELLED' };
      if (r.kind === 'DISCONNECTED') {
        this.fail('CONNECTION_LOST');
        return { status: 'CONNECTION_LOST' };
      }
      if (r.kind === 'VOLTAGE' && r.volts !== null)
        return { status: 'OK', volts: r.volts, at, origin: this.transport.origin };
      return { status: 'UNAVAILABLE', at };
    } finally {
      this.busy = false;
      this.armIdleTimer();
    }
  }

  /** Encerra a sessão e invalida resultados de operações em curso. */
  async disconnect(): Promise<void> {
    if (this.stopping) return this.cleanup;
    this.generation++;
    this.stopping = true;
    this.transport.physicalReadAccess?.revoke();
    this.clearExperimentalTimer();
    this.clearIdleTimer();
    this.queue?.close();
    this.queue = null;
    this.protocol = null;
    this.ready = null;
    this.devices = [];
    this.set({ step: 'IDLE' });
    this.cleanup = this.cleanup.then(() => this.transport.disconnect());
    try {
      await this.cleanup;
      this.purchaseReadOnly = false;
      this.cleanupFailed = false;
    } catch (error) {
      this.cleanupFailed = true;
      this.cleanup = Promise.resolve();
      throw error;
    } finally {
      this.stopping = false;
      if (this.cleanupFailed)
        this.set({ step: 'ERROR', code: 'CONNECTION_LOST', recoverable: true });
      else this.set({ step: 'IDLE' });
    }
  }

  async close(): Promise<void> {
    this.disposed = true;
    this.offTransport();
    try {
      await this.disconnect();
    } finally {
      this.listeners.clear();
    }
  }

  private abortConnect(): ConnectionState {
    this.transport.physicalReadAccess?.revoke();
    this.clearExperimentalTimer();
    this.queue?.close();
    this.queue = null;
    this.protocol = null;
    this.ready = null;
    this.cleanup = this.transport.disconnect().catch(() => {
      this.cleanupFailed = true;
    });
    return this.set({ step: 'IDLE' });
  }

  private fail(code: ConnectionErrorCode): ConnectionState {
    this.transport.physicalReadAccess?.revoke();
    this.clearExperimentalTimer();
    this.clearIdleTimer();
    this.ready = null;
    this.protocol = null;
    this.queue?.close();
    this.queue = null;
    const failed = this.set({
      step: 'ERROR',
      code,
      recoverable: code !== 'TRANSPORT_UNAVAILABLE' && code !== 'ADAPTER_NOT_VALIDATED',
    });
    if (isOfflineOrigin(this.origin) || this.origin === 'REAL')
      this.cleanup = this.cleanup
        .then(() => this.transport.disconnect())
        .catch(() => {
          this.cleanupFailed = true;
        });
    return failed;
  }

  private clearExperimentalTimer(): void {
    this.experimentalTimer?.();
    this.experimentalTimer = null;
  }

  private async confirmStationary(token: CancelToken): Promise<boolean> {
    if (!this.ready || !this.protocol || token.cancelled || !canReadTransport(this.transport))
      return false;
    const outcome = await readLiveSnapshot(
      {
        protocol: this.protocol,
        clock: this.clock,
        origin: this.origin,
        ...this.ready,
      },
      token,
      'SPEED_ONLY',
    );
    const speed = outcome.snapshot.readings.VEHICLE_SPEED;
    return !token.cancelled && speed?.status === 'OK' && speed.value === 0;
  }

  private clearIdleTimer(): void {
    this.idleTimer?.();
    this.idleTimer = null;
  }

  private armIdleTimer(): void {
    this.clearIdleTimer();
    if (this.busy || this.stopping || this.disposed || this.current.step !== 'READY') return;
    if (!canReadTransport(this.transport)) return;
    const timeout = this.origin === 'REAL' ? 30_000 : OFFLINE_IDLE_TIMEOUT_MS;
    this.idleTimer = this.clock.schedule(timeout, () => {
      this.idleTimer = null;
      void this.disconnect().catch(() => this.fail('CONNECTION_LOST'));
    });
  }
  private set(state: ConnectionState): ConnectionState {
    this.current = state;
    for (const listener of this.listeners) listener(state);
    return state;
  }
}

const PID_REQUESTS: [EcuRequestId, number][] = (
  Object.entries(ECU_REQUESTS) as [EcuRequestId, string][]
)
  .filter(([, text]) => text.startsWith('01') && text !== '0100')
  .map(([id, text]) => [id, Number.parseInt(text.slice(2), 16)]);

function supportedRequests(supported: ReadonlySet<number>): EcuRequestId[] {
  const ids: EcuRequestId[] = ['PIDS_01_20'];
  for (const [id, pid] of PID_REQUESTS) if (supported.has(pid)) ids.push(id);
  return [...ids, 'STORED_DTCS', 'PENDING_DTCS', 'PERMANENT_DTCS'];
}
