import * as Notifications from 'expo-notifications';

import { copy } from '@/copy/pt-BR';
import { type MaintenanceData } from '@/maintenance/maintenance';
import {
  disableReminders,
  enableReminders,
  planReminders,
  remindersEnabled,
} from '@/maintenance/reminders';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import type { Garage } from '@/vehicle/vehicle';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationChannelAsync: jest.fn(() => Promise.resolve(null)),
  requestPermissionsAsync: jest.fn(() => Promise.resolve({ granted: true })),
  getAllScheduledNotificationsAsync: jest.fn(() =>
    Promise.resolve([{ identifier: 'carcheck-maint-velho' }, { identifier: 'outro-app' }]),
  ),
  cancelScheduledNotificationAsync: jest.fn(() => Promise.resolve()),
  scheduleNotificationAsync: jest.fn(() => Promise.resolve('id')),
  setNotificationHandler: jest.fn(),
}));

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();
const NOW = at(2026, 12, 15);

const garage: Garage = {
  cars: [
    {
      id: 'a',
      make: 'Kia',
      model: 'Cerato',
      year: 2011,
      engine: '',
      transmission: null,
      fuel: null,
      odometerKm: 50_000,
      odometerAt: NOW,
    },
  ],
  activeId: 'a',
};

const data = (last: MaintenanceData['cars'][string]['last']): MaintenanceData => ({
  cars: { a: { intervals: {}, last } },
  logs: [],
});

describe('avisos de manutenção', () => {
  beforeEach(() => {
    setPreferencesForTests(new MemoryPreferences());
    jest.clearAllMocks();
  });

  it('um aviso 7 dias antes da data, às 9h', () => {
    // Bateria: 24 meses → vence 10/03/2027; aviso em 03/03/2027 às 9h.
    const plan = planReminders(garage, data({ BATTERY: { at: at(2025, 3, 10), km: null } }), NOW);
    expect(plan).toEqual([
      {
        id: 'carcheck-maint-a-BATTERY',
        at: at(2027, 3, 3, 9),
        title: copy.maintenance.reminderTitle(copy.maintenance.items.BATTERY.name),
        body: copy.maintenance.reminderBody('Kia Cerato 2011'),
      },
    ]);
  });

  it('vence em menos de uma semana: avisa logo; vencido ou sem data: sem aviso', () => {
    const plan = planReminders(
      garage,
      data({
        BATTERY: { at: at(2024, 12, 18), km: null }, // vence 18/12/2026
        BRAKE_FLUID: { at: at(2024, 1, 1), km: null }, // já vencido
        SPARK_PLUGS: { at: at(2026, 1, 1), km: 30_000 }, // só por km
      }),
      NOW,
    );
    expect(plan).toHaveLength(1);
    expect(plan[0]).toMatchObject({ id: 'carcheck-maint-a-BATTERY', at: NOW + 60_000 });
  });

  it('ligar pede permissão, troca os avisos antigos do app e não mexe nos de outros', async () => {
    const d = data({ BATTERY: { at: at(2025, 3, 10), km: null } });
    await expect(enableReminders(garage, d, NOW)).resolves.toBe('ENABLED');
    expect(remindersEnabled()).toBe(true);
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
      'carcheck-maint-velho',
    );
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith('outro-app');
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith({
      identifier: 'carcheck-maint-a-BATTERY',
      content: expect.objectContaining({ body: copy.maintenance.reminderBody('Kia Cerato 2011') }),
      trigger: { type: 'date', date: at(2027, 3, 3, 9), channelId: 'manutencao' },
    });

    jest.clearAllMocks();
    await disableReminders(garage, d, NOW);
    expect(remindersEnabled()).toBe(false);
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalled();
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('permissão negada: não liga', async () => {
    jest
      .mocked(Notifications.requestPermissionsAsync)
      .mockResolvedValueOnce({ granted: false } as never);
    await expect(enableReminders(garage, data({}), NOW)).resolves.toBe('DENIED');
    expect(remindersEnabled()).toBe(false);
  });
});
