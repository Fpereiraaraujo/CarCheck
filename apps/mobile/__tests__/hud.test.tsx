import type { LiveSnapshot, Reading } from '@carcheck/obd-core';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/design-system/theme';
import { HudScreen } from '@/features/live/HudScreen';
import type { ObdViewState } from '@/obd/ObdService';
import { setAlertRule } from '@/obd/alertRules';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

let mockState: unknown;
const mockGoBack = jest.fn();
jest.mock('@/obd/ObdProvider', () => ({
  useObd: () => ({ state: mockState, service: {} }),
}));
jest.mock('@/obd/useLiveWhileFocused', () => ({ useLiveWhileFocused: () => undefined }));
jest.mock('@/features/shared/navigation', () => ({ useGoBack: () => mockGoBack }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const okR = (value: number): Reading<number> => ({
  status: 'OK',
  value,
  unit: 'celsius',
  kind: 'MEASURED',
  at: 1,
  origin: 'SIMULATED',
  ecu: '7E8',
  raw: '',
});
const snap = (readings: LiveSnapshot['readings']): LiveSnapshot => ({ at: 1, readings });
const state = (live: ObdViewState['live']) =>
  ({ connection: { step: 'READY' }, live, origin: 'SIMULATED' }) as unknown as ObdViewState;

const show = () =>
  render(
    <ThemeProvider>
      <HudScreen />
    </ThemeProvider>,
  );

describe('modo HUD', () => {
  beforeEach(() => setPreferencesForTests(new MemoryPreferences()));

  it('parado: velocidade, rpm e temperatura, espelhado por padrão', async () => {
    mockState = state({
      status: 'RUNNING',
      snapshot: snap({ VEHICLE_SPEED: okR(0), ENGINE_RPM: okR(812), COOLANT_TEMP: okR(90) }),
    });
    await show();
    expect(screen.getByTestId('hud-speed')).toHaveTextContent('0');
    expect(screen.getByTestId('hud-rpm')).toHaveTextContent('812');
    expect(screen.getByTestId('hud-coolant')).toHaveTextContent('90');
    expect(screen.getByTestId('hud-mirrored')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('hud-mirror'));
    expect(screen.getByTestId('hud-normal')).toBeTruthy();
  });

  it('andando: só a velocidade, sem repetir rpm e temperatura antigos', async () => {
    mockState = state({
      status: 'PAUSED_MOVING',
      resuming: true,
      snapshot: snap({ VEHICLE_SPEED: okR(62), ENGINE_RPM: okR(2100), COOLANT_TEMP: okR(91) }),
    });
    await show();
    expect(screen.getByTestId('hud-speed')).toHaveTextContent('62');
    expect(screen.getByTestId('hud-rpm')).toHaveTextContent('—');
    expect(screen.getByTestId('hud-coolant')).toHaveTextContent('—');
    expect(screen.getByTestId('hud-status')).toBeTruthy();
  });

  it('sem velocidade mostra traço, nunca zero', async () => {
    mockState = state({ status: 'IDLE' });
    await show();
    expect(screen.getByTestId('hud-speed')).toHaveTextContent('—');
  });

  it('mostra o alerta do limite do usuário e o botão de sair volta', async () => {
    setAlertRule('default', 'ENGINE_RPM', { above: 3000 });
    mockState = state({ status: 'RUNNING', snapshot: snap({ ENGINE_RPM: okR(3500) }) });
    await show();
    expect(screen.getByTestId('hud-alert')).toHaveTextContent(/acima do seu limite/);
    await fireEvent.press(screen.getByTestId('hud-exit'));
    expect(mockGoBack).toHaveBeenCalled();
  });
});
