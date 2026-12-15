import type { DiagnosticResult, ReadinessMonitor } from '@carcheck/obd-core';

/**
 * A partir de quantos autotestes não contínuos incompletos o app sugere que os códigos podem
 * ter sido apagados há pouco. Heurística informativa: não muda a gravidade da verificação.
 * Dois porque um único incompleto (o EVAP, por exemplo) é comum no uso normal.
 */
export const RECENTLY_CLEARED_MIN_INCOMPLETE = 2;

export interface ReadinessView {
  monitors: ReadinessMonitor[];
  done: number;
  total: number;
  incomplete: number;
  recentlyClearedHint: boolean;
}

/** `null` quando a leitura não trouxe os autotestes (inclusive verificações antigas do histórico). */
export function readinessView(
  readiness: DiagnosticResult['readiness'] | undefined,
): ReadinessView | null {
  if (!readiness || readiness.status !== 'OK') return null;
  const monitors = readiness.value.monitors;
  const done = monitors.filter((m) => m.complete).length;
  const nonContinuousIncomplete = monitors.filter((m) => !m.continuous && !m.complete).length;
  return {
    monitors,
    done,
    total: monitors.length,
    incomplete: monitors.length - done,
    recentlyClearedHint: nonContinuousIncomplete >= RECENTLY_CLEARED_MIN_INCOMPLETE,
  };
}
