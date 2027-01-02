import type { LiveSnapshot } from '@carcheck/obd-core';

/** Um ponto a cada meio segundo: 120 pontos cobrem o último minuto sem pesar no desenho. */
export const LIVE_HISTORY_STEP_MS = 500;
export const LIVE_HISTORY_SIZE = 60_000 / LIVE_HISTORY_STEP_MS;

export interface LiveHistory {
  /** Horário da última leitura incluída; evita somar a mesma leitura duas vezes. */
  at: number | null;
  /** Horário em que começou o ponto mais novo; leituras seguintes do mesmo passo o atualizam. */
  slotAt: number | null;
  /** Por consulta, os valores em ordem. `null` = sem valor naquele ciclo (nunca vira zero). */
  series: Partial<Record<string, (number | null)[]>>;
}

export const EMPTY_LIVE_HISTORY: LiveHistory = { at: null, slotAt: null, series: {} };

export function appendLiveSample(
  history: LiveHistory,
  snapshot: LiveSnapshot,
  requests: readonly string[],
  size = LIVE_HISTORY_SIZE,
): LiveHistory {
  if (history.at === snapshot.at) return history;
  const sameSlot =
    history.slotAt !== null &&
    snapshot.at >= history.slotAt &&
    snapshot.at - history.slotAt < LIVE_HISTORY_STEP_MS;
  const series: LiveHistory['series'] = {};
  for (const request of requests) {
    const reading = snapshot.readings[request as keyof LiveSnapshot['readings']];
    const value = reading?.status === 'OK' ? reading.value : null;
    const before = history.series[request] ?? [];
    series[request] = [...(sameSlot ? before.slice(0, -1) : before), value].slice(-size);
  }
  return { at: snapshot.at, slotAt: sameSlot ? history.slotAt : snapshot.at, series };
}
