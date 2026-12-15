import {
  CancelToken,
  DIAGNOSTIC_PLAN,
  type ConnectionState,
  type ObdSession,
} from '@carcheck/obd-core';

import type { ObdService, ObdServiceMode, ObdViewState } from './ObdService';

/**
 * Adapta a sessão do núcleo (ObdSession) à porta que as telas usam. A origem vem do
 * transporte da sessão; este adaptador nunca a escolhe.
 */
export class SessionObdService implements ObdService {
  private state: ObdViewState;
  private readonly listeners = new Set<() => void>();
  private token: CancelToken | null = null;
  private readonly offSession: () => void;

  constructor(
    private readonly session: ObdSession,
    mode: ObdServiceMode,
    private readonly onDispose: () => void = () => undefined,
    private readonly onFinished: (state: ObdViewState) => void = () => undefined,
  ) {
    this.state = {
      mode,
      origin: session.origin,
      connection: session.state(),
      diagnostic: { status: 'IDLE' },
      lastResult: null,
    };
    this.offSession = session.subscribe((connection) => this.update({ connection }));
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
    if (this.state.connection.step !== 'READY' || this.state.diagnostic.status === 'RUNNING')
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
        this.onFinished(this.state);
      });
  }

  cancel(): void {
    this.token?.cancel();
  }

  disconnect(): void {
    this.token?.cancel();
    void this.session.disconnect();
    this.update({ diagnostic: { status: 'IDLE' } });
  }

  dispose(): void {
    this.token?.cancel();
    this.offSession();
    this.listeners.clear();
    void this.session.close().finally(this.onDispose);
  }

  private update(patch: Partial<ObdViewState> & { connection?: ConnectionState }): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }
}
