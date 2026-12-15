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
      status: 'UNSUPPORTED' | 'TIMEOUT' | 'INVALID' | 'NOT_REQUESTED';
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
  | 'CANCELLED';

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

export type DiagnosticOutcome =
  'NO_FAULTS_FOUND' | 'ATTENTION' | 'POTENTIALLY_SERIOUS' | 'INCONCLUSIVE' | 'PARTIAL';

export type LimitationCode =
  | 'GENERIC_OBD_ONLY'
  | 'PERMANENT_DTCS_UNSUPPORTED'
  | 'PENDING_DTCS_UNAVAILABLE'
  | 'STORED_DTCS_UNAVAILABLE'
  | 'SOME_READINGS_UNAVAILABLE'
  | 'CANCELLED_BY_USER'
  | 'CONNECTION_LOST';

export type NotQueriedSystem = 'ABS' | 'AIRBAG' | 'TRANSMISSION' | 'BODY';

export interface DiagnosticResult {
  id: string;
  origin: DataOrigin;
  rulesVersion: string;
  startedAt: number;
  finishedAt: number;
  cancelled: boolean;
  outcome: DiagnosticOutcome;
  queries: { request: EcuRequestId; status: ReadingStatus }[];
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
