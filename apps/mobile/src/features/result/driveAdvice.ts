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
import type { ClearRecord } from '@/dtcClear/clearLog';
import { isCleanCheck } from '@/obd/cleanCheck';

import type { Finding } from '../xray/findings';
import { batteryCard, coolingCard, voltageOf } from './DiagnosticOverview';

export type DriveAnswer = 'STOP' | 'CAUTION' | 'UNKNOWN' | 'CLEAR';

export interface DriveAdvice {
  answer: DriveAnswer;
  tone: StatusTone;
  reasons: string[];
}

/** Luzes em que o próprio aviso do app já manda desligar ou não adiar. */
const STOP_LIGHTS: ReadonlySet<DashboardLight> = new Set(['OIL', 'TEMPERATURE', 'BRAKE']);

/** Depois disso a verificação já não responde por "agora": o carro pode ter mudado. */
export const ADVICE_VALID_MS = 60 * 60 * 1000;

/** Por que esta verificação não responde mais "posso rodar?" (null: ainda responde). */
export type AdviceStale = { why: 'OLD' } | { why: 'CLEARED'; at: number } | null;

/** Códigos apagados pelo app depois da verificação, ou leitura com mais de 1 hora. */
export function adviceStale(
  result: Pick<DiagnosticResult, 'finishedAt' | 'origin' | 'context'>,
  clears: readonly ClearRecord[],
  now: number,
): AdviceStale {
  const carId = result.context?.vehicleId ?? null;
  const cleared = clears.find(
    (c) =>
      c.at >= result.finishedAt &&
      c.origin === result.origin &&
      (carId === null || c.carId === null || c.carId === carId),
  );
  if (cleared) return { why: 'CLEARED', at: cleared.at };
  return now - result.finishedAt >= ADVICE_VALID_MS ? { why: 'OLD' } : null;
}

const d = copy.result.drive;

/**
 * "Posso rodar?" desta verificação. Só junta regras que o app já tem: luz vermelha informada pela
 * pessoa, temperatura no limite do alerta, código ou luz da injeção presentes. Não dá gravidade a
 * um código em particular (ADR 0006: espera a revisão de um mecânico) e nunca responde "sim".
 */
export function driveAdvice(
  result: DiagnosticResult,
  lights: LightsAnswer | null,
  /** Outros achados do app (ADR 0030): a resposta não pode dizer "nada encontrado" com um deles. */
  findings: readonly Pick<Finding, 'level' | 'urgent'>[] = [],
): DriveAdvice {
  const lit = sortBySeriousness(lights?.lights ?? []);
  const coolant = result.readings.COOLANT_TEMP;
  const hot = coolingCard(coolant).tone === 'attention';
  const stopLights = lit.filter((l) => STOP_LIGHTS.has(l));
  const urgent = (level: Finding['level']) => [
    ...new Set(findings.filter((f) => f.level === level).map((f) => f.urgent)),
  ];
  // Alerta crítico ativo já manda parar: vem antes de qualquer "com cuidado".
  const stop = [
    ...urgent('critical'),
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
      reasons: [d.caution, ...(badVoltage ? [d.cautionVoltage] : []), ...urgent('problem')],
    };
  if (findings.length)
    return {
      answer: 'CAUTION',
      tone: findings.some((f) => f.level !== 'warning') ? 'serious' : 'attention',
      reasons: findings.slice(0, 2).map((f) => f.urgent),
    };
  return isCleanCheck(result)
    ? { answer: 'CLEAR', tone: 'info', reasons: [d.clear] }
    : { answer: 'UNKNOWN', tone: 'neutral', reasons: [d.unknown] };
}
