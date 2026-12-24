import { parseFrames, type EcuMessage, type ProtocolFamily } from '../decoder/frames';
import {
  CommandPolicy,
  ECU_REQUESTS,
  SERVICE_REQUESTS,
  isExpandedSimulationLine,
} from '../policy/commands';
import type { Clock } from '../transport/types';
import type { RequestOutcome } from './protocol';
import { isNetworkFault } from './response';

/** Erros seguidos da rede do carro antes de parar. Um só pode ser um soluço; dois, não. */
export const MAX_NETWORK_FAULTS = 2;
/**
 * Carro desligado: leituras que ele diz ter ficam sem resposta, tantas vezes seguidas e por
 * tanto tempo. Os dois juntos, para um pedido lento isolado não encerrar a sessão.
 */
export const VEHICLE_OFF_REQUESTS = 5;
export const VEHICLE_OFF_MS = 12_000;

export type GuardVerdict = 'OK' | 'DAMAGED' | 'BUS_FAULT' | 'VEHICLE_OFF';

/** Leituras do modo 01: pedidas só quando o carro diz que tem. Silêncio nelas não é normal. */
const LIVE_READS: ReadonlySet<string> = new Set(
  Object.values(ECU_REQUESTS).filter((t) => t.startsWith('01')),
);

/**
 * Proteção da sessão (ADR 0024): olha toda resposta num ponto só e decide se dá para confiar
 * nela e se ainda faz sentido perguntar ao carro.
 */
export class SessionGuard {
  private networkFaults = 0;
  private silent: { since: number; count: number } | null = null;
  private readonly padded = new Set<string>();
  /** Centrais que ora completam o quadro, ora não: delas o tamanho não prova nada. */
  private readonly irregular = new Set<string>();

  constructor(
    private readonly clock: Clock,
    private readonly format: { headers: boolean; family: ProtocolFamily | null },
  ) {}

  inspect(text: string, outcome: RequestOutcome): GuardVerdict {
    if (outcome.kind === 'CANCELLED' || outcome.kind === 'DISCONNECTED') return 'OK';
    const reply = outcome.kind === 'REPLY' ? outcome.reply : null;
    if (reply && isNetworkFault(reply))
      return ++this.networkFaults >= MAX_NETWORK_FAULTS ? 'BUS_FAULT' : 'OK';
    // A descoberta de módulos troca o cabeçalho e o protocolo: o formato lá é outro.
    const standard =
      CommandPolicy.isAllowedLine(text) ||
      isExpandedSimulationLine(text) ||
      text === SERVICE_REQUESTS.CLEAR_DTCS;
    if (text.startsWith('AT') || !standard) return 'OK';

    if (reply?.kind === 'DATA' || reply?.kind === 'TEXT') {
      this.networkFaults = 0;
      this.silent = null;
      return reply.kind === 'DATA' && this.readable(reply.lines) ? 'OK' : 'DAMAGED';
    }
    const noAnswer =
      reply === null || reply.kind === 'NO_DATA' || reply.kind === 'UNABLE_TO_CONNECT';
    if (!noAnswer || (!LIVE_READS.has(text) && !isExpandedSimulationLine(text))) return 'OK';
    const now = this.clock.now();
    this.silent = { since: this.silent?.since ?? now, count: (this.silent?.count ?? 0) + 1 };
    return this.silent.count >= VEHICLE_OFF_REQUESTS && now - this.silent.since >= VEHICLE_OFF_MS
      ? 'VEHICLE_OFF'
      : 'OK';
  }

  /**
   * Uma central pode completar uns quadros e outros não. Se a mesma resposta veio duas vezes
   * idêntica e se lê sem a regra do preenchimento, deixa de exigir a regra dessa central.
   */
  acceptRepeated(first: RequestOutcome, second: RequestOutcome): boolean {
    if (first.kind !== 'REPLY' || second.kind !== 'REPLY') return false;
    if (first.reply.kind !== 'DATA' || second.reply.kind !== 'DATA') return false;
    if (first.reply.lines.join('\n') !== second.reply.lines.join('\n')) return false;
    const parsed = parseFrames(second.reply.lines, this.format);
    if (!parsed.ok) return false;
    for (const m of parsed.messages) {
      if (m.ecu === null) continue;
      this.padded.delete(m.ecu);
      this.irregular.add(m.ecu);
    }
    return true;
  }

  /** Aprende com uma resposta boa quais centrais completam os quadros. */
  learn(lines: string[]): EcuMessage[] {
    const parsed = parseFrames(lines, this.format);
    if (!parsed.ok) return [];
    if (this.format.headers && (parsed.family === 'CAN11' || parsed.family === 'CAN29')) {
      const idLength = parsed.family === 'CAN11' ? 3 : 8;
      for (const line of lines) {
        const compact = line.replace(/\s+/g, '').toUpperCase();
        const announced = Number.parseInt(compact.slice(idLength, idLength + 2), 16);
        const ecu = compact.slice(0, idLength);
        if (announced < 7 && compact.length === idLength + 16 && !this.irregular.has(ecu))
          this.padded.add(ecu);
      }
    }
    return parsed.messages;
  }

  private readable(lines: string[]): boolean {
    if (!parseFrames(lines, { ...this.format, padded: this.padded }).ok) return false;
    this.learn(lines);
    return true;
  }
}
