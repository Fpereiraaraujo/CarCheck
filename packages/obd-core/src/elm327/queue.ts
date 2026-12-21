import { CommandPolicy, type AllowedCommand } from '../policy/commands';
import {
  canReadTransport,
  type Cancel,
  type CancelToken,
  type Clock,
  type Transport,
  type Unsubscribe,
} from '../transport/types';
import { cleanFrame, ResponseFramer } from './framer';

export type QueueResult =
  | { status: 'FRAME'; lines: string[] }
  | { status: 'TIMEOUT' }
  | { status: 'CANCELLED' }
  | { status: 'BACKPRESSURE' }
  | { status: 'DISCONNECTED' };

export type QueuePriority = 'INTERACTIVE' | 'POLL';

export interface SendOptions {
  timeoutMs: number;
  signal?: CancelToken;
  priority?: QueuePriority;
}

export type QueueFault =
  | 'DISCONNECTED'
  | 'LOST_SYNC'
  | 'WRITE_FAILED'
  | 'BUFFER_OVERFLOW'
  | 'COMMUNICATION_FAULT'
  | 'CLOSED';

interface InFlight {
  text: string;
  finish: (result: QueueResult) => void;
}

interface PendingRequest {
  text: string;
  options: SendOptions;
  result: Promise<QueueResult>;
  finish: (result: QueueResult) => void;
}

/** Limites de memória e espera do scheduler offline; não representam taxas seguras de uma ECU. */
export const MAX_PENDING_REQUESTS = 8;
export const MAX_QUEUE_WAIT_MS = 15_000;
export const TIMEOUT_SETTLE_MS = 50;
const MAX_TIMEOUT_MS = 60_000;

const encoder = (text: string): Uint8Array => {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
};

/** Um único executor, com fila limitada, deduplicação na mesma operação e prioridade interativa.
 * A resposta atrasada é drenada; perder a sincronia exige uma sessão nova. Nenhum retry de bytes.
 */
export class CommandQueue {
  private readonly framer = new ResponseFramer();
  private inFlight: InFlight | null = null;
  private draining: { done: Promise<void>; release: () => void } | null = null;
  private readonly pending: PendingRequest[] = [];
  private active: PendingRequest | null = null;
  private connected = true;
  private closedReason: QueueFault | null = null;
  private readonly unsubscribe: Unsubscribe[];
  private readonly faultListeners = new Set<(reason: QueueFault) => void>();
  private notBefore = 0;
  private releaseBackoff: (() => void) | null = null;

  constructor(
    private readonly transport: Transport,
    private readonly clock: Clock,
    private readonly drainGraceMs = 1000,
  ) {
    this.unsubscribe = [
      transport.onData((chunk) => this.onData(chunk)),
      transport.onStateChange((state) => {
        if (state === 'DISCONNECTED') this.abort('DISCONNECTED');
      }),
    ];
  }

  send(command: AllowedCommand, options: SendOptions): Promise<QueueResult> {
    if (options.signal?.cancelled) return Promise.resolve({ status: 'CANCELLED' });
    if (!this.connected || !canReadTransport(this.transport))
      return Promise.resolve({ status: 'DISCONNECTED' });

    // Captura uma vez: objeto mutável não pode alterar o comando depois da aprovação.
    let text: string;
    try {
      text = CommandPolicy.assertSendable(command);
    } catch (error) {
      return Promise.reject(error);
    }
    if (
      !Number.isSafeInteger(options.timeoutMs) ||
      options.timeoutMs <= 0 ||
      options.timeoutMs > MAX_TIMEOUT_MS ||
      (options.priority !== undefined &&
        options.priority !== 'POLL' &&
        options.priority !== 'INTERACTIVE')
    )
      return Promise.resolve({ status: 'BACKPRESSURE' });
    const snapshot = { ...options, priority: options.priority ?? 'INTERACTIVE' };
    // Só compartilha na mesma operação, com a mesma semântica de cancelamento e prazo.
    const same = this.pending.find(
      (entry) =>
        entry.text === text &&
        entry.options.signal === snapshot.signal &&
        entry.options.timeoutMs === snapshot.timeoutMs &&
        entry.options.priority === snapshot.priority,
    );
    if (same) return same.result;
    if (this.pending.length >= MAX_PENDING_REQUESTS)
      return Promise.resolve({ status: 'BACKPRESSURE' });

    let resolveResult: (result: QueueResult) => void = () => undefined;
    const result = new Promise<QueueResult>((resolve) => {
      resolveResult = resolve;
    });
    let settled = false;
    let offCancel: Unsubscribe = () => undefined;
    let cancelWait: Cancel = () => undefined;
    const entry: PendingRequest = {
      text,
      options: snapshot,
      result,
      finish: (value) => {
        if (settled) return;
        settled = true;
        offCancel();
        cancelWait();
        const index = this.pending.indexOf(entry);
        if (index >= 0) this.pending.splice(index, 1);
        resolveResult(value);
      },
    };
    this.pending.push(entry);
    cancelWait = this.clock.schedule(MAX_QUEUE_WAIT_MS, () => {
      if (this.pending.includes(entry)) entry.finish({ status: 'BACKPRESSURE' });
    });
    offCancel =
      snapshot.signal?.onCancel(() => entry.finish({ status: 'CANCELLED' })) ?? (() => undefined);
    this.pump();
    return result;
  }

  /** P0: todas as filas já são somente leitura. */
  restrictToReadOnly(): void {}

  get experimental(): boolean {
    return this.transport.origin === 'REAL';
  }

  get lostReason(): QueueFault | null {
    return this.closedReason;
  }

  onFault(listener: (reason: QueueFault) => void): Unsubscribe {
    this.faultListeners.add(listener);
    return () => this.faultListeners.delete(listener);
  }

  /** Apenas atraso offline após erro de comunicação, sem reenviar o comando anterior. */
  deferFor(ms: number): void {
    if (this.connected && Number.isFinite(ms) && ms > 0)
      this.notBefore = Math.max(this.notBefore, this.clock.now() + Math.min(ms, 500));
  }

  close(): void {
    this.abort('CLOSED');
  }

  abort(reason: QueueFault): void {
    if (!this.connected) return;
    this.closedReason = reason;
    this.connected = false;
    for (const off of this.unsubscribe) off();
    this.inFlight?.finish({ status: 'DISCONNECTED' });
    this.active?.finish({ status: 'DISCONNECTED' });
    for (const entry of [...this.pending]) entry.finish({ status: 'DISCONNECTED' });
    this.endDrain();
    this.releaseBackoff?.();
    this.framer.reset();
    for (const listener of this.faultListeners) listener(reason);
    this.faultListeners.clear();
  }

  private pump(): void {
    if (!this.connected || this.active || this.pending.length === 0) return;
    const interactive = this.pending.findIndex((entry) => entry.options.priority === 'INTERACTIVE');
    const [entry] = this.pending.splice(interactive < 0 ? 0 : interactive, 1);
    if (!entry) return;
    this.active = entry;
    void this.execute(entry.text, entry.options)
      .then(
        (result) => entry.finish(result),
        () => {
          this.abort('WRITE_FAILED');
          entry.finish({ status: 'DISCONNECTED' });
        },
      )
      .finally(() => {
        this.active = null;
        this.pump();
      });
  }

  private async execute(text: string, options: SendOptions): Promise<QueueResult> {
    await this.draining?.done;
    await this.waitForBackoff();
    if (options.signal?.cancelled) return { status: 'CANCELLED' };
    if (!this.connected || !canReadTransport(this.transport)) return { status: 'DISCONNECTED' };
    // O buffer não pode levar bytes sem pedido para a próxima requisição.
    this.framer.reset();

    return new Promise<QueueResult>((resolve) => {
      let settled = false;
      let writing = true;
      let earlyFrame: QueueResult | null = null;
      let cancelTimer: Cancel = () => undefined;
      let offCancel: Unsubscribe = () => undefined;
      const finish = (result: QueueResult, expectLate = false) => {
        if (settled) return;
        if (writing && result.status === 'FRAME') {
          earlyFrame ??= result;
          return;
        }
        settled = true;
        cancelTimer();
        offCancel();
        this.inFlight = null;
        if (expectLate) {
          if (writing) this.abort('WRITE_FAILED');
          else if (this.connected) this.startDrain();
        }
        resolve(result);
      };
      this.inFlight = { text, finish };
      cancelTimer = this.clock.schedule(options.timeoutMs, () => {
        cancelTimer = this.clock.schedule(TIMEOUT_SETTLE_MS, () =>
          finish({ status: 'TIMEOUT' }, true),
        );
      });
      offCancel =
        options.signal?.onCancel(() => finish({ status: 'CANCELLED' }, true)) ?? (() => undefined);
      if (settled) return;
      try {
        void this.transport.write(encoder(`${text}\r`)).then(
          () => {
            writing = false;
            if (earlyFrame) finish(earlyFrame);
          },
          () => this.abort('WRITE_FAILED'),
        );
      } catch {
        this.abort('WRITE_FAILED');
      }
    });
  }

  private onData(chunk: Uint8Array): void {
    if (!this.connected || (!this.inFlight && !this.draining)) {
      this.framer.reset();
      return;
    }
    try {
      for (const raw of this.framer.push(chunk)) {
        if (this.draining) {
          this.endDrain();
          continue;
        }
        const current = this.inFlight;
        if (current) current.finish({ status: 'FRAME', lines: cleanFrame(raw, current.text) });
      }
    } catch {
      this.abort('BUFFER_OVERFLOW');
    }
  }

  private startDrain(): void {
    let release: () => void = () => undefined;
    const done = new Promise<void>((resolve) => {
      release = resolve;
    });
    const cancel = this.clock.schedule(this.drainGraceMs, () => this.abort('LOST_SYNC'));
    this.draining = {
      done,
      release: () => {
        cancel();
        release();
      },
    };
  }

  private endDrain(): void {
    const drain = this.draining;
    this.draining = null;
    this.framer.reset();
    drain?.release();
  }

  private waitForBackoff(): Promise<void> {
    const delay = this.notBefore - this.clock.now();
    if (!this.connected || delay <= 0) return Promise.resolve();
    return new Promise((resolve) => {
      const finish = () => {
        this.releaseBackoff = null;
        resolve();
      };
      const cancel = this.clock.schedule(delay, finish);
      this.releaseBackoff = () => {
        cancel();
        finish();
      };
    });
  }
}
