import type { EcuRequestId } from '../model/types';

/**
 * Allowlist de comandos (ADR 0004). Qualquer mudança aqui exige nova ADR, aprovação do
 * Fernando e revisão. Os modos 04, 08 e 09, serviços UDS/KWP e comandos AT de escrita
 * (ATSH, ATCRA, ATCF, ATCM, ATMA, ATPP, ATWM) simplesmente não têm identificador.
 */
export const ADAPTER_COMMANDS = {
  RESET: 'ATZ',
  IDENTIFY: 'ATI',
  ECHO_OFF: 'ATE0',
  LINEFEEDS_OFF: 'ATL0',
  SPACES_OFF: 'ATS0',
  HEADERS_OFF: 'ATH0',
  HEADERS_ON: 'ATH1',
  PROTOCOL_AUTO: 'ATSP0',
  DESCRIBE_PROTOCOL: 'ATDP',
  READ_VOLTAGE: 'ATRV',
} as const;

export type AdapterCommandId = keyof typeof ADAPTER_COMMANDS;

export const ECU_REQUESTS = {
  PIDS_01_20: '0100',
  PIDS_21_40: '0120',
  PIDS_41_60: '0140',
  MONITOR_STATUS: '0101',
  ENGINE_LOAD: '0104',
  COOLANT_TEMP: '0105',
  ENGINE_RPM: '010C',
  VEHICLE_SPEED: '010D',
  THROTTLE_POS: '0111',
  CONTROL_MODULE_VOLTAGE: '0142',
  // ADR 0009 (aprovada pelo Fernando em 15/12/2026): só leitura, para o laudo de compra.
  DISTANCE_WITH_MIL: '0121',
  DISTANCE_SINCE_CLEAR: '0131',
  TIME_SINCE_CLEAR: '014E',
  // ADR 0010 (aprovada pelo Fernando em 17/12/2026): só leitura, sensores extras do Ao vivo.
  INTAKE_PRESSURE: '010B',
  INTAKE_AIR_TEMP: '010F',
  MAF_FLOW: '0110',
  TIMING_ADVANCE: '010E',
  SHORT_FUEL_TRIM_1: '0106',
  LONG_FUEL_TRIM_1: '0107',
  BARO_PRESSURE: '0133',
  STORED_DTCS: '03',
  PENDING_DTCS: '07',
  PERMANENT_DTCS: '0A',
} as const satisfies Record<EcuRequestId, string>;

export type AllowedText =
  (typeof ADAPTER_COMMANDS)[AdapterCommandId] | (typeof ECU_REQUESTS)[EcuRequestId];

declare const allowedBrand: unique symbol;

/** Comando já validado. Só `CommandPolicy` cria valores deste tipo: texto livre não compila. */
export interface AllowedCommand {
  readonly text: AllowedText;
  readonly [allowedBrand]: true;
}

const ALLOWED_TEXTS: ReadonlySet<string> = new Set<string>([
  ...Object.values(ADAPTER_COMMANDS),
  ...Object.values(ECU_REQUESTS),
]);

export class ForbiddenCommandError extends Error {
  constructor(text: string) {
    super(`Comando fora da allowlist: ${JSON.stringify(text)}`);
    this.name = 'ForbiddenCommandError';
  }
}

function make(text: AllowedText): AllowedCommand {
  return Object.freeze({ text }) as AllowedCommand;
}

export const CommandPolicy = {
  adapter(id: AdapterCommandId): AllowedCommand {
    return make(ADAPTER_COMMANDS[id]);
  },
  ecu(id: EcuRequestId): AllowedCommand {
    return make(ECU_REQUESTS[id]);
  },
  /** Confere o texto exato. Usado pela fila antes de cada escrita (defesa em profundidade). */
  isAllowedLine(text: string): boolean {
    return ALLOWED_TEXTS.has(text);
  },
  assertAllowedLine(text: string): void {
    if (!ALLOWED_TEXTS.has(text)) throw new ForbiddenCommandError(text);
  },
  allowedTexts(): readonly string[] {
    return [...ALLOWED_TEXTS];
  },
} as const;
