import type { DiagnosticResult, LiveSnapshot, Reading } from '@carcheck/obd-core';

import { voltageOf } from '../result/DiagnosticOverview';

/** Regras da "Análise do carro" sem React: de onde sai cada número e o gráfico. */

export const ANALYSIS_TABS = ['all', 'engine', 'battery', 'faults'] as const;
export type AnalysisTab = (typeof ANALYSIS_TABS)[number];

export function isAnalysisTab(v: unknown): v is AnalysisTab {
  return ANALYSIS_TABS.some((t) => t === v);
}

type Metric = 'COOLANT_TEMP' | 'CONTROL_MODULE_VOLTAGE';

/** Leitura da verificação para o medidor (a tensão prefere a do conector, como no resultado). */
export function checkReading(
  result: DiagnosticResult | null,
  metric: Metric,
): Reading<number> | undefined {
  if (!result) return undefined;
  return metric === 'COOLANT_TEMP' ? result.readings.COOLANT_TEMP : voltageOf(result);
}

/** Leitura do Ao vivo, se for atual. Antiga ou ausente não vira "agora". */
export function liveReading(
  snapshot: LiveSnapshot | null,
  metric: Metric,
): Reading<number> | undefined {
  const r = snapshot?.readings[metric];
  return r?.status === 'OK' ? r : undefined;
}

export const MAX_TREND = 12;

/**
 * Pontos do gráfico, da mais antiga para a mais nova. Verificação sem a leitura fica em branco
 * (nunca zero). Dado simulado e real não se misturam: vale a origem da última verificação.
 */
export function checksTrend(
  results: readonly DiagnosticResult[],
  metric: Metric,
): { at: number; value: number | null }[] {
  const origin = results[0]?.origin;
  return results
    .filter((r) => r.origin === origin)
    .slice(0, MAX_TREND)
    .reverse()
    .map((result, at) => {
      const r = checkReading(result, metric);
      return { at, value: r?.status === 'OK' ? r.value : null };
    });
}

export function trendStats(points: readonly { value: number | null }[]) {
  const values = points.flatMap((p) => (p.value === null ? [] : [p.value]));
  if (values.length < 2) return null;
  return {
    min: Math.min(...values),
    max: Math.max(...values),
    average: values.reduce((a, b) => a + b, 0) / values.length,
  };
}
