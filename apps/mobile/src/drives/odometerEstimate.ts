import type { Car } from '@/vehicle/vehicle';

import type { DriveRecord } from './driveStore';

/** Abaixo disto a diferença não muda nenhuma manutenção: não vale incomodar. */
export const MIN_ESTIMATE_KM = 100;

/**
 * Quanto o painel deve ter andado desde a última quilometragem informada, pelas viagens reais do
 * diário. É só um piso (viagem sem o scanner fica de fora) e nunca vira a quilometragem sozinho:
 * a pessoa confere no painel e salva.
 */
export function estimateOdometer(
  car: Pick<Car, 'id' | 'odometerKm' | 'odometerAt'>,
  drives: readonly DriveRecord[],
): { drivenKm: number; km: number } | null {
  const { odometerKm, odometerAt } = car;
  if (odometerKm === null || odometerAt === null) return null;
  const driven = drives
    .filter((d) => d.carId === car.id && d.origin === 'REAL' && d.startedAt >= odometerAt)
    .reduce((sum, d) => sum + d.km, 0);
  const drivenKm = Math.floor(driven);
  return drivenKm >= MIN_ESTIMATE_KM ? { drivenKm, km: odometerKm + drivenKm } : null;
}
