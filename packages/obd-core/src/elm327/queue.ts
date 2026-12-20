import { CommandPolicy, type AllowedCommand } from '../policy/commands';
import {
  isOfflineOrigin,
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
  | { status: 'DISCONNECTED' };

export interface SendOptions {
  timeoutMs: number;
  signal?: CancelToken;
}

interface InFlight {
  text: string;
  finish: (result: QueueResult) => void;
}

/** Folga depois do prazo, para eventos de dados que já chegaram e ainda não foram tratados. */
export const TIMEOUT_SETTLE_MS = 50;

const encoder = (text: string): Uint8Array => {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i) & 0x7f;
  return bytes;
};

/**
 * Fila de comandos: um por vez, com timeout, cancelamento e descarte de resposta atrasada.
 *
 * - Antes de escrever, confere a origem offline e o texto exato contra a allowlist.
 *   O modo 04 e a descoberta proprietária estão bloqueados.
 * - Se o prazo acaba sem `>`, devolve TIMEOUT e entra em "dreno": a próxima resposta que
 *   chegar (a atrasada) é descartada, e só então o próximo comando é escrito.
 * - Se a carência do dreno acaba sem `>`, não há como saber se a resposta atrasada ainda vem:
 *   a fila perde a sincronia e se encerra (DISCONNECTED para o pedido seguinte e todos os
 *   outros). A sessão exige reconexão. Esperar mais ou "limpar o buffer" só deslocaria o
 *   problema: a resposta antiga poderia ser entregue ao pedido novo.
 * - Falha de escrita também encerra a fila: o link não é confiável.
 * - Com o sinal abortado, nada mais é escrito.
 */
export class CommandQueue {
  private readonly framer = new ResponseFramer();
  private inFlight: InFlight | null = null;
  private draining: { until: number; release: (() => void) | null } | null = null;
  private tail: Promise<unknown> = Promise.resolve();
  private connected = true;
  /** Motivo do encerramento, para diagnóstico (null enquanto a fila está viva). */
  private closedReason: 'DISCONNECTED' | 'LOST_SYNC' | 'WRITE_FAILED' | 'CLOSED' | null = null;
  private readonly unsubscribe: Unsubscribe[];

  constructor(
    private readonly transport: Transport,
    private readonly clock: Clock,
    private readonly drainGraceMs = 1000,
  ) {
    this.unsubscribe = [
      transport.onData((chunk) => this.onData(chunk)),
      transport.onStateChange((state) => {
        if (state === 'DISCONNECTED') this.onDisconnected();
      }),
    ];
  }

  send(command: AllowedCommand, options: SendOptions): Promise<QueueResult> {
    const run = this.tail.then(() => this.execute(command, options));
    this.tail = run.catch(() => undefined);
    return run;
  }

  /** Irreversível nesta fila: uma sessão de compra só aceita a allowlist de leitura. */
  restrictToReadOnly(): void {
    // P0: desde a criação, todas as filas já são somente leitura.
  }

  close(): void {
    for (const off of this.unsubscribe) off();
    this.closedReason ??= 'CLOSED';
    this.onDisconnected();
  }

  /** Por que a fila deixou de aceitar comandos (null = ainda aceita). */
  get lostReason(): 'DISCONNECTED' | 'LOST_SYNC' | 'WRITE_FAILED' | 'CLOSED' | null {
    return this.closedReason;
  }

  private async execute(command: AllowedCommand, options: SendOptions): Promise<QueueResult> {
    if (options.signal?.cancelled) return { status: 'CANCELLED' };
    if (!this.connected || !isOfflineOrigin(this.transport.origin))
      return { status: 'DISCONNECTED' };
    await this.waitForDrain();
    if (options.signal?.cancelled) return { status: 'CANCELLED' };
    if (!this.connected || !isOfflineOrigin(this.transport.origin))
      return { status: 'DISCONNECTED' };

    const text = CommandPolicy.assertSendable(command);

    return new Promise<QueueResult>((resolve) => {
      let settled = false;
      let cancelTimer: Cancel = () => undefined;
      let offCancel: () => void = () => undefined;
      const finish = (result: QueueResult, expectLate = false) => {
        if (settled) return;
        settled = true;
        cancelTimer();
        offCancel();
        this.inFlight = null;
        if (expectLate) this.startDrain();
        resolve(result);
      };
      this.inFlight = { text, finish };
      // Ao vencer o prazo, espera mais um instante antes de declarar TIMEOUT: se o celular
      // travou por um momento, a resposta pode já estar na fila de eventos, atrás do timer.
      cancelTimer = this.clock.schedule(options.timeoutMs, () => {
        cancelTimer = this.clock.schedule(TIMEOUT_SETTLE_MS, () =>
          finish({ status: 'TIMEOUT' }, true),
        );
      });
      if (options.signal) {
        offCancel = options.signal.onCancel(() => finish({ status: 'CANCELLED' }, true));
      }
      this.transport.write(encoder(`${text}\r`)).catch(() => {
        this.closedReason ??= 'WRITE_FAILED';
        this.connected = false;
        finish({ status: 'DISCONNECTED' });
        this.endDrain();
      });
    });
  }

  private onData(chunk: Uint8Array): void {
    for (const raw of this.framer.push(chunk)) {
      if (this.draining) {
        this.endDrain();
        continue;
      }
      const current = this.inFlight;
      if (!current) continue; // resposta sem pedido: descartada
      current.finish({ status: 'FRAME', lines: cleanFrame(raw, current.text) });
    }
  }

  private startDrain(): void {
    this.draining = { until: this.clock.now() + this.drainGraceMs, release: null };
  }

  private endDrain(): void {
    const release = this.draining?.release;
    this.draining = null;
    release?.();
  }

  private waitForDrain(): Promise<void> {
    const drain = this.draining;
    if (!drain) return Promise.resolve();
    const remaining = drain.until - this.clock.now();
    return new Promise<void>((resolve) => {
      const cancel = this.clock.schedule(Math.max(remaining, 0), () => {
        // A resposta atrasada não veio: a sincronia com o adaptador se perdeu. Não segue.
        if (this.draining === drain) {
          this.draining = null;
          this.framer.reset();
          this.closedReason ??= 'LOST_SYNC';
          this.connected = false;
        }
        resolve();
      });
      drain.release = () => {
        cancel();
        this.framer.reset();
        resolve();
      };
    });
  }

  private onDisconnected(): void {
    this.closedReason ??= 'DISCONNECTED';
    this.connected = false;
    this.inFlight?.finish({ status: 'DISCONNECTED' });
    this.endDrain();
  }
}
