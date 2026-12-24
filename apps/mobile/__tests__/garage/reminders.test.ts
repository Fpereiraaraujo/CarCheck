import * as Notifications from 'expo-notifications';

import { copy } from '@/copy/pt-BR';
import type { Expense } from '@/expenses/expenses';
import { type MaintenanceData } from '@/maintenance/maintenance';
import {
  disableReminders,
  enableReminders,
  refreshRemindersOnLaunch,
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
        url: '/manutencao/BATTERY',
        at: at(2027, 3, 3, 9),
        title: copy.maintenance.reminderTitle(copy.maintenance.items.BATTERY.name, 7),
        body: copy.maintenance.reminderBody('Kia Cerato 2011'),
        late: false,
      },
    ]);
  });

  it('vence em menos de uma semana: próximo 9h, com os dias certos; vencido ou sem data: sem aviso', () => {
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
    // 15/12 às 12h: o próximo 9h é amanhã; o horário não muda se reagendar (não repete).
    expect(plan[0]).toMatchObject({
      id: 'carcheck-maint-a-BATTERY',
      at: at(2026, 12, 16, 9),
      title: copy.maintenance.reminderTitle(copy.maintenance.items.BATTERY.name, 2),
    });
    const later = planReminders(
      garage,
      data({ BATTERY: { at: at(2024, 12, 18), km: null } }),
      NOW + 3_600_000,
    );
    expect(later[0]?.at).toBe(at(2026, 12, 16, 9));
    expect(copy.maintenance.reminderTitle('Bateria', 1)).toBe('Bateria: vence amanhã');
  });

  it('item oculto (o carro não tem) não gera aviso', () => {
    const d = data({ BATTERY: { at: at(2025, 3, 10), km: null } });
    d.cars.a!.hidden = ['BATTERY'];
    expect(planReminders(garage, d, NOW)).toEqual([]);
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

  it('item por km: avisa pela previsão do ritmo de uso, dizendo que é previsão', () => {
    // 3.000 km em 60 dias = 50 km/dia. Velas aos 51.000 km: faltam 1.000 km = 20 dias.
    const d = data({ SPARK_PLUGS: { at: at(2024, 1, 1), km: 11_000 } });
    const fill = { carId: 'a', at: NOW - 60 * 86_400_000, km: 47_000 } as Expense;
    const plan = planReminders(garage, d, NOW, 7, [fill]);
    expect(plan).toHaveLength(1);
    expect(plan[0]).toMatchObject({
      id: 'carcheck-maint-a-SPARK_PLUGS',
      at: at(2026, 12, 28, 9),
      body: copy.maintenance.reminderUsageBody('Kia Cerato 2011'),
      late: false,
    });
    expect(planReminders(garage, d, NOW)).toEqual([]);
  });

  it('na abertura recoloca o que se perdeu, sem repetir o atrasado que já tocou', async () => {
    const prefs = new MemoryPreferences();
    setPreferencesForTests(prefs);
    prefs.set('reminders', '1');
    prefs.set('garage', JSON.stringify(garage));
    prefs.set(
      'maintenance',
      JSON.stringify(
        data({
          BATTERY: { at: at(2024, 12, 18), km: null }, // atrasado: já teria tocado
          BRAKE_FLUID: { at: at(2025, 6, 1), km: null },
        }),
      ),
    );
    refreshRemindersOnLaunch(NOW);
    await new Promise((r) => setTimeout(r, 0));
    const ids = jest
      .mocked(Notifications.scheduleNotificationAsync)
      .mock.calls.map(([r]) => r.identifier);
    expect(ids).toEqual(['carcheck-maint-a-BRAKE_FLUID']);
  });

  it('permissão negada: não liga', async () => {
    jest
      .mocked(Notifications.requestPermissionsAsync)
      .mockResolvedValueOnce({ granted: false } as never);
    await expect(enableReminders(garage, data({}), NOW)).resolves.toBe('DENIED');
    expect(remindersEnabled()).toBe(false);
  });
});
