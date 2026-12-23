import type { BatteryRecord } from './batteryTest';

/** Observações históricas, não previsão de vida útil. Apenas repouso real do mesmo carro. */
export function restingTrend(records: readonly BatteryRecord[], carId: string | null) {
  if (!carId) return [];
  const seen = new Set<number>();
  return records
    .filter((record) => {
      const { resting, at } = record;
      if (
        record.carId !== carId ||
        record.origin !== 'REAL' ||
        !Number.isFinite(at) ||
        resting.verdict === 'RESTING_ENGINE_ON' ||
        typeof resting.volts !== 'number' ||
        !Number.isFinite(resting.volts) ||
        resting.volts <= 0 ||
        resting.volts > 13 ||
        seen.has(at)
      )
        return false;
      seen.add(at);
      return true;
    })
    .map((record) => ({ at: record.at, value: record.resting.volts! }))
    .sort((a, b) => a.at - b.at);
}
