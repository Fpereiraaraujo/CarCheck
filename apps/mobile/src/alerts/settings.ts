import { useSyncExternalStore } from 'react';

import { preferences } from '@/preferences/preferences';

/**
 * Preferências da central de alertas, guardadas só no celular. Valem para todos os carros; os
 * limites por sensor continuam por carro (`obd/alertRules.ts`). Nada aqui passa por cima da
 * permissão de notificações do sistema: sem ela, só a central dentro do app funciona.
 */
export interface AlertSettings {
  fuel: boolean;
  /** Abaixo disto (%) avisa "combustível baixo". Sugestão de produto, não do fabricante. */
  fuelThreshold: number;
  /** Aviso informativo opcional abaixo de 20%. */
  fuelEarly: boolean;
  diagnostic: boolean;
  temperature: boolean;
  electrical: boolean;
  sensorLimits: boolean;
  maintenanceSoon: boolean;
  maintenanceOverdue: boolean;
  /** Avisar a partir de quantos km antes do vencimento. */
  maintenanceKmBefore: number;
  /** Avisar a partir de quantos dias antes do vencimento. */
  maintenanceDaysBefore: number;
  connection: boolean;
  /** Continuar lendo ao dirigir: o monitoramento começa quando o scanner conecta (ADR 0028). */
  drivingWatch: boolean;
  /** Avisar com o resumo quando uma viagem termina. */
  tripSummary: boolean;
  /** Notificações do Android (a permissão é pedida ao ligar). */
  native: boolean;
  /** Avisos do CarCheck pela internet (FCM, ADR 0019). */
  remote: boolean;
  sound: boolean;
  vibration: boolean;
}

export const DEFAULT_SETTINGS: AlertSettings = {
  fuel: true,
  fuelThreshold: 15,
  fuelEarly: false,
  diagnostic: true,
  temperature: true,
  electrical: true,
  sensorLimits: true,
  maintenanceSoon: true,
  maintenanceOverdue: true,
  maintenanceKmBefore: 1000,
  maintenanceDaysBefore: 7,
  connection: true,
  drivingWatch: true,
  tripSummary: true,
  native: false,
  remote: true,
  sound: true,
  vibration: true,
};

export const FUEL_THRESHOLDS = [10, 15, 20, 25] as const;
export const KM_BEFORE_OPTIONS = [1000, 500, 100] as const;
export const DAYS_BEFORE_OPTIONS = [30, 7, 0] as const;

const KEY = 'alerts.settings' as const;

export function parseSettings(json: string | null): AlertSettings {
  if (!json) return DEFAULT_SETTINGS;
  try {
    const raw = JSON.parse(json) as Record<string, unknown>;
    const out: AlertSettings = { ...DEFAULT_SETTINGS };
    for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof AlertSettings)[]) {
      const v = raw[k];
      const def = DEFAULT_SETTINGS[k];
      if (typeof def === 'boolean' && typeof v === 'boolean') (out[k] as boolean) = v;
      if (typeof def === 'number' && typeof v === 'number' && Number.isFinite(v))
        (out[k] as number) = v;
    }
    if (!(FUEL_THRESHOLDS as readonly number[]).includes(out.fuelThreshold))
      out.fuelThreshold = DEFAULT_SETTINGS.fuelThreshold;
    if (!(KM_BEFORE_OPTIONS as readonly number[]).includes(out.maintenanceKmBefore))
      out.maintenanceKmBefore = DEFAULT_SETTINGS.maintenanceKmBefore;
    if (!(DAYS_BEFORE_OPTIONS as readonly number[]).includes(out.maintenanceDaysBefore))
      out.maintenanceDaysBefore = DEFAULT_SETTINGS.maintenanceDaysBefore;
    return out;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

const listeners = new Set<() => void>();
let cache: { json: string | null; settings: AlertSettings } | null = null;

export function getAlertSettings(): AlertSettings {
  const json = preferences().get(KEY);
  if (!cache || cache.json !== json) cache = { json, settings: parseSettings(json) };
  return cache.settings;
}

export function updateAlertSettings(patch: Partial<AlertSettings>): void {
  preferences().set(KEY, JSON.stringify({ ...getAlertSettings(), ...patch }));
  for (const l of listeners) l();
}

export function subscribeAlertSettings(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useAlertSettings(): AlertSettings {
  return useSyncExternalStore(subscribeAlertSettings, getAlertSettings, getAlertSettings);
}
