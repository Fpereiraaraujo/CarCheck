import { fireEvent, render, screen } from '@testing-library/react-native';

import { enqueueBanners, clearBanners } from '@/alerts/bannerQueue';
import { applyObservations } from '@/alerts/engine';
import { commitAlertsState, getAlertsState, resetAlertsForTests } from '@/alerts/store';
import { EMPTY_STATE, type Observation } from '@/alerts/types';
import { copy } from '@/copy/pt-BR';
import { ThemeProvider } from '@/design-system/theme';
import { AlertBanner } from '@/features/alerts/AlertBanner';
import { AlertDetailScreen } from '@/features/alerts/AlertDetailScreen';
import { AlertSettingsScreen } from '@/features/alerts/AlertSettingsScreen';
import { HomeAlertsCard } from '@/features/alerts/HomeAlertsCard';
import { NotificationCenterScreen } from '@/features/alerts/NotificationCenterScreen';
import { getAlertSettings } from '@/alerts/settings';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import { addCar } from '@/vehicle/vehicle';

const mockPush = jest.fn();
let mockLive = 'IDLE';
let mockId = '';
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useLocalSearchParams: () => ({ id: mockId }),
}));
jest.mock('@/features/shared/navigation', () => ({ useGoBack: () => jest.fn() }));
jest.mock('@/obd/ObdProvider', () => ({
  useObd: () => ({ state: { live: { status: mockLive } } }),
}));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const obs = (
  key: string,
  severity: 'warning' | 'critical' | 'info',
  title: string,
): Observation => ({
  key,
  ruleId: 'fuel.low',
  category: 'fuel',
  carId: 'car-1',
  origin: 'REAL',
  at: 1000,
  level: 1,
  present: { title, body: 'corpo', severity, source: 'ecu' },
});

const seed = () => {
  const r = applyObservations(
    EMPTY_STATE,
    [
      obs('a:car-1:1', 'warning', 'Combustível baixo'),
      obs('b:car-1:2', 'critical', 'Temperatura muito alta'),
    ],
    Date.now(),
  );
  commitAlertsState(r.state, true);
  return r.fresh;
};

const wrap = (ui: React.ReactElement) => render(<ThemeProvider>{ui}</ThemeProvider>);

beforeEach(() => {
  setPreferencesForTests(new MemoryPreferences());
  resetAlertsForTests();
  clearBanners();
  mockPush.mockClear();
  mockLive = 'IDLE';
});

describe('telas da central', () => {
  it('estado vazio não diz que o carro está sem problemas', async () => {
    await wrap(<NotificationCenterScreen />);
    expect(screen.getByText(copy.alerts.empty)).toBeTruthy();
    expect(screen.getByText(copy.alerts.emptyHint)).toBeTruthy();
  });

  it('lista, filtra por crítico e marca todas como lidas', async () => {
    seed();
    await wrap(<NotificationCenterScreen />);
    expect(screen.getByText('Combustível baixo')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('alerts-view-critical'));
    expect(screen.queryByText('Combustível baixo')).toBeNull();
    expect(screen.getByText('Temperatura muito alta')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('alerts-mark-all'));
    expect(getAlertsState().alerts.every((a) => a.readAt !== undefined)).toBe(true);
    // Lida continua ativa.
    expect(getAlertsState().alerts.every((a) => a.status === 'active')).toBe(true);
  });

  it('resumo da Início mostra os ativos, o mais sério primeiro', async () => {
    seed();
    await wrap(<HomeAlertsCard carId="car-1" />);
    expect(screen.getByText(copy.alerts.home.count(2))).toBeTruthy();
    const titles = screen
      .getAllByText(/Combustível baixo|Temperatura muito alta/)
      .map((n) => n.props.children);
    expect(titles[0]).toBe('Temperatura muito alta');
  });

  it('o alerta abre a região dele no Raio-X, só para o carro em uso', async () => {
    const carId =
      addCar({
        make: 'Kia',
        model: 'Cerato',
        engine: '1.6',
        year: 2011,
        fuel: 'GASOLINE',
        transmission: 'AUTOMATIC',
      }) ?? '';
    const mine = { ...obs('a', 'warning', 'Combustível baixo'), carId };
    const other = obs('b', 'warning', 'Do outro carro');
    commitAlertsState(applyObservations(EMPTY_STATE, [mine, other], Date.now()).state, true);
    const idOf = (car: string) => getAlertsState().alerts.find((a) => a.carId === car)?.id ?? '';
    mockId = idOf(carId);
    const view = await wrap(<AlertDetailScreen />);
    await fireEvent.press(screen.getByTestId('alert-xray'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/raio-x', params: { peca: 'fuelTank' } });
    await view.unmount();
    mockId = idOf('car-1');
    await wrap(<AlertDetailScreen />);
    expect(screen.queryByTestId('alert-xray')).toBeNull();
  });

  it('resumo vazio é discreto', async () => {
    await wrap(<HomeAlertsCard carId="car-1" />);
    expect(screen.getByTestId('home-alerts-none')).toBeTruthy();
  });

  it('aviso na tela: um por vez, o crítico primeiro; andando, só o crítico e sem botões', async () => {
    enqueueBanners(seed());
    const view = await wrap(<AlertBanner />);
    expect(screen.getByText('Temperatura muito alta')).toBeTruthy();
    expect(screen.queryByText('Combustível baixo')).toBeNull();
    await fireEvent.press(screen.getByTestId('alert-banner-dismiss'));
    expect(screen.getByText('Combustível baixo')).toBeTruthy();
    await view.unmount();
    clearBanners();
    enqueueBanners(seed());
    mockLive = 'PAUSED_MOVING';
    await wrap(<AlertBanner />);
    expect(screen.getByText('Temperatura muito alta')).toBeTruthy();
    expect(screen.queryByTestId('alert-banner-see')).toBeNull();
  });

  it('configurações mudam o limite de combustível e desligam categorias', async () => {
    await wrap(<AlertSettingsScreen />);
    await fireEvent.press(
      screen.getByTestId('alert-settings-fuel-threshold-20', { includeHiddenElements: true }),
    );
    expect(getAlertSettings().fuelThreshold).toBe(20);
    await fireEvent(
      screen.getByTestId('alert-settings-diagnostic', { includeHiddenElements: true }),
      'valueChange',
      false,
    );
    expect(getAlertSettings().diagnostic).toBe(false);
  });
});
