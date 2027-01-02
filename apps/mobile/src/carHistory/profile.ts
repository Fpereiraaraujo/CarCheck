import {
  TRIP_PROFILE_VERSION,
  type ConditionSummary,
  type EngineTemp,
  type Metric,
  type MetricStats,
  type Regime,
  type TripFuelKind,
  type TripProfile,
} from '@carcheck/car-history';
import type { LiveRequest, LiveSnapshot, TripReading, TripSample } from '@carcheck/obd-core';

import { MOVING_KMH } from '@/drives/analysis';
import type { DriveRecord } from '@/drives/driveStore';
import { addSegment, EMPTY_TOTALS, MAX_GAP_MS, type TripTotals } from '@/trip/fuel';

/**
 * Resumo da viagem por condição (ADR 0034), para aprender o normal do carro. Puro, sem React.
 * Aproveita as rodadas do diário e, para temperatura, tensão e nível do tanque, as do
 * monitoramento ou do Ao vivo. Leitura ausente nunca vira zero.
 */
export const CRUISE_MIN_KMH = 40;
export const CRUISE_MAX_DELTA_KMH = 3;
export const CRUISE_MAX_DT_MS = 5_000;
export const WARM_C = 70;
/** Leitura da temperatura mais velha que isto não diz mais se o motor está quente. */
export const COOLANT_FRESH_MS = 120_000;
export const START_WINDOW_MS = 3 * 60_000;
export const COLD_START_C = 50;
export const WARMED_UP_C = 80;
const IDLE_MIN_RPM = 300;

const TRIP_METRICS = [
  'ENGINE_RPM',
  'SHORT_FUEL_TRIM_1',
  'LONG_FUEL_TRIM_1',
  'INTAKE_PRESSURE',
  'MAF_FLOW',
  'INTAKE_AIR_TEMP',
] as const satisfies readonly (Metric & TripReading)[];

const SNAPSHOT_METRICS = [
  ...TRIP_METRICS,
  'COOLANT_TEMP',
  'CONTROL_MODULE_VOLTAGE',
  'ENGINE_LOAD',
  'THROTTLE_POS',
] as const satisfies readonly (Metric & LiveRequest)[];

/** Média e desvio sem guardar as leituras (Welford). */
interface Running {
  n: number;
  mean: number;
  m2: number;
  min: number;
  max: number;
}

interface Bucket {
  regime: Regime;
  engine: EngineTemp;
  ms: number;
  km: number;
  fuel: TripTotals;
  metrics: Map<Metric, Running>;
}

const round = (v: number, digits: number) => Number(v.toFixed(digits));

/** Em que condição o carro estava entre duas leituras. null: não dá para dizer. */
export function regimeOf(prev: TripSample, next: TripSample): Regime | null {
  const va = prev.values.VEHICLE_SPEED;
  const vb = next.values.VEHICLE_SPEED;
  if (va === undefined || vb === undefined) return null;
  if (va === 0 && vb === 0) {
    const on = (rpm: number | undefined) => rpm !== undefined && rpm > IDLE_MIN_RPM;
    return on(prev.values.ENGINE_RPM) && on(next.values.ENGINE_RPM) ? 'IDLE' : null;
  }
  const speed = (va + vb) / 2;
  if (
    speed < CRUISE_MIN_KMH ||
    Math.abs(vb - va) > CRUISE_MAX_DELTA_KMH ||
    next.at - prev.at > CRUISE_MAX_DT_MS
  )
    return 'OTHER';
  return speed < 60
    ? 'CRUISE_40_59'
    : speed < 80
      ? 'CRUISE_60_79'
      : speed < 100
        ? 'CRUISE_80_99'
        : 'CRUISE_100_UP';
}

export class ProfileBuilder {
  private last: TripSample | null = null;
  private bucket: Bucket | null = null;
  private readonly buckets = new Map<string, Bucket>();
  /** Horário da última leitura contada de cada sensor: o Ao vivo repete a mesma nas rodadas. */
  private readonly seen = new Map<Metric, number>();
  private coolant: { at: number; value: number } | null = null;
  private coolantStart: number | null = null;
  private intakeAirStart: number | null = null;
  private warming = false;
  private warmUpMs: number | null = null;
  private fuelLevelStart: number | null = null;
  private fuelLevelEnd: number | null = null;
  private moved = false;
  private stops = 0;

  constructor(
    private readonly startedAt: number,
    private readonly displacementL: number | null,
    private readonly fuel: TripFuelKind | null,
  ) {}

  /** Uma rodada do diário. `count` false: as leituras chegam por `readings` (Ao vivo). */
  push(s: TripSample, count = true): void {
    const prev = this.last;
    this.last = s;
    const v = s.values.VEHICLE_SPEED;
    if (v !== undefined && v >= MOVING_KMH) this.moved = true;
    else if (v === 0 && this.moved) {
      this.moved = false;
      this.stops++;
    }
    const dt = prev ? s.at - prev.at : 0;
    const regime = prev && dt > 0 && dt <= MAX_GAP_MS ? regimeOf(prev, s) : null;
    this.bucket = regime ? this.bucketFor(regime, s.at) : null;
    if (this.bucket && prev) {
      const va = prev.values.VEHICLE_SPEED ?? 0;
      this.bucket.ms += dt;
      this.bucket.km += ((va + (v ?? 0)) / 2) * (dt / 3_600_000);
      if (this.fuel)
        this.bucket.fuel = addSegment(this.bucket.fuel, prev, s, this.displacementL, this.fuel);
    }
    if (!count) return;
    for (const metric of TRIP_METRICS) {
      const value = s.values[metric];
      if (value !== undefined) this.add(metric, value, s.at);
    }
  }

  /** Leituras do monitoramento ou do Ao vivo feitas durante a viagem. */
  readings({ readings }: LiveSnapshot): void {
    for (const metric of SNAPSHOT_METRICS) {
      const r = readings[metric];
      if (r?.status === 'OK') this.add(metric, r.value, r.at);
    }
    const level = readings.FUEL_LEVEL;
    if (level?.status === 'OK' && level.at >= this.startedAt) {
      this.fuelLevelStart ??= level.value;
      this.fuelLevelEnd = level.value;
    }
  }

  private add(metric: Metric, value: number, at: number): void {
    if (!Number.isFinite(value) || at < this.startedAt) return;
    if (at <= (this.seen.get(metric) ?? -Infinity)) return;
    this.seen.set(metric, at);
    if (metric === 'COOLANT_TEMP') this.noteCoolant(value, at);
    if (metric === 'INTAKE_AIR_TEMP' && at - this.startedAt <= START_WINDOW_MS)
      this.intakeAirStart ??= value;
    // Fora de um trecho medido, não se sabe em que condição a leitura foi feita.
    if (!this.bucket || !this.last || Math.abs(at - this.last.at) > MAX_GAP_MS) return;
    const m = this.bucket.metrics.get(metric);
    if (!m) {
      this.bucket.metrics.set(metric, { n: 1, mean: value, m2: 0, min: value, max: value });
      return;
    }
    m.n++;
    const delta = value - m.mean;
    m.mean += delta / m.n;
    m.m2 += delta * (value - m.mean);
    m.min = Math.min(m.min, value);
    m.max = Math.max(m.max, value);
  }

  private noteCoolant(value: number, at: number): void {
    const before = this.coolant;
    this.coolant = { at, value };
    if (!before) {
      if (at - this.startedAt > START_WINDOW_MS) return;
      this.coolantStart = value;
      this.warming = value < COLD_START_C;
      return;
    }
    if (!this.warming) return;
    // Buraco nas leituras: não dá para saber quando esquentou.
    if (at - before.at > COOLANT_FRESH_MS) this.warming = false;
    else if (value >= WARMED_UP_C) {
      this.warmUpMs = at - this.startedAt;
      this.warming = false;
    }
  }

  private bucketFor(regime: Regime, at: number): Bucket {
    const c = this.coolant;
    const engine: EngineTemp =
      !c || at - c.at > COOLANT_FRESH_MS ? 'UNKNOWN' : c.value >= WARM_C ? 'WARM' : 'COLD';
    const key = `${regime}:${engine}`;
    let b = this.buckets.get(key);
    if (!b) {
      b = { regime, engine, ms: 0, km: 0, fuel: EMPTY_TOTALS, metrics: new Map() };
      this.buckets.set(key, b);
    }
    return b;
  }

  /** O resumo até aqui, com os totais que o diário já calculou. */
  profile(record: DriveRecord): TripProfile {
    const all = [...this.buckets.values()];
    const methods = all.map((b) => b.fuel.method).filter((m) => m !== null);
    return {
      v: TRIP_PROFILE_VERSION,
      id: record.id,
      carId: record.carId,
      startedAt: record.startedAt,
      endedAt: record.endedAt,
      km: round(record.km, 3),
      movingMs: record.movingMs,
      idleMs: record.idleMs,
      missedMs: record.missedMs ?? 0,
      stops: this.stops,
      fuel: record.fuel,
      fuelAssumed: record.fuelAssumed,
      fuelMethod: methods.includes('MAP') ? 'MAP' : (methods[0] ?? null),
      coolantStart: this.coolantStart,
      intakeAirStart: this.intakeAirStart,
      warmUpMs: this.warmUpMs,
      fuelLevelStart: this.fuelLevelStart === null ? null : round(this.fuelLevelStart, 1),
      fuelLevelEnd: this.fuelLevelEnd === null ? null : round(this.fuelLevelEnd, 1),
      conditions: all.map(summaryOf),
    };
  }
}

function summaryOf(b: Bucket): ConditionSummary {
  const fuelOk = b.fuel.measuredMs > 0;
  const metrics: Partial<Record<Metric, MetricStats>> = {};
  for (const [metric, m] of b.metrics)
    metrics[metric] = {
      n: m.n,
      mean: round(m.mean, 3),
      sd: round(Math.sqrt(m.m2 / m.n), 3),
      min: round(m.min, 3),
      max: round(m.max, 3),
    };
  return {
    regime: b.regime,
    engine: b.engine,
    ms: b.ms,
    km: round(b.km, 4),
    liters: fuelOk ? round(b.fuel.liters, 5) : null,
    fuelKm: fuelOk ? round(b.fuel.km, 4) : null,
    fuelMs: fuelOk ? b.fuel.measuredMs : null,
    metrics,
  };
}
