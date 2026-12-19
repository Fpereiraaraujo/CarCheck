/**
 * Medidor de desempenho (ADR 0017): acha o 0 a 100 km/h e a retomada de 60 a 100 numa
 * sequência de leituras de velocidade. Os tempos de passagem são interpolados entre leituras.
 * Puro, sem React. O resultado só aparece com o carro parado.
 */
export type RunKind = 'ZERO_100' | 'SIXTY_100';

export interface SpeedPoint {
  at: number;
  kmh: number;
}

export interface Run {
  kind: RunKind;
  seconds: number;
  /** Leituras por segundo durante a medição (precisão depende disso). */
  hz: number;
  /** Fim da medição (passou de 100). */
  at: number;
}

/** Intervalo máximo entre leituras para a medição valer. */
export const MAX_SAMPLE_GAP_MS = 1_500;
/** Queda de velocidade tolerada no meio de uma medição (ruído/troca de marcha). */
export const MAX_DIP_KMH = 3;
export const MAX_ZERO_100_S = 40;
export const MAX_SIXTY_100_S = 30;
/** "Parado" para o 0 a 100. */
export const STANDSTILL_KMH = 1;

/** Momento em que a velocidade cruzou `target` entre a e b (interpolação linear). */
function crossing(a: SpeedPoint, b: SpeedPoint, target: number): number {
  if (b.kmh === a.kmh) return b.at;
  return a.at + ((target - a.kmh) / (b.kmh - a.kmh)) * (b.at - a.at);
}

export function findRuns(points: readonly SpeedPoint[]): Run[] {
  const runs: Run[] = [];
  // Começo candidato: última leitura parada (0-100) ou cruzamento de 60 vindo de cruzeiro.
  let zeroStart: { at: number; index: number } | null = null;
  let sixtyStart: { at: number; index: number } | null = null;
  let peak = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    const prev = i > 0 ? points[i - 1]! : null;
    const gapOk = !prev || p.at - prev.at <= MAX_SAMPLE_GAP_MS;
    if (!gapOk) {
      zeroStart = null;
      sixtyStart = null;
    }
    if (p.kmh <= STANDSTILL_KMH) {
      zeroStart = { at: p.at, index: i };
      sixtyStart = null;
      peak = p.kmh;
      continue;
    }
    if (prev && p.kmh < peak - MAX_DIP_KMH) {
      // Tirou o pé: a medição em curso não vale.
      zeroStart = null;
      sixtyStart = null;
      peak = p.kmh;
    }
    peak = Math.max(peak, p.kmh);
    if (prev && gapOk) {
      // Retomada: só vindo de 50+ (não de uma arrancada do zero) e cruzando 60 subindo.
      if (!zeroStart && !sixtyStart && prev.kmh < 60 && p.kmh >= 60 && prev.kmh >= 50)
        sixtyStart = { at: crossing(prev, p, 60), index: i - 1 };
      if (prev.kmh < 100 && p.kmh >= 100) {
        const end = crossing(prev, p, 100);
        if (zeroStart) {
          const s = (end - zeroStart.at) / 1000;
          if (s > 0 && s <= MAX_ZERO_100_S)
            runs.push({
              kind: 'ZERO_100',
              seconds: s,
              hz: rate(points, zeroStart.index, i),
              at: end,
            });
        }
        if (sixtyStart) {
          const s = (end - sixtyStart.at) / 1000;
          if (s > 0 && s <= MAX_SIXTY_100_S)
            runs.push({
              kind: 'SIXTY_100',
              seconds: s,
              hz: rate(points, sixtyStart.index, i),
              at: end,
            });
        }
        zeroStart = null;
        sixtyStart = null;
      }
    }
  }
  return runs;
}

function rate(points: readonly SpeedPoint[], from: number, to: number): number {
  const a = points[from];
  const b = points[to];
  if (!a || !b || b.at <= a.at) return 0;
  return ((to - from) * 1000) / (b.at - a.at);
}
