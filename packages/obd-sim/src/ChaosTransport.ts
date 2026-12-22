import type {
  Cancel,
  Clock,
  DeviceCandidate,
  Transport,
  TransportState,
  Unsubscribe,
} from '@carcheck/obd-core';

import { MockTransport, seededRandom } from './MockTransport';
import type { SimScenario } from './scenario';

/** Uma família de defeito por execução: assim cada falha encontrada tem uma causa só. */
export type ChaosKind =
  /** Controle: nenhum defeito. Qualquer violação aqui é erro do app ou do simulador. */
  | 'NONE'
  /** O adaptador perde 1 a 4 caracteres seguidos (buffer serial cheio). */
  | 'LOST_CHARS'
  /** Some uma linha inteira da resposta (um quadro CAN que não chegou). */
  | 'LOST_LINE'
  /** A resposta termina antes da hora, mas com o `>`. */
  | 'TRUNCATED'
  /** Uma linha chega repetida. */
  | 'DUPLICATED_LINE'
  /** O adaptador relata erro na rede do carro a partir de certo pedido, e continua assim. */
  | 'BUS_ERROR'
  /** O adaptador reinicia sozinho (queda de tensão) e volta à configuração de fábrica. */
  | 'ADAPTER_RESET'
  /** O link Bluetooth cai no meio de uma resposta. */
  | 'DISCONNECT'
  /** Respostas atrasadas ou que nunca chegam. */
  | 'LATE_OR_SILENT'
  /** A pessoa desliga o carro: a central para de responder, o adaptador continua ligado. */
  | 'CAR_OFF';

export const CHAOS_KINDS: readonly ChaosKind[] = [
  'NONE',
  'LOST_CHARS',
  'LOST_LINE',
  'TRUNCATED',
  'DUPLICATED_LINE',
  'BUS_ERROR',
  'ADAPTER_RESET',
  'DISCONNECT',
  'LATE_OR_SILENT',
  'CAR_OFF',
];

export interface ChaosPlan {
  kind: ChaosKind;
  seed: number;
  /** Chance de o defeito atingir cada resposta da central (defeitos intermitentes). */
  rate: number;
  /** Pedido à central (contado depois de conectar) em que o defeito permanente começa. */
  startAt: number;
}

export interface WrittenLine {
  text: string;
  at: number;
}

const BUS_TEXTS = ['CAN ERROR', 'BUS ERROR', 'FB ERROR', 'BUS BUSY'] as const;
const RESET_TEXTS = ['LV RESET', 'ELM327 v1.5'] as const;
const OFF_TEXTS = ['NO DATA', 'UNABLE TO CONNECT'] as const;

const isEcuRequest = (line: string) => !/^AT/i.test(line);

/**
 * Transporte com defeitos: fica entre a sessão e o `MockTransport` e estraga as respostas de
 * forma reproduzível (mesma semente, mesmos defeitos). Só estraga depois de `arm()`, para a
 * conexão começar limpa. Registra cada linha escrita com a hora e quando o defeito começou.
 */
export class ChaosTransport implements Transport {
  readonly origin = 'SIMULATED' as const;
  readonly written: WrittenLine[] = [];
  /** Quando o defeito permanente começou (ERRO, REINÍCIO, CARRO DESLIGADO). */
  faultAt: number | null = null;
  /** Quantas respostas foram estragadas. */
  injected = 0;
  linkOpen = false;
  private readonly inner: MockTransport;
  private readonly random: () => number;
  private readonly dataListeners = new Set<(chunk: Uint8Array) => void>();
  private armed = false;
  private requests = 0;
  private buffer = '';
  /** Linhas à espera de resposta do simulador, na ordem. `null` = reinício interno, descartar. */
  private readonly awaiting: (string | null)[] = [];
  private readonly timers = new Set<Cancel>();

  constructor(
    scenario: SimScenario,
    private readonly clock: Clock,
    readonly plan: ChaosPlan,
  ) {
    this.inner = new MockTransport(scenario, clock, { seed: plan.seed });
    this.random = seededRandom(plan.seed ^ 0x5bd1e995);
    this.inner.onData((chunk) => this.receive(chunk));
    this.inner.onStateChange((s) => {
      this.linkOpen = s === 'CONNECTED';
      if (s !== 'CONNECTED') {
        this.buffer = '';
        this.awaiting.length = 0;
        for (const cancel of this.timers) cancel();
        this.timers.clear();
      }
    });
  }

  arm(): void {
    this.armed = true;
  }

  scan(): Promise<DeviceCandidate[]> {
    return this.inner.scan();
  }

  connect(deviceId: string): Promise<void> {
    return this.inner.connect(deviceId);
  }

  disconnect(): Promise<void> {
    return this.inner.disconnect();
  }

  onStateChange(listener: (s: TransportState) => void): Unsubscribe {
    return this.inner.onStateChange(listener);
  }

  onData(listener: (chunk: Uint8Array) => void): Unsubscribe {
    this.dataListeners.add(listener);
    return () => this.dataListeners.delete(listener);
  }

  write(bytes: Uint8Array): Promise<void> {
    const line = String.fromCharCode(...bytes).replace(/\r$/, '');
    this.written.push({ text: line, at: this.clock.now() });
    this.awaiting.push(line);
    return this.inner.write(bytes);
  }

  private receive(chunk: Uint8Array): void {
    this.buffer += String.fromCharCode(...chunk);
    let end = this.buffer.indexOf('>');
    while (end !== -1) {
      const reply = this.buffer.slice(0, end);
      this.buffer = this.buffer.slice(end + 1);
      const line = this.awaiting.shift();
      if (line !== null && line !== undefined) this.deliver(line, reply);
      end = this.buffer.indexOf('>');
    }
  }

  private deliver(line: string, reply: string): void {
    if (!this.armed || this.plan.kind === 'NONE' || !isEcuRequest(line)) return this.emit(reply);
    this.requests++;
    const { kind, startAt, rate } = this.plan;
    const reached = this.requests >= startAt;
    const hit = this.random() < rate;
    switch (kind) {
      case 'LOST_CHARS':
      case 'LOST_LINE':
      case 'TRUNCATED':
      case 'DUPLICATED_LINE': {
        const damaged = hit ? this.damage(kind, reply) : reply;
        if (damaged !== reply) this.injected++;
        return this.emit(damaged);
      }
      case 'BUS_ERROR':
        if (!reached) return this.emit(reply);
        this.mark();
        return this.emit(`${this.pick(BUS_TEXTS)}\r\r`);
      case 'CAR_OFF':
        if (!reached) return this.emit(reply);
        this.mark();
        return this.emit(`${this.pick(OFF_TEXTS)}\r\r`);
      case 'ADAPTER_RESET':
        if (this.requests !== startAt) return this.emit(reply);
        this.mark();
        // O adaptador volta ao padrão de fábrica: eco e espaços ligados, cabeçalhos desligados.
        this.awaiting.push(null);
        void this.inner.write(Uint8Array.from('ATZ\r', (c) => c.charCodeAt(0)));
        return this.emit(`\r\r${this.pick(RESET_TEXTS)}\r\r`);
      case 'DISCONNECT':
        if (!reached) return this.emit(reply);
        this.mark();
        this.emitRaw(reply.slice(0, Math.floor(reply.length / 2)));
        void this.inner.disconnect();
        return;
      case 'LATE_OR_SILENT':
        if (!hit) return this.emit(reply);
        this.injected++;
        if (this.random() < 0.25) return; // nunca chega
        this.timers.add(
          this.clock.schedule(1200 + Math.floor(this.random() * 1600), () => this.emit(reply)),
        );
        return;
    }
  }

  private mark(): void {
    this.injected++;
    this.faultAt ??= this.clock.now();
  }

  private damage(kind: ChaosKind, reply: string): string {
    if (kind === 'LOST_CHARS') {
      const body = reply.replace(/[\r\n]+$/, '');
      if (body.length < 2) return reply;
      const count = 1 + Math.floor(this.random() * 4);
      const at = Math.floor(this.random() * Math.max(1, body.length - count + 1));
      return `${body.slice(0, at)}${body.slice(at + count)}\r\r`;
    }
    if (kind === 'TRUNCATED') {
      const body = reply.replace(/[\r\n]+$/, '');
      return `${body.slice(0, Math.floor(this.random() * body.length))}\r\r`;
    }
    const lines = reply.split(/[\r\n]+/).filter((l) => l.length > 0);
    if (lines.length === 0) return reply;
    const index = Math.floor(this.random() * lines.length);
    if (kind === 'LOST_LINE') {
      // Com uma linha só, o adaptador diria NO DATA.
      if (lines.length === 1) return 'NO DATA\r\r';
      lines.splice(index, 1);
    } else lines.splice(index, 0, lines[index] ?? '');
    return `${lines.join('\r')}\r\r`;
  }

  private pick<T>(options: readonly T[]): T {
    return options[Math.floor(this.random() * options.length)] as T;
  }

  private emit(reply: string): void {
    this.emitRaw(`${reply}>`);
  }

  private emitRaw(text: string): void {
    if (!this.linkOpen) return;
    const bytes = Uint8Array.from(text, (c) => c.charCodeAt(0));
    for (const listener of this.dataListeners) listener(bytes);
  }
}
