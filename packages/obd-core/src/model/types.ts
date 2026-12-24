/**
 * Contratos do núcleo OBD (plano técnico, seção 7). Somente tipos: nenhuma lógica aqui.
 */

/** De onde veio o dado. Definido pelo transporte; nunca pelo chamador (ADR 0005). */
export type DataOrigin = 'SIMULATED' | 'REPLAY' | 'REAL';

/** Consultas à central que o app pode fazer (allowlist, ADR 0004). */
export type EcuRequestId =
  | 'PIDS_01_20'
  | 'PIDS_21_40'
  | 'PIDS_41_60'
  | 'MONITOR_STATUS'
  | 'ENGINE_LOAD'
  | 'COOLANT_TEMP'
  | 'ENGINE_RPM'
  | 'VEHICLE_SPEED'
  | 'THROTTLE_POS'
  | 'CONTROL_MODULE_VOLTAGE'
  | 'DISTANCE_WITH_MIL'
  | 'DISTANCE_SINCE_CLEAR'
  | 'TIME_SINCE_CLEAR'
  | 'INTAKE_PRESSURE'
  | 'INTAKE_AIR_TEMP'
  | 'MAF_FLOW'
  | 'TIMING_ADVANCE'
  | 'SHORT_FUEL_TRIM_1'
  | 'LONG_FUEL_TRIM_1'
  | 'BARO_PRESSURE'
  | 'FUEL_LEVEL'
  | 'STORED_DTCS'
  | 'PENDING_DTCS'
  | 'PERMANENT_DTCS';

export type ReadingStatus =
  'OK' | 'UNSUPPORTED' | 'TIMEOUT' | 'INVALID' | 'STALE' | 'NOT_REQUESTED';

export type ValueKind = 'MEASURED' | 'CALCULATED' | 'ESTIMATED';

export type Unit =
  | 'rpm'
  | 'celsius'
  | 'km/h'
  | 'volt'
  | 'percent'
  | 'km'
  | 'minutes'
  | 'kpa'
  | 'g/s'
  | 'l/h'
  | 'degree'
  | 'none';

/**
 * Uma leitura sempre carrega seu estado. Valor só existe quando `status` é OK ou STALE:
 * ausência de resposta nunca vira zero.
 */
export type Reading<T> =
  | {
      status: 'OK';
      value: T;
      unit: Unit;
      kind: ValueKind;
      at: number;
      origin: DataOrigin;
      ecu: string | null;
      raw: string;
    }
  | { status: 'STALE'; lastValue: T; unit: Unit; lastAt: number; origin: DataOrigin }
  | {
      status: 'NO_DATA' | 'UNSUPPORTED' | 'TIMEOUT' | 'INVALID' | 'NOT_REQUESTED';
      at: number | null;
      origin: DataOrigin;
      detail?: string;
    };

/**
 * Monitores de prontidão (PID 01, bytes B–D, SAE J1979). Um monitor é um autoteste da central.
 * Os nomes dependem do tipo de ignição: faísca (gasolina/etanol) ou compressão (diesel).
 */
export type ReadinessMonitorId =
  | 'MISFIRE'
  | 'FUEL_SYSTEM'
  | 'COMPONENTS'
  | 'CATALYST'
  | 'HEATED_CATALYST'
  | 'EVAP_SYSTEM'
  | 'SECONDARY_AIR'
  | 'AC_REFRIGERANT'
  | 'OXYGEN_SENSOR'
  | 'OXYGEN_SENSOR_HEATER'
  | 'EGR_SYSTEM'
  | 'NMHC_CATALYST'
  | 'NOX_SCR'
  | 'BOOST_PRESSURE'
  | 'EXHAUST_GAS_SENSOR'
  | 'PM_FILTER'
  | 'EGR_VVT';

export interface ReadinessMonitor {
  id: ReadinessMonitorId;
  /** Contínuo = roda o tempo todo com o motor ligado (falha de ignição, combustível, componentes). */
  continuous: boolean;
  /** true = autoteste concluído desde que os códigos foram apagados ou a bateria desligada. */
  complete: boolean;
}

export interface ReadinessReport {
  ignition: 'SPARK' | 'COMPRESSION';
  /** Somente os monitores que a central declara suportar. */
  monitors: ReadinessMonitor[];
}

/** STORED = confirmado (modo 03), PENDING = pendente (modo 07), PERMANENT = permanente (modo 0A). */
export type DtcState = 'STORED' | 'PENDING' | 'PERMANENT';

export interface TroubleCode {
  /** Ex.: 'P0301'. */
  code: string;
  system: 'P' | 'C' | 'B' | 'U';
  states: DtcState[];
  ecu: string | null;
}

export interface DeviceCandidate {
  id: string;
  name: string;
}

export interface AdapterProfile {
  /** Identificação reportada pelo adaptador (ATZ/ATI). Clones podem mentir: é só informativo. */
  reportedId: string | null;
  /** O adaptador entende ATRV (tensão no pino 16 da porta OBD2, ou seja, da bateria). */
  supportsVoltage: boolean;
  /** Tensão lida pelo ATRV na conexão, em volts; null se não suportado. */
  voltage: number | null;
  /** O adaptador aceitou ATH1: dá para separar respostas de várias centrais. */
  headersEnabled: boolean;
  /** O adaptador entende ATDP (descrição do protocolo). */
  supportsProtocolDescription: boolean;
}

export interface VehicleCapabilities {
  /** Descrição do protocolo (ATDP), ex.: "ISO 15765-4 (CAN 11/500)". */
  protocol: string | null;
  supportedRequests: EcuRequestId[];
  /** Mapas SAE já recebidos, sem consultas adicionais (ADR 0028). */
  pidSupport?: import('../diagnostic/expandedCatalog').PidSupportEvidence;
  /** Pré-requisitos conservadores; não liberam a leitura real. */
  expandedPilot?: import('../diagnostic/expandedPilot').ExpandedPilotReadiness;
}

export type ConnectionErrorCode =
  | 'BLUETOOTH_OFF'
  | 'PERMISSION_DENIED'
  | 'NO_DEVICE_FOUND'
  | 'ADAPTER_INCOMPATIBLE'
  | 'ADAPTER_NOT_RESPONDING'
  | 'VEHICLE_NOT_RESPONDING'
  | 'CONNECTION_LOST'
  /** Proteção da sessão (ADR 0024): o app parou de perguntar e fechou o Bluetooth. */
  | 'VEHICLE_OFF'
  | 'BUS_FAULT'
  | 'ADAPTER_RESET'
  | 'TIMEOUT'
  | 'CANCELLED'
  /** Esta versão do app não tem transporte de scanner (ex.: build sem Bluetooth e sem demonstração). */
  | 'TRANSPORT_UNAVAILABLE';

/** Os estados da seção 12 do briefing não são equivalentes e aparecem em ordem. */
export type ConnectionState =
  | { step: 'IDLE' }
  | { step: 'SCANNING' }
  | { step: 'DEVICE_FOUND'; devices: DeviceCandidate[] }
  | { step: 'LINK_CONNECTED'; device: DeviceCandidate }
  | { step: 'ADAPTER_RESPONDING'; device: DeviceCandidate; adapter: AdapterProfile }
  | { step: 'ECU_RESPONDING'; device: DeviceCandidate; protocol: string | null }
  | { step: 'READY'; device: DeviceCandidate; capabilities: VehicleCapabilities }
  | { step: 'ERROR'; code: ConnectionErrorCode; recoverable: boolean };

export type ConnectionStep = ConnectionState['step'];

/**
 * Como terminou cada consulta à central. Semântica (docs/adr/0006-avaliacao-do-diagnostico.md):
 * - ANSWERED: a central respondeu com dados válidos. Para códigos, uma lista vazia válida
 *   (ex.: `43 00`) significa "nenhum código registrado neste modo".
 * - UNSUPPORTED: a central recusou explicitamente (resposta negativa `7F xx 11/12`) ou declarou
 *   não suportar o PID na tabela de suporte. É uma resposta, mas não informa códigos.
 * - NO_DATA: o adaptador respondeu `NO DATA` (nenhuma central respondeu a tempo).
 * - TIMEOUT: nem o adaptador respondeu dentro do prazo.
 * - INVALID: veio algo que não conseguimos interpretar com segurança.
 * - NOT_RUN: planejada, mas não executada (cancelamento ou queda de conexão).
 * - BUS_ERROR: o adaptador relatou erro no barramento do carro.
 * NO_DATA, TIMEOUT, INVALID, BUS_ERROR e NOT_RUN são "indisponível": nunca significam "sem códigos".
 */
export type QueryStatus =
  | 'ANSWERED'
  | 'UNSUPPORTED'
  | 'NO_DATA'
  | 'TIMEOUT'
  | 'INVALID'
  /** Erro de barramento relatado pelo adaptador (ex.: `CAN ERROR`, `BUS INIT: ...ERROR`). */
  | 'BUS_ERROR'
  /**
   * A central recusou por motivo passageiro (7F com código diferente de 11/12, por exemplo
   * 22 "condições não atendidas" ou 78 "aguarde"), ou a negativa veio truncada.
   */
  | 'REFUSED'
  /** Parte das centrais respondeu e outra recusou ou falhou: o que veio é mantido, mas a consulta não fecha. */
  | 'PARTIAL'
  | 'NOT_RUN';

/** O que foi encontrado. Não diz nada sobre o que deixou de ser lido (isso é `completeness`). */
export type Severity =
  /** Modos 03 e 07 responderam sem códigos e a luz de injeção não está acesa. */
  | 'NO_CODES_DETECTED'
  /** Pelo menos um código foi lido, ou a luz de injeção está acesa. */
  | 'ATTENTION'
  /** Reservado: só será emitido com o catálogo revisado de códigos (M4). Nenhuma regra o emite hoje. */
  | 'POTENTIALLY_SERIOUS'
  /** Nada encontrado, mas as consultas de códigos não permitem afirmar que não há códigos. */
  | 'UNKNOWN';

/** Quanto da verificação de falhas foi de fato concluído. */
export type Completeness =
  /** Todas as consultas de falha planejadas foram concluídas e a execução terminou normalmente. */
  | 'COMPLETE'
  /** Pelo menos uma consulta de falha não foi concluída, ou a execução foi interrompida. */
  | 'PARTIAL'
  /** Nem o modo 03 nem o modo 07 foram respondidos: não dá para avaliar códigos. */
  | 'INCONCLUSIVE';

export type ExecutionStatus = 'COMPLETED' | 'CANCELLED' | 'FAILED';

export interface DiagnosticAssessment {
  severity: Severity;
  completeness: Completeness;
  execution: ExecutionStatus;
  /** Consultas de falha planejadas que não foram concluídas, com o motivo. */
  incomplete: { request: EcuRequestId; status: QueryStatus }[];
  /** Luz de injeção acesa e modos 03 e 07 respondidos sem nenhum código. */
  milOnWithoutCodes: boolean;
  /**
   * Luz de injeção acesa, nenhum código lido e o modo 03 ou o 07 não concluído (cancelado,
   * sem resposta...). Diferente do caso acima: aqui não se sabe se há códigos.
   */
  milOnCodesUnread: boolean;
}

/**
 * Limitações de alcance da leitura. O que deixou de ser concluído (timeouts, cancelamento,
 * queda) não fica aqui: está em `assessment.incomplete` e `assessment.execution`.
 */
export type LimitationCode =
  | 'GENERIC_OBD_ONLY'
  | 'PERMANENT_DTCS_UNSUPPORTED'
  | 'PERMANENT_DTCS_NO_REPLY'
  | 'SOME_READINGS_UNAVAILABLE';

export type NotQueriedSystem = 'ABS' | 'AIRBAG' | 'TRANSMISSION' | 'BODY';

export interface DiagnosticResult {
  id: string;
  /** Vínculo capturado pelo app antes da operação. Histórico legado pode não tê-lo. */
  context?: {
    vehicleId: string | null;
    purchaseRequestAt: number | null;
    purchaseCandidateId?: string;
  };
  /** Foto da falha consultada apenas na inspeção pré-compra, quando aplicável. */
  purchaseFreezeFrame?: import('../diagnostic/freezeFrame').FreezeFrameOutcome;
  origin: DataOrigin;
  rulesVersion: string;
  startedAt: number;
  finishedAt: number;
  /** Consultas planejadas para esta verificação, na ordem. */
  planned: EcuRequestId[];
  /** Consultas executadas e como terminaram. */
  queries: { request: EcuRequestId; status: QueryStatus }[];
  assessment: DiagnosticAssessment;
  systemsNotQueried: { system: NotQueriedSystem; reason: 'OUT_OF_SCOPE' }[];
  mil: Reading<{ on: boolean; dtcCount: number }>;
  /** Monitores de prontidão, da mesma resposta do PID 01. Ausente em verificações antigas do histórico. */
  readiness: Reading<ReadinessReport>;
  dtcs: TroubleCode[];
  readings: Partial<Record<EcuRequestId, Reading<number>>>;
  /** Tensão na porta OBD2 lida pelo adaptador (ATRV), não pela central. */
  batteryVoltage: Reading<number>;
  limitations: LimitationCode[];
}

/** Progresso baseado nas operações realmente executadas. */
export interface DiagnosticProgress {
  done: number;
  total: number;
  current: EcuRequestId | null;
}
