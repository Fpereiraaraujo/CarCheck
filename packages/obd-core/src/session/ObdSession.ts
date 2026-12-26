import { decodeSupportedPids } from '../decoder/obd';
import { readExpanded, type ExpandedOutcome } from '../diagnostic/expandedRead';
import {
  EXPANDED_PID_SPECS,
  expandedSupport,
  validatedPidSupportMap,
  type ExpandedPidId,
} from '../diagnostic/expandedCatalog';
import { familyFromDescription, parseFrames } from '../decoder/frames';
import {
  buildExpandedPilotEvidence,
  type ExpandedPilotEvidence,
  type PilotMap,
} from '../diagnostic/expandedPilot';
import { DEFAULT_TIMEOUTS, Elm327Protocol, type ProtocolTimeouts } from '../elm327/protocol';
import { SessionGuard } from '../elm327/guard';
import { CommandQueue } from '../elm327/queue';
import { clearTroubleCodes, type ClearOutcome } from '../diagnostic/clear';
import {
  probeKLine,
  probeModules,
  type KLineProbeOutcome,
  type ProbeModuleId,
  type ProbeOutcome,
} from '../diagnostic/probe';
import {
  clearModuleCodes,
  readModuleCodes,
  type ModuleClearOutcome,
  type ModuleProtocol,
  type ModuleReadOutcome,
} from '../diagnostic/moduleCodes';
import { runDiagnostic, type EngineContext, type EngineOutcome } from '../diagnostic/engine';
import { readFreezeFrame, type FreezeFrameOutcome } from '../diagnostic/freezeFrame';
import { readMonitorTests, type MonitorTestsOutcome } from '../diagnostic/monitorTests';
import { readSpeedSample, readTripSample, type TripSampleOutcome } from '../diagnostic/trip';
import { readWatchRound, type WatchOutcome } from '../diagnostic/watch';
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
import {
  errorCodeOf,
  TransportError,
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
  /** Centrais que responderam ao conectar. */
  ecus: ReadonlySet<string>;
  responders: number;
  expandedPilot: ExpandedPilotEvidence;
}

/** Prazo para o Bluetooth abrir. Os scanners lentos levam até uns 25 s, com nova tentativa. */
export const LINK_TIMEOUT_MS = 45_000;

/**
 * Sessão OBD (plano técnico, seção 7.7): conexão em etapas que não pulam umas às outras
 * e verificação. A origem dos dados vem do transporte.
 */
export class ObdSession {
  private current: ConnectionState = { step: 'IDLE' };
  private readonly listeners = new Set<(s: ConnectionState) => void>();
  private devices: DeviceCandidate[] = [];
  private queue: CommandQueue | null = null;
  private protocol: Elm327Protocol | null = null;
  private ready: ReadyContext | null = null;
  private busy = false;
  private purchaseReadOnly = false;
  private modulesBlocked = false;
  private expandedReal = false;
  /** Tentativa de conexão em curso: a próxima espera ela terminar de verdade. */
  private attempt: Promise<void> = Promise.resolve();
  /** Fechamento do Bluetooth depois de um erro: a próxima conexão espera ele terminar. */
  private closing: Promise<void> = Promise.resolve();
  private readonly offTransport: Unsubscribe;

  constructor(
    private readonly transport: Transport,
    private readonly clock: Clock,
    private readonly timeouts: ProtocolTimeouts = DEFAULT_TIMEOUTS,
  ) {
    this.offTransport = transport.onStateChange((state) => {
      if (
        state === 'DISCONNECTED' &&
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

  restrictToPurchaseReadOnly(): boolean {
    if (this.busy) return false;
    this.purchaseReadOnly = true;
    this.queue?.restrictToReadOnly();
    return true;
  }

  /**
   * Fecha, sem volta nesta sessão, tudo que fala com airbag, ABS e câmbio: descoberta, leitura e
   * apagar (ADR 0026). A versão da loja usa isto; a fila também recusa esses comandos.
   */
  blockModules(): void {
    this.modulesBlocked = true;
    this.queue?.blockModules();
  }

  /**
   * Libera nesta sessão a leitura expandida no scanner real (ADR 0104). Desligada por padrão; a
   * versão da loja (`blockModules`) e a inspeção de compra continuam recusando.
   */
  allowExpandedReal(): void {
    this.expandedReal = true;
    this.queue?.allowExpandedReal();
  }

  state(): ConnectionState {
    return this.current;
  }

  subscribe(listener: (s: ConnectionState) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async scan(): Promise<DeviceCandidate[]> {
    this.set({ step: 'SCANNING' });
    try {
      this.devices = await this.transport.scan();
    } catch (error) {
      this.fail(errorCodeOf(error, 'NO_DEVICE_FOUND'));
      return [];
    }
    if (this.devices.length === 0) this.fail('NO_DEVICE_FOUND');
    else this.set({ step: 'DEVICE_FOUND', devices: this.devices });
    return this.devices;
  }

  async connect(deviceId: string, token: CancelToken): Promise<ConnectionState> {
    const device = this.devices.find((d) => d.id === deviceId);
    if (!device) return this.fail('NO_DEVICE_FOUND');
    // Cancelou e tentou de novo: a tentativa velha, ao terminar, fecharia o link da nova.
    const previous = this.attempt;
    let release: () => void = () => undefined;
    this.attempt = new Promise<void>((resolve) => (release = resolve));
    await previous;
    if (token.cancelled) {
      release();
      return this.current;
    }
    this.busy = true;
    try {
      await this.closing;
      try {
        await this.openLink(deviceId);
      } catch (error) {
        return this.fail(errorCodeOf(error, 'ADAPTER_INCOMPATIBLE'));
      }
      if (token.cancelled) return this.abortConnect();
      this.set({ step: 'LINK_CONNECTED', device });

      this.queue?.close();
      this.queue = new CommandQueue(this.transport, this.clock, this.timeouts.commandMs);
      if (this.purchaseReadOnly) this.queue.restrictToReadOnly();
      if (this.modulesBlocked) this.queue.blockModules();
      if (this.expandedReal) this.queue.allowExpandedReal();
      this.protocol = new Elm327Protocol(this.queue, this.timeouts);

      const init = await this.protocol.initialize(token);
      if (!init.ok) return init.code === 'CANCELLED' ? this.abortConnect() : this.fail(init.code);
      const profileReadAt = this.clock.now();
      this.set({ step: 'ADAPTER_RESPONDING', device, adapter: init.profile });

      // Primeiro pedido à central: o adaptador procura o protocolo.
      const first = await this.protocol.request(
        CommandPolicy.ecu('PIDS_01_20'),
        token,
        this.timeouts.searchMs,
      );
      if (first.kind === 'CANCELLED') return this.abortConnect();
      if (first.kind === 'DISCONNECTED') return this.fail('CONNECTION_LOST');
      if (first.kind === 'TIMEOUT') return this.fail('TIMEOUT');
      if (first.reply.kind !== 'DATA') return this.fail('VEHICLE_NOT_RESPONDING');

      const description = await this.protocol.describeProtocol(token);
      if (description.kind === 'CANCELLED') return this.abortConnect();
      if (description.kind === 'DISCONNECTED') return this.fail('CONNECTION_LOST');
      const protocolDescription = description.kind === 'DESCRIPTION' ? description.text : null;
      const profile: AdapterProfile = {
        ...init.profile,
        supportsProtocolDescription: protocolDescription !== null,
      };
      const family = familyFromDescription(protocolDescription);
      const frames = parseFrames(first.reply.lines, { headers: profile.headersEnabled, family });
      const supported = frames.ok ? decodeSupportedPids(frames.messages, 0x00) : null;
      if (!supported) return this.fail('VEHICLE_NOT_RESPONDING');
      const checked = frames.ok ? validatedPidSupportMap(frames.messages, 0x00) : null;
      const pilotMaps: PilotMap[] = [{ base: 0, messages: frames.ok ? frames.messages : [] }];
      const advertised = new Set(checked ?? []);
      const queriedBases = checked ? [0x00] : [];
      this.set({ step: 'ECU_RESPONDING', device, protocol: protocolDescription });

      // Tabelas seguintes, só se a anterior disser que existem.
      for (const [base, request] of [
        [0x20, 'PIDS_21_40'],
        [0x40, 'PIDS_41_60'],
      ] as const) {
        if (!supported.has(base)) break;
        const r = await this.protocol.request(CommandPolicy.ecu(request), token);
        if (r.kind === 'CANCELLED') return this.abortConnect();
        if (r.kind === 'DISCONNECTED') return this.fail('CONNECTION_LOST');
        if (r.kind !== 'REPLY' || r.reply.kind !== 'DATA') break;
        const parsed = parseFrames(r.reply.lines, { headers: profile.headersEnabled, family });
        pilotMaps.push({ base, messages: parsed.ok ? parsed.messages : [] });
        const more = parsed.ok ? decodeSupportedPids(parsed.messages, base) : null;
        if (!more) break;
        const checkedMore = parsed.ok ? validatedPidSupportMap(parsed.messages, base) : null;
        if (checkedMore) {
          queriedBases.push(base);
          for (const pid of checkedMore) advertised.add(pid);
        }
        for (const pid of more) supported.add(pid);
      }

      const expandedPilot = buildExpandedPilotEvidence(profile.headersEnabled, family, pilotMaps);
      const guard = new SessionGuard(this.clock, { headers: profile.headersEnabled, family });
      const ecus = new Set<string>();
      const answers = guard.learn(first.reply.lines);
      for (const m of answers) if (m.ecu !== null) ecus.add(m.ecu);
      this.protocol.protect(guard);
      this.ready = {
        profile,
        profileReadAt,
        protocolDescription,
        supportedPids: supported,
        ecus,
        responders: answers.length,
        expandedPilot,
      };
      return this.set({
        step: 'READY',
        device,
        capabilities: {
          protocol: protocolDescription,
          supportedRequests: supportedRequests(supported),
          pidSupport: { advertised: [...advertised], queriedBases },
          expandedPilot: expandedPilot.readiness,
        },
      });
    } finally {
      this.busy = false;
      release();
    }
  }

  /** Abre o Bluetooth com prazo: o Android às vezes nunca responde ao pedido de conexão. */
  private async openLink(deviceId: string): Promise<void> {
    let expired = false;
    let cancelTimer: Cancel = () => undefined;
    const link = this.transport.connect(deviceId);
    const timeout = new Promise<never>((_, reject) => {
      cancelTimer = this.clock.schedule(LINK_TIMEOUT_MS, () => {
        expired = true;
        reject(new TransportError('ADAPTER_NOT_RESPONDING'));
      });
    });
    try {
      await Promise.race([link, timeout]);
    } catch (error) {
      if (expired) {
        this.closing = this.transport.disconnect().catch(() => undefined);
        // Abriu depois do prazo: ninguém vai usar, então não pode ficar aberto.
        link.then(
          () => (this.busy ? undefined : this.transport.disconnect()),
          () => undefined,
        );
      }
      throw error;
    } finally {
      cancelTimer();
    }
  }

  async runDiagnostic(
    token: CancelToken,
    onProgress: (p: DiagnosticProgress) => void,
  ): Promise<EngineOutcome | null> {
    if (this.current.step !== 'READY' || !this.ready || !this.protocol || this.busy) return null;
    this.busy = true;
    try {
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
      if (!outcome.error) return outcome;
      const state = this.fail(outcome.error);
      return { ...outcome, error: state.step === 'ERROR' ? state.code : outcome.error };
    } finally {
      this.busy = false;
    }
  }

  /** Uma rodada de dados ao vivo. Null se não estiver pronto ou se outra leitura estiver em curso. */
  async readLive(token: CancelToken, plan: LiveRoundPlan = 'FULL'): Promise<LiveOutcome | null> {
    if (this.current.step !== 'READY' || !this.ready || !this.protocol || this.busy) return null;
    this.busy = true;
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
      if (outcome.stop === 'CONNECTION_LOST') this.fail('CONNECTION_LOST');
      return outcome;
    } finally {
      this.busy = false;
    }
  }

  /**
   * Apaga os códigos de falha do motor (modo 04, ADR 0011). Antes, confere motor desligado e
   * carro parado com leituras da allowlist; se não der para confirmar, nada é enviado.
   * Null se não estiver pronto ou se outra leitura estiver em curso.
   */
  async clearTroubleCodes(token: CancelToken): Promise<ClearOutcome | null> {
    if (
      this.purchaseReadOnly ||
      this.current.step !== 'READY' ||
      !this.ready ||
      !this.protocol ||
      this.busy
    )
      return null;
    this.busy = true;
    try {
      const outcome = await clearTroubleCodes(
        {
          protocol: this.protocol,
          clock: this.clock,
          origin: this.transport.origin,
          ...this.ready,
        },
        token,
      );
      if (outcome.status === 'CONNECTION_LOST') this.fail('CONNECTION_LOST');
      return outcome;
    } finally {
      this.busy = false;
    }
  }

  /**
   * Descoberta de ABS, airbag e câmbio (ADR 0012, proposta): só leitura de códigos. Se não der
   * para voltar o cabeçalho ao padrão, a sessão cai para ERROR e pede reconexão (o ATZ da
   * conexão zera tudo).
   */
  async probeModules(token: CancelToken): Promise<ProbeOutcome | null> {
    if (
      this.purchaseReadOnly ||
      this.modulesBlocked ||
      this.current.step !== 'READY' ||
      !this.ready ||
      !this.protocol ||
      this.busy
    )
      return null;
    this.busy = true;
    try {
      const outcome = await probeModules(
        {
          protocol: this.protocol,
          clock: this.clock,
          origin: this.transport.origin,
          ...this.ready,
        },
        token,
      );
      if (outcome.status === 'CONNECTION_LOST') this.fail('CONNECTION_LOST');
      else if ('restored' in outcome && !outcome.restored) this.fail('ADAPTER_NOT_RESPONDING');
      return outcome;
    } finally {
      this.busy = false;
    }
  }

  /** Foto da falha (modo 02, ADR 0013). Null se não estiver pronto ou ocupado. */
  async readFreezeFrame(token: CancelToken): Promise<FreezeFrameOutcome | null> {
    return this.exclusive((ctx) => readFreezeFrame(ctx, token));
  }

  /** Autotestes da central (modo 06, ADR 0013), só com o carro parado. */
  async readMonitorTests(token: CancelToken): Promise<MonitorTestsOutcome | null> {
    return this.exclusive((ctx) => readMonitorTests(ctx, token));
  }

  /** Um parâmetro expandido por vez, com o carro parado (ADRs 0101 e 0104). */
  async readExpanded(token: CancelToken, id: ExpandedPidId): Promise<ExpandedOutcome | null> {
    if (this.purchaseReadOnly) return null;
    const origin = this.transport.origin;
    const realAllowed = origin === 'REAL' && this.expandedReal && !this.modulesBlocked;
    if (origin !== 'SIMULATED' && !realAllowed) return { status: 'REVIEW_REQUIRED' };
    if (this.current.step !== 'READY' || this.busy) return null;
    if (token.cancelled) return { status: 'CANCELLED' };
    if (!Object.prototype.hasOwnProperty.call(EXPANDED_PID_SPECS, id)) return null;
    const support = expandedSupport(id, this.current.capabilities.pidSupport);
    if (support !== 'ADVERTISED')
      return {
        status: 'DONE',
        id,
        reading: {
          status: support === 'UNKNOWN' ? 'NOT_REQUESTED' : 'UNSUPPORTED',
          at: this.clock.now(),
          origin,
        },
      };
    if (!this.ready?.expandedPilot.readiness.candidateIds.includes(id))
      return { status: 'PILOT_INELIGIBLE' };
    return this.exclusive((ctx) => readExpanded(ctx, token, id));
  }

  /** Procura airbag e ABS na linha K (ADR 0012). Sem voltar ao padrão, pede reconexão. */
  async probeKLine(token: CancelToken): Promise<KLineProbeOutcome | null> {
    if (this.purchaseReadOnly || this.modulesBlocked) return null;
    const out = await this.exclusive((ctx) => probeKLine(ctx, token));
    if (out && 'restored' in out && !out.restored) this.fail('ADAPTER_NOT_RESPONDING');
    return out;
  }

  /** Códigos de airbag, ABS ou câmbio (ADR 0018). Sem voltar ao padrão, pede reconexão. */
  async readModuleCodes(
    token: CancelToken,
    module: ProbeModuleId,
  ): Promise<ModuleReadOutcome | null> {
    if (this.purchaseReadOnly || this.modulesBlocked) return null;
    const out = await this.exclusive((ctx) => readModuleCodes(ctx, token, module));
    if (out && 'restored' in out && !out.restored) this.fail('ADAPTER_NOT_RESPONDING');
    return out;
  }

  /** Apaga os códigos de um módulo (ADR 0018), com as conferências de segurança. */
  async clearModuleCodes(
    token: CancelToken,
    module: ProbeModuleId,
    protocol: ModuleProtocol,
  ): Promise<ModuleClearOutcome | null> {
    if (this.purchaseReadOnly || this.modulesBlocked) return null;
    const out = await this.exclusive((ctx) => clearModuleCodes(ctx, token, module, protocol));
    if (out && 'restored' in out && !out.restored) this.fail('ADAPTER_NOT_RESPONDING');
    return out;
  }

  /** Uma rodada de leituras para o consumo, com o carro andando (ADR 0016). */
  async readTripSample(token: CancelToken): Promise<TripSampleOutcome | null> {
    return this.exclusive((ctx) => readTripSample(ctx, token));
  }

  /**
   * Uma rodada do monitoramento em segundo plano (ADR 0019): segue com o carro andando, só
   * leituras do modo 01 da allowlist. Null se não estiver pronto ou ocupado.
   */
  async readWatch(token: CancelToken, slot: number): Promise<WatchOutcome | null> {
    if (this.current.step !== 'READY' || !this.ready || !this.protocol || this.busy) return null;
    this.busy = true;
    try {
      const outcome = await readWatchRound(
        {
          protocol: this.protocol,
          clock: this.clock,
          origin: this.transport.origin,
          ...this.ready,
        },
        token,
        slot,
      );
      if (outcome.stop === 'CONNECTION_LOST') this.fail('CONNECTION_LOST');
      return outcome;
    } finally {
      this.busy = false;
    }
  }

  /** Só a velocidade, para o medidor de desempenho (ADR 0017). */
  async readSpeedSample(token: CancelToken): Promise<TripSampleOutcome | null> {
    return this.exclusive((ctx) => readSpeedSample(ctx, token));
  }

  private async exclusive<T extends { status: string }>(
    run: (ctx: EngineContext) => Promise<T>,
  ): Promise<T | null> {
    if (this.current.step !== 'READY' || !this.ready || !this.protocol || this.busy) return null;
    this.busy = true;
    try {
      const outcome = await run({
        protocol: this.protocol,
        clock: this.clock,
        origin: this.transport.origin,
        ...this.ready,
      });
      if (outcome.status === 'CONNECTION_LOST') this.fail('CONNECTION_LOST');
      return outcome;
    } finally {
      this.busy = false;
    }
  }

  /**
   * Uma leitura da tensão no conector (ATRV, já na allowlist), para o teste de bateria e
   * partida. Null se não estiver pronto ou se outra leitura estiver em curso.
   */
  async readBatteryVoltage(token: CancelToken): Promise<VoltageOutcome | null> {
    if (this.current.step !== 'READY' || !this.protocol || this.busy) return null;
    this.busy = true;
    try {
      const r = await this.protocol.readVoltage(token);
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
    }
  }

  /** Desconecta e volta ao início, mantendo os assinantes. */
  async disconnect(): Promise<void> {
    this.queue?.close();
    this.queue = null;
    this.ready = null;
    await this.transport.disconnect();
    this.purchaseReadOnly = false;
    this.set({ step: 'IDLE' });
  }

  async close(): Promise<void> {
    this.queue?.close();
    this.queue = null;
    this.ready = null;
    this.offTransport();
    await this.transport.disconnect();
    this.set({ step: 'IDLE' });
    this.listeners.clear();
  }

  private abortConnect(): ConnectionState {
    this.queue?.close();
    this.queue = null;
    this.closing = this.transport.disconnect().catch(() => undefined);
    return this.set({ step: 'IDLE' });
  }

  /**
   * Termina em erro e fecha o Bluetooth: sem sessão, ninguém mais pergunta nada ao carro, e um
   * link aberto só gastaria bateria e impediria reconectar (ADR 0024).
   */
  private fail(reported: ConnectionErrorCode): ConnectionState {
    const lost = this.queue?.lostReason;
    const code =
      reported === 'CONNECTION_LOST' &&
      (lost === 'VEHICLE_OFF' || lost === 'BUS_FAULT' || lost === 'ADAPTER_RESET')
        ? lost
        : reported;
    this.ready = null;
    const queue = this.queue;
    this.queue = null;
    const state = this.set({
      step: 'ERROR',
      code,
      recoverable: code !== 'TRANSPORT_UNAVAILABLE',
    });
    if (queue) {
      queue.close();
      this.closing = this.transport.disconnect().catch(() => undefined);
    }
    return state;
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
