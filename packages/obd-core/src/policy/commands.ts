import type { EcuRequestId } from '../model/types';

/**
 * Allowlist de comandos (ADR 0004). Qualquer mudança aqui exige nova ADR, aprovação do
 * Fernando e revisão. Os modos 08 e 09, serviços UDS/KWP e comandos AT de escrita
 * (ATSH, ATCRA, ATCF, ATCM, ATMA, ATPP, ATWM) simplesmente não têm identificador.
 *
 * O modo 04 (apagar códigos, ADR 0011) é o único comando que muda algo na central. Ele fica
 * fora desta allowlist de leitura: só `ObdSession.clearTroubleCodes` cria esse comando, depois
 * de conferir motor desligado e carro parado (ver `policy/serviceCommands.ts`).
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
  | (typeof ADAPTER_COMMANDS)[AdapterCommandId]
  | (typeof ECU_REQUESTS)[EcuRequestId]
  | (typeof SERVICE_REQUESTS)[ServiceRequestId]
  | (typeof PROBE_COMMANDS)[ProbeCommandId];

declare const allowedBrand: unique symbol;

/** Comando já validado. Só `CommandPolicy` cria valores deste tipo: texto livre não compila. */
export interface AllowedCommand {
  readonly text: AllowedText;
  readonly [allowedBrand]: true;
}

/**
 * Comandos que mudam algo na central (ADR 0011). Não entram em `allowedTexts()` nem em
 * `isAllowedLine`: a fila só os aceita quando o objeto foi criado por `mintServiceCommand`.
 */
export const SERVICE_REQUESTS = {
  CLEAR_DTCS: '04',
} as const;

export type ServiceRequestId = keyof typeof SERVICE_REQUESTS;

/**
 * Descoberta de módulos (ADR 0012, proposta): troca o cabeçalho para falar com ABS, airbag e
 * câmbio dos Hyundai/Kia e pede só a LEITURA dos códigos (UDS 19 02 FF e KWP 18 00 FF 00).
 * Nada que apague ou altere. Só `ObdSession.probeModules` cria estes comandos, e ela sempre
 * volta o cabeçalho e o filtro ao padrão no fim.
 */
export const PROBE_COMMANDS = {
  HEADER_ABS: 'ATSH7D1',
  FILTER_ABS: 'ATCRA7D9',
  HEADER_SRS: 'ATSH7D2',
  FILTER_SRS: 'ATCRA7DA',
  HEADER_TCM: 'ATSH7E1',
  FILTER_TCM: 'ATCRA7E9',
  READ_DTC_UDS: '1902FF',
  READ_DTC_KWP: '1800FF00',
  HEADER_DEFAULT: 'ATSH7DF',
  FILTER_DEFAULT: 'ATCRA',
} as const;

export type ProbeCommandId = keyof typeof PROBE_COMMANDS;

const minted = new WeakSet<object>();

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
  /**
   * Conferência da fila antes de escrever: comando de leitura da allowlist, ou comando de
   * serviço criado pelo caminho protegido (o mesmo objeto, não uma cópia com o mesmo texto).
   */
  assertSendable(command: AllowedCommand): void {
    if (ALLOWED_TEXTS.has(command.text)) return;
    const isService = (
      [...Object.values(SERVICE_REQUESTS), ...Object.values(PROBE_COMMANDS)] as string[]
    ).includes(command.text);
    if (isService && minted.has(command)) return;
    throw new ForbiddenCommandError(command.text);
  },
  allowedTexts(): readonly string[] {
    return [...ALLOWED_TEXTS];
  },
} as const;

/**
 * Cria um comando de serviço (ADR 0011). Uso interno do núcleo: não é exportado pelo pacote.
 * Só `ObdSession.clearTroubleCodes` chama, depois das conferências de segurança.
 */
export function mintServiceCommand(id: ServiceRequestId): AllowedCommand {
  const command = make(SERVICE_REQUESTS[id]);
  minted.add(command);
  return command;
}

/** Comando da descoberta de módulos (ADR 0012). Uso interno: só `ObdSession.probeModules`. */
export function mintProbeCommand(id: ProbeCommandId): AllowedCommand {
  const command = make(PROBE_COMMANDS[id]);
  minted.add(command);
  return command;
}
