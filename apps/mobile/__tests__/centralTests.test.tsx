import type { FreezeFrameOutcome, MonitorTestsOutcome } from '@carcheck/obd-core';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { copy } from '@/copy/pt-BR';
import { ThemeProvider } from '@/design-system/theme';
import { CentralTestsScreen } from '@/features/centralTests/CentralTestsScreen';

let mockFreeze: FreezeFrameOutcome | null = null;
let mockTests: MonitorTestsOutcome | null = null;
let mockStep = 'READY';
jest.mock('@/obd/ObdProvider', () => ({
  useObd: () => ({
    state: { connection: { step: mockStep }, origin: 'SIMULATED' },
    service: {
      readFreezeFrame: () => Promise.resolve(mockFreeze),
      readMonitorTests: () => Promise.resolve(mockTests),
    },
  }),
}));
jest.mock('@/features/shared/navigation', () => ({ useGoBack: () => jest.fn() }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/design-system/components/Screen', () => {
  const { View } = jest.requireActual('react-native');
  return { Screen: ({ children }: { children: unknown }) => <View>{children}</View> };
});

const show = () =>
  render(
    <ThemeProvider>
      <CentralTestsScreen />
    </ThemeProvider>,
  );

describe('foto da falha e testes da central (ADR 0013)', () => {
  beforeEach(() => {
    mockStep = 'READY';
  });

  it('mostra a foto só com os valores que vieram', async () => {
    mockFreeze = {
      status: 'DONE',
      dtc: 'P0301',
      values: { ENGINE_RPM: 2350, COOLANT_TEMP: 88 },
      at: 1,
      origin: 'SIMULATED',
    };
    await show();
    await fireEvent.press(screen.getByTestId('freeze-read'));
    expect(await screen.findByTestId('freeze-done')).toBeTruthy();
    expect(screen.getByText(copy.centralTests.freeze.dtc('P0301'))).toBeTruthy();
    expect(screen.getByTestId('freeze-ENGINE_RPM')).toBeTruthy();
    expect(screen.queryByTestId('freeze-VEHICLE_SPEED')).toBeNull();
  });

  it('testes: fora do limite primeiro, com o limite da central', async () => {
    mockTests = {
      status: 'DONE',
      unreadable: 1,
      at: 1,
      origin: 'SIMULATED',
      tests: [
        {
          mid: 0x21,
          tid: 0x80,
          uasid: 1,
          passed: true,
          value: 40,
          min: 0,
          max: 100,
          unit: 'none',
          raw: 'a',
        },
        {
          mid: 0xa2,
          tid: 0x0b,
          uasid: 0x24,
          passed: false,
          value: 42,
          min: 0,
          max: 30,
          unit: 'count',
          raw: 'b',
        },
      ],
    };
    await show();
    await fireEvent.press(screen.getByTestId('tests-read'));
    expect(await screen.findByTestId('tests-summary')).toHaveTextContent(/1 de 2 testes fora/);
    expect(screen.getByText('Falha de ignição, cilindro 1')).toBeTruthy();
    expect(screen.getByText('42 vezes (limite 0 a 30 vezes)')).toBeTruthy();
    expect(screen.getByText(copy.centralTests.tests.unreadable(1))).toBeTruthy();
  });

  it('andando: explica e não mostra resultado', async () => {
    mockTests = { status: 'MOVING', speedKmh: 30 };
    await show();
    await fireEvent.press(screen.getByTestId('tests-read'));
    expect(await screen.findByTestId('tests-moving')).toHaveTextContent(/30 km\/h/);
  });

  it('sem scanner: botões desligados', async () => {
    mockStep = 'IDLE';
    await show();
    expect(screen.getByText(copy.centralTests.notConnected)).toBeTruthy();
  });
});
