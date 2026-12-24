import { getAlertSettings } from '@/alerts/settings';
import { copy } from '@/copy/pt-BR';
import { CAR_DOCUMENTS, getDocuments, type DocumentsData } from '@/documents/documents';
import { getExpenses, type Expense } from '@/expenses/expenses';
import { hasNativeModule } from '@/native/optionalModules';
import { preferences } from '@/preferences/preferences';
import { getGarage, vehicleName, type Garage } from '@/vehicle/vehicle';

import { calendarDays, carStatus, getMaintenance, type MaintenanceData } from './maintenance';
import { forecastByUsage, kmPerDay } from './usage';

/** Avisa alguns dias antes de vencer, de manhã. */
export const REMIND_DAYS_BEFORE = 7;
export const REMIND_HOUR = 9;
const DAY_MS = 86_400_000;
const ID_PREFIX = 'carcheck-maint-';
const CHANNEL = 'manutencao';

export interface PlannedReminder {
  id: string;
  /** Tela que o toque na notificação abre. */
  url: string;
  at: number;
  title: string;
  body: string;
  /** O dia certo de avisar já passou; ficou para o próximo 9h. */
  late: boolean;
}

/**
 * Quais avisos agendar: um por item com data de vencimento no futuro, alguns dias antes,
 * às 9h. Por data ou, quando o km deve vencer antes, pela previsão do ritmo de uso (`usage.ts`),
 * com um texto que diz que é previsão. Item já vencido não gera aviso: a tela mostra.
 * Função pura, para testar sem o módulo nativo.
 */
export function planReminders(
  garage: Garage,
  data: MaintenanceData,
  now: number,
  daysBefore: number = REMIND_DAYS_BEFORE,
  expenses: readonly Expense[] = [],
): PlannedReminder[] {
  const out: PlannedReminder[] = [];
  for (const car of garage.cars) {
    const rate = kmPerDay(car, expenses, data.logs, now);
    for (const s of carStatus(data.cars[car.id], car.odometerKm, now)) {
      const forecast = forecastByUsage(s, car.odometerAt, rate, now);
      const dueAt = forecast ?? s.dueAt;
      if (dueAt === null || (forecast === null && dueAt <= now)) continue;
      const d = new Date(dueAt - daysBefore * DAY_MS);
      d.setHours(REMIND_HOUR, 0, 0, 0);
      // Vence em menos de uma semana: próximo 9h (hoje ou amanhã). Horário fixo: reagendar
      // depois de outra mudança substitui o mesmo aviso em vez de disparar de novo na hora.
      let at = d.getTime();
      const late = at <= now;
      if (late) {
        const next = new Date(now);
        next.setHours(REMIND_HOUR, 0, 0, 0);
        if (next.getTime() <= now) next.setDate(next.getDate() + 1);
        at = next.getTime();
      }
      if (forecast === null && at >= dueAt) continue;
      out.push({
        id: `${ID_PREFIX}${car.id}-${s.item}`,
        url: `/manutencao/${s.item}`,
        at,
        title:
          forecast === null
            ? copy.maintenance.reminderTitle(
                copy.maintenance.items[s.item].name,
                calendarDays(at, dueAt),
              )
            : copy.maintenance.reminderUsageTitle(copy.maintenance.items[s.item].name),
        body:
          forecast === null
            ? copy.maintenance.reminderBody(vehicleName(car))
            : copy.maintenance.reminderUsageBody(vehicleName(car)),
        late,
      });
    }
  }
  return out;
}

/**
 * IPVA, licenciamento e seguro: um aviso alguns dias antes e outro no dia, às 9h. Mesmo prefixo dos
 * avisos de manutenção: são refeitos e apagados juntos.
 */
export function planDocumentReminders(
  garage: Garage,
  data: DocumentsData,
  now: number,
  daysBefore: number = REMIND_DAYS_BEFORE,
): PlannedReminder[] {
  const out: PlannedReminder[] = [];
  for (const car of garage.cars)
    for (const document of CAR_DOCUMENTS) {
      const dueAt = data[car.id]?.[document];
      if (dueAt === undefined) continue;
      for (const days of new Set([daysBefore, 0])) {
        const d = new Date(dueAt);
        d.setDate(d.getDate() - days);
        d.setHours(REMIND_HOUR, 0, 0, 0);
        if (d.getTime() <= now) continue;
        out.push({
          id: `${ID_PREFIX}${car.id}-${document}-${days}`,
          url: '/documentos',
          at: d.getTime(),
          title: copy.maintenance.reminderTitle(copy.documents.items[document], days),
          body: copy.maintenance.reminderBody(vehicleName(car)),
          late: false,
        });
      }
    }
  return out;
}

type NotificationsModule = typeof import('expo-notifications');

function loadNotifications(): NotificationsModule | null {
  if (!hasNativeModule('ExpoNotificationScheduler')) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- módulo nativo opcional
    return require('expo-notifications') as NotificationsModule;
  } catch {
    return null;
  }
}

export function remindersEnabled(): boolean {
  return preferences().get('reminders') === '1';
}

/**
 * Tira os avisos do app e agenda de novo a partir do estado atual. Na abertura do app
 * (`onLaunch`), o atrasado que não estava agendado já tocou: não toca de novo a cada abertura.
 */
export function syncReminders(
  garage: Garage,
  data: MaintenanceData,
  now: number,
  onLaunch = false,
): Promise<void> {
  // Uma de cada vez: duas juntas poderiam reagendar um aviso que a outra acabou de tirar.
  syncing = syncing.then(() => runSync(garage, data, now, onLaunch));
  return syncing;
}

let syncing: Promise<void> = Promise.resolve();

async function runSync(
  garage: Garage,
  data: MaintenanceData,
  now: number,
  onLaunch: boolean,
): Promise<void> {
  const N = loadNotifications();
  if (!N) return;
  try {
    const scheduled = await N.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((r) => r.identifier.startsWith(ID_PREFIX))
        .map((r) => N.cancelScheduledNotificationAsync(r.identifier)),
    );
    if (!remindersEnabled()) return;
    // Com o app aberto, o Android só mostra o aviso se o app pedir.
    N.setNotificationHandler({
      handleNotification: () =>
        Promise.resolve({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
    });
    const lead = getAlertSettings().maintenanceDaysBefore;
    const had = new Set(scheduled.map((r) => r.identifier));
    for (const r of [
      ...planReminders(garage, data, now, lead, getExpenses()),
      ...planDocumentReminders(garage, getDocuments(), now, lead),
    ]) {
      if (onLaunch && r.late && !had.has(r.id)) continue;
      await N.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, body: r.body, data: { url: r.url } },
        trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL },
      });
    }
  } catch {
    // Aviso é conveniência: falha aqui não pode quebrar a tela de manutenção.
  }
}

export type EnableOutcome = 'ENABLED' | 'DENIED' | 'UNAVAILABLE';

/** Pede a permissão (Android 13+) só quando a pessoa liga os avisos. */
export async function enableReminders(
  garage: Garage,
  data: MaintenanceData,
  now: number,
): Promise<EnableOutcome> {
  const N = loadNotifications();
  if (!N) return 'UNAVAILABLE';
  try {
    await N.setNotificationChannelAsync(CHANNEL, {
      name: copy.maintenance.channelName,
      importance: N.AndroidImportance.DEFAULT,
    });
    const permission = await N.requestPermissionsAsync();
    if (!permission.granted) return 'DENIED';
  } catch {
    return 'UNAVAILABLE';
  }
  preferences().set('reminders', '1');
  await syncReminders(garage, data, now);
  return 'ENABLED';
}

export async function disableReminders(garage: Garage, data: MaintenanceData, now: number) {
  preferences().remove('reminders');
  await syncReminders(garage, data, now);
}

/** Depois de qualquer mudança em carro, km ou manutenção: refaz os avisos se estiverem ligados. */
export function refreshReminders(garage: Garage, data: MaintenanceData): void {
  if (remindersEnabled()) void syncReminders(garage, data, Date.now());
}

/** Na abertura: recoloca avisos que se perderam (cópia restaurada, dados do sistema limpos). */
export function refreshRemindersOnLaunch(now: number): void {
  if (remindersEnabled()) void syncReminders(getGarage(), getMaintenance(), now, true);
}

/** Atalho para as telas: refaz os avisos a partir do que está salvo agora. */
export function refreshRemindersNow(): void {
  refreshReminders(getGarage(), getMaintenance());
}
