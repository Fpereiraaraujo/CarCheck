import type { TripSample } from '@carcheck/obd-core';

/**
 * Estimativa de consumo (ADR 0016). Combustível = ar ÷ razão estequiométrica × (1 + correções).
 * Sem MAF, o ar vem da densidade (MAP, temperatura, rotação, cilindrada, eficiência fixa).
 * É estimativa: a tela diz isso e nunca transforma leitura ausente em zero.
 */
export type TripFuel = 'GASOLINE' | 'ETHANOL';

export const FUEL_PROPERTIES: Record<TripFuel, { afr: number; gramsPerLiter: number }> = {
  // Gasolina comum brasileira (27% de etanol).
  GASOLINE: { afr: 13.2, gramsPerLiter: 750 },
  ETHANOL: { afr: 9.0, gramsPerLiter: 789 },
};

export const VOLUMETRIC_EFFICIENCY = 0.85;
/** Intervalo maior que isto entre leituras não entra na conta. */
export const MAX_GAP_MS = 10_000;
const R_AIR = 287.05;

/** "1.6", "2,0 16V", "1.0 turbo" → litros; nada reconhecível → null. */
export function parseDisplacement(engine: string): number | null {
  const m = /(\d)[.,](\d)/.exec(engine);
  if (!m) return null;
  const liters = Number(`${m[1]}.${m[2]}`);
  return liters >= 0.6 && liters <= 8 ? liters : null;
}

export type AirMethod = 'MAF' | 'MAP';

/** Ar admitido em g/s, ou null se faltar leitura para calcular. */
export function airFlow(
  values: TripSample['values'],
  displacementL: number | null,
): { gs: number; method: AirMethod } | null {
  if (values.MAF_FLOW !== undefined) return { gs: values.MAF_FLOW, method: 'MAF' };
  const { INTAKE_PRESSURE: map, INTAKE_AIR_TEMP: iat, ENGINE_RPM: rpm } = values;
  if (map === undefined || iat === undefined || rpm === undefined || displacementL === null)
    return null;
  // Motor 4 tempos: cada cilindro admite uma vez a cada 2 voltas.
  const m3PerSecond = ((displacementL / 1000) * VOLUMETRIC_EFFICIENCY * rpm) / 120;
  const density = (map * 1000) / (R_AIR * (iat + 273.15)); // kg/m³
  return { gs: m3PerSecond * density * 1000, method: 'MAP' };
}

/** Combustível em g/s. Motor desligado (rotação 0) = 0. */
export function fuelFlow(
  values: TripSample['values'],
  displacementL: number | null,
  fuel: TripFuel,
): { gs: number; method: AirMethod } | null {
  if (values.ENGINE_RPM === 0)
    return { gs: 0, method: values.MAF_FLOW !== undefined ? 'MAF' : 'MAP' };
  const air = airFlow(values, displacementL);
  if (!air) return null;
  const trims = (values.SHORT_FUEL_TRIM_1 ?? 0) + (values.LONG_FUEL_TRIM_1 ?? 0);
  return { gs: (air.gs / FUEL_PROPERTIES[fuel].afr) * (1 + trims / 100), method: air.method };
}

export interface TripTotals {
  km: number;
  liters: number;
  /** Tempo com leitura válida contada, em ms. */
  measuredMs: number;
  /** Trechos ignorados por falta de leitura (intervalo longo ou valor ausente). */
  skipped: number;
  method: AirMethod | null;
}

export const EMPTY_TOTALS: TripTotals = {
  km: 0,
  liters: 0,
  measuredMs: 0,
  skipped: 0,
  method: null,
};

/** Soma o trecho entre duas amostras (média dos dois pontos). */
export function addSegment(
  totals: TripTotals,
  prev: TripSample,
  next: TripSample,
  displacementL: number | null,
  fuel: TripFuel,
): TripTotals {
  const dt = next.at - prev.at;
  const a = fuelFlow(prev.values, displacementL, fuel);
  const b = fuelFlow(next.values, displacementL, fuel);
  const va = prev.values.VEHICLE_SPEED;
  const vb = next.values.VEHICLE_SPEED;
  if (dt <= 0 || dt > MAX_GAP_MS || !a || !b || va === undefined || vb === undefined)
    return { ...totals, skipped: totals.skipped + 1 };
  const hours = dt / 3_600_000;
  const grams = ((a.gs + b.gs) / 2) * (dt / 1000);
  return {
    km: totals.km + ((va + vb) / 2) * hours,
    liters: totals.liters + grams / FUEL_PROPERTIES[fuel].gramsPerLiter,
    measuredMs: totals.measuredMs + dt,
    skipped: totals.skipped,
    method: totals.method === 'MAP' || b.method === 'MAP' ? 'MAP' : b.method,
  };
}

/** km/l só com distância e combustível suficientes para não mostrar número sem sentido. */
export function kmPerLiter(t: TripTotals): number | null {
  return t.km >= 0.5 && t.liters > 0.01 ? t.km / t.liters : null;
}
