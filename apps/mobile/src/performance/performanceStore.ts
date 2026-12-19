import type { DataOrigin } from '@carcheck/obd-core';
import { useSyncExternalStore } from 'react';

import { preferences } from '@/preferences/preferences';

import type { RunKind } from './runs';

export interface PerformanceRun {
  id: string;
  carId: string;
  at: number;
  kind: RunKind;
  seconds: number;
  hz: number;
  origin: DataOrigin;
}

const KEY = 'performance.runs' as const;
export const MAX_RUNS_PER_CAR = 50;
const KINDS: readonly RunKind[] = ['ZERO_100', 'SIXTY_100'];
const ORIGINS: readonly DataOrigin[] = ['SIMULATED', 'REPLAY', 'REAL'];
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function parseRuns(json: string | null): PerformanceRun[] {
  if (!json) return [];
  try {
    const raw = JSON.parse(json) as unknown;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((r): r is PerformanceRun => {
        const o = r as Record<string, unknown>;
        return (
          typeof o.id === 'string' &&
          typeof o.carId === 'string' &&
          isNum(o.at) &&
          isNum(o.seconds) &&
          o.seconds > 0 &&
          isNum(o.hz) &&
          KINDS.includes(o.kind as RunKind) &&
          ORIGINS.includes(o.origin as DataOrigin)
        );
      })
      .sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}

const listeners = new Set<() => void>();
let cache: { json: string | null; list: PerformanceRun[] } | null = null;

function all(): PerformanceRun[] {
  const json = preferences().get(KEY);
  if (!cache || cache.json !== json) cache = { json, list: parseRuns(json) };
  return cache.list;
}

function write(list: PerformanceRun[]) {
  preferences().set(KEY, JSON.stringify(list));
  for (const l of listeners) l();
}

export function saveRuns(runs: readonly PerformanceRun[]): void {
  if (!runs.length) return;
  const carId = runs[0]!.carId;
  const others = all().filter((r) => !runs.some((n) => n.id === r.id));
  const mine = [...runs, ...others.filter((r) => r.carId === carId)]
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_RUNS_PER_CAR);
  write([...mine, ...others.filter((r) => r.carId !== carId)]);
}

export function removeRun(id: string): void {
  write(all().filter((r) => r.id !== id));
}

export function forgetCarPerformance(carId: string): void {
  const list = all();
  if (list.some((r) => r.carId === carId)) write(list.filter((r) => r.carId !== carId));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useRuns(carId: string | null): PerformanceRun[] {
  const list = useSyncExternalStore(subscribe, all, all);
  return carId ? list.filter((r) => r.carId === carId) : [];
}

/** Melhor tempo (menor) por tipo, só entre medições da mesma origem (real não se mistura). */
export function bestRun(runs: readonly PerformanceRun[], kind: RunKind): PerformanceRun | null {
  return runs
    .filter((r) => r.kind === kind)
    .reduce<PerformanceRun | null>((b, r) => (!b || r.seconds < b.seconds ? r : b), null);
}
