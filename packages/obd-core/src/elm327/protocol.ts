import type { AdapterProfile, ConnectionErrorCode } from '../model/types';
import { CommandPolicy, type AllowedCommand } from '../policy/commands';
import type { CancelToken } from '../transport/types';
import { parseAdapterVoltage } from '../decoder/obd';
import type { CommandQueue } from './queue';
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

function failureCode(outcome: RequestOutcome): ConnectionErrorCode {
  if (outcome.kind === 'CANCELLED') return 'CANCELLED';
  if (outcome.kind === 'DISCONNECTED') return 'CONNECTION_LOST';
  return 'ADAPTER_NOT_RESPONDING';
}

/**
 * Conversa com o ELM327 (docs/hardware/elm327-comandos.md). Inicialização tolerante:
 * clones que não entendem ATH1, ATRV ou ATDP seguem funcionando, e o perfil registra a limitação.
 */
export class Elm327Protocol {
  constructor(
    private readonly queue: CommandQueue,
    readonly timeouts: ProtocolTimeouts = DEFAULT_TIMEOUTS,
  ) {}

  async request(
    command: AllowedCommand,
    token: CancelToken,
    timeoutMs = this.timeouts.commandMs,
  ): Promise<RequestOutcome> {
    const result = await this.queue.send(command, { timeoutMs, signal: token });
    if (result.status === 'FRAME') return { kind: 'REPLY', reply: classifyReply(result.lines) };
    return { kind: result.status };
  }

  async initialize(token: CancelToken): Promise<InitResult> {
    // 1. Reinício. Se o ATZ não responder, tenta ATI antes de desistir.
    let identity = await this.request(CommandPolicy.adapter('RESET'), token, this.timeouts.resetMs);
    if (identity.kind === 'TIMEOUT')
      identity = await this.request(CommandPolicy.adapter('IDENTIFY'), token);
    if (identity.kind !== 'REPLY') return { ok: false, code: failureCode(identity) };
    let reportedId = elmId(identity.reply);

    // 2. Formato da resposta. Comando não entendido ("?") é tolerado; silêncio não.
    for (const id of ['ECHO_OFF', 'LINEFEEDS_OFF', 'SPACES_OFF'] as const) {
      const r = await this.request(CommandPolicy.adapter(id), token);
      if (r.kind !== 'REPLY') return { ok: false, code: failureCode(r) };
    }
    const headers = await this.request(CommandPolicy.adapter('HEADERS_ON'), token);
    if (headers.kind !== 'REPLY') return { ok: false, code: failureCode(headers) };
    const protocol = await this.request(CommandPolicy.adapter('PROTOCOL_AUTO'), token);
    if (protocol.kind !== 'REPLY') return { ok: false, code: failureCode(protocol) };

    if (reportedId === null) {
      const ati = await this.request(CommandPolicy.adapter('IDENTIFY'), token);
      if (ati.kind !== 'REPLY') return { ok: false, code: failureCode(ati) };
      reportedId = elmId(ati.reply);
    }

    const rv = await this.request(CommandPolicy.adapter('READ_VOLTAGE'), token);
    if (rv.kind === 'CANCELLED' || rv.kind === 'DISCONNECTED') {
      return { ok: false, code: failureCode(rv) };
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
