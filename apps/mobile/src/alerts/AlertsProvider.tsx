import { useRouter } from 'expo-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { AppState, Vibration } from 'react-native';

import { nowMs } from '@/design-system/format';
import { getMaintenance, useMaintenance } from '@/maintenance/maintenance';
import { useObd } from '@/obd/ObdProvider';
import { getGarage, useGarage, vehicleName } from '@/vehicle/vehicle';

import { enqueueBanners } from './bannerQueue';
import type { EngineResult } from './engine';
import { loadNotifications, routeFromNotification, showNativeAlert } from './nativeNotifications';
import {
  DEMO_CAR,
  onConnectionChange,
  onDiagnosticResult,
  onLiveSnapshot,
  onMaintenance,
} from './runtime';
import { getAlertSettings, useAlertSettings } from './settings';
import { commitAlertsState, flushAlerts, getAlertsState } from './store';
import type { Alert } from './types';

const MAINTENANCE_RECHECK_MS = 60 * 60_000;

/** Entrega os alertas novos: na tela se o app estiver aberto; no Android se estiver em segundo plano. */
function deliver(fresh: readonly Alert[]): void {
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
  const cars = getGarage().cars;
  for (const a of fresh) {
    const car = cars.find((c) => c.id === a.carId);
    void showNativeAlert(
      a,
      a.carId === DEMO_CAR ? '' : car ? vehicleName(car) : '',
      settings.sound,
    );
  }
}

function apply(result: EngineResult, urgent = false): void {
  commitAlertsState(result.state, urgent || result.fresh.length > 0);
  deliver(result.fresh);
}

/**
 * Liga a central às fontes do app. Não lê nada a mais do carro: usa as leituras que o Ao vivo e a
 * verificação já fazem. Nunca envia comandos (a central não apaga nem escreve na central do carro).
 */
export function AlertsProvider({ children }: { children: ReactNode }) {
  const { service } = useObd();
  const garage = useGarage();
  const maintenance = useMaintenance();
  const settings = useAlertSettings();
  const router = useRouter();

  // Leituras ao vivo, verificações e conexão.
  useEffect(() => {
    let lastSnapshotAt: number | null = null;
    let lastResultId: string | null = null;
    let prevStep = service.getState().connection.step;
    const onChange = () => {
      const st = service.getState();
      const now = nowMs();
      const step = st.connection.step;
      if (st.purchaseInspection) {
        prevStep = step;
        lastSnapshotAt = null;
        // A inspeção de terceiros não gera alertas associados ao carro da garagem.
        if (st.lastResult) lastResultId = st.lastResult.id;
        return;
      }
      if (step !== prevStep) {
        apply(
          onConnectionChange(getAlertsState(), prevStep, st, getGarage(), getAlertSettings(), now),
        );
        prevStep = step;
      }
      const live = st.live;
      if (live.status === 'RUNNING' && live.snapshot && live.snapshot.at !== lastSnapshotAt) {
        lastSnapshotAt = live.snapshot.at;
        apply(
          onLiveSnapshot(
            getAlertsState(),
            live.snapshot,
            st.origin,
            getGarage(),
            getAlertSettings(),
            now,
          ),
        );
      }
      const result = st.lastResult;
      if (result && result.id !== lastResultId) {
        lastResultId = result.id;
        apply(
          onDiagnosticResult(getAlertsState(), result, getGarage(), getAlertSettings(), now),
          true,
        );
      }
    };
    onChange();
    return service.subscribe(onChange);
  }, [service]);

  // Manutenção: ao abrir, quando a garagem ou a manutenção mudam, de hora em hora e ao voltar.
  useEffect(() => {
    apply(onMaintenance(getAlertsState(), garage, maintenance, settings, nowMs()), true);
  }, [garage, maintenance, settings]);
  useEffect(() => {
    const check = () =>
      apply(
        onMaintenance(getAlertsState(), getGarage(), getMaintenance(), getAlertSettings(), nowMs()),
      );
    const timer = setInterval(check, MAINTENANCE_RECHECK_MS);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') check();
      else flushAlerts();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
      flushAlerts();
    };
  }, []);

  // Toque numa notificação do CarCheck abre a tela dela (também com o app fechado).
  const handled = useRef<string | null>(null);
  useEffect(() => {
    const N = loadNotifications();
    if (!N) return;
    const open = (response: {
      notification: { request: { identifier: string; content: { data?: unknown } } };
    }) => {
      const id = response.notification.request.identifier;
      if (handled.current === id) return;
      handled.current = id;
      const url = routeFromNotification(response.notification.request.content.data);
      if (url) router.push(url as never);
    };
    try {
      const last = N.getLastNotificationResponse();
      if (last) open(last);
      const sub = N.addNotificationResponseReceivedListener(open);
      return () => sub.remove();
    } catch {
      return;
    }
  }, [router]);

  return children;
}
