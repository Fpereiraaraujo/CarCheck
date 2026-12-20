import { useSyncExternalStore } from 'react';

import { preferences } from '@/preferences/preferences';

import type { HistoryEntry } from './HistoryStore';

/**
 * Qual carro estava em uso em cada verificação (id do resultado → id do carro). Guardado à
 * parte do histórico para não mudar o formato salvo das verificações. Verificação antiga, de
 * antes desta tabela, não tem carro: aparece para qualquer carro, sem nome.
 */
export const MAX_CHECK_CARS = 400;
type CheckCars = Record<string, string>;

export function parseCheckCars(json: string | null): CheckCars {
  if (!json) return {};
  try {
    const raw = JSON.parse(json) as unknown;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: CheckCars = {};
    for (const [id, car] of Object.entries(raw as Record<string, unknown>))
      if (id.length <= 100 && typeof car === 'string' && car && car.length <= 40) out[id] = car;
    return out;
  } catch {
    return {};
  }
}

const listeners = new Set<() => void>();
let cache: { json: string | null; map: CheckCars } | null = null;

function current(): CheckCars {
  const json = preferences().get('checks.car');
  if (!cache || cache.json !== json) cache = { json, map: parseCheckCars(json) };
  return cache.map;
}

function write(map: CheckCars): void {
  const entries = Object.entries(map);
  // Objetos JS mantêm a ordem de inserção: as mais antigas saem primeiro.
  const kept = entries.slice(Math.max(0, entries.length - MAX_CHECK_CARS));
  preferences().set('checks.car', JSON.stringify(Object.fromEntries(kept)));
  for (const l of listeners) l();
}

/** Marca a verificação com o carro em uso. Não troca uma marcação que já existe. */
export function recordCheckCar(resultId: string, carId: string | null): void {
  if (!carId) return;
  const map = current();
  if (map[resultId]) return;
  write({ ...map, [resultId]: carId });
}

/** Ao remover um carro, as verificações dele ficam no histórico, mas sem o vínculo. */
export function forgetCarChecks(carId: string): void {
  const map = current();
  const kept = Object.fromEntries(Object.entries(map).filter(([, c]) => c !== carId));
  if (Object.keys(kept).length !== Object.keys(map).length) write(kept);
}

/** Verificações do carro (e as antigas, sem carro marcado). Sem carro ativo: todas. */
export function entriesForCar(
  entries: readonly HistoryEntry[],
  carId: string | null,
  map: CheckCars,
): HistoryEntry[] {
  return entries.filter((e) => {
    if (e.result.context?.purchaseRequestAt != null) return false;
    if (!carId) return true;
    if (e.result.context)
      return e.result.context.purchaseRequestAt === null && e.result.context.vehicleId === carId;
    const c = map[e.id];
    return c === undefined || c === carId;
  });
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useCheckCars(): CheckCars {
  return useSyncExternalStore(subscribe, current, current);
}

export function getCheckCars(): CheckCars {
  return current();
}
