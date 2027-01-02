import { fireEvent, render, screen } from '@testing-library/react-native';
import { EXPANDED_PID_IDS, type ExpandedOutcome } from '@carcheck/obd-core';
import { copy } from '@/copy/pt-BR';
import { ExpandedScreen } from '@/features/expanded/ExpandedScreen';
import { GROUPED_IDS } from '@/features/expanded/SensorGroups';
import type { ObdViewState } from '@/obd/ObdService';

import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import { allowsExpandedReal } from '@/vehicle/expandedCar';
import { addCar } from '@/vehicle/vehicle';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  useFocusEffect: () => undefined,
}));
jest.mock('@/features/shared/navigation', () => ({ useGoBack: () => jest.fn() }));
let mockState: ObdViewState;
const mockRead = jest.fn<Promise<ExpandedOutcome | null>, [string]>();
const mockService = {
  getState: () => mockState,
  readExpanded: mockRead,
  cancel: jest.fn(),
};
jest.mock('@/obd/ObdProvider', () => ({
  useObd: () => ({ state: mockState, service: mockService }),
}));

beforeEach(() => {
  setPreferencesForTests(new MemoryPreferences());
  mockRead.mockReset().mockResolvedValue({ status: 'MOVING' });
  mockState = {
    mode: 'LIVE',
    origin: 'REAL',
    connection: {
      step: 'READY',
      device: { id: 'scanner', name: 'OBD' },
      capabilities: {
        protocol: 'CAN',
        supportedRequests: [],
        pidSupport: { queriedBases: [0, 32, 64], advertised: [10, 92] },
        expandedPilot: { status: 'MAP_VERIFIED', candidateIds: ['ENGINE_OIL_TEMP'] },
      },
    },
    diagnostic: { status: 'IDLE' },
    lastResult: null,
    live: { status: 'IDLE' },
    clear: { status: 'IDLE' },
    adapter: null,
  };
});

const tap = (id: string) => fireEvent.press(screen.getByTestId(id));

it('os 17 parâmetros aparecem, cada um em um grupo só', () => {
  expect([...GROUPED_IDS].sort()).toEqual([...EXPANDED_PID_IDS].sort());
});

it('o resumo conta só o que a central anuncia e não inventa zero sem mapa', async () => {
  const view = await render(<ExpandedScreen />);
  expect(screen.getByTestId('expanded-gauge')).toHaveTextContent(/^2/);
  await view.unmount();
  mockState = { ...mockState, connection: { step: 'IDLE' } };
  await render(<ExpandedScreen />);
  expect(screen.getByTestId('expanded-gauge')).toHaveTextContent(/^—/);
});

describe('pré-validação dos PIDs no app', () => {
  it('mostra o candidato real sem oferecer leitura física nem acionar o serviço', async () => {
    await render(<ExpandedScreen />);
    expect(screen.getByTestId('expanded-pilot-readiness')).toHaveTextContent(
      copy.expanded.pilotCount(1, 17),
      { exact: false },
    );
    await tap('expanded-ENGINE_OIL_TEMP');
    expect(screen.getByTestId('expanded-detail-ENGINE_OIL_TEMP')).toHaveTextContent(
      copy.expanded.pilotCandidate,
      { exact: false },
    );
    await tap('expanded-FUEL_PRESSURE_GAUGE');
    expect(screen.getByTestId('expanded-detail-FUEL_PRESSURE_GAUGE')).toHaveTextContent(
      copy.expanded.pilotBlocked,
      { exact: false },
    );
    expect(screen.queryByRole('button', { name: copy.expanded.test })).toBeNull();
    expect(mockRead).not.toHaveBeenCalled();
  });
  it('permite ensaiar apenas o candidato elegível na simulação', async () => {
    mockState = { ...mockState, origin: 'SIMULATED' };
    await render(<ExpandedScreen />);
    expect(screen.queryByText(copy.expanded.pilotSafety)).toBeNull();
    await tap('expanded-FUEL_PRESSURE_GAUGE');
    expect(screen.queryByRole('button', { name: copy.expanded.test })).toBeNull();
    await tap('expanded-ENGINE_OIL_TEMP');
    expect(screen.getAllByRole('button', { name: copy.expanded.test })).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: copy.expanded.test }));
    expect(mockRead).toHaveBeenCalledTimes(1);
    expect(mockRead).toHaveBeenCalledWith('ENGINE_OIL_TEMP');
    expect(screen.getByText(copy.expanded.results.MOVING)).toBeTruthy();
  });

  describe('ADR 0104: scanner real', () => {
    const useCar = (model: string) =>
      addCar({
        make: 'Kia',
        model,
        year: 2011,
        engine: '1.6',
        transmission: 'AUTOMATIC',
        fuel: 'GASOLINE',
      });
    const done = (id: string, status: 'OK' | 'TIMEOUT') =>
      ({
        status: 'DONE',
        id,
        reading:
          status === 'OK'
            ? { status, value: 88, unit: 'celsius', kind: 'MEASURED', origin: 'REAL', at: 1 }
            : { status, origin: 'REAL', at: 1 },
      }) as ExpandedOutcome;
    beforeEach(() => {
      if (mockState.connection.step !== 'READY') throw new Error('conexão');
      mockState = {
        ...mockState,
        connection: {
          ...mockState.connection,
          capabilities: {
            ...mockState.connection.capabilities,
            expandedPilot: {
              status: 'MAP_VERIFIED',
              candidateIds: ['ENGINE_OIL_TEMP', 'FUEL_PRESSURE_GAUGE'],
            },
          },
        },
      };
    });
    afterEach(() => {
      delete process.env.EXPO_PUBLIC_CARCHECK_STORE;
    });

    it('no Cerato, lê todos os oferecidos com um toque e mostra os valores', async () => {
      useCar('Cerato');
      mockRead.mockImplementation((id) => Promise.resolve(done(id, 'OK')));
      await render(<ExpandedScreen />);
      expect(mockRead).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByTestId('expanded-confirm-car-yes'));
      await fireEvent.press(screen.getByTestId('expanded-read-all'));
      expect(mockRead).toHaveBeenCalledTimes(2);
      expect(screen.getAllByText('88,0 °C')).toHaveLength(2);
    });

    it('na Amarok 2012, a confirmação diz o nome do carro e só lê os oferecidos', async () => {
      addCar({
        make: 'VOLKSWAGEN',
        model: 'AMAROK',
        year: 2012,
        engine: '2.0',
        transmission: 'MANUAL',
        fuel: 'DIESEL',
      });
      mockRead.mockImplementation((id) => Promise.resolve(done(id, 'OK')));
      await render(<ExpandedScreen />);
      expect(screen.getByText(/AMAROK 2012\?$/i)).toBeTruthy();
      expect(screen.queryByTestId('expanded-read-all')).toBeNull();
      await fireEvent.press(screen.getByTestId('expanded-confirm-car-yes'));
      await fireEvent.press(screen.getByTestId('expanded-read-all'));
      expect(mockRead.mock.calls).toEqual([['ENGINE_OIL_TEMP'], ['FUEL_PRESSURE_GAUGE']]);
    });

    it('só o Cerato e a Amarok 2012 estão liberados, e nunca na versão da loja', () => {
      const car = (make: string, model: string, year: number) => ({ make, model, year });
      const amarok = car('VW', 'Amarok Trendline', 2012);
      expect(allowsExpandedReal(amarok)).toBe(true);
      expect(allowsExpandedReal(car('Kia', 'Cerato', 2011))).toBe(true);
      for (const other of [
        car('Volkswagen', 'Amarok', 2011),
        car('Volkswagen', 'Amarok', 2013),
        car('Volkswagen', 'Gol', 2012),
        car('Kia', 'Amarok', 2012),
        car('Volkswagen', 'Cerato', 2012),
      ])
        expect(allowsExpandedReal(other)).toBe(false);
      expect(allowsExpandedReal(null)).toBe(false);
      process.env.EXPO_PUBLIC_CARCHECK_STORE = '1';
      expect(allowsExpandedReal(amarok)).toBe(false);
    });

    it('não lê nada antes de a pessoa confirmar o carro, e pede de novo ao reconectar', async () => {
      useCar('Cerato');
      const view = await render(<ExpandedScreen />);
      expect(screen.queryByTestId('expanded-read-all')).toBeNull();
      await tap('expanded-ENGINE_OIL_TEMP');
      expect(screen.queryByRole('button', { name: copy.expanded.readOne })).toBeNull();
      await fireEvent.press(screen.getByTestId('expanded-confirm-car-yes'));
      expect(screen.getByTestId('expanded-read-all')).toBeTruthy();
      mockState = { ...mockState, connection: { ...mockState.connection } };
      await view.rerender(<ExpandedScreen />);
      expect(screen.queryByTestId('expanded-read-all')).toBeNull();
      expect(screen.getByTestId('expanded-confirm-car')).toBeTruthy();
      expect(mockRead).not.toHaveBeenCalled();
    });

    it('para a sequência no primeiro problema', async () => {
      useCar('Cerato');
      mockRead.mockImplementation((id) => Promise.resolve(done(id, 'TIMEOUT')));
      await render(<ExpandedScreen />);
      await fireEvent.press(screen.getByTestId('expanded-confirm-car-yes'));
      await fireEvent.press(screen.getByTestId('expanded-read-all'));
      expect(mockRead).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('expanded-detail-ENGINE_OIL_TEMP')).toBeTruthy();
    });

    it('os cuidados de segurança ficam à vista sem tocar em nada', async () => {
      useCar('Cerato');
      await render(<ExpandedScreen />);
      for (const step of Object.values(copy.expanded.safetySteps))
        expect(screen.getByText(step)).toBeTruthy();
      expect(screen.getByText(copy.expanded.safetyCheck)).toBeTruthy();
    });

    it('outro carro e a versão da loja não têm botão de leitura', async () => {
      useCar('Sportage');
      const first = await render(<ExpandedScreen />);
      expect(screen.queryByTestId('expanded-confirm-car')).toBeNull();
      expect(screen.queryByTestId('expanded-read-all')).toBeNull();
      await tap('expanded-ENGINE_OIL_TEMP');
      expect(screen.queryByRole('button', { name: copy.expanded.readOne })).toBeNull();
      await first.unmount();
      useCar('Cerato');
      process.env.EXPO_PUBLIC_CARCHECK_STORE = '1';
      await render(<ExpandedScreen />);
      expect(screen.queryByTestId('expanded-read-all')).toBeNull();
    });
  });
});
