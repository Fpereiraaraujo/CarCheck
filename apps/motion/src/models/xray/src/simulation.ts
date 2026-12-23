import type { XrayReading } from './systems';

/**
 * Simulação do Raio-X: números inventados que só movem o desenho. Este arquivo não conhece o
 * scanner, o histórico nem os alertas; nada daqui chega neles.
 */
export const SIMULATION_IDS = [
  'normal',
  'misfire',
  'overheat',
  'battery',
  'catalyst',
  'lean',
  'rich',
  'sensor',
  'lowFuel',
] as const;
export type SimulationId = (typeof SIMULATION_IDS)[number];

export interface Simulation {
  id: SimulationId;
  code: string | null;
  /** Para onde cada leitura vai em marcha lenta. */
  idle: SimValues;
  /** Marcha lenta irregular. */
  rough: boolean;
  /** Leitura que o defeito simulado deixa sem valor confiável. */
  invalid?: XrayReading;
}

export type SimValues = Record<
  Exclude<XrayReading, 'ENGINE_RPM' | 'VEHICLE_SPEED' | 'BARO_PRESSURE'>,
  number
>;

const BASE: SimValues = {
  COOLANT_TEMP: 91,
  CONTROL_MODULE_VOLTAGE: 14.1,
  FUEL_LEVEL: 62,
  ENGINE_LOAD: 24,
  THROTTLE_POS: 13,
  INTAKE_AIR_TEMP: 34,
  INTAKE_PRESSURE: 33,
  MAF_FLOW: 2.9,
  TIMING_ADVANCE: 8,
  SHORT_FUEL_TRIM_1: 1.6,
  LONG_FUEL_TRIM_1: 2.3,
};

const sim = (
  id: SimulationId,
  code: string | null,
  values: Partial<SimValues> = {},
  extra: Partial<Simulation> = {},
): Simulation => ({ id, code, idle: { ...BASE, ...values }, rough: false, ...extra });

export const SIMULATIONS: readonly Simulation[] = [
  sim('normal', null),
  sim('misfire', 'P0303', { ENGINE_LOAD: 31, SHORT_FUEL_TRIM_1: 7 }, { rough: true }),
  sim('overheat', 'P0217', { COOLANT_TEMP: 118, INTAKE_AIR_TEMP: 47 }),
  sim('battery', 'P0562', { CONTROL_MODULE_VOLTAGE: 11.7 }),
  sim('catalyst', 'P0420'),
  sim('lean', 'P0171', { SHORT_FUEL_TRIM_1: 14.8, LONG_FUEL_TRIM_1: 21.1, INTAKE_PRESSURE: 41 }, { rough: true }), // prettier-ignore
  sim('rich', 'P0172', { SHORT_FUEL_TRIM_1: -13.3, LONG_FUEL_TRIM_1: -18.8 }),
  sim('sensor', 'P0118', {}, { invalid: 'COOLANT_TEMP' }),
  sim('lowFuel', null, { FUEL_LEVEL: 6 }),
];

export function isSimulationId(value: unknown): value is SimulationId {
  return typeof value === 'string' && (SIMULATION_IDS as readonly string[]).includes(value);
}

export const SIM_IDLE_RPM = 780;
export const SIM_REV_RPM = 4300;

export interface SimState {
  tick: number;
  rpm: number;
  values: SimValues;
}

export function startSimulation(s: Simulation): SimState {
  return { tick: 0, rpm: SIM_IDLE_RPM, values: { ...s.idle } };
}

/** O que muda ao acelerar, sobre a marcha lenta. */
const REVVED: Partial<SimValues> = {
  THROTTLE_POS: 38,
  ENGINE_LOAD: 46,
  INTAKE_PRESSURE: 52,
  MAF_FLOW: 21,
  TIMING_ADVANCE: 27,
};

/** Um passo de ~100 ms. Falhando, a marcha lenta oscila. */
export function stepSimulation(s: Simulation, now: SimState, revving: boolean): SimState {
  const tick = now.tick + 1;
  const target = (revving ? SIM_REV_RPM : SIM_IDLE_RPM) + Math.sin(tick * 1.7) * (s.rough ? 55 : 9);
  const values = { ...now.values };
  for (const key of Object.keys(values) as (keyof SimValues)[]) {
    const goal = revving ? (REVVED[key] ?? s.idle[key]) : s.idle[key];
    values[key] += (goal - values[key]) * 0.2;
  }
  return { tick, rpm: now.rpm + (target - now.rpm) * (revving ? 0.25 : 0.19), values };
}
