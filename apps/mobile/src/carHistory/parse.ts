import {
  ENGINE_TEMPS,
  METRICS,
  REGIMES,
  TRIP_PROFILE_VERSION,
  type ConditionSummary,
  type MetricStats,
  type TripProfile,
} from '@carcheck/car-history';

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const count = (v: unknown): number => Math.max(0, num(v) ?? 0);
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null =>
  list.includes(v as T) ? (v as T) : null;
const obj = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {};

function parseStats(v: unknown): MetricStats | null {
  const o = obj(v);
  const [n, mean, sd, min, max] = [num(o.n), num(o.mean), num(o.sd), num(o.min), num(o.max)];
  if (n === null || n < 1 || mean === null || sd === null || sd < 0 || min === null || max === null)
    return null;
  return { n, mean, sd, min, max };
}

function parseCondition(v: unknown): ConditionSummary | null {
  const o = obj(v);
  const regime = oneOf(REGIMES, o.regime);
  const engine = oneOf(ENGINE_TEMPS, o.engine);
  if (!regime || !engine) return null;
  const metrics: ConditionSummary['metrics'] = {};
  for (const metric of METRICS) {
    const stats = parseStats(obj(o.metrics)[metric]);
    if (stats) metrics[metric] = stats;
  }
  return {
    regime,
    engine,
    ms: count(o.ms),
    km: count(o.km),
    liters: num(o.liters),
    fuelKm: num(o.fuelKm),
    fuelMs: num(o.fuelMs),
    metrics,
  };
}

/** Lê um resumo guardado sem confiar nele. Outro formato vira null, nunca um palpite. */
export function parseTripProfile(value: unknown): TripProfile | null {
  const o = obj(value);
  const startedAt = num(o.startedAt);
  const endedAt = num(o.endedAt);
  const km = num(o.km);
  if (
    o.v !== TRIP_PROFILE_VERSION ||
    typeof o.id !== 'string' ||
    !o.id ||
    typeof o.carId !== 'string' ||
    !o.carId ||
    startedAt === null ||
    endedAt === null ||
    km === null ||
    km < 0 ||
    !Array.isArray(o.conditions)
  )
    return null;
  return {
    v: TRIP_PROFILE_VERSION,
    id: o.id.slice(0, 40),
    carId: o.carId.slice(0, 40),
    startedAt,
    endedAt,
    km,
    movingMs: count(o.movingMs),
    idleMs: count(o.idleMs),
    missedMs: count(o.missedMs),
    stops: count(o.stops),
    fuel: oneOf(['GASOLINE', 'ETHANOL'], o.fuel),
    fuelAssumed: o.fuelAssumed === true,
    fuelMethod: oneOf(['MAF', 'MAP'], o.fuelMethod),
    coolantStart: num(o.coolantStart),
    intakeAirStart: num(o.intakeAirStart),
    warmUpMs: num(o.warmUpMs),
    fuelLevelStart: num(o.fuelLevelStart),
    fuelLevelEnd: num(o.fuelLevelEnd),
    conditions: (o.conditions as unknown[])
      .slice(0, REGIMES.length * ENGINE_TEMPS.length)
      .flatMap((c) => parseCondition(c) ?? []),
  };
}

export function parseTripProfileJson(json: string): TripProfile | null {
  try {
    return parseTripProfile(JSON.parse(json));
  } catch {
    return null;
  }
}
