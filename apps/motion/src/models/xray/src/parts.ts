/** Peças que o Raio-X desenha. As posições são ilustrativas, não o desenho técnico do carro. */
export const PART_IDS = [
  // Motor
  'cyl1',
  'cyl2',
  'cyl3',
  'cyl4',
  'engine',
  'head',
  'pistons',
  'rods',
  'crankshaft',
  'camshaft',
  'valves',
  'oilPan',
  'camSensor',
  'crankSensor',
  'knockSensor',
  // Admissão
  'airFilter',
  'mafSensor',
  'turbo',
  'throttle',
  'intake',
  'mapSensor',
  // Combustível
  'fuelTank',
  'fuelPump',
  'fuelFilter',
  'fuelLine',
  'inj1',
  'inj2',
  'inj3',
  'inj4',
  'evap',
  // Arrefecimento
  'radiator',
  'fan',
  'reservoir',
  'hoses',
  'thermostat',
  'waterPump',
  'coolantSensor',
  // Escapamento
  'exhaust',
  'o2Front',
  'catalyst',
  'o2Rear',
  'exhaustPipe',
  'muffler',
  // Elétrica
  'battery',
  'alternator',
  'belt',
  'starter',
  'ecu',
  'harness',
  'obdPort',
  'pedal',
  'airbag',
  // Transmissão
  'gearbox',
  'clutch',
  'differential',
  'halfShafts',
  // Freios e suspensão
  'wheels',
  'brakes',
  'wheelSensors',
  'abs',
  'suspension',
] as const;

export type PartId = (typeof PART_IDS)[number];

export function isPartId(value: unknown): value is PartId {
  return typeof value === 'string' && (PART_IDS as readonly string[]).includes(value);
}
