import { useSyncExternalStore } from 'react';
import { preferences } from '@/preferences/preferences';

export interface SavedAnalysis {
  vehicleId: string;
  id: string;
  at: number;
  source: 'LOCAL' | 'AI';
  report: string;
}

const KEY = 'ai.history';
const listeners = new Set<() => void>();
let cache: { json: string | null; entries: SavedAnalysis[] } | null = null;

function parse(json: string | null): SavedAnalysis[] {
  if (!json) return [];
  try {
    const raw: unknown = JSON.parse(json);
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(
        (entry): entry is SavedAnalysis =>
          entry &&
          typeof entry.vehicleId === 'string' &&
          typeof entry.id === 'string' &&
          Number.isFinite(entry.at) &&
          (entry.source === 'LOCAL' || entry.source === 'AI') &&
          typeof entry.report === 'string' &&
          entry.report.length <= 20000,
      )
      .slice(0, 100);
  } catch {
    return [];
  }
}

function current(): SavedAnalysis[] {
  const json = preferences().get(KEY);
  if (!cache || cache.json !== json) cache = { json, entries: parse(json) };
  return cache.entries;
}

function write(entries: SavedAnalysis[]): void {
  preferences().set(KEY, JSON.stringify(entries.slice(0, 100)));
  listeners.forEach((listener) => listener());
}

/** Salva um relatório apenas quando a pessoa escolhe guardar no dispositivo. */
export function saveAnalysis(entry: SavedAnalysis): void {
  const retained = current().filter(
    (item) => item.vehicleId !== entry.vehicleId || item.id !== entry.id,
  );
  const car = [entry, ...retained.filter((item) => item.vehicleId === entry.vehicleId)].slice(
    0,
    20,
  );
  write(
    [...car, ...retained.filter((item) => item.vehicleId !== entry.vehicleId)].sort(
      (a, b) => b.at - a.at,
    ),
  );
}

export function forgetCarAnalysis(vehicleId: string): void {
  const existing = current();
  const retained = existing.filter((item) => item.vehicleId !== vehicleId);
  if (retained.length !== existing.length) write(retained);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAnalysisHistory(vehicleId: string): SavedAnalysis[] {
  return useSyncExternalStore(subscribe, current, current).filter(
    (entry) => entry.vehicleId === vehicleId,
  );
}
