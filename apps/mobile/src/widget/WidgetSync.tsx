import { useEffect } from 'react';
import { NativeModules, TurboModuleRegistry } from 'react-native';

import { activeAlerts, useAlertsState } from '@/alerts/store';
import { copy } from '@/copy/pt-BR';
import { isCleanCheck } from '@/obd/cleanCheck';
import { nowMs } from '@/design-system/format';
import { entriesForCar, useCheckCars } from '@/history/checkCars';
import { useHistory } from '@/history/HistoryProvider';
import { carStatus, useMaintenance } from '@/maintenance/maintenance';
import { useVehicle, vehicleName } from '@/vehicle/vehicle';

import { pickService, writeSnapshot, type WidgetSnapshot } from './snapshot';

/** O módulo nativo do widget existe neste build? (build antigo segue sem widget). */
export function hasWidgetModule(): boolean {
  try {
    return Boolean(TurboModuleRegistry.get('AndroidWidget') ?? NativeModules.AndroidWidget);
  } catch {
    return false;
  }
}

function refreshWidget(): void {
  if (!hasWidgetModule()) return;
  try {
    /* eslint-disable @typescript-eslint/no-require-imports -- módulo nativo opcional */
    const lib =
      require('react-native-android-widget') as typeof import('react-native-android-widget');
    const handler = require('./taskHandler') as typeof import('./taskHandler');
    /* eslint-enable @typescript-eslint/no-require-imports */
    void lib
      .requestWidgetUpdate({
        widgetName: handler.WIDGET_NAME,
        renderWidget: () => handler.renderCarCheckWidget(),
      })
      .catch(() => undefined);
  } catch {
    // sem widget na tela: nada a fazer
  }
}

/** Mantém o resumo do widget em dia com o carro em uso, a verificação, a manutenção e os alertas. */
export function WidgetSync() {
  const car = useVehicle();
  const { entries } = useHistory();
  const checkCars = useCheckCars();
  const maintenance = useMaintenance();
  const alerts = useAlertsState();
  useEffect(() => {
    const last = entriesForCar(entries, car?.id ?? null, checkCars)[0]?.result ?? null;
    const item = car
      ? pickService(carStatus(maintenance.cars[car.id], car.odometerKm, nowMs()))
      : null;
    const snapshot: WidgetSnapshot = {
      carName: car ? vehicleName(car) : null,
      lastCheck: last
        ? {
            at: last.finishedAt,
            faults: new Set(last.dtcs.map((d) => d.code)).size,
            clean: isCleanCheck(last),
            simulated: last.origin === 'SIMULATED',
          }
        : null,
      service: item
        ? {
            item: copy.maintenance.items[item.item].name,
            status: item.status,
            remainingKm: item.remainingKm,
            remainingDays: item.remainingDays,
          }
        : null,
      alerts: activeAlerts(alerts).filter((a) => !car || a.carId === car.id).length,
    };
    if (writeSnapshot(snapshot)) refreshWidget();
  }, [car, entries, checkCars, maintenance, alerts]);
  return null;
}
