import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ProbeOutcome } from '@carcheck/obd-core';
import { ScannerTestScreen } from '@/features/scannerTest/ScannerTestScreen';
import { loadModuleCoverage } from '@/features/expanded/moduleCoverage';
import type { ObdViewState } from '@/obd/ObdService';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import { addCar, setActiveCar } from '@/vehicle/vehicle';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/features/shared/navigation', () => ({ useGoBack: () => jest.fn() }));
let mockState: ObdViewState;
const mockProbe = jest.fn<Promise<ProbeOutcome | null>, []>();
const mockService = {
  getState: () => mockState,
  probeModules: mockProbe,
  probeKLine: jest.fn(),
  exportConversation: () => null,
};
jest.mock('@/obd/ObdProvider', () => ({
  useObd: () => ({ state: mockState, service: mockService }),
}));
const outcome: ProbeOutcome = {
  status: 'DONE',
  restored: true,
  modules: [
    { module: 'ABS', uds: { kind: 'DATA', lines: ['unverified'] }, kwp: { kind: 'NO_DATA' } },
    { module: 'SRS', uds: { kind: 'NO_DATA' }, kwp: { kind: 'NO_DATA' } },
    { module: 'TCM', uds: { kind: 'NO_DATA' }, kwp: { kind: 'NO_DATA' } },
  ],
};
const vehicle = {
  make: 'Kia',
  model: 'Cerato',
  year: 2011,
  engine: '1.6',
  transmission: 'AUTOMATIC' as const,
  fuel: 'GASOLINE' as const,
};

beforeEach(() => {
  setPreferencesForTests(new MemoryPreferences());
  addCar(vehicle);
  mockProbe.mockReset().mockResolvedValue(outcome);
  mockState = {
    mode: 'LIVE',
    origin: 'REAL',
    connection: {
      step: 'READY',
      device: { id: 'scanner', name: 'OBD' },
      capabilities: { protocol: 'CAN', supportedRequests: [] },
    },
    diagnostic: { status: 'IDLE' },
    lastResult: null,
    live: { status: 'IDLE' },
    clear: { status: 'IDLE' },
    adapter: null,
  };
});

describe('registro da sondagem existente', () => {
  it('registra apenas mediante toque explícito, sem nova consulta', async () => {
    await render(<ScannerTestScreen />);
    expect(mockProbe).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('probe-run'));
    expect(mockProbe).toHaveBeenCalledTimes(1);
    expect(loadModuleCoverage()).toEqual([]);
    await fireEvent.press(screen.getByTestId('module-coverage-save'));
    expect(loadModuleCoverage()).toHaveLength(1);
    expect(mockProbe).toHaveBeenCalledTimes(1);
  });
  it('não oferece registro de simulador', async () => {
    mockState = { ...mockState, origin: 'SIMULATED' };
    await render(<ScannerTestScreen />);
    await fireEvent.press(screen.getByTestId('probe-run'));
    expect(screen.queryByTestId('module-coverage-save')).toBeNull();
    expect(loadModuleCoverage()).toEqual([]);
  });
  it('descarta resultado se troca o carro durante a sondagem', async () => {
    const other = addCar({ ...vehicle, model: 'Rio' })!;
    // Volta ao primeiro carro antes de começar.
    const first = addCar(vehicle)!;
    let finish: (value: ProbeOutcome) => void = () => undefined;
    mockProbe.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    setActiveCar(first);
    await render(<ScannerTestScreen />);
    await fireEvent.press(screen.getByTestId('probe-run'));
    await act(async () => {
      setActiveCar(other);
      finish(outcome);
    });
    expect(screen.queryByTestId('module-coverage-save')).toBeNull();
    expect(loadModuleCoverage()).toEqual([]);
  });
  it('recusa registro se conexão muda depois da resposta', async () => {
    await render(<ScannerTestScreen />);
    await fireEvent.press(screen.getByTestId('probe-run'));
    mockState = { ...mockState, connection: { step: 'IDLE' } };
    await fireEvent.press(screen.getByTestId('module-coverage-save'));
    expect(loadModuleCoverage()).toEqual([]);
  });
});
