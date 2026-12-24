import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ExpandedOutcome } from '@carcheck/obd-core';
import { copy } from '@/copy/pt-BR';
import { ExpandedScreen } from '@/features/expanded/ExpandedScreen';
import type { ObdViewState } from '@/obd/ObdService';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  useFocusEffect: () => undefined,
}));
jest.mock('@/features/shared/navigation', () => ({ useGoBack: () => jest.fn() }));
let mockState: ObdViewState;
const mockRead = jest.fn<Promise<ExpandedOutcome | null>, [string]>();
const mockService = {
  getState: () => mockState,
  readExpandedSimulation: mockRead,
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

describe('pré-validação dos PIDs no app', () => {
  it('mostra o candidato real sem oferecer leitura física nem acionar o serviço', async () => {
    await render(<ExpandedScreen />);
    expect(screen.getByTestId('expanded-pilot-readiness')).toHaveTextContent(
      copy.expanded.pilotCount(1, 17),
      { exact: false },
    );
    expect(screen.getByTestId('expanded-ENGINE_OIL_TEMP')).toHaveTextContent(
      copy.expanded.pilotCandidate,
      { exact: false },
    );
    expect(screen.getByTestId('expanded-FUEL_PRESSURE_GAUGE')).toHaveTextContent(
      copy.expanded.pilotBlocked,
      { exact: false },
    );
    expect(screen.queryByRole('button', { name: copy.expanded.test })).toBeNull();
    expect(mockRead).not.toHaveBeenCalled();
  });
  it('permite ensaiar apenas o candidato elegível na simulação', async () => {
    mockState = { ...mockState, origin: 'SIMULATED' };
    await render(<ExpandedScreen />);
    expect(screen.getAllByRole('button', { name: copy.expanded.test })).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: copy.expanded.test }));
    expect(mockRead).toHaveBeenCalledTimes(1);
    expect(mockRead).toHaveBeenCalledWith('ENGINE_OIL_TEMP');
    expect(screen.getByText(copy.expanded.results.MOVING)).toBeTruthy();
  });
});
