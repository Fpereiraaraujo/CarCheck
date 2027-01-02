import {
  resetGateForTests,
  routeFromResponse,
  SEE_IN_CAR_ACTION,
  showNativeAlert,
} from '@/alerts/nativeNotifications';
import type { Alert } from '@/alerts/types';
import { copy } from '@/copy/pt-BR';

const mockSchedule = jest.fn();
jest.mock('@/native/optionalModules', () => ({ hasNativeModule: () => true }));
jest.mock('expo-notifications', () => ({
  AndroidNotificationPriority: { MAX: 'max', HIGH: 'high', DEFAULT: 'default' },
  getPermissionsAsync: () => Promise.resolve({ granted: true }),
  scheduleNotificationAsync: (r: unknown) => mockSchedule(r),
}));

const alert = (over: Partial<Alert> = {}): Alert => ({
  id: 'a1',
  carId: 'car-1',
  ruleId: 'fuel.low',
  key: 'fuel.low:car-1',
  title: 'Combustível baixo',
  body: 'Seu combustível está acabando: 12%.',
  severity: 'warning',
  category: 'fuel',
  status: 'active',
  source: 'ecu',
  origin: 'REAL',
  createdAt: 1,
  observedAt: 1,
  updatedAt: 1,
  occurrences: 1,
  ...over,
});
const sent = () => mockSchedule.mock.calls.at(-1)?.[0].content;

beforeEach(() => {
  mockSchedule.mockClear();
  resetGateForTests();
});

describe('aparência da notificação do Android', () => {
  it('o carro vai ao lado do nome do app e o botão abre a peça', async () => {
    await showNativeAlert(alert(), 'Kia Cerato 2011', true, 'fuelTank');
    expect(sent()).toMatchObject({
      title: 'Combustível baixo',
      subtitle: 'Kia Cerato 2011',
      body: 'Seu combustível está acabando: 12%.',
    });
    expect(routeFromResponse(SEE_IN_CAR_ACTION, sent().data)).toBe('/raio-x?peca=fuelTank');
    expect(routeFromResponse('outra', sent().data)).toBe('/alertas/a1');
  });

  it('crítico não oferece o 3D e tem cor própria', async () => {
    await showNativeAlert(alert(), 'Kia', true, 'radiator');
    const warning = sent().color;
    await showNativeAlert(alert({ severity: 'critical' }), 'Kia', true, 'radiator');
    expect(sent().categoryIdentifier).toBeUndefined();
    expect(sent().data.carUrl).toBeUndefined();
    expect(sent().color).not.toBe(warning);
  });

  it('dado simulado sai identificado', async () => {
    await showNativeAlert(alert({ origin: 'SIMULATED' }), '', true);
    expect(sent().subtitle).toBe(copy.alerts.simulated);
  });

  it('botão sem rota válida cai no alerta', () => {
    const data = { url: '/alertas/a1', carUrl: 'https://x.com' };
    expect(routeFromResponse(SEE_IN_CAR_ACTION, data)).toBe('/alertas/a1');
  });
});
