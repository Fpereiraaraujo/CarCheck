import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { evaluateBattery, saveBatteryTest } from '@/battery/batteryTest';
import { copy } from '@/copy/pt-BR';
import { ThemeProvider } from '@/design-system/theme';
import { BatteryScreen } from '@/features/battery/BatteryScreen';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import { addCar, setActiveCar } from '@/vehicle/vehicle';

let mockReads = 0;
let mockVolts = 12.5;
let mockDropAfter = Infinity;
jest.mock('@/obd/ObdProvider', () => {
  const step = () => (mockReads > mockDropAfter ? 'FAILED' : 'READY');
  const service = {
    cancel: jest.fn(),
    getState: () => ({ connection: { step: step() } }),
    readVoltage: () => {
      mockReads++;
      return Promise.resolve(
        step() === 'READY'
          ? { status: 'OK', volts: mockVolts, at: 1, origin: 'REAL' }
          : { status: 'NOT_CONNECTED' },
      );
    },
  };
  return {
    useObd: () => ({ state: { connection: { step: 'READY' }, origin: 'REAL' }, service }),
  };
});
jest.mock('@/features/shared/navigation', () => ({ useGoBack: () => jest.fn() }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

const car = (model: string) =>
  addCar({ make: 'Kia', model, year: 2011, engine: '1.6', transmission: null, fuel: null })!;
const show = () =>
  render(
    <ThemeProvider>
      <BatteryScreen />
    </ThemeProvider>,
  );

beforeEach(() => {
  setPreferencesForTests(new MemoryPreferences());
  mockReads = 0;
  mockVolts = 12.5;
  mockDropAfter = Infinity;
});
afterEach(() => jest.useRealTimers());

it('mostra só as medições do carro em uso', async () => {
  const mine = car('Cerato');
  const other = car('Rio');
  const save = (carId: string, volts: number, at: number) =>
    saveBatteryTest({ ...evaluateBattery([volts], []), at, origin: 'REAL', carId });
  save(mine, 12.6, 1000);
  save(other, 11.1, 2000);
  setActiveCar(mine);
  await show();
  expect(screen.getByText(/12,6/)).toBeTruthy();
  expect(screen.queryByText(/11,1/)).toBeNull();
});

it('avisa quando o scanner cai no meio da partida', async () => {
  jest.useFakeTimers();
  car('Cerato');
  mockDropAfter = 5;
  await show();
  await fireEvent.press(screen.getByTestId('battery-resting'));
  await act(() => jest.advanceTimersByTimeAsync(3000));
  await fireEvent.press(screen.getByTestId('battery-crank'));
  await act(() => jest.advanceTimersByTimeAsync(1000));
  expect(screen.getByTestId('battery-lost')).toHaveTextContent(copy.battery.lostInCrank);
});

it('com o motor ligado não pede para dar a partida', async () => {
  jest.useFakeTimers();
  car('Cerato');
  mockVolts = 14.1;
  await show();
  await fireEvent.press(screen.getByTestId('battery-resting'));
  await act(() => jest.advanceTimersByTimeAsync(3000));
  expect(screen.getByTestId('battery-engine-on')).toHaveTextContent(
    copy.battery.verdicts.RESTING_ENGINE_ON,
  );
  expect(screen.queryByTestId('battery-crank')).toBeNull();
});
