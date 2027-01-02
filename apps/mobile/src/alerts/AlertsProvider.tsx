import { useRouter } from 'expo-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { nowMs } from '@/design-system/format';
import { getDocuments, useDocuments } from '@/documents/documents';
import { getMaintenance, useMaintenance } from '@/maintenance/maintenance';
import { useObd } from '@/obd/ObdProvider';
import { appPushDeps, syncPush } from '@/notifications/push';
import { getGarage, useGarage } from '@/vehicle/vehicle';

import { applyAlerts as apply, ingestRemote, parseRemoteMessage } from './delivery';
import {
  dismissSettledAlerts,
  ensureChannels,
  loadNotifications,
  routeFromNotification,
  routeFromResponse,
  SEE_IN_CAR_ACTION,
} from './nativeNotifications';
import { onConnectionChange, onDiagnosticResult, onLiveSnapshot, onMaintenance } from './runtime';
import { getAlertSettings, useAlertSettings } from './settings';
import { flushAlerts, getAlertsState, markAlertsRead, useAlertsState } from './store';

const MAINTENANCE_RECHECK_MS = 60 * 60_000;
const DISMISS_DELAY_MS = 1_500;

type PushLike = {
  date?: number;
  request: {
    identifier: string;
    content: { title?: string | null; body?: string | null; data?: unknown };
  };
};

/** Push do CarCheck recebido (aberto, tocado ou ainda na barra) entra no histórico da central. */
function importRemote(n: PushLike): void {
  const msg = parseRemoteMessage(
    n.request.content.title,
    n.request.content.body,
    n.request.content.data,
    routeFromNotification,
  );
  if (msg) ingestRemote(msg);
}

/**
 * Liga a central às fontes do app. Não lê nada a mais do carro: usa as leituras que o Ao vivo e a
 * verificação já fazem. Nunca envia comandos (a central não apaga nem escreve na central do carro).
 */
export function AlertsProvider({ children }: { children: ReactNode }) {
  const { service } = useObd();
  const garage = useGarage();
  const maintenance = useMaintenance();
  const documents = useDocuments();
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
    apply(onMaintenance(getAlertsState(), garage, maintenance, settings, nowMs(), documents), true);
  }, [garage, maintenance, settings, documents]);
  useEffect(() => {
    const check = () =>
      apply(
        onMaintenance(
          getAlertsState(),
          getGarage(),
          getMaintenance(),
          getAlertSettings(),
          nowMs(),
          getDocuments(),
        ),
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

  // Notificações: canais, exibição com o app aberto, toque abre a tela, pushes vão ao histórico.
  const handled = useRef<string | null>(null);
  useEffect(() => {
    const N = loadNotifications();
    if (!N) return;
    const open = (response: { actionIdentifier?: string; notification: PushLike }) => {
      const { request, date } = response.notification;
      // O mesmo toque chega duas vezes na abertura. A data entra na chave porque o identificador
      // se repete quando o mesmo problema volta, e esse outro toque precisa abrir.
      const id = `${request.identifier}:${date ?? ''}:${response.actionIdentifier ?? ''}`;
      if (handled.current === id) return;
      handled.current = id;
      importRemote(response.notification);
      const data = request.content.data;
      if (response.actionIdentifier === SEE_IN_CAR_ACTION) {
        // O botão não passa pelo detalhe, que é quem marca como lida e tira da barra.
        const alertId = (data as { alertId?: unknown } | null | undefined)?.alertId;
        if (typeof alertId === 'string') markAlertsRead([alertId], nowMs());
      }
      const url = routeFromResponse(response.actionIdentifier, data);
      if (url) router.push(url as never);
    };
    const importShown = () => {
      void Promise.resolve(N.getPresentedNotificationsAsync())
        .then((list) => (Array.isArray(list) ? list.forEach(importRemote) : undefined))
        .catch(() => undefined);
    };
    try {
      void Promise.resolve(N.getPermissionsAsync())
        .then((p) => (p?.granted ? ensureChannels(getAlertSettings().sound) : false))
        .catch(() => undefined);
      // Com o app na tela, o Android só mostra se o app pedir. Alertas locais com o app aberto
      // viram aviso dentro do app (não chegam aqui); lembretes e pushes aparecem na barra.
      N.setNotificationHandler({
        handleNotification: () =>
          Promise.resolve({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: getAlertSettings().sound,
            shouldSetBadge: false,
          }),
      });
      importShown();
      const last = N.getLastNotificationResponse();
      if (last) open(last);
      const subs = [
        N.addNotificationResponseReceivedListener(open),
        N.addNotificationReceivedListener((n) => importRemote(n)),
      ];
      const app = AppState.addEventListener('change', (s) => {
        if (s === 'active') importShown();
      });
      return () => {
        subs.forEach((x) => {
          if (typeof x?.remove === 'function') x.remove();
        });
        app.remove();
      };
    } catch {
      return;
    }
  }, [router]);

  // Push (FCM): registra, renova e apaga o token no servidor conforme a preferência.
  const remote = settings.remote;
  useEffect(() => {
    const N = loadNotifications();
    const sync = (token?: string) =>
      void syncPush(remote, appPushDeps, token).catch(() => undefined);
    sync();
    const app = AppState.addEventListener('change', (st) => {
      if (st === 'active') sync();
    });
    let tokenSub: { remove(): void } | null = null;
    try {
      tokenSub =
        N?.addPushTokenListener((t) => {
          if (typeof t.data === 'string') sync(t.data);
        }) ?? null;
    } catch {
      tokenSub = null;
    }
    return () => {
      app.remove();
      if (typeof tokenSub?.remove === 'function') tokenSub.remove();
    };
  }, [remote]);

  // Barra e central contam a mesma história: lido, arquivado ou encerrado sai da barra.
  const alertsState = useAlertsState();
  useEffect(() => {
    const t = setTimeout(() => void dismissSettledAlerts(alertsState.alerts), DISMISS_DELAY_MS);
    return () => clearTimeout(t);
  }, [alertsState]);

  return children;
}
