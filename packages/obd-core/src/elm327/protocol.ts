import type { AdapterProfile, ConnectionErrorCode } from '../model/types';
import { CommandPolicy, type AllowedCommand } from '../policy/commands';
import type { CancelToken } from '../transport/types';
import { parseAdapterVoltage } from '../decoder/obd';
import type { CommandQueue, QueuePriority } from './queue';
import { parseFrames, type ProtocolFamily } from '../decoder/frames';
import { classifyReply, type AdapterReply } from './response';

export interface ProtocolTimeouts {
  /** ATZ reinicia o adaptador e demora mais. */
  resetMs: number;
  /** Prazo padrão de um comando. */
  commandMs: number;
  /** Primeiro pedido à central: o ELM327 procura o protocolo ("SEARCHING..."). */
  searchMs: number;
}

export const DEFAULT_TIMEOUTS: ProtocolTimeouts = {
  resetMs: 3000,
  commandMs: 1500,
  searchMs: 10000,
};

export type RequestOutcome =
  | { kind: 'REPLY'; reply: AdapterReply }
  | { kind: 'TIMEOUT' }
  | { kind: 'CANCELLED' }
  | { kind: 'DISCONNECTED' };

export type InitResult =
  { ok: true; profile: AdapterProfile } | { ok: false; code: ConnectionErrorCode };

/**
 * Conversa com o ELM327 (docs/hardware/elm327-comandos.md). Inicialização tolerante:
 * clones que não entendem ATH1, ATRV ou ATDP seguem funcionando, e o perfil registra a limitação.
 */
/** Política de falhas de software offline, sem qualquer inferência de tráfego físico seguro. */
export const MAX_CONSECUTIVE_COMMUNICATION_FAULTS = 3;
const OFFLINE_BACKOFF_MS = 100;

export class Elm327Protocol {
  private consecutiveFaults = 0;
  private frameContext: { headers: boolean; family: ProtocolFamily | null } | null = null;

  setResponseContext(headers: boolean, family: ProtocolFamily | null): void {
    this.frameContext = { headers, family };
  }
  constructor(
    private readonly queue: CommandQueue,
    readonly timeouts: ProtocolTimeouts = DEFAULT_TIMEOUTS,
  ) {}

  async request(
    command: AllowedCommand,
    token: CancelToken,
    timeoutMs = this.timeouts.commandMs,
    priority: QueuePriority = 'INTERACTIVE',
  ): Promise<RequestOutcome> {
    const result = await this.queue.send(command, { timeoutMs, signal: token, priority });
    if (result.status === 'BACKPRESSURE') return { kind: 'CANCELLED' };
    if (result.status === 'TIMEOUT') {
      if (this.noteFault(false)) return { kind: 'DISCONNECTED' };
      return { kind: 'TIMEOUT' };
    }
    if (result.status !== 'FRAME') return { kind: result.status };
    const reply = classifyReply(result.lines);
    const fault =
      reply.kind === 'BUS_ERROR' ||
      reply.kind === 'STOPPED' ||
      reply.kind === 'UNABLE_TO_CONNECT' ||
      (command.text[0] === '0' &&
        (reply.kind === 'TEXT' ||
          reply.kind === 'OK' ||
          (reply.kind === 'DATA' && !this.expectedData(command.text, reply.lines))));
    if (fault) {
      if (this.noteFault(true)) return { kind: 'DISCONNECTED' };
      if (reply.kind === 'DATA') return { kind: 'REPLY', reply: { kind: 'TEXT', lines: [] } };
    } else this.consecutiveFaults = 0;
    return { kind: 'REPLY', reply };
  }

  private noteFault(backoff: boolean): boolean {
    this.consecutiveFaults++;
    if (
      this.consecutiveFaults >= (this.queue.experimental ? 1 : MAX_CONSECUTIVE_COMMUNICATION_FAULTS)
    ) {
      this.queue.abort('COMMUNICATION_FAULT');
      return true;
    }
    if (backoff) this.queue.deferFor(OFFLINE_BACKOFF_MS * this.consecutiveFaults);
    return false;
  }

  private expectedData(text: string, lines: string[]): boolean {
    if (!this.frameContext) return true;
    const frames = parseFrames(lines, this.frameContext);
    if (!frames.ok) return false;
    const service = Number.parseInt(text.slice(0, 2), 16);
    const pid = text.length >= 4 ? Number.parseInt(text.slice(2, 4), 16) : null;
    return frames.messages.some(
      ({ data }) =>
        (data[0] === 0x7f && data[1] === service) ||
        (data[0] === service + 0x40 && (pid === null || data[1] === pid)),
    );
  }
  /**
   * Código de falha da inicialização. Se a fila perdeu a sincronia (resposta que não veio nem
   * na carência), o problema é o adaptador mudo, não a queda do link.
   */
  private failureCode(outcome: RequestOutcome): ConnectionErrorCode {
    if (outcome.kind === 'CANCELLED') return 'CANCELLED';
    if (outcome.kind === 'DISCONNECTED')
      return this.queue.lostReason === 'LOST_SYNC' ? 'ADAPTER_NOT_RESPONDING' : 'CONNECTION_LOST';
    return 'ADAPTER_NOT_RESPONDING';
  }

  async initialize(token: CancelToken): Promise<InitResult> {
    // 1. Reinício. Se o ATZ não responder no prazo, a fila espera a resposta atrasada na
    //    carência; se ela vier, pergunta ATI. Se não vier, a fila se encerra (sem sincronia).
    let identity = await this.request(CommandPolicy.adapter('RESET'), token, this.timeouts.resetMs);
    if (identity.kind === 'TIMEOUT')
      identity = await this.request(CommandPolicy.adapter('IDENTIFY'), token);
    if (identity.kind !== 'REPLY') return { ok: false, code: this.failureCode(identity) };
    let reportedId = elmId(identity.reply);

    // 2. Formato da resposta. Comando não entendido ("?") é tolerado; silêncio não.
    for (const id of ['ECHO_OFF', 'LINEFEEDS_OFF', 'SPACES_OFF'] as const) {
      const r = await this.request(CommandPolicy.adapter(id), token);
      if (r.kind !== 'REPLY') return { ok: false, code: this.failureCode(r) };
    }
    const headers = await this.request(CommandPolicy.adapter('HEADERS_ON'), token);
    if (headers.kind !== 'REPLY') return { ok: false, code: this.failureCode(headers) };
    const protocol = await this.request(CommandPolicy.adapter('PROTOCOL_AUTO'), token);
    if (protocol.kind !== 'REPLY') return { ok: false, code: this.failureCode(protocol) };

    if (reportedId === null) {
      const ati = await this.request(CommandPolicy.adapter('IDENTIFY'), token);
      if (ati.kind !== 'REPLY') return { ok: false, code: this.failureCode(ati) };
      reportedId = elmId(ati.reply);
    }

    const rv = await this.request(CommandPolicy.adapter('READ_VOLTAGE'), token);
    if (rv.kind === 'CANCELLED' || rv.kind === 'DISCONNECTED') {
      return { ok: false, code: this.failureCode(rv) };
    }
    const voltage =
      rv.kind === 'REPLY' && rv.reply.kind === 'TEXT' ? parseAdapterVoltage(rv.reply.lines) : null;

    return {
      ok: true,
      profile: {
        reportedId,
        supportsVoltage: voltage !== null,
        voltage,
        headersEnabled: headers.reply.kind === 'OK',
        supportsProtocolDescription: true, // confirmado em describeProtocol()
      },
    };
  }

  /** ATRV → tensão no conector OBD (V). null se o adaptador não souber ou a resposta for estranha. */
  async readVoltage(
    token: CancelToken,
  ): Promise<RequestOutcome | { kind: 'VOLTAGE'; volts: number | null }> {
    const r = await this.request(CommandPolicy.adapter('READ_VOLTAGE'), token);
    if (r.kind !== 'REPLY') return r;
    return {
      kind: 'VOLTAGE',
      volts: r.reply.kind === 'TEXT' ? parseAdapterVoltage(r.reply.lines) : null,
    };
  }

  /** ATDP → "ISO 15765-4 (CAN 11/500)" (sem o prefixo "AUTO, "); null se o adaptador não souber. */
  async describeProtocol(
    token: CancelToken,
  ): Promise<RequestOutcome | { kind: 'DESCRIPTION'; text: string | null }> {
    const r = await this.request(CommandPolicy.adapter('DESCRIBE_PROTOCOL'), token);
    if (r.kind !== 'REPLY') return r;
    if (r.reply.kind !== 'TEXT' && r.reply.kind !== 'DATA')
      return { kind: 'DESCRIPTION', text: null };
    const text = (r.reply.lines[0] ?? '').replace(/^AUTO,\s*/i, '').trim();
    return { kind: 'DESCRIPTION', text: text.length > 0 ? text : null };
  }
}

function elmId(reply: AdapterReply): string | null {
  if (reply.kind !== 'TEXT') return null;
  return reply.lines.find((l) => /ELM327|OBD/i.test(l)) ?? reply.lines[0] ?? null;
}
