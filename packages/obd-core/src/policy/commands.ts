import type { EcuRequestId } from '../model/types';
import type { ExpandedPidId } from '../diagnostic/expandedCatalog';

/**
 * Allowlist de comandos (ADR 0004). Qualquer mudança aqui exige nova ADR, aprovação do
 * Fernando e revisão. Modos 02 (só quadro 00) e 06 (lista fechada) entram pela ADR 0013; 012F pela 0014.
 * Os modos 08 e 09, serviços UDS/KWP e comandos AT de escrita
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
  // ADR 0014 (aprovada pelo Fernando em 19/12/2026): só leitura, nível de combustível.
  FUEL_LEVEL: '012F',
  STORED_DTCS: '03',
  PENDING_DTCS: '07',
  PERMANENT_DTCS: '0A',
} as const satisfies Record<EcuRequestId, string>;

/**
 * ADR 0013 (aprovada pelo Fernando em 19/12/2026): só leitura.
 * Modo 02, quadro 00 ("foto da falha"): qual código gerou a foto, o mapa de suporte e os PIDs
 * que o app já entende no modo 01. Nenhum outro quadro.
 */
export const FREEZE_FRAME_REQUESTS = {
  DTC: '020200',
  SUPPORT: '020000',
  ENGINE_LOAD: '020400',
  COOLANT_TEMP: '020500',
  SHORT_FUEL_TRIM_1: '020600',
  LONG_FUEL_TRIM_1: '020700',
  INTAKE_PRESSURE: '020B00',
  ENGINE_RPM: '020C00',
  VEHICLE_SPEED: '020D00',
  INTAKE_AIR_TEMP: '020F00',
  THROTTLE_POS: '021100',
} as const;

export type FreezeFrameRequestId = keyof typeof FREEZE_FRAME_REQUESTS;

/**
 * ADR 0013: modo 06 (resultados dos autotestes da central). Mapas de suporte e lista fechada
 * de MIDs: sondas 01–10, catalisador 21–24, EGR/VVT 31–38, EVAP 39–3D, falha de ignição A1–A8.
 */
export const MONITOR_TEST_REQUESTS = {
  MID_00: '0600',
  MID_20: '0620',
  MID_40: '0640',
  MID_60: '0660',
  MID_80: '0680',
  MID_A0: '06A0',
  MID_C0: '06C0',
  MID_E0: '06E0',
  MID_01: '0601',
  MID_02: '0602',
  MID_03: '0603',
  MID_04: '0604',
  MID_05: '0605',
  MID_06: '0606',
  MID_07: '0607',
  MID_08: '0608',
  MID_09: '0609',
  MID_0A: '060A',
  MID_0B: '060B',
  MID_0C: '060C',
  MID_0D: '060D',
  MID_0E: '060E',
  MID_0F: '060F',
  MID_10: '0610',
  MID_21: '0621',
  MID_22: '0622',
  MID_23: '0623',
  MID_24: '0624',
  MID_31: '0631',
  MID_32: '0632',
  MID_33: '0633',
  MID_34: '0634',
  MID_35: '0635',
  MID_36: '0636',
  MID_37: '0637',
  MID_38: '0638',
  MID_39: '0639',
  MID_3A: '063A',
  MID_3B: '063B',
  MID_3C: '063C',
  MID_3D: '063D',
  MID_A1: '06A1',
  MID_A2: '06A2',
  MID_A3: '06A3',
  MID_A4: '06A4',
  MID_A5: '06A5',
  MID_A6: '06A6',
  MID_A7: '06A7',
  MID_A8: '06A8',
} as const;

export type MonitorTestRequestId = keyof typeof MONITOR_TEST_REQUESTS;

export type AllowedText =
  | (typeof ADAPTER_COMMANDS)[AdapterCommandId]
  | (typeof ECU_REQUESTS)[EcuRequestId]
  | (typeof FREEZE_FRAME_REQUESTS)[FreezeFrameRequestId]
  | (typeof MONITOR_TEST_REQUESTS)[MonitorTestRequestId]
  | (typeof SERVICE_REQUESTS)[ServiceRequestId]
  | (typeof PROBE_COMMANDS)[ProbeCommandId]
  | (typeof MODULE_SERVICE_REQUESTS)[ModuleServiceRequestId]
  | (typeof EXPANDED_REQUESTS)[ExpandedPidId];

/**
 * Parâmetros do diagnóstico expandido (ADRs 0101 e 0104), só leitura do modo 01. Ficam fora de
 * `isAllowedLine`: só `ObdSession.readExpanded` cria estes comandos, e a fila só os aceita no
 * simulador ou quando a sessão real foi liberada por `allowExpandedReal`.
 */
export const EXPANDED_REQUESTS = {
  ENGINE_OIL_TEMP: '015C',
  FUEL_PRESSURE_GAUGE: '010A',
  FUEL_RAIL_RELATIVE: '0122',
  FUEL_RAIL_GAUGE: '0123',
  OXYGEN_VOLTAGE_1: '0114',
  OXYGEN_VOLTAGE_2: '0115',
  OXYGEN_WIDE_VOLTAGE_RATIO_1: '0124',
  OXYGEN_WIDE_VOLTAGE_RATIO_2: '0125',
  OXYGEN_WIDE_CURRENT_RATIO_1: '0134',
  OXYGEN_WIDE_CURRENT_RATIO_2: '0135',
  CATALYST_B1S1_TEMP: '013C',
  CATALYST_B2S1_TEMP: '013D',
  CATALYST_B1S2_TEMP: '013E',
  CATALYST_B2S2_TEMP: '013F',
  ETHANOL_PERCENT: '0152',
  HYBRID_REMAINING_LIFE: '015B',
  ENGINE_FUEL_RATE: '015E',
} as const satisfies Record<ExpandedPidId, string>;

const expandedTexts: ReadonlySet<string> = new Set(Object.values(EXPANDED_REQUESTS));
const expandedMinted = new WeakSet<object>();

export function isExpandedLine(text: string): boolean {
  return expandedTexts.has(text);
}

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
  // Linha K (ISO 14230, KWP2000): airbag e ABS dos Kia/Hyundai mais antigos ficam fora do CAN.
  PROTOCOL_KWP_FAST: 'ATSP5',
  FAST_INIT: 'ATFI',
  HEADER_SRS_K: 'ATSH8158F1',
  HEADER_ABS_K: 'ATSH8128F1',
  READ_DTC_KWP_STORED: '1802FF00',
} as const;

export type ProbeCommandId = keyof typeof PROBE_COMMANDS;

/**
 * Apagar códigos de airbag, ABS e câmbio (ADR 0018, pedido do Fernando: "libera apagar qualquer
 * luz"). Só `ObdSession.clearModuleCodes` cria estes comandos, com o cabeçalho do módulo já
 * trocado e depois de conferir motor desligado e carro parado. Sem sessão, segurança ou escrita.
 */
export const MODULE_SERVICE_REQUESTS = {
  CLEAR_DTC_UDS: '14FFFFFF',
  CLEAR_DTC_KWP: '14FF00',
} as const;

export type ModuleServiceRequestId = keyof typeof MODULE_SERVICE_REQUESTS;

const minted = new WeakSet<object>();

const MODULE_TEXTS: ReadonlySet<string> = new Set<string>([
  ...Object.values(PROBE_COMMANDS),
  ...Object.values(MODULE_SERVICE_REQUESTS),
]);

const ALLOWED_TEXTS: ReadonlySet<string> = new Set<string>([
  ...Object.values(ADAPTER_COMMANDS),
  ...Object.values(ECU_REQUESTS),
  ...Object.values(FREEZE_FRAME_REQUESTS),
  ...Object.values(MONITOR_TEST_REQUESTS),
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

/** Uso interno, por ID fechado; a fila ainda confere a origem e a liberação (ADR 0104). */
export function mintExpandedCommand(id: ExpandedPidId): AllowedCommand {
  const text = EXPANDED_REQUESTS[id];
  if (!expandedTexts.has(text)) throw new ForbiddenCommandError(String(text));
  const command = make(text);
  expandedMinted.add(command);
  return command;
}

export function assertExpandedCommand(
  command: AllowedCommand,
  origin: string,
  realAllowed: boolean,
): void {
  const open = origin === 'SIMULATED' || (origin === 'REAL' && realAllowed);
  if (!open || !expandedTexts.has(command.text) || !expandedMinted.has(command)) {
    throw new ForbiddenCommandError(command.text);
  }
}

export const CommandPolicy = {
  adapter(id: AdapterCommandId): AllowedCommand {
    return make(ADAPTER_COMMANDS[id]);
  },
  ecu(id: EcuRequestId): AllowedCommand {
    return make(ECU_REQUESTS[id]);
  },
  /** Modo 02, quadro 00 (ADR 0013). */
  freezeFrame(id: FreezeFrameRequestId): AllowedCommand {
    return make(FREEZE_FRAME_REQUESTS[id]);
  },
  /** Modo 06 (ADR 0013). */
  monitorTest(id: MonitorTestRequestId): AllowedCommand {
    return make(MONITOR_TEST_REQUESTS[id]);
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
      [
        ...Object.values(SERVICE_REQUESTS),
        ...Object.values(PROBE_COMMANDS),
        ...Object.values(MODULE_SERVICE_REQUESTS),
      ] as string[]
    ).includes(command.text);
    if (isService && minted.has(command)) return;
    throw new ForbiddenCommandError(command.text);
  },
  /** Recusa tudo que troca o cabeçalho ou fala com outro módulo (ADR 0012 e 0018). */
  assertNotModule(command: AllowedCommand): void {
    if (MODULE_TEXTS.has(command.text)) throw new ForbiddenCommandError(command.text);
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

/** Apagar códigos de um módulo (ADR 0018). Uso interno: só `ObdSession.clearModuleCodes`. */
export function mintModuleServiceCommand(id: ModuleServiceRequestId): AllowedCommand {
  const command = make(MODULE_SERVICE_REQUESTS[id]);
  minted.add(command);
  return command;
}
