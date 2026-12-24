import type { AdapterProfile, ConnectionErrorCode } from '../model/types';
import { CommandPolicy, type AllowedCommand } from '../policy/commands';
import type { SessionGuard } from './guard';
import type { CancelToken } from '../transport/types';
import { parseAdapterVoltage } from '../decoder/obd';
import type { CommandQueue } from './queue';
import { classifyReply, isNetworkFault, type AdapterReply } from './response';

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

/** Resposta que não dá para ler com segurança: quem pediu a trata como inválida. */
const UNREADABLE: RequestOutcome = { kind: 'REPLY', reply: { kind: 'TEXT', lines: [] } };

/**
 * Conversa com o ELM327 (docs/hardware/elm327-comandos.md). Inicialização tolerante:
 * clones que não entendem ATH1, ATRV ou ATDP seguem funcionando, e o perfil registra a limitação.
 */
export class Elm327Protocol {
  private guard: SessionGuard | null = null;

  constructor(
    private readonly queue: CommandQueue,
    readonly timeouts: ProtocolTimeouts = DEFAULT_TIMEOUTS,
  ) {}

  async request(
    command: AllowedCommand,
    token: CancelToken,
    timeoutMs = this.timeouts.commandMs,
  ): Promise<RequestOutcome> {
    const outcome = await this.ask(command, token, timeoutMs);
    if (!this.guard) return outcome;
    const verdict = this.guard.inspect(command.text, outcome);
    if (
      verdict === 'DAMAGED' ||
      outcome.kind === 'TIMEOUT' ||
      (outcome.kind === 'REPLY' && isNetworkFault(outcome.reply))
    )
      this.queue.breathe();
    if (verdict !== 'DAMAGED') return this.enforce(verdict, outcome);
    // Resposta estragada no caminho: uma leitura pode ser refeita uma vez. Apagar, nunca.
    if (!CommandPolicy.isAllowedLine(command.text) || token.cancelled) return UNREADABLE;
    const again = await this.ask(command, token, timeoutMs);
    const second = this.guard.inspect(command.text, again);
    if (second !== 'DAMAGED') return this.enforce(second, again);
    // Igual nas duas vezes não é perda no caminho: é o jeito de esta central responder.
    return this.guard.acceptRepeated(outcome, again) ? again : UNREADABLE;
  }

  /** Liga a proteção da sessão (ADR 0024). Só depois de conectar, com o formato conhecido. */
  protect(guard: SessionGuard): void {
    this.guard = guard;
  }

  private enforce(
    verdict: 'OK' | 'BUS_FAULT' | 'VEHICLE_OFF',
    outcome: RequestOutcome,
  ): RequestOutcome {
    if (verdict === 'OK') return outcome;
    this.queue.close(verdict);
    return { kind: 'DISCONNECTED' };
  }

  private async ask(
    command: AllowedCommand,
    token: CancelToken,
    timeoutMs: number,
  ): Promise<RequestOutcome> {
    const toVehicle = !command.text.startsWith('AT');
    // Depois de um reinício, cabeçalhos e eco voltam ao padrão: nada mais vai para o carro.
    if (toVehicle && this.queue.adapterReset) this.queue.close('ADAPTER_RESET');
    const result = await this.queue.send(command, { timeoutMs, signal: token });
    if (toVehicle && this.queue.adapterReset) {
      this.queue.close('ADAPTER_RESET');
      return { kind: 'DISCONNECTED' };
    }
    if (result.status === 'FRAME') return { kind: 'REPLY', reply: classifyReply(result.lines) };
    return { kind: result.status };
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
