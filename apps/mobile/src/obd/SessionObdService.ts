import {
  CancelToken,
  DIAGNOSTIC_PLAN,
  type Clock,
  type ConversationRecorder,
  type DeviceCandidate,
  type Trace,
  type ConnectionState,
  type ObdSession,
} from '@carcheck/obd-core';

import type { ConversationStore } from './conversationStore';
import type { ObdService, ObdServiceMode, ObdViewState } from './ObdService';
import { systemClock } from './systemClock';

/** Intervalo entre rodadas de dados ao vivo. */
export const LIVE_INTERVAL_MS = 300;

export interface SessionObdServiceOptions {
  clock?: Clock;
  onDispose?: () => void;
  onFinished?: (state: ObdViewState) => void;
  /** Gravador que envolve o transporte desta sessão (tela "Testar o scanner"). */
  recorder?: ConversationRecorder;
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
  private readonly offSession: () => void;
  private readonly clock: Clock;
  private lastDevice: DeviceCandidate | null = null;
  private savedSteps = 0;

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
      adapter: null,
    };
    this.offSession = session.subscribe((connection) => {
      if ('device' in connection) this.lastDevice = connection.device;
      if (connection.step === 'LINK_CONNECTED') this.update({ connection, adapter: null });
      else if (connection.step === 'ADAPTER_RESPONDING')
        this.update({ connection, adapter: connection.adapter });
      else this.update({ connection });
      if (connection.step !== 'READY') this.liveToken?.cancel();
    });
  }

  getState = (): ObdViewState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  startScan(): void {
    this.token?.cancel();
    void this.session.scan();
  }

  connect(deviceId: string): void {
    this.token?.cancel();
    this.token = new CancelToken();
    void this.session.connect(deviceId, this.token);
  }

  runDiagnostic(): void {
    if (
      this.state.connection.step !== 'READY' ||
      this.state.diagnostic.status === 'RUNNING' ||
      this.state.live.status === 'RUNNING'
    )
      return;
    const token = new CancelToken();
    this.token = token;
    this.update({
      diagnostic: {
        status: 'RUNNING',
        progress: { done: 0, total: DIAGNOSTIC_PLAN.length, current: null },
      },
    });
    void this.session
      .runDiagnostic(token, (progress) => {
        if (this.token === token) this.update({ diagnostic: { status: 'RUNNING', progress } });
      })
      .then((outcome) => {
        if (!outcome) {
          this.update({ diagnostic: { status: 'IDLE' } });
          return;
        }
        const { result, error } = outcome;
        this.update({
          diagnostic: error
            ? { status: 'FAILED', code: error, result }
            : { status: 'DONE', result },
          lastResult: result,
        });
        this.options.onFinished?.(this.state);
      });
  }

  startLive(): void {
    if (
      this.state.connection.step !== 'READY' ||
      this.state.diagnostic.status === 'RUNNING' ||
      this.state.live.status === 'RUNNING'
    )
      return;
    const token = new CancelToken();
    this.liveToken = token;
    this.update({ live: { status: 'RUNNING', snapshot: null } });
    void this.liveLoop(token);
  }

  stopLive(): void {
    this.liveToken?.cancel();
    this.liveToken = null;
    if (this.state.live.status === 'RUNNING') this.update({ live: { status: 'IDLE' } });
  }

  cancel(): void {
    this.token?.cancel();
  }

  disconnect(): void {
    this.token?.cancel();
    this.liveToken?.cancel();
    void this.session.disconnect();
    this.update({ diagnostic: { status: 'IDLE' }, live: { status: 'IDLE' } });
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
      `Gravação do CarCheck ${date}`,
    );
  }

  dispose(): void {
    this.token?.cancel();
    this.liveToken?.cancel();
    this.offSession();
    this.listeners.clear();
    void this.session.close().finally(() => this.options.onDispose?.());
  }

  private async liveLoop(token: CancelToken): Promise<void> {
    while (!token.cancelled) {
      const out = await this.session.readLive(token);
      if (token.cancelled || !out) break;
      if (out.stop === 'CONNECTION_LOST') {
        this.update({ live: { status: 'FAILED', code: 'CONNECTION_LOST' } });
        return;
      }
      // A regra de parada (velocidade primeiro, conferida na rodada) fica no núcleo.
      if (out.stop === 'MOVING' || out.stop === 'SPEED_UNAVAILABLE') {
        token.cancel();
        this.update({
          live: {
            status: out.stop === 'MOVING' ? 'PAUSED_MOVING' : 'PAUSED_NO_SPEED',
            snapshot: out.snapshot,
          },
        });
        return;
      }
      this.update({ live: { status: 'RUNNING', snapshot: out.snapshot } });
      await new Promise<void>((resolve) => {
        const cancelTimer = this.clock.schedule(LIVE_INTERVAL_MS, resolve);
        token.onCancel(() => {
          cancelTimer();
          resolve();
        });
      });
    }
    if (this.liveToken === token && this.state.live.status === 'RUNNING') {
      this.update({ live: { status: 'IDLE' } });
    }
  }

  private update(patch: Partial<ObdViewState> & { connection?: ConnectionState }): void {
    this.state = { ...this.state, ...patch };
    this.checkpoint();
    for (const listener of this.listeners) listener();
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
      this.state.live.status !== 'RUNNING';
    if (!settled && total - this.savedSteps < CHECKPOINT_STEPS) return;
    this.savedSteps = total;
    store.save(this.currentTrace(recorder));
  }
}
