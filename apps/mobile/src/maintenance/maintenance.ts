import { useSyncExternalStore } from 'react';

import { preferences } from '@/preferences/preferences';

/** Itens de manutenção que o app acompanha. A ordem é a da tela. */
export const MAINTENANCE_ITEMS = [
  'OIL',
  'AIR_FILTER',
  'CABIN_FILTER',
  'SPARK_PLUGS',
  'BRAKE_FLUID',
  'COOLANT',
  'TIMING_BELT',
  'TIRE_ROTATION',
  'BATTERY',
] as const;
export type MaintenanceItemId = (typeof MAINTENANCE_ITEMS)[number];

export interface Interval {
  /** A cada quantos km (null = não acompanha por km). */
  km: number | null;
  /** A cada quantos meses (null = não acompanha por tempo). */
  months: number | null;
}

/**
 * Intervalos genéricos de partida, comuns em manuais de carros a gasolina/flex no Brasil.
 * NÃO são do modelo do usuário: a tela diz isso e pede para ajustar pelo manual.
 */
export const GENERIC_INTERVALS: Record<MaintenanceItemId, Interval> = {
  OIL: { km: 10_000, months: 12 },
  AIR_FILTER: { km: 20_000, months: 24 },
  CABIN_FILTER: { km: 15_000, months: 12 },
  SPARK_PLUGS: { km: 40_000, months: null },
  BRAKE_FLUID: { km: null, months: 24 },
  COOLANT: { km: 40_000, months: 24 },
  TIMING_BELT: { km: 60_000, months: 48 },
  TIRE_ROTATION: { km: 10_000, months: null },
  BATTERY: { km: null, months: 24 },
};

/** Avisa "perto de vencer" a partir disto. */
export const SOON_KM = 1_000;
export const SOON_DAYS = 30;
const DAY_MS = 86_400_000;
export const MAX_INTERVAL_KM = 200_000;
export const MAX_INTERVAL_MONTHS = 120;

export interface LastService {
  /** Data da última troca/revisão. */
  at: number;
  /** Km do painel na última troca (null se não informado). */
  km: number | null;
}

export interface ServiceLog {
  id: string;
  carId: string;
  items: MaintenanceItemId[];
  at: number;
  km: number | null;
  note: string;
}

export interface CarMaintenance {
  /** Intervalos ajustados pelo usuário (o que faltar usa o genérico). */
  intervals: Partial<Record<MaintenanceItemId, Interval>>;
  last: Partial<Record<MaintenanceItemId, LastService>>;
  /** Itens que o carro não tem (ex.: correia dentada em motor com corrente). */
  hidden?: MaintenanceItemId[];
}

export interface MaintenanceData {
  cars: Record<string, CarMaintenance>;
  logs: ServiceLog[];
}

export const MAX_LOGS = 1000;

export type DueStatus = 'UNKNOWN' | 'OK' | 'SOON' | 'OVERDUE';

export interface ItemStatus {
  item: MaintenanceItemId;
  status: DueStatus;
  interval: Interval;
  /** Intervalo ajustado pelo usuário (false = genérico). */
  custom: boolean;
  last: LastService | null;
  /** Km em que vence (null se não acompanha por km ou não se sabe). */
  dueKm: number | null;
  /** Data em que vence (null se não acompanha por tempo ou não se sabe). */
  dueAt: number | null;
  /** Km que faltam (negativo = passou). Só com a quilometragem atual informada. */
  remainingKm: number | null;
  /** Dias que faltam (negativo = passou). */
  remainingDays: number | null;
}

/** Soma meses de calendário a uma data (31/01 + 1 mês = 28 ou 29/02). */
export function addMonths(at: number, months: number): number {
  const d = new Date(at);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return d.getTime();
}

/** Dias de calendário entre duas datas (hoje → amanhã = 1), sem depender da hora. */
export function calendarDays(from: number, to: number): number {
  const a = new Date(from);
  const b = new Date(to);
  const start = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const end = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return Math.round((end - start) / DAY_MS);
}

export function intervalOf(data: CarMaintenance | undefined, item: MaintenanceItemId): Interval {
  return data?.intervals[item] ?? GENERIC_INTERVALS[item];
}

/**
 * Situação de um item. Vence pelo que vier primeiro (km ou tempo); no dia da data ainda não está
 * atrasado, como nos vencimentos de documentos. Sem a última troca, é
 * UNKNOWN: o app não chuta. Km só conta com a quilometragem atual informada.
 */
export function itemStatus(
  data: CarMaintenance | undefined,
  item: MaintenanceItemId,
  odometerKm: number | null,
  now: number,
  soon: { km: number; days: number } = { km: SOON_KM, days: SOON_DAYS },
): ItemStatus {
  const interval = intervalOf(data, item);
  const last = data?.last[item] ?? null;
  const base = {
    item,
    interval,
    custom: data?.intervals[item] !== undefined,
    last,
  };
  if (!last)
    return {
      ...base,
      status: 'UNKNOWN',
      dueKm: null,
      dueAt: null,
      remainingKm: null,
      remainingDays: null,
    };
  const dueKm = interval.km !== null && last.km !== null ? last.km + interval.km : null;
  const dueAt = interval.months !== null ? addMonths(last.at, interval.months) : null;
  const remainingKm = dueKm !== null && odometerKm !== null ? dueKm - odometerKm : null;
  const remainingDays = dueAt !== null ? calendarDays(now, dueAt) : null;

  let status: DueStatus;
  if ((remainingKm !== null && remainingKm <= 0) || (remainingDays !== null && remainingDays < 0))
    status = 'OVERDUE';
  else if (
    (remainingKm !== null && remainingKm <= soon.km) ||
    (remainingDays !== null && remainingDays <= soon.days)
  )
    status = 'SOON';
  else if (remainingKm === null && remainingDays === null) status = 'UNKNOWN';
  else status = 'OK';
  return { ...base, status, dueKm, dueAt, remainingKm, remainingDays };
}

const STATUS_ORDER: Record<DueStatus, number> = { OVERDUE: 0, SOON: 1, UNKNOWN: 2, OK: 3 };

export function isHidden(data: CarMaintenance | undefined, item: MaintenanceItemId): boolean {
  return data?.hidden?.includes(item) ?? false;
}

/** Itens acompanhados de um carro (sem os ocultos), os mais urgentes primeiro. */
export function carStatus(
  data: CarMaintenance | undefined,
  odometerKm: number | null,
  now: number,
  soon?: { km: number; days: number },
): ItemStatus[] {
  return MAINTENANCE_ITEMS.filter((item) => !isHidden(data, item))
    .map((item) => itemStatus(data, item, odometerKm, now, soon))
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
}

// ---------------------------------------------------------------------------
// Armazenamento (só no celular)

const EMPTY: MaintenanceData = { cars: {}, logs: [] };

const isItem = (v: unknown): v is MaintenanceItemId =>
  MAINTENANCE_ITEMS.includes(v as MaintenanceItemId);
const intOrNull = (v: unknown, max: number): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= max ? v : null;
const kmOrNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 9_999_999 ? v : null;
const time = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;

/** Lê o que está salvo sem confiar: item, número ou data estranhos são descartados. */
export function parseMaintenance(json: string | null): MaintenanceData {
  if (!json) return EMPTY;
  try {
    const raw = JSON.parse(json) as { cars?: Record<string, unknown>; logs?: unknown };
    const cars: Record<string, CarMaintenance> = {};
    for (const [carId, value] of Object.entries(raw.cars ?? {})) {
      const v = value as { intervals?: Record<string, unknown>; last?: Record<string, unknown> };
      const intervals: CarMaintenance['intervals'] = {};
      for (const [item, iv] of Object.entries(v.intervals ?? {})) {
        if (!isItem(item)) continue;
        const i = iv as Record<string, unknown>;
        const km = intOrNull(i.km, MAX_INTERVAL_KM);
        const months = intOrNull(i.months, MAX_INTERVAL_MONTHS);
        if (km !== null || months !== null) intervals[item] = { km, months };
      }
      const last: CarMaintenance['last'] = {};
      for (const [item, lv] of Object.entries(v.last ?? {})) {
        if (!isItem(item)) continue;
        const l = lv as Record<string, unknown>;
        const at = time(l.at);
        if (at !== null) last[item] = { at, km: kmOrNull(l.km) };
      }
      const hidden = Array.isArray((v as { hidden?: unknown }).hidden)
        ? [...new Set((v as { hidden: unknown[] }).hidden.filter(isItem))]
        : [];
      cars[carId.slice(0, 40)] = { intervals, last, ...(hidden.length ? { hidden } : {}) };
    }
    const logs: ServiceLog[] = [];
    for (const lv of Array.isArray(raw.logs) ? raw.logs.slice(0, MAX_LOGS) : []) {
      const l = lv as Record<string, unknown>;
      const at = time(l.at);
      const items = Array.isArray(l.items) ? l.items.filter(isItem) : [];
      if (typeof l.id !== 'string' || typeof l.carId !== 'string' || at === null || !items.length)
        continue;
      logs.push({
        id: l.id.slice(0, 40),
        carId: l.carId.slice(0, 40),
        items,
        at,
        km: kmOrNull(l.km),
        note: typeof l.note === 'string' ? l.note.slice(0, 200) : '',
      });
    }
    return { cars, logs };
  } catch {
    return EMPTY;
  }
}

const listeners = new Set<() => void>();
let cache: { json: string | null; data: MaintenanceData } | null = null;

function current(): MaintenanceData {
  const json = preferences().get('maintenance');
  if (!cache || cache.json !== json) cache = { json, data: parseMaintenance(json) };
  return cache.data;
}

function write(data: MaintenanceData): void {
  preferences().set('maintenance', JSON.stringify(data));
  for (const l of listeners) l();
}

const carData = (d: MaintenanceData, carId: string): CarMaintenance =>
  d.cars[carId] ?? { intervals: {}, last: {} };

/** Marca ou desmarca um item que o carro não tem. */
export function setItemHidden(carId: string, item: MaintenanceItemId, hidden: boolean): void {
  const d = current();
  const car = carData(d, carId);
  const list = (car.hidden ?? []).filter((i) => i !== item);
  if (hidden) list.push(item);
  const next: CarMaintenance = { intervals: car.intervals, last: car.last };
  if (list.length) next.hidden = list;
  write({ ...d, cars: { ...d.cars, [carId]: next } });
}

/** Ajusta o intervalo de um item (null nos dois = volta ao genérico). */
export function setItemInterval(carId: string, item: MaintenanceItemId, interval: Interval): void {
  const d = current();
  const car = carData(d, carId);
  const intervals = { ...car.intervals };
  if (interval.km === null && interval.months === null) delete intervals[item];
  else intervals[item] = interval;
  write({ ...d, cars: { ...d.cars, [carId]: { ...car, intervals } } });
}

/**
 * Registra uma troca/revisão: vira a "última" de cada item (se for mais recente que a
 * registrada) e entra no histórico de serviços.
 */
export function recordService(log: ServiceLog): void {
  const d = current();
  const car = carData(d, log.carId);
  const last = { ...car.last };
  for (const item of log.items) {
    const prev = last[item];
    if (!prev || prev.at <= log.at) last[item] = { at: log.at, km: log.km };
  }
  const logs = [log, ...d.logs].sort((a, b) => b.at - a.at).slice(0, MAX_LOGS);
  write({ cars: { ...d.cars, [log.carId]: { ...car, last } }, logs });
}

/** Tira um serviço do histórico e recalcula a "última" troca dos itens dele. */
export function removeService(id: string): void {
  const d = current();
  const log = d.logs.find((l) => l.id === id);
  if (!log) return;
  const logs = d.logs.filter((l) => l.id !== id);
  const car = carData(d, log.carId);
  const last = { ...car.last };
  for (const item of log.items) {
    const newest = logs.find((l) => l.carId === log.carId && l.items.includes(item));
    if (newest) last[item] = { at: newest.at, km: newest.km };
    else delete last[item];
  }
  write({ cars: { ...d.cars, [log.carId]: { ...car, last } }, logs });
}

/** Apaga tudo de um carro removido da garagem. */
export function forgetCar(carId: string): void {
  const d = current();
  const cars = { ...d.cars };
  delete cars[carId];
  write({ cars, logs: d.logs.filter((l) => l.carId !== carId) });
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useMaintenance(): MaintenanceData {
  return useSyncExternalStore(subscribe, current, current);
}

export function getMaintenance(): MaintenanceData {
  return current();
}
