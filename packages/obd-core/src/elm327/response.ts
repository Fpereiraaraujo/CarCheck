/**
 * Classificação de uma resposta limpa do ELM327 (docs/hardware/elm327-comandos.md).
 */
export type AdapterReply =
  | { kind: 'OK' }
  | { kind: 'DATA'; lines: string[] }
  | { kind: 'TEXT'; lines: string[] }
  | { kind: 'NO_DATA' }
  | { kind: 'UNKNOWN_COMMAND' }
  | { kind: 'UNABLE_TO_CONNECT' }
  | { kind: 'BUS_ERROR'; detail: string }
  | { kind: 'STOPPED' };

const BUS_ERRORS = [
  /^CAN ERROR$/i,
  /^BUS ERROR$/i,
  /^BUS BUSY$/i,
  /^BUS INIT:.*ERROR$/i,
  /^<DATA ERROR/i,
  /^<RX ERROR/i,
  /^FB ERROR$/i,
  /^BUFFER FULL$/i,
  /^ERR\d\d$/i,
  /^LV RESET$/i,
];

/** Erros da rede do carro, não de uma resposta só: repetir o pedido piora a situação. */
const NETWORK_FAULT = /^(?:CAN ERROR|BUS ERROR|BUS BUSY|FB ERROR)$/i;

export function isNetworkFault(reply: AdapterReply): boolean {
  return reply.kind === 'BUS_ERROR' && NETWORK_FAULT.test(reply.detail);
}

/** O adaptador se reiniciou ou acusou defeito interno (ERR94 também volta ao padrão). */
export function showsAdapterReset(raw: string): boolean {
  return raw.split(/[\r\n]+/).some((l) => /^\s*(?:LV RESET|ERR\d\d|ELM327\b.*)\s*$/i.test(l));
}

const HEX_LINE = /^[0-9A-F\s:]+$/i;

export function classifyReply(lines: string[]): AdapterReply {
  if (lines.length === 0) return { kind: 'NO_DATA' };
  const last = lines[lines.length - 1] ?? '';
  if (lines.some((l) => /^NO DATA$/i.test(l))) return { kind: 'NO_DATA' };
  if (lines.some((l) => l === '?')) return { kind: 'UNKNOWN_COMMAND' };
  if (lines.some((l) => /^UNABLE TO CONNECT$/i.test(l))) return { kind: 'UNABLE_TO_CONNECT' };
  if (lines.some((l) => /^STOPPED$/i.test(l))) return { kind: 'STOPPED' };
  const busError = lines.find((l) => BUS_ERRORS.some((re) => re.test(l)));
  if (busError !== undefined) return { kind: 'BUS_ERROR', detail: busError };
  if (lines.length === 1 && /^OK$/i.test(last)) return { kind: 'OK' };
  if (lines.every((l) => HEX_LINE.test(l))) return { kind: 'DATA', lines };
  return { kind: 'TEXT', lines };
}
