import { FREEZE_FRAME_PIDS, type DataOrigin, type FreezeFramePid } from '@carcheck/obd-core';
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
  /** Foto da falha lida antes de apagar (o apagar some com ela na central). */
  freeze?: ClearedFreezeFrame;
}

export interface ClearedFreezeFrame {
  dtc: string;
  values: Partial<Record<FreezeFramePid, number>>;
}

export const MAX_CLEAR_RECORDS = 50;
const ORIGINS: readonly DataOrigin[] = ['SIMULATED', 'REPLAY', 'REAL'];
const CODE = /^[PCBU][0-9A-F]{4}$/;

export function parseFreeze(raw: unknown): ClearedFreezeFrame | null {
  if (!raw || typeof raw !== 'object') return null;
  const { dtc, values } = raw as { dtc?: unknown; values?: Record<string, unknown> };
  if (typeof dtc !== 'string' || !CODE.test(dtc)) return null;
  const out: ClearedFreezeFrame['values'] = {};
  for (const pid of FREEZE_FRAME_PIDS) {
    const value = values?.[pid];
    if (typeof value === 'number' && Number.isFinite(value)) out[pid] = value;
  }
  return { dtc, values: out };
}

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
      const freeze = parseFreeze(v.freeze);
      out.push({
        at: v.at,
        codes,
        origin: v.origin as DataOrigin,
        carId,
        ...(freeze ? { freeze } : {}),
      });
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

/** Carro removido da garagem: o registro de apagar dele também sai. */
export function forgetCarClears(carId: string): void {
  const kept = current().filter((r) => r.carId !== carId);
  if (kept.length === current().length) return;
  preferences().set('dtc.clears', JSON.stringify(kept));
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

export interface ReturnedCode {
  code: string;
  /** Quantas vezes o app apagou este código neste carro antes da verificação. */
  times: number;
  lastClearedAt: number;
}

/**
 * Códigos que o app já apagou neste carro e que estão de novo na verificação: apagar não resolveu.
 * Só o permanente não conta: ele não some ao apagar, então não "voltou". Registro sem carro só vale
 * para verificação sem carro: não dá para dizer de quem era.
 */
export function returnedCodes(
  records: readonly ClearRecord[],
  check: {
    startedAt: number;
    origin: DataOrigin;
    carId: string | null;
    dtcs: readonly { code: string; states: readonly string[] }[];
  },
): ReturnedCode[] {
  const mine = records.filter(
    (r) => r.origin === check.origin && r.carId === check.carId && r.at < check.startedAt,
  );
  const present = new Set(
    check.dtcs
      .filter((d) => d.states.includes('STORED') || d.states.includes('PENDING'))
      .map((d) => d.code),
  );
  return [...present].flatMap((code) => {
    const clears = mine.filter((r) => r.codes.includes(code)).map((r) => r.at);
    return clears.length
      ? [{ code, times: clears.length, lastClearedAt: Math.max(...clears) }]
      : [];
  });
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useClears(): ClearRecord[] {
  return useSyncExternalStore(subscribe, current, current);
}
