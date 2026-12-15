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

/** Um carro da garagem: os dados acima, um id local e a última quilometragem informada. */
export interface Car extends Vehicle {
  id: string;
  /** Quilometragem do painel informada pelo usuário (o OBD2 genérico não lê o hodômetro). */
  odometerKm: number | null;
  /** Quando essa quilometragem foi informada. */
  odometerAt: number | null;
}

export interface Garage {
  cars: Car[];
  activeId: string | null;
}

export const MAX_CARS = 10;
export const MAX_ODOMETER_KM = 9_999_999;
const EMPTY: Garage = { cars: [], activeId: null };

function validKm(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_ODOMETER_KM ? v : null;
}

/**
 * Lê a garagem salva sem confiar nela. Sem a chave nova, migra o carro único antigo
 * (chave `vehicle`) para a garagem, sem perder o que o usuário já tinha cadastrado.
 */
export function parseGarage(json: string | null, legacyVehicle: string | null = null): Garage {
  if (!json) {
    const legacy = parseVehicle(legacyVehicle);
    if (!legacy) return EMPTY;
    return {
      cars: [{ ...legacy, id: 'car-1', odometerKm: null, odometerAt: null }],
      activeId: 'car-1',
    };
  }
  try {
    const raw = JSON.parse(json) as { cars?: unknown; activeId?: unknown };
    const cars: Car[] = [];
    for (const item of Array.isArray(raw.cars) ? raw.cars.slice(0, MAX_CARS) : []) {
      const rec = item as Record<string, unknown>;
      const vehicle = parseVehicle(JSON.stringify(rec));
      const id = typeof rec.id === 'string' && rec.id ? rec.id.slice(0, 40) : null;
      if (!vehicle || !id || cars.some((c) => c.id === id)) continue;
      const odometerKm = validKm(rec.odometerKm);
      cars.push({
        ...vehicle,
        id,
        odometerKm,
        odometerAt:
          odometerKm !== null && typeof rec.odometerAt === 'number' ? rec.odometerAt : null,
      });
    }
    const activeId =
      typeof raw.activeId === 'string' && cars.some((c) => c.id === raw.activeId)
        ? raw.activeId
        : (cars[0]?.id ?? null);
    return { cars, activeId };
  } catch {
    return EMPTY;
  }
}

const listeners = new Set<() => void>();
let cache: { json: string | null; legacy: string | null; garage: Garage } | null = null;

function currentGarage(): Garage {
  const prefs = preferences();
  const json = prefs.get('garage');
  const legacy = json ? null : prefs.get('vehicle');
  if (!cache || cache.json !== json || cache.legacy !== legacy)
    cache = { json, legacy, garage: parseGarage(json, legacy) };
  return cache.garage;
}

function writeGarage(g: Garage): void {
  const prefs = preferences();
  prefs.set('garage', JSON.stringify(g));
  prefs.remove('vehicle'); // migrado
  for (const l of listeners) l();
}

/**
 * Id que nunca se repete, nem depois de remover um carro: assim dados que sobrarem de um
 * carro removido não "grudam" no próximo cadastrado.
 */
let idSeq = 0;
function newId(cars: Car[]): string {
  let id: string;
  do id = `car-${Date.now().toString(36)}-${(++idSeq).toString(36)}`;
  while (cars.some((c) => c.id === id));
  return id;
}

function activeCar(g: Garage): Car | null {
  return g.cars.find((c) => c.id === g.activeId) ?? null;
}

/** Atualiza os dados do carro ativo; sem carro, cadastra o primeiro. */
export function saveVehicle(v: Vehicle): void {
  const g = currentGarage();
  const active = activeCar(g);
  if (!active) {
    addCar(v);
    return;
  }
  writeGarage({ ...g, cars: g.cars.map((c) => (c.id === active.id ? { ...c, ...v } : c)) });
}

/** Cadastra outro carro e o torna ativo. Devolve null se a garagem estiver cheia. */
export function addCar(v: Vehicle): string | null {
  const g = currentGarage();
  if (g.cars.length >= MAX_CARS) return null;
  const id = newId(g.cars);
  writeGarage({
    cars: [...g.cars, { ...v, id, odometerKm: null, odometerAt: null }],
    activeId: id,
  });
  return id;
}

export function setActiveCar(id: string): void {
  const g = currentGarage();
  if (g.cars.some((c) => c.id === id)) writeGarage({ ...g, activeId: id });
}

/**
 * Remove o carro ativo; o próximo da lista passa a ser o ativo. Devolve o id removido para
 * quem chamou apagar a manutenção e os gastos dele.
 */
export function removeVehicle(): string | null {
  const g = currentGarage();
  const removed = g.activeId;
  if (!removed) return null;
  const cars = g.cars.filter((c) => c.id !== removed);
  writeGarage({ cars, activeId: cars[0]?.id ?? null });
  return removed;
}

/** Quilometragem do painel de um carro (o ativo, se não disser qual). */
export function setOdometer(km: number, at: number, carId?: string): void {
  const g = currentGarage();
  const id = carId ?? g.activeId;
  if (validKm(km) === null || !id) return;
  writeGarage({
    ...g,
    cars: g.cars.map((c) => (c.id === id ? { ...c, odometerKm: km, odometerAt: at } : c)),
  });
}

/**
 * Um serviço ou gasto com km maior que a última quilometragem informada também a atualiza
 * (nunca diminui: um lançamento antigo não "volta" o painel).
 */
export function bumpOdometer(carId: string, km: number | null, at: number): void {
  if (km === null) return;
  const car = currentGarage().cars.find((c) => c.id === carId);
  if (car && (car.odometerKm === null || km > car.odometerKm)) setOdometer(km, at, carId);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useGarage(): Garage {
  return useSyncExternalStore(subscribe, currentGarage, currentGarage);
}

/** O carro ativo (null sem carro cadastrado). */
export function useVehicle(): Car | null {
  const g = useGarage();
  return activeCar(g);
}

/** Leitura fora do React (lembretes, testes). */
export function getGarage(): Garage {
  return currentGarage();
}
