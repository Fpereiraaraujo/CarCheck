import {
  CommandPolicy,
  assertExpandedCommand,
  isExpandedLine,
  type AllowedCommand,
} from '../policy/commands';
import type { Cancel, CancelToken, Clock, Transport, Unsubscribe } from '../transport/types';
import { cleanFrame, ResponseFramer } from './framer';
import { showsAdapterReset } from './response';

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
  command: AllowedCommand;
  finish: (result: QueueResult) => void;
}

/** Motivo do encerramento da fila. Os três últimos são da proteção da sessão (ADR 0024). */
export type LostReason =
  | 'DISCONNECTED'
  | 'LOST_SYNC'
  | 'WRITE_FAILED'
  | 'CLOSED'
  | 'ADAPTER_RESET'
  | 'BUS_FAULT'
  | 'VEHICLE_OFF';

/** Respiro depois de um tropeço (sem resposta, resposta estragada ou erro da rede do carro). */
export const BREATHE_MS = 250;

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
 * - Antes de escrever, confere o texto exato contra a allowlist (ADR 0004). O modo 04
 *   (ADR 0011) só passa se o comando veio do caminho protegido da sessão.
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
  private readOnly = false;
  private modulesBlocked = false;
  private expandedReal = false;
  /** Motivo do encerramento, para diagnóstico (null enquanto a fila está viva). */
  private closedReason: LostReason | null = null;
  private resetSeen = false;
  /** Antes deste instante nada é escrito. */
  private quietUntil = 0;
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
    this.readOnly = true;
  }

  /** Irreversível nesta fila: nada de airbag, ABS ou câmbio (versão da loja, ADR 0026). */
  blockModules(): void {
    this.modulesBlocked = true;
  }

  /** Aceita os parâmetros do diagnóstico expandido no scanner real (ADR 0104). */
  allowExpandedReal(): void {
    this.expandedReal = true;
  }

  /** O próximo comando espera um pouco: insistir sem pausa piora adaptador ou rede com defeito. */
  breathe(): void {
    this.quietUntil = this.clock.now() + BREATHE_MS;
  }

  close(reason: LostReason = 'CLOSED'): void {
    for (const off of this.unsubscribe) off();
    this.closedReason ??= reason;
    this.onDisconnected();
  }

  /** Por que a fila deixou de aceitar comandos (null = ainda aceita). */
  get lostReason(): LostReason | null {
    return this.closedReason;
  }

  /**
   * O adaptador se reiniciou sozinho (LV RESET, ou o nome dele sem ninguém pedir): voltou à
   * configuração de fábrica, e as respostas seguintes não têm o formato que a sessão espera.
   */
  get adapterReset(): boolean {
    return this.resetSeen;
  }

  private async execute(command: AllowedCommand, options: SendOptions): Promise<QueueResult> {
    if (options.signal?.cancelled) return { status: 'CANCELLED' };
    if (!this.connected) return { status: 'DISCONNECTED' };
    await this.waitForDrain();
    const quiet = this.quietUntil - this.clock.now();
    if (quiet > 0 && this.connected)
      await new Promise<void>((resolve) => void this.clock.schedule(quiet, resolve));
    if (options.signal?.cancelled) return { status: 'CANCELLED' };
    if (!this.connected) return { status: 'DISCONNECTED' };

    if (this.readOnly) CommandPolicy.assertAllowedLine(command.text);
    if (isExpandedLine(command.text)) {
      assertExpandedCommand(
        command,
        this.transport.origin,
        this.expandedReal && !this.modulesBlocked,
      );
    } else {
      CommandPolicy.assertSendable(command);
    }
    if (this.modulesBlocked) CommandPolicy.assertNotModule(command);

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
      this.inFlight = { command, finish };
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
      this.transport.write(encoder(`${command.text}\r`)).catch(() => {
        this.closedReason ??= 'WRITE_FAILED';
        this.connected = false;
        finish({ status: 'DISCONNECTED' });
        this.endDrain();
      });
    });
  }

  private onData(chunk: Uint8Array): void {
    for (const raw of this.framer.push(chunk)) {
      this.noteReset(raw);
      if (this.draining) {
        this.endDrain();
        continue;
      }
      const current = this.inFlight;
      if (!current) continue; // resposta sem pedido: descartada
      current.finish({ status: 'FRAME', lines: cleanFrame(raw, current.command.text) });
    }
    if (this.framer.overflowed) this.close('LOST_SYNC');
  }

  private noteReset(raw: string): void {
    const sent = this.inFlight?.command.text;
    if (sent === 'ATZ') this.resetSeen = false;
    // Resposta atrasada de um ATZ ou ATI pode chegar durante o dreno: não é reinício.
    else if (sent !== 'ATI' && !this.draining && showsAdapterReset(raw)) this.resetSeen = true;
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
