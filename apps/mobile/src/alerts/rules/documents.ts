import { copy } from '@/copy/pt-BR';
import { formatDate } from '@/design-system/format';
import { documentStatus, type DocumentsData } from '@/documents/documents';
import type { Garage } from '@/vehicle/vehicle';

import type { AlertSettings } from '../settings';
import type { Observation } from '../types';

const a = copy.alerts.documents;

/** IPVA, licenciamento e seguro perto de vencer (1) e vencidos (2), pela data informada. */
export function documentObservations(
  garage: Garage,
  data: DocumentsData,
  now: number,
  settings: AlertSettings,
): Observation[] {
  if (!settings.maintenanceSoon && !settings.maintenanceOverdue) return [];
  const out: Observation[] = [];
  for (const car of garage.cars)
    for (const s of documentStatus(data[car.id], now, settings.maintenanceDaysBefore)) {
      let level = s.status === 'OVERDUE' ? 2 : s.status === 'SOON' ? 1 : 0;
      if (level === 2 && !settings.maintenanceOverdue) level = 1;
      const base = {
        key: `document.due:${car.id}:${s.document}`,
        ruleId: 'document.due' as const,
        category: 'maintenance' as const,
        carId: car.id,
        origin: 'REAL' as const,
        at: now,
        close: { status: 'resolved' as const, note: a.closed },
      };
      if (level === 1 && !settings.maintenanceSoon) {
        out.push({ ...base, level: null });
        continue;
      }
      if (level === 0 || s.dueAt === null || s.remainingDays === null) {
        // Data apagada ou renovada: o aviso antigo fecha.
        out.push({ ...base, level: 0 });
        continue;
      }
      const name = copy.documents.items[s.document];
      out.push({
        ...base,
        level,
        present: {
          title: s.status === 'OVERDUE' ? a.overdue(name) : a.soon(name),
          body:
            s.remainingDays < 0
              ? a.passed(formatDate(s.dueAt))
              : copy.alerts.maintenance.remainingDays(formatDate(s.dueAt), s.remainingDays),
          severity: 'warning',
          source: 'scheduled',
          note: a.note,
          route: '/documentos',
        },
      });
    }
  return out;
}
