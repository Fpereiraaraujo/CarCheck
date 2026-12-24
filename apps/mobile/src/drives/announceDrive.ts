import { applyAlerts } from '@/alerts/delivery';
import { applyObservations } from '@/alerts/engine';
import { DEMO_CAR } from '@/alerts/runtime';
import { getAlertSettings } from '@/alerts/settings';
import { getAlertsState } from '@/alerts/store';
import { copy } from '@/copy/pt-BR';
import { nowMs } from '@/design-system/format';

import type { DriveRecord } from './driveStore';

const t = copy.alerts.drive;
const decimal = (v: number) => v.toFixed(1).replace('.', ',');

export function driveSummary(d: DriveRecord): string {
  const minutes = Math.max(1, Math.round((d.endedAt - d.startedAt) / 60_000));
  return t.body(
    `${decimal(d.km)} km`,
    t.minutes(Math.floor(minutes / 60), minutes % 60),
    d.kmPerL === null ? null : `${decimal(d.kmPerL)} km/l`,
  );
}

/** A viagem terminou e foi guardada: resumo na central e, fora do app, na barra (ADR 0028). */
export function announceDrive(d: DriveRecord): void {
  if (!getAlertSettings().tripSummary) return;
  const now = nowMs();
  const carId = d.origin === 'REAL' ? d.carId : DEMO_CAR;
  applyAlerts(
    applyObservations(
      getAlertsState(),
      [
        {
          key: `drive.done:${carId}:${d.id}`,
          ruleId: 'drive.done',
          category: 'trip',
          carId,
          origin: d.origin,
          at: d.endedAt,
          level: 1,
          event: true,
          notify: true,
          present: {
            title: t.title,
            body: driveSummary(d),
            severity: 'info',
            source: 'calculated',
            route: `/viagens/${d.id}`,
          },
        },
      ],
      now,
    ),
    true,
  );
}
