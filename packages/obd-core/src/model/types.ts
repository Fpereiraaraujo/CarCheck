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
  | 'STORED_DTCS'
  | 'PENDING_DTCS'
  | 'PERMANENT_DTCS';

export type ReadingStatus =
  'OK' | 'UNSUPPORTED' | 'TIMEOUT' | 'INVALID' | 'STALE' | 'NOT_REQUESTED';

export type ValueKind = 'MEASURED' | 'CALCULATED' | 'ESTIMATED';

export type Unit = 'rpm' | 'celsius' | 'km/h' | 'volt' | 'percent' | 'none';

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
  /** Identificação reportada pelo adaptador (ATI). Clones podem mentir: é só informativo. */
  reportedId: string | null;
  supportsVoltage: boolean;
}

export interface VehicleCapabilities {
  protocol: string | null;
  supportedRequests: EcuRequestId[];
}

export type ConnectionErrorCode =
  | 'BLUETOOTH_OFF'
  | 'PERMISSION_DENIED'
  | 'NO_DEVICE_FOUND'
  | 'ADAPTER_INCOMPATIBLE'
  | 'ADAPTER_NOT_RESPONDING'
  | 'VEHICLE_NOT_RESPONDING'
  | 'CONNECTION_LOST'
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
 * NO_DATA, TIMEOUT, INVALID e NOT_RUN são "indisponível": nunca significam "sem códigos".
 */
export type QueryStatus =
  'ANSWERED' | 'UNSUPPORTED' | 'NO_DATA' | 'TIMEOUT' | 'INVALID' | 'NOT_RUN';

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
  /** Luz de injeção acesa sem nenhum código lido: precisa de mensagem própria. */
  milOnWithoutCodes: boolean;
}

/**
 * Limitações de alcance da leitura. O que deixou de ser concluído (timeouts, cancelamento,
 * queda) não fica aqui: está em `assessment.incomplete` e `assessment.execution`.
 */
export type LimitationCode =
  'GENERIC_OBD_ONLY' | 'PERMANENT_DTCS_UNSUPPORTED' | 'SOME_READINGS_UNAVAILABLE';

export type NotQueriedSystem = 'ABS' | 'AIRBAG' | 'TRANSMISSION' | 'BODY';

export interface DiagnosticResult {
  id: string;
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
  dtcs: TroubleCode[];
  readings: Partial<Record<EcuRequestId, Reading<number>>>;
  limitations: LimitationCode[];
}

/** Progresso baseado nas operações realmente executadas. */
export interface DiagnosticProgress {
  done: number;
  total: number;
  current: EcuRequestId | null;
}
