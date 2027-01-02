import type { TripProfile } from '@carcheck/car-history';

import { parseTripProfile } from '@/carHistory/parse';
import { MAX_PROFILES_PER_CAR } from '@/carHistory/store';
import {
  HISTORY_LIMIT,
  HISTORY_SCHEMA,
  parseStoredResult,
  type HistoryEntry,
} from '@/history/HistoryStore';
import { parseExpenses } from '@/expenses/expenses';
import type { PreferenceKey, Preferences } from '@/preferences/preferences';
import { MAX_CARS, parseGarage } from '@/vehicle/vehicle';

/**
 * Cópia de segurança: um arquivo que a pessoa guarda onde quiser. O app fica fora do backup do
 * Google, então sem ela trocar de celular apaga tudo. Nada é enviado sozinho.
 *
 * Ficam de fora de propósito: traçado das viagens (localização), avaliações de compra (podem ter
 * placa), conversas com a IA, o endereço do scanner e o token de notificação.
 */
export const BACKUP_KEYS = [
  'vehicle',
  'garage',
  'maintenance',
  'expenses',
  'documents',
  'reminders',
  'appearance',
  'dashboard.lights',
  'live.layout',
  'live.alerts',
  'live.recordings',
  'trip.history',
  'dtc.clears',
  'freeze.frames',
  'repairs',
  'battery.tests',
  'alerts.settings',
  'checks.car',
  'autoconnect.settings',
  'drives',
  'performance.runs',
  'xray.settings',
] as const satisfies readonly PreferenceKey[];

type BackupKey = (typeof BACKUP_KEYS)[number];

const APP_ID = 'raiox-motor-backup';
export const BACKUP_VERSION = 1;
/** Bem acima de um backup cheio; evita travar o app com um arquivo errado. */
export const MAX_BACKUP_CHARS = 30_000_000;

export interface Backup {
  createdAt: number;
  values: Partial<Record<BackupKey, string>>;
  history: HistoryEntry[];
  /** Resumos das viagens (ADR 0034). Cópia antiga não tem: fica vazio. */
  tripProfiles: TripProfile[];
}

export interface BackupSummary {
  createdAt: number;
  cars: number;
  checks: number;
  expenses: number;
}

export type BackupProblem = 'NOT_A_BACKUP' | 'NEWER_VERSION' | 'TOO_BIG';

/** Tira o traçado (localização) de cada viagem, mantendo os números. */
function withoutRoutes(json: string): string | null {
  try {
    const list = JSON.parse(json) as unknown;
    if (!Array.isArray(list)) return null;
    return JSON.stringify(
      list.map((d: unknown) => (d && typeof d === 'object' ? { ...d, route: null } : d)),
    );
  } catch {
    return null;
  }
}

export function readValues(prefs: Preferences): Backup['values'] {
  const values: Backup['values'] = {};
  for (const key of BACKUP_KEYS) {
    const raw = prefs.get(key);
    const value = raw !== null && key === 'drives' ? withoutRoutes(raw) : raw;
    if (value !== null) values[key] = value;
  }
  return values;
}

export function serializeBackup(backup: Backup): string {
  return JSON.stringify({
    app: APP_ID,
    version: BACKUP_VERSION,
    createdAt: backup.createdAt,
    values: backup.values,
    history: backup.history.map((e) => ({
      savedAt: e.savedAt,
      schema: HISTORY_SCHEMA,
      result: e.result,
    })),
    tripProfiles: backup.tripProfiles,
  });
}

/** Lê o arquivo sem confiar nele: chave desconhecida ou verificação ilegível fica de fora. */
export function parseBackup(
  text: string,
): { ok: true; backup: Backup } | { ok: false; problem: BackupProblem } {
  if (text.length > MAX_BACKUP_CHARS) return { ok: false, problem: 'TOO_BIG' };
  const bad = { ok: false, problem: 'NOT_A_BACKUP' } as const;
  let raw: Record<string, unknown>;
  try {
    const value = JSON.parse(text) as unknown;
    if (!value || typeof value !== 'object') return bad;
    raw = value as Record<string, unknown>;
  } catch {
    return bad;
  }
  if (raw.app !== APP_ID || typeof raw.version !== 'number') return bad;
  if (raw.version > BACKUP_VERSION) return { ok: false, problem: 'NEWER_VERSION' };
  if (typeof raw.createdAt !== 'number' || !Number.isFinite(raw.createdAt)) return bad;
  if (!raw.values || typeof raw.values !== 'object') return bad;

  const values: Backup['values'] = {};
  for (const key of BACKUP_KEYS) {
    const value = (raw.values as Record<string, unknown>)[key];
    if (typeof value === 'string') values[key] = value;
  }
  const history: HistoryEntry[] = [];
  for (const item of Array.isArray(raw.history) ? (raw.history as unknown[]) : []) {
    if (history.length >= HISTORY_LIMIT) break;
    if (!item || typeof item !== 'object') continue;
    const v = item as Record<string, unknown>;
    if (typeof v.savedAt !== 'number' || typeof v.schema !== 'number') continue;
    const result = parseStoredResult(JSON.stringify(v.result ?? null), v.schema);
    if (result) history.push({ id: result.id, savedAt: v.savedAt, result });
  }
  const tripProfiles = (Array.isArray(raw.tripProfiles) ? (raw.tripProfiles as unknown[]) : [])
    .slice(0, MAX_PROFILES_PER_CAR * MAX_CARS)
    .flatMap((p) => parseTripProfile(p) ?? []);
  return { ok: true, backup: { createdAt: raw.createdAt, values, history, tripProfiles } };
}

export function summarizeBackup(b: Backup): BackupSummary {
  return {
    createdAt: b.createdAt,
    cars: parseGarage(b.values.garage ?? null, b.values.vehicle ?? null).cars.length,
    checks: b.history.length,
    expenses: parseExpenses(b.values.expenses ?? null).length,
  };
}

/**
 * Troca os registros pelos do arquivo. O que havia antes fica guardado, para desfazer. Chave que
 * o arquivo não traz é apagada: o resultado é o mesmo do dia da cópia.
 */
export function applyValues(prefs: Preferences, values: Backup['values'], now: number): void {
  const before: Partial<Record<BackupKey, string>> = {};
  for (const key of BACKUP_KEYS) {
    const raw = prefs.get(key);
    if (raw !== null) before[key] = raw;
  }
  prefs.set('backup.undo', JSON.stringify({ at: now, values: before }));
  write(prefs, values);
}

function write(prefs: Preferences, values: Backup['values']): void {
  for (const key of BACKUP_KEYS) {
    const value = values[key];
    if (value === undefined) prefs.remove(key);
    else prefs.set(key, value);
  }
}

function readUndo(prefs: Preferences): { at: number; values: Backup['values'] } | null {
  try {
    const raw = JSON.parse(prefs.get('backup.undo') ?? 'null') as {
      at?: unknown;
      values?: unknown;
    } | null;
    if (typeof raw?.at !== 'number' || !raw.values || typeof raw.values !== 'object') return null;
    return { at: raw.at, values: raw.values as Backup['values'] };
  } catch {
    return null;
  }
}

/** Quando foi a última restauração que ainda dá para desfazer. */
export const undoAvailableAt = (prefs: Preferences): number | null => readUndo(prefs)?.at ?? null;

export function undoRestore(prefs: Preferences): boolean {
  const undo = readUndo(prefs);
  if (!undo) return false;
  write(prefs, undo.values);
  prefs.remove('backup.undo');
  return true;
}
