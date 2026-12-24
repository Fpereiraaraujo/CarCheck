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
  /** Versão como o catálogo (ou a pessoa) escreve. Ausente quando não informada. */
  version?: string;
  /** De onde veio a escolha, quando veio do catálogo (ADR 0015). Ausente no cadastro manual. */
  catalog?: CatalogRef;
}

/** Aponta para o item do catálogo escolhido, para reabrir a escolha ao editar. */
export interface CatalogRef {
  packId: string;
  makeId: string;
  modelId: string;
  versionId: string;
}

export const TRANSMISSIONS: readonly Transmission[] = ['MANUAL', 'AUTOMATIC', 'CVT'];
export const FUELS: readonly Fuel[] = ['FLEX', 'GASOLINE', 'ETHANOL', 'DIESEL'];
export const MIN_YEAR = 1996;
const MAX_TEXT = 40;

const clean = (v: unknown, max = MAX_TEXT) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function parseCatalogRef(v: unknown): CatalogRef | null {
  if (typeof v !== 'object' || v === null) return null;
  const r = v as Record<string, unknown>;
  const ref = {
    packId: clean(r.packId, 80),
    makeId: clean(r.makeId, 80),
    modelId: clean(r.modelId, 80),
    versionId: clean(r.versionId, 80),
  };
  return ref.packId && ref.makeId && ref.modelId && ref.versionId ? ref : null;
}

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
    const version = clean(raw.version, 60);
    if (version) vehicle.version = version;
    const catalog = parseCatalogRef(raw.catalog);
    if (catalog) vehicle.catalog = catalog;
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

/** "Kia Cerato 2011" (a versão aparece nos detalhes, não no nome). */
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
  writeGarage({ ...g, cars: g.cars.map((c) => (c.id === active.id ? replaceData(c, v) : c)) });
}

/**
 * Troca os dados do carro mantendo id e quilometragem. Versão e vínculo com o catálogo saem
 * se o novo cadastro não os tiver (editar à mão um carro do catálogo não deixa vínculo velho).
 */
function replaceData(car: Car, v: Vehicle): Car {
  const { id, odometerKm, odometerAt } = car;
  return { ...v, id, odometerKm, odometerAt };
}

/** Atualiza os dados de um carro específico da garagem (não muda qual está ativo). */
export function updateCar(id: string, v: Vehicle): void {
  const g = currentGarage();
  if (!g.cars.some((c) => c.id === id)) return;
  writeGarage({ ...g, cars: g.cars.map((c) => (c.id === id ? replaceData(c, v) : c)) });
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
 * Remove um carro (o ativo, se não disser qual); se era o ativo, o próximo passa a ser. Devolve o id removido para
 * quem chamou apagar a manutenção e os gastos dele.
 */
export function removeVehicle(carId?: string): string | null {
  const g = currentGarage();
  const removed = carId ?? g.activeId;
  if (!removed || !g.cars.some((c) => c.id === removed)) return null;
  const cars = g.cars.filter((c) => c.id !== removed);
  const activeId = removed === g.activeId ? (cars[0]?.id ?? null) : g.activeId;
  writeGarage({ cars, activeId });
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
  // Lançamento de um dia passado: a data é a dele, sem voltar a da última quilometragem.
  if (car && (car.odometerKm === null || km > car.odometerKm))
    setOdometer(km, Math.max(at, car.odometerAt ?? 0), carId);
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
