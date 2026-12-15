import {
  TransportError,
  type Cancel,
  type Clock,
  type DeviceCandidate,
  type Transport,
  type TransportState,
  type Unsubscribe,
} from '@carcheck/obd-core';

/**
 * Formato de trace gravado (versão 1). Cada passo é uma linha enviada (`tx`) e os pedaços
 * recebidos depois dela, com o tempo em ms desde o envio. Em M2 os traces são sintéticos;
 * em M3 serão gravações reais do Cerato, sem VIN nem dados pessoais.
 */
export interface Trace {
  format: 'carcheck-trace';
  version: 1;
  device: DeviceCandidate;
  /** Descrição livre (carro, scanner, data). Nunca VIN, placa ou localização. */
  note: string;
  steps: { tx: string; rx: { afterMs: number; data: string }[] }[];
}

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

/**
 * Envolve um transporte e grava o que passa por ele no formato de trace (para M3 gravar o
 * Cerato real). Os dados recebidos ficam associados à última linha enviada.
 */
export class TraceRecorder implements Transport {
  private readonly steps: Trace['steps'] = [];
  private sentAt = 0;
  private outBuffer = '';

  constructor(
    private readonly inner: Transport,
    private readonly clock: Clock,
  ) {
    inner.onData((chunk) => {
      const step = this.steps[this.steps.length - 1];
      step?.rx.push({
        afterMs: this.clock.now() - this.sentAt,
        data: String.fromCharCode(...chunk),
      });
    });
  }

  get origin() {
    return this.inner.origin;
  }

  toTrace(device: DeviceCandidate, note: string): Trace {
    return {
      format: 'carcheck-trace',
      version: 1,
      device,
      note,
      steps: structuredCloneSteps(this.steps),
    };
  }

  scan() {
    return this.inner.scan();
  }

  connect(deviceId: string) {
    return this.inner.connect(deviceId);
  }

  write(bytes: Uint8Array) {
    for (const b of bytes) this.outBuffer += String.fromCharCode(b);
    let index = this.outBuffer.indexOf('\r');
    while (index !== -1) {
      this.steps.push({ tx: this.outBuffer.slice(0, index), rx: [] });
      this.sentAt = this.clock.now();
      this.outBuffer = this.outBuffer.slice(index + 1);
      index = this.outBuffer.indexOf('\r');
    }
    return this.inner.write(bytes);
  }

  onData(listener: (chunk: Uint8Array) => void) {
    return this.inner.onData(listener);
  }

  onStateChange(listener: (s: TransportState) => void) {
    return this.inner.onStateChange(listener);
  }

  disconnect() {
    return this.inner.disconnect();
  }
}

function structuredCloneSteps(steps: Trace['steps']): Trace['steps'] {
  return steps.map((s) => ({ tx: s.tx, rx: s.rx.map((r) => ({ ...r })) }));
}
