import type { DataOrigin, WatchOutcome } from '@carcheck/obd-core';
import { AppState, Vibration } from 'react-native';

import { nowMs } from '@/design-system/format';
import { partsForAlert } from '@/features/xray/model';
import { getGarage, vehicleName } from '@/vehicle/vehicle';

import { applyObservations, type EngineResult } from './engine';
import { showNativeAlert } from './nativeNotifications';
import { DEMO_CAR, NO_CAR, onLiveSnapshot, onMilStatus } from './runtime';
import { getAlertSettings } from './settings';
import { commitAlertsState, getAlertsState } from './store';
import { enqueueBanners } from './bannerQueue';
import type { Alert, AlertSeverity } from './types';

/**
 * Entrega dos alertas novos: aviso dentro do app quando ele está na tela; notificação do Android
 * quando está minimizado ou com a tela bloqueada (monitoramento em segundo plano, ADR 0019).
 * Fora do React, para o laço do monitoramento usar sem tela montada.
 */
export function deliver(fresh: readonly Alert[]): void {
  if (!fresh.length) return;
  const settings = getAlertSettings();
  if (AppState.currentState === 'active') {
    enqueueBanners(fresh);
    if (
      settings.vibration &&
      fresh.some((a) => a.severity === 'warning' || a.severity === 'critical')
    )
      Vibration.vibrate(400);
    return;
  }
  if (!settings.native) return;
  const { cars, activeId } = getGarage();
  // Mais sérios primeiro: se o limite geral cortar algum, corta os menos sérios.
  const rank: Record<AlertSeverity, number> = { critical: 3, warning: 2, info: 1, success: 0 };
  for (const a of [...fresh].sort((x, y) => rank[y.severity] - rank[x.severity])) {
    const car = cars.find((c) => c.id === a.carId);
    void showNativeAlert(
      a,
      a.carId === DEMO_CAR ? '' : car ? vehicleName(car) : '',
      settings.sound,
      // O Raio-X mostra o carro em uso: alerta de outro carro não oferece o botão.
      a.carId === activeId ? (partsForAlert(a)[0] ?? null) : null,
    );
  }
}

export function applyAlerts(result: EngineResult, urgent = false): void {
  commitAlertsState(result.state, urgent || result.fresh.length > 0);
  deliver(result.fresh);
}

/** Uma rodada do monitoramento em segundo plano entra na central como as do Ao vivo. */
export function ingestWatch(outcome: WatchOutcome, origin: DataOrigin): void {
  const now = nowMs();
  applyAlerts(
    onLiveSnapshot(
      getAlertsState(),
      outcome.snapshot,
      origin,
      getGarage(),
      getAlertSettings(),
      now,
    ),
  );
  if (outcome.mil)
    applyAlerts(onMilStatus(getAlertsState(), outcome.mil, getGarage(), getAlertSettings(), now));
}

export interface RemoteMessage {
  id: string;
  title: string;
  body: string;
  url: string | null;
  severity: AlertSeverity;
}

/** Lê o `data` de um push do CarCheck sem confiar nele. Null se não for nosso. */
export function parseRemoteMessage(
  title: string | null | undefined,
  body: string | null | undefined,
  data: unknown,
  route: (data: unknown) => string | null,
): RemoteMessage | null {
  if (typeof data !== 'object' || data === null) return null;
  const d = data as Record<string, unknown>;
  if (d.source !== 'carcheck-remote' || typeof d.messageId !== 'string') return null;
  const id = d.messageId.slice(0, 64);
  if (!/^[\w-]+$/.test(id)) return null;
  const severity: AlertSeverity =
    d.severity === 'warning' || d.severity === 'critical' || d.severity === 'success'
      ? d.severity
      : 'info';
  const t = (title ?? '').trim().slice(0, 120);
  const b = (body ?? '').trim().slice(0, 400);
  if (!t) return null;
  return { id, title: t, body: b, url: route(data), severity };
}

/**
 * Guarda um aviso remoto na central (histórico único). Já foi mostrado pelo Android ou pelo
 * aviso na tela, então não notifica de novo; o mesmo `messageId` nunca entra duas vezes.
 */
export function ingestRemote(message: RemoteMessage, now: number = nowMs()): void {
  if (!getAlertSettings().remote) return;
  const result = applyObservations(
    getAlertsState(),
    [
      {
        key: `remote.message:${NO_CAR}:${message.id}`,
        ruleId: 'remote.message',
        category: 'service',
        carId: NO_CAR,
        origin: 'REAL',
        at: now,
        level: 1,
        event: true,
        notify: false,
        present: {
          title: message.title,
          body: message.body,
          severity: message.severity,
          source: 'remote',
          ...(message.url ? { route: message.url } : {}),
        },
      },
    ],
    now,
  );
  commitAlertsState(result.state, true);
}
