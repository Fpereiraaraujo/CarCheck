import type { LiveSnapshot } from '@carcheck/obd-core';

/**
 * Alertas do Ao vivo, só com leituras OK desta rodada (valor velho ou ausente nunca dispara).
 * Limites conservadores e iguais para todo carro: não dizem que está "tudo bem" abaixo deles.
 */
export const COOLANT_HOT_C = 105;
export const COOLANT_OVERHEAT_C = 112;
/** Com o motor funcionando, abaixo disto o alternador provavelmente não está carregando. */
export const CHARGING_LOW_V = 12.8;
export const ENGINE_RUNNING_RPM = 500;

export type LiveAlertId = 'OVERHEAT' | 'HOT' | 'NOT_CHARGING';

export interface LiveAlert {
  id: LiveAlertId;
  tone: 'serious' | 'attention';
  value: number;
}

function ok(snapshot: LiveSnapshot, key: keyof LiveSnapshot['readings']): number | null {
  const r = snapshot.readings[key];
  return r?.status === 'OK' ? r.value : null;
}

export function liveAlerts(snapshot: LiveSnapshot | null): LiveAlert[] {
  if (!snapshot) return [];
  const out: LiveAlert[] = [];
  const temp = ok(snapshot, 'COOLANT_TEMP');
  if (temp !== null && temp >= COOLANT_OVERHEAT_C)
    out.push({ id: 'OVERHEAT', tone: 'serious', value: temp });
  else if (temp !== null && temp >= COOLANT_HOT_C)
    out.push({ id: 'HOT', tone: 'attention', value: temp });
  const volts = ok(snapshot, 'CONTROL_MODULE_VOLTAGE');
  const rpm = ok(snapshot, 'ENGINE_RPM');
  if (volts !== null && rpm !== null && rpm >= ENGINE_RUNNING_RPM && volts < CHARGING_LOW_V)
    out.push({ id: 'NOT_CHARGING', tone: 'attention', value: volts });
  return out;
}
