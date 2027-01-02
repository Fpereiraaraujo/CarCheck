import type { DataOrigin } from '@carcheck/obd-core';
import { useSyncExternalStore } from 'react';

import { forgetCarHistory, removeTripProfile } from '@/carHistory/store';
import { preferences } from '@/preferences/preferences';
import type { TripFuel } from '@/trip/fuel';

import { EMPTY_STYLE, type DriveStyle } from './analysis';
import type { RoutePoint } from './route';

/**
 * Diário de viagens (ADR 0017), guardado só no celular. O traçado (GPS) só existe quando a
 * pessoa ligou a opção; dá para apagar todos os traçados de uma vez.
 */
export type DriveEnd = 'ENGINE_OFF' | 'LONG_STOP' | 'DISCONNECTED' | 'STOPPED' | 'APP_CLOSED';

export interface DriveRecord {
  id: string;
  carId: string;
  startedAt: number;
  endedAt: number;
  km: number;
  movingMs: number;
  idleMs: number;
  maxSpeed: number | null;
  liters: number | null;
  idleLiters: number | null;
  kmPerL: number | null;
  /** Combustível considerado na estimativa (null: sem estimativa). */
  fuel: TripFuel | null;
  /** Flex sem abastecimento registrado: considerado gasolina. */
  fuelAssumed: boolean;
  style: DriveStyle;
  route: RoutePoint[] | null;
  origin: DataOrigin;
  end: DriveEnd;
  /** Tempo da viagem sem leitura (ausente nas viagens antigas: não se sabe). */
  missedMs?: number;
}

export interface DriveSettings {
  /** Gravar sozinho quando o carro começa a andar com o scanner conectado. */
  auto: boolean;
  /** Guardar o traçado pelo GPS do celular (pede permissão ao ligar). */
  gps: boolean;
}

export const DEFAULT_DRIVE_SETTINGS: DriveSettings = { auto: true, gps: false };
export const MAX_DRIVES_PER_CAR = 100;
/** Só as viagens mais recentes guardam o traçado (o resto fica só com os números). */
export const MAX_ROUTES_PER_CAR = 30;

const KEY = 'drives' as const;
const SETTINGS_KEY = 'drives.settings' as const;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const numOrNull = (v: unknown): number | null => (isNum(v) ? v : null);

function parseStyle(v: unknown): DriveStyle {
  const o = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  const n = (k: keyof DriveStyle) => (isNum(o[k]) && (o[k] as number) >= 0 ? (o[k] as number) : 0);
  return {
    hardBrakes: n('hardBrakes'),
    hardAccels: n('hardAccels'),
    highRpmMs: n('highRpmMs'),
    longIdles: n('longIdles'),
    idleMs: n('idleMs'),
  };
}

function parseRoute(v: unknown): RoutePoint[] | null {
  if (!Array.isArray(v)) return null;
  const out: RoutePoint[] = [];
  for (const p of v.slice(0, 1000))
    if (Array.isArray(p) && isNum(p[0]) && isNum(p[1])) out.push([p[0], p[1]]);
  return out.length ? out : null;
}

const ORIGINS: readonly DataOrigin[] = ['SIMULATED', 'REPLAY', 'REAL'];
const ENDS: readonly DriveEnd[] = [
  'ENGINE_OFF',
  'LONG_STOP',
  'DISCONNECTED',
  'STOPPED',
  'APP_CLOSED',
];

export function parseDrives(json: string | null): DriveRecord[] {
  if (!json) return [];
  try {
    const raw = JSON.parse(json) as unknown;
    if (!Array.isArray(raw)) return [];
    const out: DriveRecord[] = [];
    for (const item of raw) {
      const d = item as Record<string, unknown>;
      if (
        typeof d.id !== 'string' ||
        typeof d.carId !== 'string' ||
        !isNum(d.startedAt) ||
        !isNum(d.endedAt) ||
        !isNum(d.km) ||
        d.km < 0
      )
        continue;
      out.push({
        id: d.id.slice(0, 40),
        carId: d.carId.slice(0, 40),
        startedAt: d.startedAt,
        endedAt: d.endedAt,
        km: d.km,
        movingMs: isNum(d.movingMs) ? d.movingMs : 0,
        idleMs: isNum(d.idleMs) ? d.idleMs : 0,
        maxSpeed: numOrNull(d.maxSpeed),
        liters: numOrNull(d.liters),
        idleLiters: numOrNull(d.idleLiters),
        kmPerL: numOrNull(d.kmPerL),
        fuel: d.fuel === 'GASOLINE' || d.fuel === 'ETHANOL' ? d.fuel : null,
        fuelAssumed: d.fuelAssumed === true,
        style: d.style ? parseStyle(d.style) : { ...EMPTY_STYLE },
        route: parseRoute(d.route),
        origin: ORIGINS.includes(d.origin as DataOrigin) ? (d.origin as DataOrigin) : 'REAL',
        end: ENDS.includes(d.end as DriveEnd) ? (d.end as DriveEnd) : 'STOPPED',
        ...(isNum(d.missedMs) && d.missedMs > 0 ? { missedMs: d.missedMs } : {}),
      });
    }
    return out.sort((a, b) => b.startedAt - a.startedAt);
  } catch {
    return [];
  }
}

const listeners = new Set<() => void>();
let cache: { json: string | null; list: DriveRecord[] } | null = null;

export function getDrives(): DriveRecord[] {
  const json = preferences().get(KEY);
  if (!cache || cache.json !== json) cache = { json, list: parseDrives(json) };
  return cache.list;
}

function write(list: DriveRecord[]): void {
  preferences().set(KEY, JSON.stringify(list));
  for (const l of listeners) l();
}

export function saveDrive(record: DriveRecord): void {
  const others = getDrives().filter((d) => d.id !== record.id);
  const mine = [record, ...others.filter((d) => d.carId === record.carId)]
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, MAX_DRIVES_PER_CAR)
    .map((d, i) => (i < MAX_ROUTES_PER_CAR ? d : { ...d, route: null }));
  write([...mine, ...others.filter((d) => d.carId !== record.carId)]);
}

// ---------- Viagem em curso (sobrevive ao app fechar) ----------

const ACTIVE_KEY = 'drives.active' as const;

export function saveActiveDrive(record: DriveRecord): void {
  preferences().set(ACTIVE_KEY, JSON.stringify([record]));
}

export function clearActiveDrive(): void {
  if (preferences().get(ACTIVE_KEY) !== null) preferences().remove(ACTIVE_KEY);
}

/** O app fechou no meio de uma viagem: ela entra no diário até o último ponto guardado. */
export function recoverActiveDrive(minKm: number): DriveRecord | null {
  const [record] = parseDrives(preferences().get(ACTIVE_KEY));
  clearActiveDrive();
  if (!record || record.km < minKm) return null;
  saveDrive(record);
  return record;
}

export function removeDrive(id: string): void {
  removeTripProfile(id);
  write(getDrives().filter((d) => d.id !== id));
}

function clearActiveRoute(): void {
  const [record] = parseDrives(preferences().get(ACTIVE_KEY));
  if (record?.route) saveActiveDrive({ ...record, route: null });
}

/** Apaga todos os traçados de GPS (as viagens ficam, só sem o desenho). */
export function clearRoutes(): void {
  const all = getDrives();
  clearActiveRoute();
  if (all.some((d) => d.route)) write(all.map((d) => ({ ...d, route: null })));
}

export function forgetCarDrives(carId: string): void {
  forgetCarHistory(carId);
  const all = getDrives();
  if (parseDrives(preferences().get(ACTIVE_KEY))[0]?.carId === carId) clearActiveDrive();
  if (all.some((d) => d.carId === carId)) write(all.filter((d) => d.carId !== carId));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useDrives(carId: string | null): DriveRecord[] {
  const all = useSyncExternalStore(subscribe, getDrives, getDrives);
  return carId ? all.filter((d) => d.carId === carId) : [];
}

// ---------- Preferências ----------

const settingsListeners = new Set<() => void>();
let settingsCache: { json: string | null; value: DriveSettings } | null = null;

export function getDriveSettings(): DriveSettings {
  const json = preferences().get(SETTINGS_KEY);
  if (!settingsCache || settingsCache.json !== json) {
    let value = DEFAULT_DRIVE_SETTINGS;
    try {
      const raw = json ? (JSON.parse(json) as Partial<DriveSettings>) : {};
      value = {
        auto: typeof raw.auto === 'boolean' ? raw.auto : DEFAULT_DRIVE_SETTINGS.auto,
        gps: typeof raw.gps === 'boolean' ? raw.gps : DEFAULT_DRIVE_SETTINGS.gps,
      };
    } catch {
      value = DEFAULT_DRIVE_SETTINGS;
    }
    settingsCache = { json, value };
  }
  return settingsCache.value;
}

export function setDriveSettings(patch: Partial<DriveSettings>): void {
  preferences().set(SETTINGS_KEY, JSON.stringify({ ...getDriveSettings(), ...patch }));
  for (const l of settingsListeners) l();
}

function subscribeSettings(l: () => void) {
  settingsListeners.add(l);
  return () => {
    settingsListeners.delete(l);
  };
}

export function useDriveSettings(): DriveSettings {
  return useSyncExternalStore(subscribeSettings, getDriveSettings, getDriveSettings);
}
