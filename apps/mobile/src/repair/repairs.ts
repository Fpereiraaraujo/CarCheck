import type { DataOrigin, DiagnosticResult, DtcState } from '@carcheck/obd-core';
import { useSyncExternalStore } from 'react';

import { parseFreeze, type ClearedFreezeFrame } from '@/dtcClear/clearLog';
import { codesRead } from '@/history/compare';
import type { HistoryEntry } from '@/history/HistoryStore';
import { preferences } from '@/preferences/preferences';

/**
 * Prova do conserto (ADR 0033): a verificação de antes da oficina, guardada pela pessoa, comparada
 * com as de depois. Só no celular e sem comando novo ao carro. Regras sem React.
 */
export interface Repair {
  id: string;
  carId: string | null;
  origin: DataOrigin;
  /** Verificação de antes. Os dados ficam copiados: apagar o histórico não apaga a prova. */
  beforeAt: number;
  codes: string[];
  freeze: ClearedFreezeFrame | null;
  /** Quando a pessoa disse que o conserto foi feito. Null: ainda não foi. */
  doneAt: number | null;
  /** O que a oficina fez, escrito pela pessoa. */
  service: string;
}

export const MAX_REPAIRS = 30;
export const MAX_SERVICE_CHARS = 300;
const KEY = 'repairs';
const ORIGINS: readonly DataOrigin[] = ['SIMULATED', 'REPLAY', 'REAL'];
const CODE = /^[PCBU][0-9A-F]{4}$/;
const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

export function parseRepairs(json: string | null): Repair[] {
  if (!json) return [];
  try {
    const raw = JSON.parse(json) as unknown;
    if (!Array.isArray(raw)) return [];
    return (raw as unknown[])
      .flatMap((item): Repair[] => {
        const v = (item ?? {}) as Record<string, unknown>;
        const codes = Array.isArray(v.codes)
          ? (v.codes as unknown[]).filter((c): c is string => typeof c === 'string' && CODE.test(c))
          : [];
        if (typeof v.id !== 'string' || !isTime(v.beforeAt) || !codes.length) return [];
        if (!ORIGINS.includes(v.origin as DataOrigin)) return [];
        return [
          {
            id: v.id,
            carId: typeof v.carId === 'string' ? v.carId : null,
            origin: v.origin as DataOrigin,
            beforeAt: v.beforeAt,
            codes,
            freeze: parseFreeze(v.freeze),
            doneAt: isTime(v.doneAt) ? v.doneAt : null,
            service: typeof v.service === 'string' ? v.service.slice(0, MAX_SERVICE_CHARS) : '',
          },
        ];
      })
      .slice(0, MAX_REPAIRS);
  } catch {
    return [];
  }
}

const listeners = new Set<() => void>();
let cache: { json: string | null; value: Repair[] } | null = null;

function current(): Repair[] {
  const json = preferences().get(KEY);
  if (!cache || cache.json !== json) cache = { json, value: parseRepairs(json) };
  return cache.value;
}

function write(next: readonly Repair[]): void {
  preferences().set(KEY, JSON.stringify(next.slice(0, MAX_REPAIRS)));
  for (const l of listeners) l();
}

/** Começa a acompanhar o conserto desta verificação. A mesma verificação não entra duas vezes. */
export function startRepair(
  result: DiagnosticResult,
  carId: string | null,
  freeze: ClearedFreezeFrame | null,
): string {
  const known = current().find((r) => r.id === result.id);
  if (!known)
    write([
      {
        id: result.id,
        carId,
        origin: result.origin,
        beforeAt: result.finishedAt,
        codes: [...new Set(result.dtcs.map((d) => d.code))],
        freeze,
        doneAt: null,
        service: '',
      },
      ...current(),
    ]);
  return result.id;
}

export function updateRepair(id: string, patch: Partial<Pick<Repair, 'doneAt' | 'service'>>): void {
  write(current().map((r) => (r.id === id ? { ...r, ...patch } : r)));
}

export function removeRepair(id: string): void {
  write(current().filter((r) => r.id !== id));
}

export function forgetCarRepairs(carId: string): void {
  const kept = current().filter((r) => r.carId !== carId);
  if (kept.length !== current().length) write(kept);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export const getRepairs = (): Repair[] => current();
export const useRepairs = (): Repair[] => useSyncExternalStore(subscribe, current, current);

/**
 * - OPEN: conserto ainda não feito.
 * - WAITING: feito, mas sem verificação depois.
 * - RETURNED: um dos códigos de antes está no carro.
 * - TESTING: não apareceu, mas a central ainda não refez os autotestes (ou não dá para saber).
 * - PASSED: não apareceu e todos os autotestes que ela informa terminaram.
 */
export type ProofStatus = 'OPEN' | 'WAITING' | 'RETURNED' | 'TESTING' | 'PASSED';

export interface CodeAfter {
  code: string;
  /** Como o código está na última verificação; vazio = não apareceu. */
  states: readonly DtcState[];
}

export interface RepairProof {
  status: ProofStatus;
  /** Última verificação completa de códigos depois do conserto. */
  after: DiagnosticResult | null;
  codes: CodeAfter[];
  /** Códigos da última verificação que não existiam antes. */
  newCodes: string[];
  /** Autotestes prontos e o total que a central informa; null se ela não informou. */
  tests: { done: number; total: number } | null;
}

export function repairProof(repair: Repair, entries: readonly HistoryEntry[]): RepairProof {
  const none = { after: null, codes: [], newCodes: [], tests: null };
  const { doneAt } = repair;
  if (doneAt === null) return { status: 'OPEN', ...none };
  const after =
    entries
      .map((e) => e.result)
      .filter(
        (r) =>
          r.origin === repair.origin &&
          r.context?.purchaseRequestAt == null &&
          (r.context?.vehicleId ?? null) === repair.carId &&
          r.startedAt >= doneAt &&
          // Verificação que não leu os códigos não prova nada.
          codesRead(r),
      )
      .sort((a, b) => b.finishedAt - a.finishedAt)[0] ?? null;
  if (!after) return { status: 'WAITING', ...none };
  const codes = repair.codes.map((code) => ({
    code,
    states: after.dtcs.find((d) => d.code === code)?.states ?? [],
  }));
  const newCodes = after.dtcs.map((d) => d.code).filter((c) => !repair.codes.includes(c));
  const readiness = after.readiness;
  const monitors = readiness?.status === 'OK' ? readiness.value.monitors : [];
  const tests = monitors.length
    ? { done: monitors.filter((m) => m.complete).length, total: monitors.length }
    : null;
  const back = codes.some((c) => c.states.some((s) => s !== 'PERMANENT'));
  // Permanente: a própria central ainda não confirmou que o problema acabou.
  const waiting = codes.some((c) => c.states.length > 0) || !tests || tests.done < tests.total;
  // Luz ainda acesa ou não lida também impede o "passou".
  const lightOff = after.mil.status === 'OK' && !after.mil.value.on;
  return {
    status: back ? 'RETURNED' : waiting || !lightOff ? 'TESTING' : 'PASSED',
    after,
    codes,
    newCodes,
    tests,
  };
}

/** O conserto que esta verificação ajuda a provar: o mais novo do mesmo carro e origem. */
export function repairFor(repairs: readonly Repair[], result: DiagnosticResult): Repair | null {
  if (result.context?.purchaseRequestAt != null) return null;
  const carId = result.context?.vehicleId ?? null;
  return (
    repairs.find((r) => r.id === result.id) ??
    repairs.find(
      (r) =>
        r.carId === carId &&
        r.origin === result.origin &&
        r.doneAt !== null &&
        result.startedAt >= r.doneAt,
    ) ??
    null
  );
}
