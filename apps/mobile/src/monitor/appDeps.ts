import type { DataOrigin } from '@carcheck/obd-core';

import { applyAlerts, ingestWatch } from '@/alerts/delivery';
import { applyObservations } from '@/alerts/engine';
import { alertCarId } from '@/alerts/runtime';
import { getAlertsState } from '@/alerts/store';
import { copy } from '@/copy/pt-BR';
import { nowMs } from '@/design-system/format';
import { getGarage, vehicleName } from '@/vehicle/vehicle';

import type { MonitorDeps, MonitorEnd } from './monitor';
import { monitorNative } from './nativeMonitor';
import { scheduleTimer } from './timers';

const pad = (n: number) => String(n).padStart(2, '0');

/** O monitoramento parou sozinho: fica na central e, com o app fora da tela, vai para a barra. */
function notifyEnded(end: MonitorEnd, origin: DataOrigin): void {
  const now = nowMs();
  const garage = getGarage();
  const carId = alertCarId(origin, garage);
  applyAlerts(
    applyObservations(
      getAlertsState(),
      [
        {
          key: `monitor.stopped:${carId}:${now.toString(36)}`,
          ruleId: 'monitor.stopped',
          category: 'connection',
          carId,
          origin,
          at: now,
          level: 1,
          event: true,
          notify: true,
          present: {
            title: copy.alerts.monitorStopped.title,
            body: copy.monitor.ended[end],
            severity: 'info',
            source: 'scanner',
            route: '/monitoramento',
          },
        },
      ],
      now,
    ),
    true,
  );
}

export const appMonitorDeps: MonitorDeps = {
  now: nowMs,
  wait: (ms) => new Promise((r) => void scheduleTimer(ms, r)),
  native: monitorNative,
  ingest: ingestWatch,
  notifyEnded,
  carName: () => {
    const g = getGarage();
    const car = g.cars.find((c) => c.id === g.activeId);
    return car ? vehicleName(car) : '';
  },
  clockText: (at) => {
    const d = new Date(at);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  },
  texts: {
    title: copy.monitor.notification.title,
    titleDemo: copy.monitor.notification.titleDemo,
    text: copy.monitor.notification.text,
    textAt: copy.monitor.notification.textAt,
    stop: copy.monitor.notification.stop,
    channel: copy.notifications.channels.monitoramento,
  },
};
