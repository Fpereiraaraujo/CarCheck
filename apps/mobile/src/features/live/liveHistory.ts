import type { LiveSnapshot } from '@carcheck/obd-core';

/** Quantas leituras cada mini-gráfico guarda (≈ 12 s a 300 ms por ciclo). */
export const LIVE_HISTORY_SIZE = 40;

export interface LiveHistory {
  /** Horário da última leitura incluída; evita somar a mesma leitura duas vezes. */
  at: number | null;
  /** Por consulta, os valores em ordem. `null` = sem valor naquele ciclo (nunca vira zero). */
  series: Partial<Record<string, (number | null)[]>>;
}

export const EMPTY_LIVE_HISTORY: LiveHistory = { at: null, series: {} };

export function appendLiveSample(
  history: LiveHistory,
  snapshot: LiveSnapshot,
  requests: readonly string[],
  size = LIVE_HISTORY_SIZE,
): LiveHistory {
  if (history.at === snapshot.at) return history;
  const series: LiveHistory['series'] = {};
  for (const request of requests) {
    const reading = snapshot.readings[request as keyof LiveSnapshot['readings']];
    const value = reading?.status === 'OK' ? reading.value : null;
    series[request] = [...(history.series[request] ?? []), value].slice(-size);
  }
  return { at: snapshot.at, series };
}
