import {
  TransportError,
  type Trace,
  type Cancel,
  type Clock,
  type DeviceCandidate,
  type Transport,
  type TransportState,
  type Unsubscribe,
} from '@carcheck/obd-core';

/** Formato de trace: definido no núcleo, que também grava (ConversationRecorder). */
export type { Trace } from '@carcheck/obd-core';

export class TraceMismatchError extends Error {
  constructor(expected: string | undefined, received: string) {
    super(`Trace esperava ${JSON.stringify(expected)} e recebeu ${JSON.stringify(received)}`);
    this.name = 'TraceMismatchError';
  }
}

/** Reproduz um trace com origem REPLAY. Linha enviada diferente da gravada é erro. */
export class ReplayTransport implements Transport {
  readonly origin = 'REPLAY' as const;
  private state: TransportState = 'DISCONNECTED';
  private step = 0;
  private buffer = '';
  private readonly dataListeners = new Set<(chunk: Uint8Array) => void>();
  private readonly stateListeners = new Set<(s: TransportState) => void>();
  private readonly pending = new Set<Cancel>();
  readonly mismatches: TraceMismatchError[] = [];

  constructor(
    private readonly trace: Trace,
    private readonly clock: Clock,
  ) {}

  scan(): Promise<DeviceCandidate[]> {
    return Promise.resolve([this.trace.device]);
  }

  connect(deviceId: string): Promise<void> {
    if (deviceId !== this.trace.device.id)
      return Promise.reject(new TransportError('ADAPTER_INCOMPATIBLE'));
    this.setState('CONNECTED');
    return Promise.resolve();
  }

  write(bytes: Uint8Array): Promise<void> {
    if (this.state !== 'CONNECTED') return Promise.reject(new TransportError('CONNECTION_LOST'));
    for (const b of bytes) this.buffer += String.fromCharCode(b);
    let index = this.buffer.indexOf('\r');
    while (index !== -1) {
      const line = this.buffer.slice(0, index);
      this.buffer = this.buffer.slice(index + 1);
      const step = this.trace.steps[this.step];
      if (!step || step.tx !== line) {
        this.mismatches.push(new TraceMismatchError(step?.tx, line));
      } else {
        this.step++;
        for (const rx of step.rx) {
          const cancel = this.clock.schedule(rx.afterMs, () => {
            this.pending.delete(cancel);
            if (this.state !== 'CONNECTED') return;
            const chunk = Uint8Array.from(rx.data, (c) => c.charCodeAt(0));
            for (const listener of this.dataListeners) listener(chunk);
          });
          this.pending.add(cancel);
        }
      }
      index = this.buffer.indexOf('\r');
    }
    return Promise.resolve();
  }

  onData(listener: (chunk: Uint8Array) => void): Unsubscribe {
    this.dataListeners.add(listener);
    return () => this.dataListeners.delete(listener);
  }

  onStateChange(listener: (s: TransportState) => void): Unsubscribe {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  disconnect(): Promise<void> {
    for (const cancel of this.pending) cancel();
    this.pending.clear();
    this.setState('DISCONNECTED');
    return Promise.resolve();
  }

  private setState(state: TransportState): void {
    if (this.state === state) return;
    this.state = state;
    for (const listener of this.stateListeners) listener(state);
  }
}

/** Nome antigo do gravador, mantido para os testes e o modo de desenvolvimento. */
export { ConversationRecorder as TraceRecorder } from '@carcheck/obd-core';
