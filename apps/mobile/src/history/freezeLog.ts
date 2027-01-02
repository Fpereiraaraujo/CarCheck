import type { DataOrigin, DiagnosticResult } from '@carcheck/obd-core';
import { useSyncExternalStore } from 'react';

import { parseFreeze, type ClearedFreezeFrame } from '@/dtcClear/clearLog';
import { preferences } from '@/preferences/preferences';

/**
 * Fotos da falha (modo 02, ADR 0013) já lidas, uma por verificação, só no celular. A central perde
 * a foto quando os códigos são apagados; guardada aqui, a cena continua abrindo sem o scanner.
 */
export interface FreezeRecord extends ClearedFreezeFrame {
  resultId: string;
  at: number;
  origin: DataOrigin;
  carId: string | null;
}

export const MAX_FREEZE_RECORDS = 50;
const KEY = 'freeze.frames';
const ORIGINS: readonly DataOrigin[] = ['SIMULATED', 'REPLAY', 'REAL'];

/** Lê sem confiar: registro estranho some e valor inválido fica de fora, nunca vira zero. */
export function parseFreezeLog(json: string | null): FreezeRecord[] {
  if (!json) return [];
  try {
    const raw = JSON.parse(json) as unknown;
    if (!Array.isArray(raw)) return [];
    return (raw as unknown[])
      .flatMap((item) => {
        const v = (item ?? {}) as Record<string, unknown>;
        const frame = parseFreeze(v);
        if (!frame || typeof v.resultId !== 'string' || !Number.isFinite(v.at)) return [];
        if (!ORIGINS.includes(v.origin as DataOrigin)) return [];
        return [
          {
            ...frame,
            resultId: v.resultId,
            at: v.at as number,
            origin: v.origin as DataOrigin,
            carId: typeof v.carId === 'string' ? v.carId : null,
          },
        ];
      })
      .slice(0, MAX_FREEZE_RECORDS);
  } catch {
    return [];
  }
}

const listeners = new Set<() => void>();
let cache: { json: string | null; records: FreezeRecord[] } | null = null;

function current(): FreezeRecord[] {
  const json = preferences().get(KEY);
  if (!cache || cache.json !== json) cache = { json, records: parseFreezeLog(json) };
  return cache.records;
}

function write(records: readonly FreezeRecord[]): void {
  preferences().set(KEY, JSON.stringify(records.slice(0, MAX_FREEZE_RECORDS)));
  for (const l of listeners) l();
}

/** A foto só vale para uma verificação que encontrou o mesmo código, da mesma origem. */
export function frameMatches(
  result: Pick<DiagnosticResult, 'dtcs' | 'origin'>,
  frame: { dtc: string; origin: DataOrigin },
): boolean {
  return frame.origin === result.origin && result.dtcs.some((d) => d.code === frame.dtc);
}

/** Guarda a foto desta verificação. Devolve se ela era mesmo desta verificação. */
export function recordFreeze(
  result: DiagnosticResult,
  frame: ClearedFreezeFrame & { at: number; origin: DataOrigin },
): boolean {
  if (!frameMatches(result, frame)) return false;
  write([
    {
      resultId: result.id,
      at: frame.at,
      origin: frame.origin,
      carId: result.context?.vehicleId ?? null,
      dtc: frame.dtc,
      values: frame.values,
    },
    ...current().filter((r) => r.resultId !== result.id),
  ]);
  return true;
}

export function forgetCarFreezes(carId: string): void {
  const kept = current().filter((r) => r.carId !== carId);
  if (kept.length !== current().length) write(kept);
}

/** Verificação apagada do histórico: a foto dela sai junto. */
export function forgetFreezes(resultIds: readonly string[]): void {
  const kept = current().filter((r) => !resultIds.includes(r.resultId));
  if (kept.length !== current().length) write(kept);
}

/** A foto desta verificação: a guardada ou a da inspeção de compra. */
export function frameOf(
  result: DiagnosticResult,
  records: readonly FreezeRecord[],
): ClearedFreezeFrame | null {
  const saved = records.find((r) => r.resultId === result.id);
  if (saved && frameMatches(result, saved)) return { dtc: saved.dtc, values: saved.values };
  const purchase = result.purchaseFreezeFrame;
  if (purchase?.status === 'DONE' && frameMatches(result, purchase))
    return { dtc: purchase.dtc, values: purchase.values };
  return null;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export const getFreezes = (): FreezeRecord[] => current();
export const useFreezes = (): FreezeRecord[] => useSyncExternalStore(subscribe, current, current);
