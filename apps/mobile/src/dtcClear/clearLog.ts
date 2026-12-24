import type { DataOrigin } from '@carcheck/obd-core';
import { useSyncExternalStore } from 'react';

import { preferences } from '@/preferences/preferences';

/**
 * Registro de cada vez que o app apagou os códigos do motor (modo 04, ADR 0011). Fica só no
 * celular. Serve para explicar a próxima verificação ("você apagou às 14:02") e para o laudo
 * de compra avisar que os códigos foram apagados durante a avaliação.
 */
export interface ClearRecord {
  at: number;
  /** Códigos que estavam no carro na última verificação antes de apagar. */
  codes: string[];
  origin: DataOrigin;
  /** Carro da garagem que estava ativo (null sem carro cadastrado). */
  carId: string | null;
}

export const MAX_CLEAR_RECORDS = 50;
const ORIGINS: readonly DataOrigin[] = ['SIMULATED', 'REPLAY', 'REAL'];
const CODE = /^[PCBU][0-9A-F]{4}$/;

/** Lê sem confiar: entrada estranha some, código fora do formato é descartado. */
export function parseClearLog(json: string | null): ClearRecord[] {
  if (!json) return [];
  try {
    const raw = JSON.parse(json) as unknown;
    if (!Array.isArray(raw)) return [];
    const out: ClearRecord[] = [];
    for (const item of raw as unknown[]) {
      if (!item || typeof item !== 'object') continue;
      const v = item as Record<string, unknown>;
      if (typeof v.at !== 'number' || !Number.isFinite(v.at)) continue;
      if (!ORIGINS.includes(v.origin as DataOrigin)) continue;
      const codes = Array.isArray(v.codes)
        ? (v.codes as unknown[]).filter((c): c is string => typeof c === 'string' && CODE.test(c))
        : [];
      const carId = typeof v.carId === 'string' && v.carId.length <= 100 ? v.carId : null;
      out.push({ at: v.at, codes, origin: v.origin as DataOrigin, carId });
    }
    return out.sort((a, b) => b.at - a.at).slice(0, MAX_CLEAR_RECORDS);
  } catch {
    return [];
  }
}

const listeners = new Set<() => void>();
let cache: { json: string | null; records: ClearRecord[] } | null = null;

function current(): ClearRecord[] {
  const json = preferences().get('dtc.clears');
  if (!cache || cache.json !== json) cache = { json, records: parseClearLog(json) };
  return cache.records;
}

/** Guarda um apagar. Mesmo horário não entra duas vezes (a tela pode chamar de novo). */
export function recordClear(record: ClearRecord): void {
  const records = current();
  if (records.some((r) => r.at === record.at)) return;
  const next = [record, ...records].sort((a, b) => b.at - a.at).slice(0, MAX_CLEAR_RECORDS);
  preferences().set('dtc.clears', JSON.stringify(next));
  for (const l of listeners) l();
}

export function getClears(): ClearRecord[] {
  return current();
}

/** Apagar feito entre `from` e `to` (inclusive), o mais recente primeiro. */
export function clearsBetween(
  records: readonly ClearRecord[],
  from: number,
  to: number,
): ClearRecord[] {
  return records.filter((r) => r.at >= from && r.at <= to);
}

/** Até quanto tempo antes da verificação o app avisa "você apagou os códigos". */
export const CLEAR_NOTE_WINDOW_MS = 6 * 60 * 60 * 1000;

/**
 * O apagar que explica uma verificação: o mais recente nas 6 h antes de ela começar, com a mesma
 * origem (demonstração não explica carro real) e, quando se sabe, no mesmo carro.
 */
export function clearBefore(
  records: readonly ClearRecord[],
  check: { startedAt: number; origin: DataOrigin; carId?: string | null },
): ClearRecord | null {
  const { startedAt, origin, carId = null } = check;
  return (
    clearsBetween(records, startedAt - CLEAR_NOTE_WINDOW_MS, startedAt).find(
      (r) => r.origin === origin && (carId === null || r.carId === null || r.carId === carId),
    ) ?? null
  );
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useClears(): ClearRecord[] {
  return useSyncExternalStore(subscribe, current, current);
}
