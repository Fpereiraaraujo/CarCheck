import type { PartId } from './parts';

/**
 * Catálogo de sistemas. Para uma peça nova: id em `parts.ts`, sistema aqui, desenho em `web/` e
 * texto em `apps/mobile/src/copy/xrayParts.ts`. O TypeScript e os testes cobram os quatro.
 */
export const SYSTEM_IDS = [
  'engine',
  'air',
  'fuel',
  'cooling',
  'exhaust',
  'electrical',
  'transmission',
  'chassis',
] as const;

export type SystemId = (typeof SYSTEM_IDS)[number];

/** Peças de cada sistema, na ordem em que o passeio e as listas mostram. */
export const SYSTEM_PARTS: Record<SystemId, readonly PartId[]> = {
  engine: [
    'engine',
    'pistons',
    'rods',
    'crankshaft',
    'head',
    'camshaft',
    'valves',
    'cyl1',
    'cyl2',
    'cyl3',
    'cyl4',
    'oilPan',
    'crankSensor',
    'camSensor',
    'knockSensor',
  ],
  air: ['airFilter', 'mafSensor', 'turbo', 'throttle', 'intake', 'mapSensor'],
  fuel: ['fuelTank', 'fuelPump', 'fuelFilter', 'fuelLine', 'inj1', 'inj2', 'inj3', 'inj4', 'evap'],
  cooling: ['radiator', 'fan', 'reservoir', 'hoses', 'waterPump', 'thermostat', 'coolantSensor'],
  exhaust: ['exhaust', 'o2Front', 'catalyst', 'o2Rear', 'exhaustPipe', 'muffler'],
  electrical: [
    'battery',
    'alternator',
    'belt',
    'starter',
    'ecu',
    'harness',
    'obdPort',
    'pedal',
    'airbag',
  ],
  transmission: ['gearbox', 'clutch', 'differential', 'halfShafts'],
  chassis: ['wheels', 'brakes', 'wheelSensors', 'abs', 'suspension'],
};

const SYSTEM_OF = new Map(SYSTEM_IDS.flatMap((s) => SYSTEM_PARTS[s].map((p) => [p, s] as const)));

export function systemOf(part: PartId): SystemId {
  return SYSTEM_OF.get(part) as SystemId;
}

export function isSystemId(value: unknown): value is SystemId {
  return typeof value === 'string' && (SYSTEM_IDS as readonly string[]).includes(value);
}

/** Leituras do Ao vivo ligadas às peças (nomes iguais aos do `obd-core`; o app confere os tipos). */
export type XrayReading =
  | 'ENGINE_RPM'
  | 'VEHICLE_SPEED'
  | 'COOLANT_TEMP'
  | 'ENGINE_LOAD'
  | 'THROTTLE_POS'
  | 'CONTROL_MODULE_VOLTAGE'
  | 'FUEL_LEVEL'
  | 'INTAKE_AIR_TEMP'
  | 'INTAKE_PRESSURE'
  | 'MAF_FLOW'
  | 'TIMING_ADVANCE'
  | 'SHORT_FUEL_TRIM_1'
  | 'LONG_FUEL_TRIM_1'
  | 'BARO_PRESSURE';

const SPARK: readonly XrayReading[] = ['ENGINE_RPM', 'ENGINE_LOAD', 'TIMING_ADVANCE'];
const MIX: readonly XrayReading[] = ['SHORT_FUEL_TRIM_1', 'LONG_FUEL_TRIM_1'];
const HEAT: readonly XrayReading[] = ['COOLANT_TEMP'];
const VOLTS: readonly XrayReading[] = ['CONTROL_MODULE_VOLTAGE'];

/** Que leituras ajudam a investigar cada peça. Peça fora da lista não tem leitura ligada a ela. */
const PART_READINGS: Partial<Record<PartId, readonly XrayReading[]>> = {
  cyl1: SPARK,
  cyl2: SPARK,
  cyl3: SPARK,
  cyl4: SPARK,
  engine: ['ENGINE_RPM', 'ENGINE_LOAD', 'COOLANT_TEMP'],
  pistons: ['ENGINE_RPM'],
  rods: ['ENGINE_RPM'],
  crankshaft: ['ENGINE_RPM'],
  camshaft: ['ENGINE_RPM'],
  valves: ['ENGINE_RPM'],
  crankSensor: ['ENGINE_RPM'],
  camSensor: ['ENGINE_RPM'],
  knockSensor: ['TIMING_ADVANCE'],
  airFilter: ['MAF_FLOW', 'INTAKE_AIR_TEMP'],
  mafSensor: ['MAF_FLOW', 'INTAKE_AIR_TEMP'],
  turbo: ['INTAKE_PRESSURE', 'BARO_PRESSURE'],
  throttle: ['THROTTLE_POS', 'ENGINE_LOAD'],
  intake: ['INTAKE_PRESSURE', ...MIX],
  mapSensor: ['INTAKE_PRESSURE', 'BARO_PRESSURE'],
  fuelTank: ['FUEL_LEVEL'],
  fuelPump: MIX,
  fuelFilter: MIX,
  fuelLine: MIX,
  inj1: MIX,
  inj2: MIX,
  inj3: MIX,
  inj4: MIX,
  radiator: HEAT,
  fan: HEAT,
  reservoir: HEAT,
  hoses: HEAT,
  waterPump: HEAT,
  thermostat: HEAT,
  coolantSensor: HEAT,
  o2Front: MIX,
  catalyst: MIX,
  battery: VOLTS,
  alternator: [...VOLTS, 'ENGINE_RPM'],
  starter: VOLTS,
  ecu: VOLTS,
  harness: VOLTS,
  pedal: ['THROTTLE_POS'],
  wheels: ['VEHICLE_SPEED'],
  wheelSensors: ['VEHICLE_SPEED'],
};

export function readingsForPart(part: PartId): readonly XrayReading[] {
  return PART_READINGS[part] ?? [];
}

/** Peça que representa uma leitura (para abrir o Raio-X a partir de um aviso). */
export const READING_PART: Record<XrayReading, PartId> = {
  ENGINE_RPM: 'crankSensor',
  VEHICLE_SPEED: 'wheelSensors',
  COOLANT_TEMP: 'coolantSensor',
  ENGINE_LOAD: 'engine',
  THROTTLE_POS: 'throttle',
  CONTROL_MODULE_VOLTAGE: 'battery',
  FUEL_LEVEL: 'fuelTank',
  INTAKE_AIR_TEMP: 'mafSensor',
  INTAKE_PRESSURE: 'mapSensor',
  MAF_FLOW: 'mafSensor',
  TIMING_ADVANCE: 'cyl1',
  SHORT_FUEL_TRIM_1: 'o2Front',
  LONG_FUEL_TRIM_1: 'o2Front',
  BARO_PRESSURE: 'mapSensor',
};
