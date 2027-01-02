import type { CarHistoryInput, FuelPrice, TripProfile } from '@carcheck/car-history';

import type { BatteryRecord } from '@/battery/batteryTest';
import { FUEL_KINDS, type Expense } from '@/expenses/expenses';
import { fuelIntervals, fuelUps } from '@/fuelups/fuelups';
import type { ServiceLog } from '@/maintenance/maintenance';
import type { Repair } from '@/repair/repairs';

export interface HistorySources {
  carId: string;
  now: number;
  trips: readonly TripProfile[];
  expenses: readonly Expense[];
  battery: readonly BatteryRecord[];
  logs: readonly ServiceLog[];
  repairs: readonly Repair[];
}

/** Junta o que o app já guarda do carro no formato que o cálculo espera (ADR 0034). */
export function buildHistoryInput(s: HistorySources): CarHistoryInput {
  const fills = fuelUps(s.expenses, s.carId);
  const prices = FUEL_KINDS.flatMap((fuel): FuelPrice[] => {
    const last = fills.find((f) => f.fuelType === fuel && (f.liters ?? 0) > 0 && f.amountCents > 0);
    return last ? [{ fuel, centsPerLiter: last.amountCents / last.liters!, at: last.at }] : [];
  });
  return {
    now: s.now,
    carId: s.carId,
    trips: s.trips.filter((t) => t.carId === s.carId).sort((a, b) => a.startedAt - b.startedAt),
    tanks: fuelIntervals(fills).map(({ endAt, km, liters, kmPerL, fuel }) => ({
      endAt,
      km,
      liters,
      kmPerL,
      fuel,
    })),
    prices,
    battery: s.battery
      .filter((b) => b.carId === s.carId && b.origin === 'REAL')
      .map((b) => ({
        at: b.at,
        // Com o motor ligado, a tensão é a do alternador, não a de repouso.
        restingV: b.resting.verdict === 'RESTING_ENGINE_ON' ? null : b.resting.volts,
        crankV: b.crank.volts,
        chargingV: b.charging.volts,
      }))
      .sort((a, b) => a.at - b.at),
    services: [
      ...s.logs.filter((l) => l.carId === s.carId).map((l) => ({ at: l.at, items: [...l.items] })),
      ...s.repairs.flatMap((r) =>
        r.carId === s.carId && r.origin === 'REAL' && r.doneAt !== null
          ? [{ at: r.doneAt, items: ['REPAIR'] }]
          : [],
      ),
    ].sort((a, b) => a.at - b.at),
  };
}
