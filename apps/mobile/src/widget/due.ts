import { getAlertSettings } from '@/alerts/settings';
import { copy } from '@/copy/pt-BR';
import { documentStatus, getDocuments } from '@/documents/documents';
import { carStatus, getMaintenance } from '@/maintenance/maintenance';
import { getGarage } from '@/vehicle/vehicle';

import { pickService, type WidgetSnapshot } from './snapshot';

/**
 * A linha de vencimento do widget, sempre com a data de hoje: o Android redesenha o widget sem
 * abrir o app, e "em 5 dias" não pode ficar parado. Uma linha só: manutenção vencida, depois
 * IPVA, licenciamento ou seguro passado ou perto, depois a próxima manutenção.
 */
export function currentDue(now: number): WidgetSnapshot['service'] {
  const garage = getGarage();
  const car = garage.cars.find((c) => c.id === garage.activeId);
  if (!car) return null;
  const item = pickService(carStatus(getMaintenance().cars[car.id], car.odometerKm, now));
  const due = documentStatus(getDocuments()[car.id], now, getAlertSettings().maintenanceDaysBefore)
    .filter((d) => d.status === 'OVERDUE' || d.status === 'SOON')
    .sort((a, b) => (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity))[0];
  if (due && item?.status !== 'OVERDUE')
    return {
      kind: 'DOCUMENT',
      item: copy.documents.items[due.document],
      status: due.status,
      remainingKm: null,
      remainingDays: due.remainingDays,
    };
  if (!item) return null;
  return {
    item: copy.maintenance.items[item.item].name,
    status: item.status,
    remainingKm: item.remainingKm,
    remainingDays: item.remainingDays,
  };
}
