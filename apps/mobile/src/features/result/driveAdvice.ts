import type { DiagnosticResult } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import {
  SERIOUS_LIGHTS,
  sortBySeriousness,
  type DashboardLight,
  type LightsAnswer,
} from '@/dashboard/dashboardLights';
import { formatReading } from '@/design-system/format';
import type { StatusTone } from '@/design-system/tokens';
import { isCleanCheck } from '@/obd/cleanCheck';

import { batteryCard, coolingCard, voltageOf } from './DiagnosticOverview';

export type DriveAnswer = 'STOP' | 'CAUTION' | 'UNKNOWN' | 'CLEAR';

export interface DriveAdvice {
  answer: DriveAnswer;
  tone: StatusTone;
  reasons: string[];
}

/** Luzes em que o próprio aviso do app já manda desligar ou não adiar. */
const STOP_LIGHTS: ReadonlySet<DashboardLight> = new Set(['OIL', 'TEMPERATURE', 'BRAKE']);

const d = copy.result.drive;

/**
 * "Posso rodar?" desta verificação. Só junta regras que o app já tem: luz vermelha informada pela
 * pessoa, temperatura no limite do alerta, código ou luz da injeção presentes. Não dá gravidade a
 * um código em particular (ADR 0006: espera a revisão de um mecânico) e nunca responde "sim".
 */
export function driveAdvice(result: DiagnosticResult, lights: LightsAnswer | null): DriveAdvice {
  const lit = sortBySeriousness(lights?.lights ?? []);
  const coolant = result.readings.COOLANT_TEMP;
  const hot = coolingCard(coolant).tone === 'attention';
  const stopLights = lit.filter((l) => STOP_LIGHTS.has(l));
  const stop = [
    ...(hot && coolant ? [d.stopHot(formatReading(coolant).text)] : []),
    ...(stopLights.length
      ? [d.stopLight(stopLights.map((l) => copy.dashboard.short[l]).join(', '))]
      : []),
  ];
  if (stop.length) return { answer: 'STOP', tone: 'serious', reasons: stop };

  const badVoltage = batteryCard(voltageOf(result)).tone === 'attention';
  const milOn = result.mil.status === 'OK' && result.mil.value.on;
  if (result.dtcs.length > 0 || milOn || lit.length > 0 || badVoltage)
    return {
      answer: 'CAUTION',
      tone: lit.some((l) => SERIOUS_LIGHTS.has(l)) ? 'serious' : 'attention',
      reasons: [d.caution, ...(badVoltage ? [d.cautionVoltage] : [])],
    };
  return isCleanCheck(result)
    ? { answer: 'CLEAR', tone: 'info', reasons: [d.clear] }
    : { answer: 'UNKNOWN', tone: 'neutral', reasons: [d.unknown] };
}
