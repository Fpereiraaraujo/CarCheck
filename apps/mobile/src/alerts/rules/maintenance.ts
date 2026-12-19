import { copy } from '@/copy/pt-BR';
import { formatDate, formatThousands } from '@/design-system/format';
import { carStatus, type MaintenanceData } from '@/maintenance/maintenance';
import type { Garage } from '@/vehicle/vehicle';

import type { AlertSettings } from '../settings';
import type { AlertsState, Observation } from '../types';

const a = copy.alerts.maintenance;
const DAY_MS = 86_400_000;
/** Quilometragem informada há mais que isso: o que falta em km pode estar desatualizado. */
export const STALE_ODOMETER_DAYS = 60;
export const MAINTENANCE_INIT = 'init:maintenance';

/**
 * Manutenção próxima (1) e atrasada (2), por item e carro, a partir do que o usuário informou.
 * Vence pelo que vier primeiro (km ou data). Sem última troca, nada é estimado (null).
 */
export function maintenanceObservations(
  garage: Garage,
  data: MaintenanceData,
  now: number,
  settings: AlertSettings,
): Observation[] {
  const out: Observation[] = [];
  if (!settings.maintenanceSoon && !settings.maintenanceOverdue) return out;
  const soon = { km: settings.maintenanceKmBefore, days: settings.maintenanceDaysBefore };
  for (const car of garage.cars) {
    const staleKm =
      car.odometerAt !== null && now - car.odometerAt > STALE_ODOMETER_DAYS * DAY_MS
        ? a.staleKm(formatDate(car.odometerAt))
        : null;
    for (const s of carStatus(data.cars[car.id], car.odometerKm, now, soon)) {
      const key = `maintenance.due:${car.id}:${s.item}`;
      const base = {
        key,
        ruleId: 'maintenance.due' as const,
        category: 'maintenance' as const,
        carId: car.id,
        origin: 'REAL' as const,
        at: now,
        close: { status: 'resolved' as const, note: a.closed },
      };
      let level: number | null =
        s.status === 'UNKNOWN' ? null : s.status === 'OK' ? 0 : s.status === 'SOON' ? 1 : 2;
      if (level === 2 && !settings.maintenanceOverdue) level = settings.maintenanceSoon ? 1 : null;
      if (level === 1 && !settings.maintenanceSoon) level = null;
      if (level === null || level === 0) {
        out.push({ ...base, level });
        continue;
      }
      const name = copy.maintenance.items[s.item].name;
      const parts: string[] = [];
      if (s.dueKm !== null && s.remainingKm !== null)
        parts.push(
          s.remainingKm > 0
            ? a.remainingKm(
                `${formatThousands(s.dueKm)} km`,
                `${formatThousands(s.remainingKm)} km`,
              )
            : a.passedKm(`${formatThousands(s.dueKm)} km`, `${formatThousands(-s.remainingKm)} km`),
        );
      if (s.dueAt !== null && s.remainingDays !== null)
        parts.push(
          s.dueAt > now
            ? a.remainingDays(formatDate(s.dueAt), Math.max(0, s.remainingDays))
            : a.passedDate(formatDate(s.dueAt)),
        );
      const notes = [s.remainingKm !== null ? staleKm : null, s.custom ? null : a.generic].filter(
        Boolean,
      );
      out.push({
        ...base,
        level,
        present: {
          title: level === 2 ? a.overdue(name) : a.soon(name),
          body: parts.join(' '),
          severity: 'warning',
          source: s.remainingKm !== null ? 'manual' : 'scheduled',
          ...(s.remainingKm !== null ? { value: s.remainingKm, unit: 'km' as const } : {}),
          ...(notes.length ? { note: notes.join(' ') } : {}),
          route: `/manutencao/${s.item}`,
        },
      });
    }
  }
  return out;
}

/** Serviços registrados depois que a central começou: alerta de sucesso, uma vez cada. */
export function serviceObservations(
  state: AlertsState,
  data: MaintenanceData,
  carNames: Record<string, string>,
): { observations: Observation[]; processed: string[] } {
  if (!state.processed.includes(MAINTENANCE_INIT))
    return {
      observations: [],
      processed: [MAINTENANCE_INIT, ...data.logs.map((l) => `log:${l.id}`)],
    };
  const observations: Observation[] = [];
  const processed: string[] = [];
  for (const log of data.logs) {
    const id = `log:${log.id}`;
    if (state.processed.includes(id)) continue;
    processed.push(id);
    const items = log.items.map((i) => copy.maintenance.items[i].name).join(', ');
    observations.push({
      key: `maintenance.done:${log.carId}:${log.id}`,
      ruleId: 'maintenance.done',
      category: 'maintenance',
      carId: log.carId,
      origin: 'REAL',
      at: log.at,
      level: 1,
      event: true,
      notify: false,
      present: {
        title: copy.alerts.maintenance.done.title,
        body: copy.alerts.maintenance.done.body(
          carNames[log.carId] ? `${items} · ${carNames[log.carId]}` : items,
        ),
        severity: 'success',
        source: 'manual',
        route: '/manutencao',
      },
    });
  }
  return { observations, processed };
}
