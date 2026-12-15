import { useSyncExternalStore } from 'react';

import { preferences } from '@/preferences/preferences';

export type Transmission = 'MANUAL' | 'AUTOMATIC' | 'CVT';
export type Fuel = 'FLEX' | 'GASOLINE' | 'ETHANOL' | 'DIESEL';

/**
 * O carro do usuário, guardado só no celular. Sem placa, chassi, VIN ou dono (LGPD):
 * só o que ajuda a explicar as falhas e a reconhecer o carro na tela.
 */
export interface Vehicle {
  make: string;
  model: string;
  year: number | null;
  engine: string;
  transmission: Transmission | null;
  fuel: Fuel | null;
}

export const TRANSMISSIONS: readonly Transmission[] = ['MANUAL', 'AUTOMATIC', 'CVT'];
export const FUELS: readonly Fuel[] = ['FLEX', 'GASOLINE', 'ETHANOL', 'DIESEL'];
export const MIN_YEAR = 1996;
const MAX_TEXT = 40;

const clean = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, MAX_TEXT) : '');

/** Lê o que veio do armazenamento sem confiar nele: campo estranho vira vazio. */
export function parseVehicle(
  json: string | null,
  nowYear = new Date().getFullYear(),
): Vehicle | null {
  if (!json) return null;
  try {
    const raw = JSON.parse(json) as Record<string, unknown>;
    const vehicle: Vehicle = {
      make: clean(raw.make),
      model: clean(raw.model),
      year: validYear(raw.year, nowYear),
      engine: clean(raw.engine),
      transmission: TRANSMISSIONS.includes(raw.transmission as Transmission)
        ? (raw.transmission as Transmission)
        : null,
      fuel: FUELS.includes(raw.fuel as Fuel) ? (raw.fuel as Fuel) : null,
    };
    return vehicle.make || vehicle.model ? vehicle : null;
  } catch {
    return null;
  }
}

export function validYear(value: unknown, nowYear = new Date().getFullYear()): number | null {
  const n = typeof value === 'string' ? Number(value.trim()) : value;
  return typeof n === 'number' && Number.isInteger(n) && n >= MIN_YEAR && n <= nowYear + 1
    ? n
    : null;
}

/** "Kia Cerato 2011". */
export function vehicleName(v: Vehicle): string {
  return [v.make, v.model, v.year ?? ''].filter(Boolean).join(' ');
}

const listeners = new Set<() => void>();
let cache: { json: string | null; vehicle: Vehicle | null } | null = null;

function current(): Vehicle | null {
  const json = preferences().get('vehicle');
  if (!cache || cache.json !== json) cache = { json, vehicle: parseVehicle(json) };
  return cache.vehicle;
}

export function saveVehicle(v: Vehicle): void {
  preferences().set('vehicle', JSON.stringify(v));
  for (const l of listeners) l();
}

export function removeVehicle(): void {
  preferences().remove('vehicle');
  for (const l of listeners) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useVehicle(): Vehicle | null {
  return useSyncExternalStore(subscribe, current, current);
}
