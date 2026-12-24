import type { IconName } from '@/design-system/tokens';
import type { ItemStatus, MaintenanceItemId } from '@/maintenance/maintenance';

export const ITEM_ICONS: Record<MaintenanceItemId, IconName> = {
  OIL: 'water-outline',
  AIR_FILTER: 'filter-outline',
  CABIN_FILTER: 'snow-outline',
  SPARK_PLUGS: 'flash-outline',
  BRAKE_FLUID: 'disc-outline',
  COOLANT: 'thermometer-outline',
  TIMING_BELT: 'sync-outline',
  TIRE_ROTATION: 'ellipse-outline',
  BATTERY: 'battery-half-outline',
};

const DAYS_PER_MONTH = 30.4;

/** Quanto do intervalo já passou (0 a 1), pelo que estiver mais perto de vencer; null sem registro. */
export function usedFraction(s: ItemStatus): number | null {
  const parts = [
    s.remainingKm !== null && s.interval.km ? 1 - s.remainingKm / s.interval.km : null,
    s.remainingDays !== null && s.interval.months
      ? 1 - s.remainingDays / (s.interval.months * DAYS_PER_MONTH)
      : null,
  ].filter((x) => x !== null);
  return parts.length ? Math.min(1, Math.max(0, ...parts)) : null;
}
