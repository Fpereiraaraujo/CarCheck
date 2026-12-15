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
