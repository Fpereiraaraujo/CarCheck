import type {
  ConnectionErrorCode,
  EcuRequestId,
  LimitationCode,
  QueryStatus,
  Reading,
  TroubleCode,
} from '@carcheck/obd-core';

/** Onde a demonstração deve falhar, quando o cenário é de erro. */
export type DemoFailurePoint = 'SCAN' | 'CONNECT' | 'ADAPTER' | 'ECU' | 'DIAGNOSTIC';

export interface DemoScenario {
  id: string;
  label: string;
  failure?: { at: DemoFailurePoint; code: ConnectionErrorCode };
  /** Como cada consulta termina; ausente = ANSWERED. */
  queryStatus?: Partial<Record<EcuRequestId, QueryStatus>>;
  dtcs: TroubleCode[];
  milOn: boolean;
  readings: Partial<Record<EcuRequestId, number | 'UNSUPPORTED'>>;
  limitations: LimitationCode[];
}

/** Consultas da verificação, na ordem em que são feitas (todas na allowlist, ADR 0004). */
export const DIAGNOSTIC_REQUESTS: EcuRequestId[] = [
  'MONITOR_STATUS',
  'COOLANT_TEMP',
  'ENGINE_RPM',
  'CONTROL_MODULE_VOLTAGE',
  'STORED_DTCS',
  'PENDING_DTCS',
  'PERMANENT_DTCS',
];

const dtc = (code: string, states: TroubleCode['states']): TroubleCode => ({
  code,
  system: code[0] as TroubleCode['system'],
  states,
  ecu: '7E8',
});

/** Valores fictícios de referência do briefing (seção 13). */
const NORMAL_READINGS = { COOLANT_TEMP: 92, ENGINE_RPM: 850, CONTROL_MODULE_VOLTAGE: 14.1 };

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: 'no-faults',
    label: 'Sem falhas',
    dtcs: [],
    milOn: false,
    readings: NORMAL_READINGS,
    limitations: ['GENERIC_OBD_ONLY'],
  },
  {
    id: 'misfire',
    label: 'Falha de combustão (P0301)',
    dtcs: [dtc('P0301', ['STORED'])],
    milOn: true,
    readings: NORMAL_READINGS,
    limitations: ['GENERIC_OBD_ONLY'],
  },
  {
    id: 'multiple',
    label: 'Vários códigos',
    dtcs: [
      dtc('P0300', ['STORED']),
      dtc('P0171', ['STORED']),
      dtc('P0420', ['STORED', 'PERMANENT']),
    ],
    milOn: true,
    readings: NORMAL_READINGS,
    limitations: ['GENERIC_OBD_ONLY'],
  },
  {
    id: 'pending',
    label: 'Falha pendente (P0133)',
    dtcs: [dtc('P0133', ['PENDING'])],
    milOn: false,
    readings: NORMAL_READINGS,
    limitations: ['GENERIC_OBD_ONLY'],
  },
  {
    id: 'unavailable-sensors',
    label: 'Sensores indisponíveis',
    queryStatus: { CONTROL_MODULE_VOLTAGE: 'UNSUPPORTED', PERMANENT_DTCS: 'UNSUPPORTED' },
    dtcs: [],
    milOn: false,
    readings: { COOLANT_TEMP: 88, ENGINE_RPM: 0, CONTROL_MODULE_VOLTAGE: 'UNSUPPORTED' },
    limitations: ['GENERIC_OBD_ONLY', 'SOME_READINGS_UNAVAILABLE', 'PERMANENT_DTCS_UNSUPPORTED'],
  },
  {
    id: 'partial',
    label: 'Leitura parcial (modo 07 sem resposta)',
    queryStatus: { PENDING_DTCS: 'TIMEOUT' },
    dtcs: [],
    milOn: false,
    readings: NORMAL_READINGS,
    limitations: ['GENERIC_OBD_ONLY'],
  },
  {
    id: 'code-and-partial',
    label: 'Código encontrado + leitura parcial',
    queryStatus: { PENDING_DTCS: 'NO_DATA' },
    dtcs: [dtc('P0301', ['STORED'])],
    milOn: true,
    readings: NORMAL_READINGS,
    limitations: ['GENERIC_OBD_ONLY'],
  },
  {
    id: 'mil-no-codes',
    label: 'Luz acesa sem códigos',
    dtcs: [],
    milOn: true,
    readings: NORMAL_READINGS,
    limitations: ['GENERIC_OBD_ONLY'],
  },
  {
    id: 'inconclusive',
    label: 'Inconclusivo (códigos sem resposta)',
    queryStatus: { STORED_DTCS: 'TIMEOUT', PENDING_DTCS: 'NO_DATA', PERMANENT_DTCS: 'INVALID' },
    dtcs: [],
    milOn: false,
    readings: NORMAL_READINGS,
    limitations: ['GENERIC_OBD_ONLY'],
  },
  ...(
    [
      ['bluetooth-off', 'Bluetooth desligado', 'SCAN', 'BLUETOOTH_OFF'],
      ['permission-denied', 'Permissão negada', 'SCAN', 'PERMISSION_DENIED'],
      ['no-device', 'Scanner não encontrado', 'SCAN', 'NO_DEVICE_FOUND'],
      ['incompatible', 'Aparelho incompatível', 'CONNECT', 'ADAPTER_INCOMPATIBLE'],
      ['adapter-silent', 'Scanner não responde', 'ADAPTER', 'ADAPTER_NOT_RESPONDING'],
      ['vehicle-silent', 'Carro não responde', 'ECU', 'VEHICLE_NOT_RESPONDING'],
      ['connection-lost', 'Conexão cai durante a leitura', 'DIAGNOSTIC', 'CONNECTION_LOST'],
      ['timeout', 'Tempo esgotado', 'ECU', 'TIMEOUT'],
    ] as const
  ).map(([id, label, at, code]): DemoScenario => ({
    id,
    label,
    failure: { at, code },
    dtcs: [],
    milOn: false,
    readings: NORMAL_READINGS,
    limitations: ['GENERIC_OBD_ONLY'],
  })),
];

export const DEFAULT_SCENARIO_ID = 'no-faults';

export function findScenario(id: string): DemoScenario {
  const scenario = DEMO_SCENARIOS.find((s) => s.id === id);
  if (!scenario) throw new Error(`Cenário desconhecido: ${id}`);
  return scenario;
}

export function readingFor(
  scenario: DemoScenario,
  request: EcuRequestId,
  at: number,
): Reading<number> | undefined {
  const value = scenario.readings[request];
  if (value === undefined) return undefined;
  if (value === 'UNSUPPORTED') return { status: 'UNSUPPORTED', at, origin: 'SIMULATED' };
  const unit =
    request === 'COOLANT_TEMP' ? 'celsius' : request === 'ENGINE_RPM' ? 'rpm' : ('volt' as const);
  return {
    status: 'OK',
    value,
    unit,
    kind: 'MEASURED',
    at,
    origin: 'SIMULATED',
    ecu: '7E8',
    raw: 'SIMULADO',
  };
}
