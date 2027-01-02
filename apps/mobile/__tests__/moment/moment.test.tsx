import type { DiagnosticResult, FreezeFrameOutcome } from '@carcheck/obd-core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { copy } from '@/copy/pt-BR';
import { ThemeProvider } from '@/design-system/theme';
import { momentSentence, momentSteps } from '@/features/moment/moment';
import { MomentScreen, momentShareText, STEP_MS } from '@/features/moment/MomentScreen';
import {
  forgetCarFreezes,
  forgetFreezes,
  frameOf,
  getFreezes,
  parseFreezeLog,
  recordFreeze,
} from '@/history/freezeLog';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

let mockState: Record<string, unknown>;
let mockOut: FreezeFrameOutcome | null = null;
let mockMoving = false;
const mockRead = jest.fn(() => Promise.resolve(mockOut));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  useLocalSearchParams: () => ({ verificacao: 'r1' }),
  useFocusEffect: (f: () => unknown) => jest.requireActual('react').useEffect(f, [f]),
}));
jest.mock('@/obd/ObdProvider', () => ({
  useObd: () => ({ state: mockState, service: { readFreezeFrame: mockRead } }),
}));
jest.mock('@/obd/useMoving', () => ({ useMoving: () => mockMoving }));
jest.mock('@/history/HistoryProvider', () => ({ useHistory: () => ({ entries: [] }) }));
jest.mock('@/features/shared/navigation', () => ({ useGoBack: () => jest.fn() }));

const result = {
  id: 'r1',
  origin: 'REAL',
  finishedAt: 1_000,
  context: { vehicleId: 'car' },
  dtcs: [{ code: 'P0301', system: 'P', states: ['STORED'], ecu: null }],
} as unknown as DiagnosticResult;
const values = { VEHICLE_SPEED: 64, ENGINE_RPM: 2350, COOLANT_TEMP: 41, ENGINE_LOAD: 62 };
const done = (dtc = 'P0301', origin: 'REAL' | 'SIMULATED' = 'REAL') =>
  ({ status: 'DONE', dtc, values, at: 5, origin }) as const;
const show = () =>
  render(
    <ThemeProvider>
      <MomentScreen />
    </ThemeProvider>,
  );

beforeEach(() => {
  setPreferencesForTests(new MemoryPreferences());
  mockState = {
    connection: { step: 'READY' },
    origin: 'REAL',
    live: { status: 'IDLE' },
    lastResult: result,
    purchaseInspection: null,
  };
  mockOut = null;
  mockMoving = false;
  jest.clearAllMocks();
});

describe('cenas da foto da falha', () => {
  it('conta só o que a central guardou, terminando no código', () => {
    expect(momentSteps('P0301', values, 'Cilindro 1').map((s) => [s.id, s.title])).toEqual([
      ['speed', '64 km/h'],
      ['engine', '2.350 rpm'],
      ['temperature', '41 °C'],
      ['fault', 'Código P0301 gravado'],
    ]);
    // Ausente não vira zero nem cena; zero de verdade é carro parado.
    expect(momentSteps('P0301', {}, null).map((s) => s.id)).toEqual(['fault']);
    expect(momentSteps('P0301', { VEHICLE_SPEED: 0 }, null)[0]?.title).toBe(copy.moment.stopped);
  });

  it('resume em uma frase', () => {
    expect(momentSentence(values)).toBe(
      'Quando a luz acendeu, o carro estava a 64 km/h, com o motor a 2.350 rpm e ainda frio (41 °C).',
    );
    expect(momentSentence({ VEHICLE_SPEED: 0 })).toBe(
      'Quando a luz acendeu, o carro estava parado.',
    );
    expect(momentSentence({ ENGINE_LOAD: 30 })).toBeNull();
  });
});

describe('foto guardada', () => {
  it('só entra na verificação com o mesmo código e origem', () => {
    expect(recordFreeze(result, done('P0420'))).toBe(false);
    expect(recordFreeze(result, done('P0301', 'SIMULATED'))).toBe(false);
    expect(frameOf(result, getFreezes())).toBeNull();
    expect(recordFreeze(result, done())).toBe(true);
    expect(frameOf(result, getFreezes())).toEqual({ dtc: 'P0301', values });
    expect(frameOf({ ...result, id: 'outra' }, getFreezes())).toBeNull();
  });

  it('sai com o carro ou com a verificação e lê sem confiar', () => {
    recordFreeze(result, done());
    forgetCarFreezes('outro');
    expect(getFreezes()).toHaveLength(1);
    forgetCarFreezes('car');
    expect(getFreezes()).toHaveLength(0);
    recordFreeze(result, done());
    forgetFreezes(['r1']);
    expect(getFreezes()).toHaveLength(0);
    expect(parseFreezeLog('lixo')).toEqual([]);
    expect(parseFreezeLog('[{"dtc":"P0301"},null,{"resultId":"a","dtc":"<b>","at":1}]')).toEqual(
      [],
    );
  });

  it('o texto do mecânico avisa quando é simulado', () => {
    const frame = { dtc: 'P0301', values };
    expect(momentShareText(result, frame)).not.toContain(copy.share.simulated);
    expect(momentShareText({ ...result, origin: 'SIMULATED' }, frame)).toContain(
      copy.share.simulated,
    );
    expect(momentShareText(result, frame)).toContain(copy.moment.caveat);
  });
});

describe('tela', () => {
  it('lê só no toque, guarda e passa as cenas sozinha', async () => {
    mockOut = done();
    await show();
    expect(mockRead).not.toHaveBeenCalled();
    jest.useFakeTimers();
    try {
      await fireEvent.press(screen.getByTestId('moment-read'));
      expect(screen.getByTestId('moment-player')).toBeTruthy();
      expect(getFreezes()).toHaveLength(1);
      await fireEvent.press(screen.getByTestId('moment-dot-0'));
      expect(screen.getByTestId('moment-speed')).toBeTruthy();
      await fireEvent.press(screen.getByTestId('moment-play'));
      for (const id of ['engine', 'temperature', 'fault']) {
        await act(() => jest.advanceTimersByTime(STEP_MS));
        expect(screen.getByTestId(`moment-${id}`)).toBeTruthy();
      }
    } finally {
      jest.useRealTimers();
    }
    expect(mockRead).toHaveBeenCalledTimes(1);
  });

  it('foto de outro código não é mostrada como desta verificação', async () => {
    mockOut = done('P0420');
    await show();
    await fireEvent.press(screen.getByTestId('moment-read'));
    expect(await screen.findByText(copy.moment.otherCode('P0420'))).toBeTruthy();
    expect(screen.queryByTestId('moment-player')).toBeNull();
  });

  it('verificação antiga, compra ou outra conexão não leem a central de agora', async () => {
    mockState = { ...mockState, purchaseInspection: { requestAt: 1, candidateId: 'c' } };
    await show();
    expect(screen.queryByTestId('moment-read')).toBeNull();
    expect(screen.getByText(copy.moment.tooLate)).toBeTruthy();
  });

  it('com o carro andando, a cena espera', async () => {
    recordFreeze(result, done());
    mockMoving = true;
    await show();
    expect(screen.getByText(copy.moment.movingTitle)).toBeTruthy();
    expect(screen.queryByTestId('moment-player')).toBeNull();
  });
});
