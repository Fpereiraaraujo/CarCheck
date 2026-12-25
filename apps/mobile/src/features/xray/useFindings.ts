import type { DataOrigin, DiagnosticResult } from '@carcheck/obd-core';

import { alertCarId } from '@/alerts/runtime';
import { useAlertsState } from '@/alerts/store';
import { useBatteryTests } from '@/battery/batteryTest';
import { useLights } from '@/dashboard/dashboardLights';
import { nowMs } from '@/design-system/format';
import { carStatus, useMaintenance } from '@/maintenance/maintenance';
import { useGarage } from '@/vehicle/vehicle';

import { findingsFrom, type CurrentCar, type Finding } from './findings';

/** O que o app sabe hoje do carro em uso, só com dados da mesma origem. */
export function useCurrentCar(origin: DataOrigin): CurrentCar {
  const garage = useGarage();
  const { alerts } = useAlertsState();
  const tests = useBatteryTests();
  const maintenance = useMaintenance();
  const car = garage.cars.find((c) => c.id === garage.activeId) ?? null;
  return {
    carId: car?.id ?? null,
    alertCar: alertCarId(origin, garage),
    origin,
    alerts,
    tests,
    maintenance: car ? carStatus(maintenance.cars[car.id], car.odometerKm, nowMs()) : [],
  };
}

/**
 * Achados de uma verificação. `current` liga o que se sabe do carro hoje; uma verificação antiga
 * escolhida no histórico ou de um carro em avaliação fala só dela mesma.
 */
export function useFindings(
  result: DiagnosticResult | null,
  origin: DataOrigin,
  current = true,
): Finding[] {
  const car = useCurrentCar(origin);
  const lights = useLights(result?.id ?? '');
  return findingsFrom({ result, lights, current: current ? car : null, now: nowMs() });
}
