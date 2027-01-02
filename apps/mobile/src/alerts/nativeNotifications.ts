import { Linking } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { hasNativeModule } from '@/native/optionalModules';
import { CHANNELS, LEGACY_CHANNELS, channelFor, type ChannelSpec } from '@/notifications/channels';
import { EMPTY_GATE, gateAllows, type GateState } from '@/notifications/gate';

import { getAlertSettings } from './settings';
import type { Alert, AlertSeverity } from './types';

/**
 * Notificações do Android para alertas importantes (expo-notifications). Locais: funcionam sem
 * internet. Uma por assunto (o identificador é a chave do alerta: piorar substitui em vez de
 * empilhar), no canal da categoria. O toque abre o alerta pelo `url`.
 * Com o app fechado, as leituras só continuam no monitoramento em segundo plano (ADR 0019).
 */
export const ALERT_NOTIFICATION_PREFIX = 'carcheck-alert-';

/** Cor do ícone na barra: a gravidade aparece antes de ler o texto. */
const SEVERITY_COLOR: Record<AlertSeverity, string> = {
  critical: '#E5303F',
  warning: '#E08A00',
  info: '#2F6FED',
  success: '#1E9E6A',
};

/** Conjunto de botões "Ver no carro" (o Android não aceita "-" nem ":" neste nome). */
const PART_CATEGORY = 'alertaComPeca';
export const SEE_IN_CAR_ACTION = 'verNoCarro';

type NotificationsModule = typeof import('expo-notifications');

export function loadNotifications(): NotificationsModule | null {
  if (!hasNativeModule('ExpoNotificationScheduler')) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- módulo nativo opcional
    return require('expo-notifications') as NotificationsModule;
  } catch {
    return null;
  }
}

export type NativeOutcome = 'ENABLED' | 'DENIED' | 'UNAVAILABLE';
export type PermissionState = 'GRANTED' | 'DENIED' | 'UNDETERMINED' | 'UNAVAILABLE';

function importanceOf(N: NotificationsModule, spec: ChannelSpec) {
  return spec.importance === 'MAX'
    ? N.AndroidImportance.MAX
    : spec.importance === 'HIGH'
      ? N.AndroidImportance.HIGH
      : spec.importance === 'LOW'
        ? N.AndroidImportance.LOW
        : N.AndroidImportance.DEFAULT;
}

/**
 * Cria (ou atualiza o nome de) todos os canais e apaga o canal antigo. Não pede permissão.
 * Som e vibração só valem na criação: depois, quem manda é a configuração do canal no Android.
 */
export async function ensureChannels(sound = true): Promise<boolean> {
  const N = loadNotifications();
  if (!N) return false;
  try {
    for (const spec of CHANNELS) {
      await N.setNotificationChannelAsync(spec.id, {
        name: copy.notifications.channels[spec.id],
        description: copy.notifications.channelDescriptions[spec.id],
        importance: importanceOf(N, spec),
        lockscreenVisibility:
          spec.lockscreen === 'PUBLIC'
            ? N.AndroidNotificationVisibility.PUBLIC
            : N.AndroidNotificationVisibility.PRIVATE,
        showBadge: false,
        ...(spec.vibration && getAlertSettings().vibration
          ? { enableVibrate: true, vibrationPattern: [...spec.vibration] }
          : {}),
        ...(sound && spec.importance !== 'LOW' ? {} : { sound: null }),
      });
    }
    await N.setNotificationCategoryAsync(PART_CATEGORY, [
      {
        identifier: SEE_IN_CAR_ACTION,
        buttonTitle: copy.alerts.native.seeInCar,
        options: { opensAppToForeground: true },
      },
    ]);
    for (const id of LEGACY_CHANNELS) await N.deleteNotificationChannelAsync(id);
    return true;
  } catch {
    return false;
  }
}

export async function notificationPermission(): Promise<PermissionState> {
  const N = loadNotifications();
  if (!N) return 'UNAVAILABLE';
  try {
    const p = await N.getPermissionsAsync();
    if (p.granted) return 'GRANTED';
    return p.canAskAgain ? 'UNDETERMINED' : 'DENIED';
  } catch {
    return 'UNAVAILABLE';
  }
}

/**
 * Pede POST_NOTIFICATIONS (Android 13+) só quando a pessoa liga algo que precisa dela. Se o
 * Android já não deixa perguntar de novo, devolve DENIED sem abrir nada.
 */
export async function requestNotificationPermission(): Promise<NativeOutcome> {
  const N = loadNotifications();
  if (!N) return 'UNAVAILABLE';
  try {
    await ensureChannels();
    const now = await N.getPermissionsAsync();
    if (now.granted) return 'ENABLED';
    if (!now.canAskAgain) return 'DENIED';
    const asked = await N.requestPermissionsAsync();
    return asked.granted ? 'ENABLED' : 'DENIED';
  } catch {
    return 'UNAVAILABLE';
  }
}

/** Liga as notificações dos alertas (canais + permissão). */
export async function enableNativeAlerts(sound: boolean): Promise<NativeOutcome> {
  const N = loadNotifications();
  if (!N) return 'UNAVAILABLE';
  await ensureChannels(sound);
  return requestNotificationPermission();
}

/** Abre as configurações de notificação do CarCheck no Android. */
export function openNotificationSettings(): void {
  void Linking.openSettings().catch(() => undefined);
}

export function alertNotificationId(alert: Pick<Alert, 'key'>): string {
  return `${ALERT_NOTIFICATION_PREFIX}${alert.key}`.slice(0, 200);
}

let gate: GateState = EMPTY_GATE;

/** Para testes. */
export function resetGateForTests(): void {
  gate = EMPTY_GATE;
}

/**
 * Mostra o alerta na barra (e na tela de bloqueio, conforme o canal). Passa pelo limite geral;
 * o que não passa continua na central. Devolve se foi mostrado.
 */
export async function showNativeAlert(
  alert: Alert,
  carName: string,
  sound: boolean,
  /** Peça do Raio-X ligada ao alerta, só quando ele é do carro em uso. */
  part: string | null = null,
  now: number = Date.now(),
): Promise<boolean> {
  const N = loadNotifications();
  if (!N) return false;
  try {
    const permission = await N.getPermissionsAsync();
    if (!permission.granted) return false;
    const pass = gateAllows(gate, alert.severity, now);
    gate = pass.state;
    if (!pass.allowed) return false;
    // No crítico, a mensagem é parar o carro: sem botão que convide a mexer no 3D.
    const seeInCar = part !== null && alert.severity !== 'critical';
    await N.scheduleNotificationAsync({
      identifier: alertNotificationId(alert),
      content: {
        title: alert.title,
        // Ao lado do nome do app: o carro, ou o aviso de que os dados são simulados.
        subtitle: alert.origin === 'REAL' ? carName : copy.alerts.simulated,
        body: alert.body,
        data: {
          url: `/alertas/${alert.id}`,
          ...(seeInCar ? { carUrl: `/raio-x?peca=${part}` } : {}),
          alertId: alert.id,
          source: 'local',
        },
        ...(seeInCar ? { categoryIdentifier: PART_CATEGORY } : {}),
        sound,
        color: SEVERITY_COLOR[alert.severity],
        priority:
          alert.severity === 'critical'
            ? N.AndroidNotificationPriority.MAX
            : alert.severity === 'warning'
              ? N.AndroidNotificationPriority.HIGH
              : N.AndroidNotificationPriority.DEFAULT,
        // Para não ficar só na barra: a central é o histórico.
        autoDismiss: true,
      },
      trigger: { channelId: channelFor(alert.category, alert.severity) },
    });
    return true;
  } catch {
    // Notificação é conveniência: a central dentro do app continua valendo.
    return false;
  }
}

/**
 * Tira da barra as notificações de alertas que já foram lidos, arquivados ou encerrados na
 * central, para a barra e a central contarem a mesma história.
 */
export async function dismissSettledAlerts(alerts: readonly Alert[]): Promise<void> {
  const N = loadNotifications();
  if (!N) return;
  try {
    const shown = await N.getPresentedNotificationsAsync();
    const settled = new Set(
      alerts
        .filter(
          (a) => a.readAt !== undefined || a.archivedAt !== undefined || a.status !== 'active',
        )
        .map((a) => a.id),
    );
    const open = new Set(
      alerts
        .filter((a) => a.readAt === undefined && a.archivedAt === undefined)
        .map((a) => alertNotificationId(a)),
    );
    for (const n of shown) {
      const id = n.request.identifier;
      if (!id.startsWith(ALERT_NOTIFICATION_PREFIX)) continue;
      const data = n.request.content.data as { alertId?: unknown } | undefined;
      const alertId = typeof data?.alertId === 'string' ? data.alertId : null;
      if ((alertId && settled.has(alertId)) || !open.has(id)) await N.dismissNotificationAsync(id);
    }
  } catch {
    // idem
  }
}

/** Rota do toque: o botão "Ver no carro" abre a peça; o resto abre o alerta. */
export function routeFromResponse(actionIdentifier: string | undefined, data: unknown) {
  if (actionIdentifier !== SEE_IN_CAR_ACTION) return routeFromNotification(data);
  const carUrl = (data as { carUrl?: unknown } | null)?.carUrl;
  return routeFromNotification({ url: carUrl }) ?? routeFromNotification(data);
}

/** Rota a abrir quando a pessoa toca numa notificação do CarCheck (alerta ou lembrete). */
export function routeFromNotification(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null;
  const url = (data as { url?: unknown }).url;
  return typeof url === 'string' &&
    url.startsWith('/') &&
    !url.startsWith('//') &&
    url.length < 120 &&
    /^[\w\-/?=&%.]+$/.test(url)
    ? url
    : null;
}
