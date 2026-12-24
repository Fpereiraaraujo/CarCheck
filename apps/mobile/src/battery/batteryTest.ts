import type { DataOrigin } from '@carcheck/obd-core';
import { useSyncExternalStore } from 'react';

import type { StatusTone } from '@/design-system/tokens';
import { preferences } from '@/preferences/preferences';

/**
 * Teste de bateria e partida com a tensão do conector (ATRV). Faixas usuais para bateria de
 * chumbo-ácido 12 V; o scanner pode diferir uns 0,2 V de um multímetro. Sem nota: cada medida
 * tem um tom e um texto, e nada diz que a bateria está "boa" com certeza.
 */
export const RESTING_OK_V = 12.4;
export const RESTING_LOW_V = 12.0;
/** Acima disto, em "repouso", o motor provavelmente está ligado (alternador carregando). */
export const RESTING_ENGINE_ON_V = 13.0;
export const CRANK_OK_V = 10.0;
export const CRANK_WEAK_V = 9.6;
export const CHARGING_MIN_V = 13.2;
export const CHARGING_MAX_V = 14.8;
/** Queda mínima em relação ao repouso para dizer que a partida aconteceu. */
export const CRANK_DROP_V = 0.5;

export type BatteryVerdict =
  | 'RESTING_OK'
  | 'RESTING_LOW'
  | 'RESTING_VERY_LOW'
  | 'RESTING_ENGINE_ON'
  | 'CRANK_OK'
  | 'CRANK_LOW'
  | 'CRANK_WEAK'
  | 'CRANK_NOT_SEEN'
  | 'CHARGING_OK'
  | 'CHARGING_LOW'
  | 'CHARGING_HIGH'
  | 'CHARGING_NOT_SEEN';

export interface BatteryMeasure {
  volts: number | null;
  verdict: BatteryVerdict;
  tone: StatusTone;
}

export interface BatteryEvaluation {
  resting: BatteryMeasure;
  crank: BatteryMeasure;
  charging: BatteryMeasure;
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? (s[mid] ?? null) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** Avalia as amostras: repouso (motor desligado) e as da partida até o motor funcionar. */
export function evaluateBattery(
  restingSamples: readonly number[],
  crankSamples: readonly number[],
): BatteryEvaluation {
  const restingV = median(restingSamples);
  const resting: BatteryMeasure =
    restingV === null
      ? { volts: null, verdict: 'RESTING_LOW', tone: 'neutral' }
      : restingV > RESTING_ENGINE_ON_V
        ? { volts: round1(restingV), verdict: 'RESTING_ENGINE_ON', tone: 'info' }
        : restingV >= RESTING_OK_V
          ? { volts: round1(restingV), verdict: 'RESTING_OK', tone: 'ok' }
          : restingV >= RESTING_LOW_V
            ? { volts: round1(restingV), verdict: 'RESTING_LOW', tone: 'attention' }
            : { volts: round1(restingV), verdict: 'RESTING_VERY_LOW', tone: 'serious' };

  const min = crankSamples.length ? Math.min(...crankSamples) : null;
  const seen = min !== null && restingV !== null && min <= restingV - CRANK_DROP_V;
  const crank: BatteryMeasure = !seen
    ? { volts: null, verdict: 'CRANK_NOT_SEEN', tone: 'neutral' }
    : min >= CRANK_OK_V
      ? { volts: round1(min), verdict: 'CRANK_OK', tone: 'ok' }
      : min >= CRANK_WEAK_V
        ? { volts: round1(min), verdict: 'CRANK_LOW', tone: 'attention' }
        : { volts: round1(min), verdict: 'CRANK_WEAK', tone: 'serious' };

  // Carga: mediana das 3 últimas amostras, se o motor pegou (tensão acima do repouso).
  const tail = median(crankSamples.slice(-3));
  const running = tail !== null && restingV !== null && tail >= restingV + CRANK_DROP_V;
  const charging: BatteryMeasure =
    !running || tail === null
      ? { volts: null, verdict: 'CHARGING_NOT_SEEN', tone: 'neutral' }
      : tail < CHARGING_MIN_V
        ? { volts: round1(tail), verdict: 'CHARGING_LOW', tone: 'attention' }
        : tail > CHARGING_MAX_V
          ? { volts: round1(tail), verdict: 'CHARGING_HIGH', tone: 'attention' }
          : { volts: round1(tail), verdict: 'CHARGING_OK', tone: 'ok' };

  return { resting, crank, charging };
}

export interface BatteryRecord extends BatteryEvaluation {
  at: number;
  origin: DataOrigin;
  carId: string | null;
}

export const MAX_BATTERY_RECORDS = 20;

export function parseBatteryLog(json: string | null): BatteryRecord[] {
  if (!json) return [];
  try {
    const raw = JSON.parse(json) as unknown;
    if (!Array.isArray(raw)) return [];
    return (raw as BatteryRecord[])
      .filter(
        (r) =>
          r &&
          typeof r.at === 'number' &&
          Number.isFinite(r.at) &&
          ['SIMULATED', 'REPLAY', 'REAL'].includes(r.origin) &&
          r.resting &&
          r.crank &&
          r.charging,
      )
      .sort((a, b) => b.at - a.at)
      .slice(0, MAX_BATTERY_RECORDS);
  } catch {
    return [];
  }
}

const listeners = new Set<() => void>();
let cache: { json: string | null; records: BatteryRecord[] } | null = null;

function current(): BatteryRecord[] {
  const json = preferences().get('battery.tests');
  if (!cache || cache.json !== json) cache = { json, records: parseBatteryLog(json) };
  return cache.records;
}

export function saveBatteryTest(record: BatteryRecord): void {
  const next = [record, ...current().filter((r) => r.at !== record.at)].slice(
    0,
    MAX_BATTERY_RECORDS,
  );
  preferences().set('battery.tests', JSON.stringify(next));
  for (const l of listeners) l();
}

/** Carro removido da garagem: os testes de bateria dele também saem. */
export function forgetCarBattery(carId: string): void {
  const all = current();
  if (!all.some((r) => r.carId === carId)) return;
  preferences().set('battery.tests', JSON.stringify(all.filter((r) => r.carId !== carId)));
  for (const l of listeners) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useBatteryTests(): BatteryRecord[] {
  return useSyncExternalStore(subscribe, current, current);
}
