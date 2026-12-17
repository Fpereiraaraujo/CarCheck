import { LIVE_READINGS, type LiveRequest, type LiveSnapshot, type Unit } from '@carcheck/obd-core';
import { useSyncExternalStore } from 'react';

/**
 * Leituras ao vivo da sessão (desde a última conexão), por sensor, só em memória.
 * Alimenta a tela de detalhe do sensor: mínimo, máximo, média e gráfico por período.
 * `value: null` marca uma leitura pedida que não voltou válida (nunca vira zero).
 */
export interface SensorSample {
  at: number;
  value: number | null;
}

/** Unidade de cada sensor ao vivo (a mesma que o decodificador do núcleo usa). */
export const LIVE_UNITS: Record<LiveRequest, Unit> = {
  ENGINE_RPM: 'rpm',
  VEHICLE_SPEED: 'km/h',
  COOLANT_TEMP: 'celsius',
  ENGINE_LOAD: 'percent',
  THROTTLE_POS: 'percent',
  CONTROL_MODULE_VOLTAGE: 'volt',
};

export type SensorWindow = '30S' | '5MIN' | 'SESSION';

export const SENSOR_WINDOWS: readonly SensorWindow[] = ['30S', '5MIN', 'SESSION'];
const WINDOW_MS: Record<Exclude<SensorWindow, 'SESSION'>, number> = {
  '30S': 30_000,
  '5MIN': 300_000,
};

/** Teto por sensor: ~2,5 leituras/s da rotação dão ~25 min; depois, as mais antigas saem. */
export const SENSOR_LOG_CAP = 4000;
/** Intervalo sem leitura acima disso vira um buraco no gráfico (sem ligar os pontos). */
export const SENSOR_GAP_MS = 10_000;

export interface SensorLog {
  samples: Partial<Record<LiveRequest, SensorSample[]>>;
}

export const EMPTY_SENSOR_LOG: SensorLog = { samples: {} };

/**
 * Soma ao registro as leituras novas da rodada. Leitura repetida (mesmo horário, comum nos
 * sensores lentos que só são lidos a cada poucas rodadas) não entra de novo. STALE é o valor
 * antigo repetido: não é leitura nova. Sem suporte ou não pedido: nada a registrar.
 */
export function recordSnapshot(
  log: SensorLog,
  snapshot: LiveSnapshot,
  cap = SENSOR_LOG_CAP,
): SensorLog {
  let changed = false;
  const samples = { ...log.samples };
  for (const request of LIVE_READINGS) {
    const reading = snapshot.readings[request];
    if (!reading) continue;
    let sample: SensorSample | null = null;
    if (reading.status === 'OK') sample = { at: reading.at, value: reading.value };
    else if (
      (reading.status === 'NO_DATA' ||
        reading.status === 'TIMEOUT' ||
        reading.status === 'INVALID') &&
      reading.at !== null
    ) {
      sample = { at: reading.at, value: null };
    }
    if (!sample) continue;
    const list = samples[request] ?? [];
    const last = list.at(-1);
    if (last && sample.at <= last.at) continue;
    samples[request] = [...list, sample].slice(-cap);
    changed = true;
  }
  return changed ? { samples } : log;
}

/** Leituras do período, contado a partir da leitura mais recente (não do relógio). */
export function windowSamples(
  samples: readonly SensorSample[],
  window: SensorWindow,
): SensorSample[] {
  const last = samples.at(-1);
  if (!last || window === 'SESSION') return [...samples];
  const from = last.at - WINDOW_MS[window];
  return samples.filter((s) => s.at >= from);
}

export interface SensorStats {
  min: number;
  max: number;
  average: number;
  /** Leituras válidas usadas no cálculo. */
  valid: number;
  /** Leituras pedidas que não voltaram válidas. */
  missing: number;
}

/** Mínimo, máximo e média só das leituras válidas. Nenhuma válida: null (não inventa zero). */
export function sensorStats(samples: readonly SensorSample[]): SensorStats | null {
  const values = samples.flatMap((s) => (s.value === null ? [] : [s.value]));
  if (values.length === 0) return null;
  const sum = values.reduce((a, b) => a + b, 0);
  return {
    min: Math.min(...values),
    max: Math.max(...values),
    average: sum / values.length,
    valid: values.length,
    missing: samples.length - values.length,
  };
}

/** Intervalo médio entre leituras válidas, em ms (medido). Menos de 3 leituras: null. */
export function observedInterval(samples: readonly SensorSample[]): number | null {
  const times = samples.flatMap((s) => (s.value === null ? [] : [s.at]));
  if (times.length < 3) return null;
  // Buracos grandes (leitura parada ou pausada) não entram na conta.
  const gaps: number[] = [];
  for (let i = 1; i < times.length; i++) {
    const gap = (times[i] ?? 0) - (times[i - 1] ?? 0);
    if (gap > 0 && gap <= SENSOR_GAP_MS) gaps.push(gap);
  }
  if (gaps.length < 2) return null;
  return gaps.reduce((a, b) => a + b, 0) / gaps.length;
}

/**
 * Pontos para o gráfico, no máximo `maxPoints`. Acima disso, cada grupo vira dois pontos (o
 * menor e o maior, na ordem em que aconteceram): a decimação preserva picos em vez de achatar
 * com média. Grupo sem leitura válida e intervalo longo sem leitura viram `null` (linha quebrada).
 */
export function chartPoints(samples: readonly SensorSample[], maxPoints = 120): (number | null)[] {
  const withGaps: (number | null)[] = [];
  samples.forEach((s, i) => {
    const prev = samples[i - 1];
    if (prev && s.at - prev.at > SENSOR_GAP_MS) withGaps.push(null);
    withGaps.push(s.value);
  });
  if (withGaps.length <= maxPoints) return withGaps;
  const size = Math.ceil(withGaps.length / Math.max(1, Math.floor(maxPoints / 2)));
  const out: (number | null)[] = [];
  for (let i = 0; i < withGaps.length; i += size) {
    const group = withGaps.slice(i, i + size);
    let lo = -1;
    let hi = -1;
    group.forEach((v, j) => {
      if (v === null) return;
      if (lo < 0 || v < (group[lo] as number)) lo = j;
      if (hi < 0 || v > (group[hi] as number)) hi = j;
    });
    if (lo < 0) {
      out.push(null);
      continue;
    }
    const first = Math.min(lo, hi);
    const second = Math.max(lo, hi);
    out.push(group[first] as number);
    if (second !== first) out.push(group[second] as number);
  }
  return out;
}

// Registro da sessão atual (um por app).
let current: SensorLog = EMPTY_SENSOR_LOG;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function recordLiveSnapshot(snapshot: LiveSnapshot): void {
  const next = recordSnapshot(current, snapshot);
  if (next === current) return;
  current = next;
  emit();
}

/** Nova sessão (nova conexão ou outro serviço): começa do zero. */
export function resetSensorLog(): void {
  if (current === EMPTY_SENSOR_LOG) return;
  current = EMPTY_SENSOR_LOG;
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const getSnapshot = () => current;

export function useSensorLog(): SensorLog {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
