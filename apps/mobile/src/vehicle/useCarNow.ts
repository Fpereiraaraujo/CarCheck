import { useBatteryTests, type BatteryRecord } from '@/battery/batteryTest';
import { nowMs } from '@/design-system/format';
import { documentStatus, useDocuments, type DocumentStatus } from '@/documents/documents';
import { useDrives, type DriveRecord } from '@/drives/driveStore';
import { inPeriod, monthRange, summarize, useExpenses } from '@/expenses/expenses';
import { fuelUps, summarizeFuel, type FuelSummary } from '@/fuelups/fuelups';
import { carStatus, SOON_DAYS, useMaintenance } from '@/maintenance/maintenance';

import type { Car } from './vehicle';

export interface CarNow {
  maintenance: { overdue: number; soon: number; tracked: number };
  /** O documento que vence primeiro, entre os que têm data. */
  document: DocumentStatus | null;
  /** Gasto do mês em centavos; null = nada registrado no mês. */
  monthCents: number | null;
  fuel: FuelSummary;
  lastDrive: DriveRecord | null;
  lastBattery: BatteryRecord | null;
}

/** O que já se sabe do carro em uso, juntando o que cada tela guarda. Só dado registrado. */
export function useCarNow(car: Car | null): CarNow {
  const id = car?.id ?? '';
  const now = nowMs();
  const maintenance = useMaintenance();
  const documents = useDocuments();
  const expenses = useExpenses();
  const drives = useDrives(car?.id ?? null);
  const tests = useBatteryTests();
  const items = car ? carStatus(maintenance.cars[id], car.odometerKm, now) : [];
  const count = (s: string) => items.filter((i) => i.status === s).length;
  const month = monthRange(now);
  const spent = inPeriod(expenses, id, month.from, month.to);
  return {
    maintenance: {
      overdue: count('OVERDUE'),
      soon: count('SOON'),
      tracked: items.length - count('UNKNOWN'),
    },
    document:
      documentStatus(documents[id], now, SOON_DAYS)
        .filter((d) => d.dueAt !== null)
        .sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0))[0] ?? null,
    monthCents: spent.length ? summarize(spent).totalCents : null,
    fuel: summarizeFuel(fuelUps(expenses, id)),
    lastDrive: drives[0] ?? null,
    lastBattery: car ? (tests.find((t) => t.carId === car.id) ?? null) : null,
  };
}
