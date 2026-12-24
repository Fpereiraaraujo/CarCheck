import type { DataOrigin } from '@carcheck/obd-core';
import { useSyncExternalStore } from 'react';

import type { ObdService } from '@/obd/ObdService';
import { claimScanner, releaseScanner } from '@/obd/scannerLoops';

import { saveRuns, type PerformanceRun } from './performanceStore';
import { findRuns, STANDSTILL_KMH, type SpeedPoint } from './runs';

/**
 * Laço do medidor de desempenho (ADR 0017): lê só a velocidade, sem pausa, e procura as
 * medições. Começa só com o carro parado. O resultado só aparece depois que o carro parar de
 * novo: enquanto anda, a tela diz apenas "Medindo".
 */
export const STOP_CONFIRM_MS = 2_000;
export const MAX_SESSION_MS = 5 * 60_000;
export const MAX_POINTS = 20_000;
export const MAX_EMPTY_ROUNDS = 10;

export type MeterEnd = 'NO_SPEED' | 'DISCONNECTED' | 'TIMEOUT' | null;

export type MeterState =
  | { status: 'IDLE' }
  | { status: 'STARTING' }
  /** Começou com o carro andando: precisa parar antes. */
  | { status: 'NEEDS_STOP' }
  | { status: 'ARMED'; since: number; endRequested: boolean }
  | { status: 'DONE'; runs: PerformanceRun[]; end: MeterEnd; origin: DataOrigin };

let state: MeterState = { status: 'IDLE' };
const listeners = new Set<() => void>();
let token: { cancelled: boolean; endRequested: boolean } | null = null;

function set(next: MeterState) {
  state = next;
  for (const l of listeners) l();
}

export function getMeterState(): MeterState {
  return state;
}

export function useMeterState(): MeterState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    getMeterState,
    getMeterState,
  );
}

export interface MeterOptions {
  carId: string;
  now: () => number;
  newId: (i: number) => string;
  wait?: (ms: number) => Promise<void>;
}

const defaultWait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Prepara a medição. Devolve a promessa do laço (útil nos testes). */
export function armMeter(service: ObdService, options: MeterOptions): Promise<void> {
  if (state.status === 'ARMED' || state.status === 'STARTING') return Promise.resolve();
  const my = { cancelled: false, endRequested: false };
  token = my;
  const wait = options.wait ?? defaultWait;
  set({ status: 'STARTING' });
  claimScanner('performance');
  const points: SpeedPoint[] = [];
  let origin: DataOrigin = 'REAL';
  let stoppedSince: number | null = null;
  let empty = 0;
  let since = 0;

  const finish = (end: MeterEnd) => {
    releaseScanner('performance');
    if (token === my) token = null;
    const runs: PerformanceRun[] = findRuns(points).map((r, i) => ({
      id: options.newId(i),
      carId: options.carId,
      at: r.at,
      kind: r.kind,
      seconds: r.seconds,
      hz: r.hz,
      origin,
    }));
    saveRuns(runs);
    set({ status: 'DONE', runs, end, origin });
  };

  return (async () => {
    while (!my.cancelled) {
      const out = await service.readSpeedSample().catch(() => null);
      if (my.cancelled) break;
      if (out?.status === 'CONNECTION_LOST') return finish('DISCONNECTED');
      const v = out?.status === 'OK' ? out.sample.values.VEHICLE_SPEED : undefined;
      if (out?.status !== 'OK' || v === undefined) {
        if (++empty >= MAX_EMPTY_ROUNDS) {
          if (getMeterState().status === 'STARTING') {
            releaseScanner('performance');
            if (token === my) token = null;
            return set({ status: 'DONE', runs: [], end: 'NO_SPEED', origin });
          }
          return finish('NO_SPEED');
        }
        await wait(100);
        continue;
      }
      empty = 0;
      origin = out.sample.origin;
      const at = out.sample.at;
      if (getMeterState().status === 'STARTING') {
        if (v > STANDSTILL_KMH) {
          releaseScanner('performance');
          if (token === my) token = null;
          return set({ status: 'NEEDS_STOP' });
        }
        since = at;
        set({ status: 'ARMED', since, endRequested: false });
      }
      if (points.length < MAX_POINTS) points.push({ at, kmh: v });
      stoppedSince = v <= STANDSTILL_KMH ? (stoppedSince ?? at) : null;
      const stopped = stoppedSince !== null && at - stoppedSince >= STOP_CONFIRM_MS;
      const moved = points.some((p) => p.kmh > STANDSTILL_KMH);
      // Parou depois de andar (e achou medição, ou pediu para encerrar): mostra o resultado.
      if (stopped && moved && (my.endRequested || findRuns(points).length > 0)) return finish(null);
      if (stopped && my.endRequested) return finish(null);
      if (at - since >= MAX_SESSION_MS && v <= STANDSTILL_KMH) return finish('TIMEOUT');
      // Sem pausa: quanto mais leituras por segundo, mais preciso.
      await wait(0);
    }
    // Cancelada e já preparada de novo: o scanner agora é da medição nova.
    if (token === null) releaseScanner('performance');
  })();
}

/** "Encerrar": com o carro parado, mostra o resultado; andando, espera parar. */
export function requestMeterEnd(): void {
  if (!token) return;
  token.endRequested = true;
  if (state.status === 'ARMED') set({ ...state, endRequested: true });
}

/** Cancela sem guardar (ex.: saiu da tela antes de andar). */
export function cancelMeter(): void {
  if (token) token.cancelled = true;
  token = null;
  releaseScanner('performance');
  if (state.status !== 'DONE') set({ status: 'IDLE' });
}

export function resetMeter(): void {
  if (state.status === 'DONE' || state.status === 'NEEDS_STOP') set({ status: 'IDLE' });
}

/** Só para testes. */
export function resetMeterForTests(): void {
  token = null;
  state = { status: 'IDLE' };
}
