import {
  CancelToken,
  DIAGNOSTIC_PLAN,
  LIVE_EXTRA_READINGS,
  LIVE_SLOW_READINGS,
  type Clock,
  type ExpandedOutcome,
  type ExpandedPidId,
  type LiveExtraRequest,
  type ConversationRecorder,
  type DeviceCandidate,
  type LiveRoundPlan,
  type LiveSnapshot,
  type Reading,
  type Trace,
  type ConnectionState,
  type ObdSession,
  type ProbeOutcome,
  type KLineProbeOutcome,
  type FreezeFrameOutcome,
  type MonitorTestsOutcome,
  type TripSampleOutcome,
  type VoltageOutcome,
  type WatchOutcome,
} from '@carcheck/obd-core';

import type { ConversationStore } from './conversationStore';
import { liveMotion } from './motion';
import type {
  ConnectionActivity,
  LiveState,
  ObdService,
  ObdServiceMode,
  ObdViewState,
} from './ObdService';
import { systemClock } from './systemClock';
import { getGarage } from '@/vehicle/vehicle';

/** Intervalo entre rodadas de dados ao vivo. */
export const LIVE_INTERVAL_MS = 100;
/** Sensor extra (ADR 0010) que falha tantas vezes seguidas sai do rodízio até reconectar. */
export const LIVE_EXTRA_MAX_FAILURES = 3;
/** Rodadas seguidas com a sessão ocupada antes de o Ao vivo desistir (~1 s). */
export const LIVE_BUSY_RETRIES = 10;

/**
 * Junta a rodada nova com a anterior: rodadas curtas não leem tudo, então o que não veio
 * agora continua com o último valor. Leitura que falhou agora, mas tinha valor, vira STALE
 * (mostrada apagada, com a hora), nunca zero.
 */
export function mergeLiveSnapshot(prev: LiveSnapshot | null, next: LiveSnapshot): LiveSnapshot {
  const readings: LiveSnapshot['readings'] = { ...prev?.readings };
  for (const [key, reading] of Object.entries(next.readings) as [
    keyof LiveSnapshot['readings'],
    Reading<number>,
  ][]) {
    const before = readings[key];
    if (
      reading.status !== 'OK' &&
      reading.status !== 'UNSUPPORTED' &&
      before &&
      (before.status === 'OK' || before.status === 'STALE')
    ) {
      readings[key] =
        before.status === 'OK'
          ? {
              status: 'STALE',
              lastValue: before.value,
              unit: before.unit,
              lastAt: before.at,
              origin: before.origin,
            }
          : before;
    } else readings[key] = reading;
  }
  return { at: next.at, readings };
}

export interface SessionObdServiceOptions {
  clock?: Clock;
  onDispose?: () => void;
  onFinished?: (state: ObdViewState) => void;
  /** Gravador que envolve o transporte desta sessão (tela "Testar o scanner"). */
  recorder?: ConversationRecorder;
  /** O carro em uso está liberado para a leitura expandida real? (ADR 0104) */
  expandedReal?: () => boolean;
  /** Guarda a última gravação fora da memória (ao parar, a cada CHECKPOINT_STEPS). */
  store?: ConversationStore;
}

/** Durante leituras longas (dados ao vivo), salva a gravação a cada tantos comandos. */
export const CHECKPOINT_STEPS = 200;

/**
 * Adapta a sessão do núcleo (ObdSession) à porta que as telas usam. A origem vem do
 * transporte da sessão; este adaptador nunca a escolhe.
 */
export class SessionObdService implements ObdService {
  private state: ObdViewState;
  private readonly listeners = new Set<() => void>();
  private token: CancelToken | null = null;
  private liveToken: CancelToken | null = null;
  /** Laço de leitura ao vivo em curso (ou o último), para o próximo esperar. */
  private liveRun: Promise<void> = Promise.resolve();
  /** Leitura avulsa em curso (consumo, diário, desempenho): a verificação espera ela acabar. */
  private readRun: Promise<void> = Promise.resolve();
  /** Sensores extras que a tela mostra agora (ADR 0010). */
  private liveExtras: LiveExtraRequest[] = [];
  private readonly extraFailures = new Map<LiveExtraRequest, number>();
  private readonly droppedExtras = new Set<LiveExtraRequest>();
  private readonly offSession: () => void;
  private readonly clock: Clock;
  private lastDevice: DeviceCandidate | null = null;
  private savedSteps = 0;
  private disconnecting = false;
  private use: ConnectionActivity = { at: 0, engineSeen: false };

  constructor(
    private readonly session: ObdSession,
    mode: ObdServiceMode,
    private readonly options: SessionObdServiceOptions = {},
  ) {
    this.clock = options.clock ?? systemClock;
    this.state = {
      mode,
      origin: session.origin,
      connection: session.state(),
      diagnostic: { status: 'IDLE' },
      lastResult: null,
      live: { status: 'IDLE' },
      clear: { status: 'IDLE' },
      adapter: null,
    };
    this.offSession = session.subscribe((connection) => {
      if (connection.step === 'READY') this.use = { at: this.clock.now(), engineSeen: false };
      if ('device' in connection) this.lastDevice = connection.device;
      if (connection.step === 'LINK_CONNECTED') this.update({ connection, adapter: null });
      else if (connection.step === 'ADAPTER_RESPONDING')
        this.update({ connection, adapter: connection.adapter });
      else this.update({ connection });
      if (connection.step !== 'READY') {
        this.liveToken?.cancel();
        if (this.state.checkedNow) this.update({ checkedNow: false });
      }
    });
  }

  getState = (): ObdViewState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  activity = (): ConnectionActivity => this.use;

  /** A pessoa pediu algo ao carro. As leituras dos laços automáticos não contam. */
  private requested(): void {
    this.use = { ...this.use, at: this.clock.now() };
  }

  /** Só sinal positivo conta: rotação 0 ou sem resposta não prova motor ligado. */
  private noteEngine(rpm: number | undefined, speed: number | undefined): void {
    if ((rpm ?? 0) > 0 || (speed ?? 0) > 0) this.use = { at: this.clock.now(), engineSeen: true };
  }

  private noteTrip(out: TripSampleOutcome | null): TripSampleOutcome | null {
    if (out?.status === 'OK')
      this.noteEngine(out.sample.values.ENGINE_RPM, out.sample.values.VEHICLE_SPEED);
    return out;
  }

  private noteSnapshot({ readings }: LiveSnapshot): void {
    const { ENGINE_RPM: rpm, VEHICLE_SPEED: speed } = readings;
    this.noteEngine(
      rpm?.status === 'OK' ? rpm.value : undefined,
      speed?.status === 'OK' ? speed.value : undefined,
    );
  }

  startScan(): void {
    if (this.disconnecting) return;
    this.token?.cancel();
    void this.session.scan();
  }

  connect(deviceId: string): void {
    if (this.disconnecting) return;
    this.extraFailures.clear();
    this.droppedExtras.clear();
    this.token?.cancel();
    this.token = new CancelToken();
    void this.session.connect(deviceId, this.token);
  }

  beginPurchaseInspection(requestAt: number, candidateId: string): boolean {
    const active = this.state.purchaseInspection;
    if (
      !Number.isSafeInteger(requestAt) ||
      requestAt < 0 ||
      !/^purchase-\d+$/.test(candidateId) ||
      this.disconnecting ||
      this.state.diagnostic.status === 'RUNNING' ||
      this.state.clear.status === 'RUNNING' ||
      this.state.live.status === 'RUNNING' ||
      (active && active.candidateId !== candidateId)
    )
      return false;
    this.stopLive();
    if (!this.session.restrictToPurchaseReadOnly()) return false;
    this.update({ purchaseInspection: { requestAt, candidateId }, clear: { status: 'IDLE' } });
    return true;
  }

  runDiagnostic(purchaseRequestAt?: number, purchaseCandidateId?: string): void {
    const inspection = this.state.purchaseInspection;
    if (
      this.disconnecting ||
      (inspection
        ? inspection.requestAt !== purchaseRequestAt ||
          inspection.candidateId !== purchaseCandidateId
        : purchaseRequestAt !== undefined) ||
      this.state.connection.step !== 'READY' ||
      this.state.diagnostic.status === 'RUNNING' ||
      this.state.clear.status === 'RUNNING' ||
      this.state.live.status === 'RUNNING'
    )
      return;
    const context = {
      vehicleId: purchaseRequestAt === undefined ? getGarage().activeId : null,
      purchaseRequestAt: purchaseRequestAt ?? null,
      ...(inspection ? { purchaseCandidateId: inspection.candidateId } : {}),
    };
    this.requested();
    const token = new CancelToken();
    this.token = token;
    this.update({
      diagnostic: {
        status: 'RUNNING',
        progress: { done: 0, total: DIAGNOSTIC_PLAN.length, current: null },
      },
    });
    void this.readRun
      .then(() =>
        this.session.runDiagnostic(token, (progress) => {
          if (this.token === token) this.update({ diagnostic: { status: 'RUNNING', progress } });
        }),
      )
      .then(async (outcome) => {
        if (!outcome) {
          this.update({ diagnostic: { status: 'IDLE' } });
          return;
        }
        const { error } = outcome;
        let result = { ...outcome.result, context };
        if (inspection && !error && !token.cancelled && outcome.result.dtcs.length > 0) {
          this.update({ purchaseReadingFreezeFrame: true });
          const freezeFrame = await this.session.readFreezeFrame(token);
          if (freezeFrame) result = { ...result, purchaseFreezeFrame: freezeFrame };
        }
        this.update({
          purchaseReadingFreezeFrame: false,
          diagnostic: error
            ? { status: 'FAILED', code: error, result }
            : { status: 'DONE', result },
          lastResult: result,
          checkedNow: !error,
        });
        this.requested();
        this.options.onFinished?.(this.state);
      })
      .catch(() => {
        // Erro inesperado: a tela volta ao início em vez de ficar "verificando" para sempre.
        if (this.token === token && this.state.diagnostic.status === 'RUNNING')
          this.update({ purchaseReadingFreezeFrame: false, diagnostic: { status: 'IDLE' } });
      });
  }

  clearTroubleCodes(): void {
    if (
      this.state.purchaseInspection ||
      this.disconnecting ||
      this.state.connection.step !== 'READY' ||
      this.state.diagnostic.status === 'RUNNING' ||
      this.state.clear.status === 'RUNNING'
    )
      return;
    // O Ao vivo divide a sessão: para antes, e o apagar espera a rodada em curso terminar.
    this.stopLive();
    const token = new CancelToken();
    this.token = token;
    this.requested();
    this.update({ clear: { status: 'RUNNING' } });
    void this.liveRun
      .then(() => this.readRun)
      .then(() => this.session.clearTroubleCodes(token))
      .then((outcome) => {
        this.update({
          clear: outcome ? { status: 'DONE', outcome } : { status: 'IDLE' },
          // Apagado, ou talvez apagado: os códigos lidos antes já não valem.
          ...(outcome?.status === 'CLEARED' || outcome?.status === 'NO_REPLY'
            ? { checkedNow: false }
            : {}),
        });
      })
      .catch(() => {
        // Não dá para saber se apagou: diz isso e pede para verificar de novo, nunca "apagado".
        if (this.state.clear.status === 'RUNNING')
          this.update({
            clear: { status: 'DONE', outcome: { status: 'NO_REPLY', at: this.clock.now() } },
            checkedNow: false,
          });
      });
  }

  probeModules(): Promise<ProbeOutcome | null> {
    if (
      this.state.purchaseInspection ||
      this.state.connection.step !== 'READY' ||
      this.state.diagnostic.status === 'RUNNING' ||
      this.state.clear.status === 'RUNNING'
    )
      return Promise.resolve(null);
    this.requested();
    this.stopLive();
    const token = new CancelToken();
    this.token = token;
    return this.track(
      Promise.all([this.liveRun, this.readRun])
        .then(() => this.session.probeModules(token))
        .then((out) => {
          this.requested();
          this.checkpoint();
          return out;
        }),
    );
  }

  probeKLine(): Promise<KLineProbeOutcome | null> {
    return this.exclusiveRead((token) => this.session.probeKLine(token));
  }

  readFreezeFrame(): Promise<FreezeFrameOutcome | null> {
    return this.exclusiveRead((token) => this.session.readFreezeFrame(token));
  }

  readMonitorTests(): Promise<MonitorTestsOutcome | null> {
    return this.exclusiveRead((token) => this.session.readMonitorTests(token));
  }

  readExpanded(id: ExpandedPidId): Promise<ExpandedOutcome | null> {
    const refused: ExpandedOutcome = { status: 'REVIEW_REQUIRED' };
    const allowed = () =>
      this.state.origin === 'SIMULATED' || this.options.expandedReal?.() === true;
    if (!allowed()) return Promise.resolve(refused);
    // Confere de novo na vez dela: o carro em uso pode ter mudado durante a espera.
    return this.exclusiveRead((token) =>
      allowed() ? this.session.readExpanded(token, id) : Promise.resolve(refused),
    );
  }

  readTripSample(): Promise<TripSampleOutcome | null> {
    return this.exclusiveRead((token) => this.session.readTripSample(token), true).then((out) =>
      this.noteTrip(out),
    );
  }

  readSpeedSample(): Promise<TripSampleOutcome | null> {
    return this.exclusiveRead((token) => this.session.readSpeedSample(token), true).then((out) =>
      this.noteTrip(out),
    );
  }

  readWatchRound(slot: number): Promise<WatchOutcome | null> {
    if (!this.canRead() || this.state.live.status === 'RUNNING') return Promise.resolve(null);
    const token = new CancelToken();
    const out = this.readRun
      .then(() =>
        this.canRead() && this.state.live.status !== 'RUNNING'
          ? this.session.readWatch(token, slot)
          : null,
      )
      .then((value) => {
        if (value) this.noteSnapshot(value.snapshot);
        this.checkpoint();
        return value;
      });
    return this.track(out);
  }

  /**
   * Toda leitura avulsa entra na espera da verificação e do apagar. Duas ao mesmo tempo contam as
   * duas: sem isso, o pedido da pessoa encontrava o scanner ocupado e sumia sem aviso.
   */
  private track<T>(out: Promise<T>): Promise<T> {
    this.readRun = Promise.allSettled([this.readRun, out]).then(() => undefined);
    return out;
  }

  private canRead(): boolean {
    const s = this.state;
    return (
      !s.purchaseInspection &&
      s.connection.step === 'READY' &&
      s.diagnostic.status !== 'RUNNING' &&
      s.clear.status !== 'RUNNING'
    );
  }

  /**
   * Leitura avulsa: para o Ao vivo, espera a rodada dele e a leitura avulsa em curso. O
   * monitoramento e o diário leem sozinhos o tempo todo: sem a espera, o pedido da pessoa
   * encontrava o scanner ocupado. `background`: leitura curta de laço, que o "cancelar" da tela
   * não deve atingir (senão ela tomaria o lugar da leitura longa que a pessoa quer parar).
   */
  private exclusiveRead<T>(
    run: (token: CancelToken) => Promise<T | null>,
    background = false,
  ): Promise<T | null> {
    if (!this.canRead()) return Promise.resolve(null);
    this.stopLive();
    const token = new CancelToken();
    if (!background) {
      this.token = token;
      this.requested();
    }
    const out = Promise.all([this.liveRun, this.readRun])
      // Enquanto esperava, pode ter começado uma verificação ou a inspeção de outro carro.
      .then(() => (this.canRead() && !token.cancelled ? run(token) : null))
      .then((value) => {
        if (!background) this.requested();
        this.checkpoint();
        return value;
      });
    return this.track(out);
  }

  readVoltage(): Promise<VoltageOutcome | null> {
    if (
      this.state.purchaseInspection ||
      this.state.connection.step !== 'READY' ||
      this.state.diagnostic.status === 'RUNNING' ||
      this.state.clear.status === 'RUNNING'
    )
      return Promise.resolve(null);
    this.requested();
    this.stopLive();
    const token = new CancelToken();
    this.token = token;
    return this.track(
      Promise.all([this.liveRun, this.readRun]).then(() => this.session.readBatteryVoltage(token)),
    );
  }

  resetClear(): void {
    if (this.state.clear.status === 'DONE') this.update({ clear: { status: 'IDLE' } });
  }

  startLive(): void {
    if (
      this.state.purchaseInspection ||
      this.state.connection.step !== 'READY' ||
      this.state.diagnostic.status === 'RUNNING' ||
      this.state.clear.status === 'RUNNING' ||
      this.state.live.status === 'RUNNING'
    )
      return;
    this.requested();
    const token = new CancelToken();
    this.liveToken = token;
    this.update({ live: { status: 'RUNNING', snapshot: null } });
    // Parar e voltar logo (trocar de tela): a rodada anterior ainda pode estar no scanner.
    // A nova leitura espera ela terminar em vez de encontrar a sessão ocupada e desistir.
    // O mesmo vale para uma rodada do monitoramento ou do diário em curso.
    const previous = Promise.all([this.liveRun, this.readRun]);
    // Erro inesperado: encerra esta leitura. Sem isto a corrente ficaria quebrada e o Ao vivo não
    // voltaria mais até reabrir o app.
    this.liveRun = previous
      .then(() => (token.cancelled ? undefined : this.liveLoop(token)))
      .catch(() => {
        if (this.liveToken === token) this.stopLive();
      });
  }

  setLiveExtras(requests: readonly LiveExtraRequest[]): void {
    this.liveExtras = LIVE_EXTRA_READINGS.filter((r) => requests.includes(r));
  }

  droppedLiveExtras(): readonly LiveExtraRequest[] {
    return LIVE_EXTRA_READINGS.filter((r) => this.droppedExtras.has(r));
  }

  stopLive(): void {
    this.liveToken?.cancel();
    this.liveToken = null;
    if (this.state.live.status === 'RUNNING') this.update({ live: this.idleLive() });
  }

  /** Ao vivo encerrado. Guarda se o carro andava, para as telas seguirem sem pedir atenção. */
  private idleLive(): LiveState {
    const { live } = this.state;
    return liveMotion(live) === 'MOVING'
      ? { status: 'IDLE', movingAt: this.clock.now() }
      : { status: 'IDLE' };
  }

  cancel(): void {
    this.token?.cancel();
  }

  disconnect(): void {
    if (this.disconnecting) return;
    this.disconnecting = true;
    this.token?.cancel();
    this.liveToken?.cancel();
    void this.session
      .disconnect()
      .then(() => {
        this.disconnecting = false;
        this.update({ purchaseInspection: null, purchaseReadingFreezeFrame: false });
      })
      .catch(() => {
        // Sem desconexão confirmada, o escopo somente leitura continua valendo.
        this.disconnecting = false;
      });
    this.update({
      diagnostic: { status: 'IDLE' },
      live: { status: 'IDLE' },
      clear: { status: 'IDLE' },
    });
  }

  exportConversation(): Trace | null {
    const recorder = this.options.recorder;
    if (!recorder || recorder.stepCount === 0) return this.options.store?.load() ?? null;
    return this.currentTrace(recorder);
  }

  private currentTrace(recorder: ConversationRecorder): Trace {
    const date = new Date(this.clock.now()).toISOString().slice(0, 10);
    return recorder.toTrace(
      { id: 'scanner', name: this.lastDevice?.name ?? 'desconhecido' },
      `Gravação do RaioX Motor ${date}`,
    );
  }

  dispose(): void {
    this.token?.cancel();
    this.liveToken?.cancel();
    this.offSession();
    this.listeners.clear();
    // Quem ainda segura este serviço (monitoramento) precisa ver que não há mais conexão.
    this.state = { ...this.state, connection: { step: 'IDLE' } };
    void this.session.close().finally(() => this.options.onDispose?.());
  }

  private async liveLoop(token: CancelToken): Promise<void> {
    let round = 0;
    let current: LiveSnapshot | null = null;
    let busy = 0;
    while (!token.cancelled) {
      const plan: LiveRoundPlan =
        round === 0
          ? 'FULL'
          : {
              slow: round - 1,
              rotation: [
                ...LIVE_SLOW_READINGS,
                ...this.liveExtras.filter((r) => !this.droppedExtras.has(r)),
              ],
            };
      const out = await this.session.readLive(token, plan);
      if (token.cancelled) break;
      if (!out) {
        // Sessão ocupada ou sem conexão: tenta de novo por pouco tempo antes de desistir.
        if (++busy > LIVE_BUSY_RETRIES) break;
        await this.wait(token, LIVE_INTERVAL_MS);
        continue;
      }
      busy = 0;
      if (out.stop === 'CONNECTION_LOST') {
        // O motivo (carro desligado, erro na rede...) fica na conexão, que já está em erro.
        const { connection } = this.state;
        const code = connection.step === 'ERROR' ? connection.code : 'CONNECTION_LOST';
        this.update({ live: { status: 'FAILED', code } });
        return;
      }
      this.noteSnapshot(out.snapshot);
      this.countExtraFailures(out.snapshot);
      current = mergeLiveSnapshot(current, out.snapshot);
      if (out.stop === null) round++;
      this.update({ live: { status: 'RUNNING', snapshot: current } });
      await this.wait(token, LIVE_INTERVAL_MS);
    }
    if (this.liveToken !== token) return;
    if (this.state.live.status === 'RUNNING') this.update({ live: this.idleLive() });
  }

  /** Extras que não respondem 3 vezes seguidas saem do rodízio (limite de tentativas, ADR 0010). */
  private countExtraFailures(snapshot: LiveSnapshot): void {
    for (const r of LIVE_EXTRA_READINGS) {
      const reading = snapshot.readings[r];
      if (!reading) continue;
      if (reading.status === 'OK') this.extraFailures.set(r, 0);
      else if (reading.status !== 'UNSUPPORTED') {
        const n = (this.extraFailures.get(r) ?? 0) + 1;
        this.extraFailures.set(r, n);
        if (n >= LIVE_EXTRA_MAX_FAILURES) this.droppedExtras.add(r);
      }
    }
  }

  private wait(token: CancelToken, ms: number): Promise<void> {
    return new Promise<void>((resolve) => {
      // Solta o ouvinte a cada espera: o Ao vivo pode ficar horas ligado com o mesmo token.
      let off: () => void = () => undefined;
      const cancelTimer = this.clock.schedule(ms, () => {
        off();
        resolve();
      });
      off = token.onCancel(() => {
        cancelTimer();
        resolve();
      });
    });
  }

  private update(patch: Partial<ObdViewState> & { connection?: ConnectionState }): void {
    this.state = { ...this.state, ...patch };
    this.checkpoint();
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // Quem escuta com defeito não pode parar a leitura do carro nem os outros ouvintes.
      }
    }
  }

  /**
   * Salva a gravação quando a conversa para (pronto, erro, fim da verificação ou dos dados ao
   * vivo) e, no meio de leituras longas, a cada CHECKPOINT_STEPS comandos.
   */
  private checkpoint(): void {
    const { recorder, store } = this.options;
    if (!recorder || !store) return;
    if (this.state.connection.step === 'LINK_CONNECTED') this.savedSteps = 0;
    const total = recorder.stepCount + recorder.droppedSteps;
    if (total === 0 || total === this.savedSteps) return;
    const settled =
      ['READY', 'ERROR', 'IDLE'].includes(this.state.connection.step) &&
      this.state.diagnostic.status !== 'RUNNING' &&
      this.state.clear.status !== 'RUNNING' &&
      this.state.live.status !== 'RUNNING';
    if (!settled && total - this.savedSteps < CHECKPOINT_STEPS) return;
    this.savedSteps = total;
    store.save(this.currentTrace(recorder));
  }
}
