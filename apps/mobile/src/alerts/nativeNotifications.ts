import { copy } from '@/copy/pt-BR';
import { hasNativeModule } from '@/native/optionalModules';

import type { Alert } from './types';

/**
 * Notificações do Android para alertas importantes (expo-notifications, já no build pelos
 * lembretes de manutenção). Só locais: não há servidor. O toque abre o alerta pelo `url`.
 * O app não promete monitorar com o celular bloqueado: leituras só com o app aberto.
 */
const CHANNEL = 'alertas';
export const ALERT_NOTIFICATION_PREFIX = 'carcheck-alert-';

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

/** Cria o canal e pede a permissão (Android 13+). Chamado só quando a pessoa liga. */
export async function enableNativeAlerts(sound: boolean): Promise<NativeOutcome> {
  const N = loadNotifications();
  if (!N) return 'UNAVAILABLE';
  try {
    await N.setNotificationChannelAsync(CHANNEL, {
      name: copy.alerts.native.channel,
      importance: N.AndroidImportance.HIGH,
      ...(sound ? {} : { sound: null }),
    });
    const permission = await N.requestPermissionsAsync();
    return permission.granted ? 'ENABLED' : 'DENIED';
  } catch {
    return 'UNAVAILABLE';
  }
}

/** Uma notificação por alerta (o id evita duplicar o mesmo alerta). */
export async function showNativeAlert(
  alert: Alert,
  carName: string,
  sound: boolean,
): Promise<void> {
  const N = loadNotifications();
  if (!N) return;
  try {
    const permission = await N.getPermissionsAsync();
    if (!permission.granted) return;
    await N.scheduleNotificationAsync({
      identifier: `${ALERT_NOTIFICATION_PREFIX}${alert.id}`,
      content: {
        title: alert.title,
        body: copy.alerts.native.body(carName, alert.body),
        data: { url: `/alertas/${alert.id}` },
        sound,
      },
      trigger: { channelId: CHANNEL },
    });
  } catch {
    // Notificação é conveniência: a central dentro do app continua valendo.
  }
}

/** Rota a abrir quando a pessoa toca numa notificação do CarCheck (alerta ou lembrete). */
export function routeFromNotification(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null;
  const url = (data as { url?: unknown }).url;
  return typeof url === 'string' && url.startsWith('/') && url.length < 120 ? url : null;
}
