/**
 * Mola amortecida resolvida em forma fechada (sem estado): 0 em t=0, assenta em 1.
 * `hz` = quantas oscilações por segundo; `damping` 1 = sem passar do ponto.
 */
export function spring(t: number, hz = 2.4, damping = 0.55): number {
  if (t <= 0) return 0;
  const w = hz * Math.PI * 2;
  if (damping >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
  const wd = w * Math.sqrt(1 - damping * damping);
  return 1 - Math.exp(-damping * w * t) * (Math.cos(wd * t) + ((damping * w) / wd) * Math.sin(wd * t));
}

/** Impulso que morre: tranco de encaixe, tremida de impacto. */
export const ring = (t: number, hz = 6, decay = 7) => (t <= 0 ? 0 : Math.sin(t * hz * Math.PI * 2) * Math.exp(-t * decay));

/** Esmaga e estica preservando o volume. `k` > 0 estica em y. */
export const squash = (k: number): [number, number, number] => {
  const s = 1 / Math.sqrt(1 + k);
  return [s, 1 + k, s];
};
