import type { DiagnosticResult, Reading } from '@carcheck/obd-core';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { copy } from '@/copy/pt-BR';
import { ThemeProvider } from '@/design-system/theme';
import { checksTrend, liveReading, trendStats } from '@/features/analysis/analysis';
import { AnalysisScreen } from '@/features/analysis/AnalysisScreen';
import { HomeScreen } from '@/features/home/HomeScreen';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

const mockPush = jest.fn();
const mockLive = jest.fn();
let mockParams: { foco?: string } = {};
let mockState: unknown;
let mockResults: DiagnosticResult[] = [];

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: mockPush }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => undefined,
  Redirect: () => null,
}));
jest.mock('@/obd/ObdProvider', () => ({ useObd: () => ({ state: mockState, service: {} }) }));
jest.mock('@/obd/useLiveWhileFocused', () => ({
  useLiveWhileFocused: (_: unknown, on: boolean) => mockLive(on),
}));
jest.mock('@/history/HistoryProvider', () => ({
  useHistory: () => ({ entries: mockResults.map((result) => ({ id: result.id, result })) }),
}));
jest.mock('@/autoConnect/AutoConnectProvider', () => ({
  useAutoConnect: () => ({ status: { status: 'OFF' }, retry: () => undefined }),
}));
jest.mock('@/features/shared/navigation', () => ({ useGoBack: () => jest.fn() }));

const ok = (value: number, unit: 'celsius' | 'volt'): Reading<number> => ({
  status: 'OK',
  value,
  unit,
  kind: 'MEASURED',
  at: 1,
  origin: 'REAL',
  ecu: '7E8',
  raw: '',
});
const NO_DATA: Reading<number> = { status: 'NO_DATA', at: 1, origin: 'REAL' };

const check = (
  id: string,
  coolant: number | null,
  { volts = 14.1, codes = [], origin = 'REAL' }: { volts?: number; codes?: string[]; origin?: string } = {}, // prettier-ignore
) =>
  ({
    id,
    origin,
    startedAt: 1,
    finishedAt: 1_700_000_000_000,
    readings: {
      COOLANT_TEMP: coolant === null ? NO_DATA : ok(coolant, 'celsius'),
      CONTROL_MODULE_VOLTAGE: ok(volts, 'volt'),
    },
    batteryVoltage: NO_DATA,
    mil: { status: 'OK', value: { on: codes.length > 0 } },
    readiness: NO_DATA,
    assessment: {
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
      severity: codes.length ? 'ATTENTION' : 'NO_CODES_DETECTED',
    },
    dtcs: codes.map((code) => ({ code, system: 'P', states: ['STORED'], ecu: null })),
  }) as unknown as DiagnosticResult;

const state = (step: string, live: object = { status: 'IDLE' }) => ({
  connection: { step },
  origin: 'REAL',
  live,
  purchaseInspection: null,
});
const show = (ui: React.ReactElement) => render(<ThemeProvider>{ui}</ThemeProvider>);

beforeEach(() => {
  const prefs = new MemoryPreferences();
  prefs.set('onboarding.done', '1');
  setPreferencesForTests(prefs);
  mockPush.mockClear();
  mockLive.mockClear();
  mockParams = {};
  mockResults = [];
  mockState = state('IDLE');
});

describe('Início', () => {
  it('o anel e o cartão levam ao Raio-X; os alertas não ficam mais na tela', async () => {
    await show(<HomeScreen />);
    await fireEvent.press(screen.getByTestId('home-hero-xray'));
    expect(mockPush).toHaveBeenLastCalledWith('/raio-x');
    await fireEvent.press(screen.getByTestId('home-xray'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/raio-x',
      params: { modo: 'explore' },
    });
    expect(screen.queryByTestId('home-alerts')).toBeNull();
    expect(screen.queryByTestId('home-alerts-none')).toBeNull();
  });

  it('motor, bateria e falhas abrem a análise da parte tocada', async () => {
    mockResults = [check('a', 91, { codes: ['P0301'] })];
    await show(<HomeScreen />);
    for (const [id, foco] of [
      ['home-coolant', 'engine'],
      ['home-voltage', 'battery'],
      ['home-faults', 'faults'],
    ] as const) {
      await fireEvent.press(screen.getByTestId(id));
      expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/analise', params: { foco } });
    }
  });

  it('sem verificação: traço e "Não lido", nunca zero nem "Normal"', async () => {
    await show(<HomeScreen />);
    for (const id of ['home-coolant', 'home-voltage', 'home-faults']) {
      expect(screen.getByTestId(id)).toHaveTextContent(/—/);
      expect(screen.getByTestId(id)).toHaveTextContent(/Não lido/);
    }
  });
});

describe('Análise do carro', () => {
  it('motor: última verificação, gráfico só com leituras válidas e atalhos', async () => {
    mockParams = { foco: 'engine' };
    mockResults = [check('c', 115), check('b', null), check('a', 90)];
    await show(<AnalysisScreen />);
    expect(screen.getByTestId('analysis-engine')).toHaveTextContent(/115/);
    expect(screen.getByTestId('analysis-chip')).toHaveTextContent(/Alta/);
    expect(screen.getByTestId('analysis-when')).toHaveTextContent(/Última verificação/);
    expect(screen.getByTestId('analysis-trend')).toHaveTextContent(/90/);
    expect(mockLive).toHaveBeenLastCalledWith(false);
    await fireEvent.press(screen.getByTestId('analysis-xray'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/raio-x',
      params: { peca: 'radiator' },
    });
  });

  it('com o scanner conectado, mostra o valor de agora e diz que é ao vivo', async () => {
    mockParams = { foco: 'battery' };
    mockResults = [check('a', 90, { volts: 12.4 })];
    mockState = state('READY', {
      status: 'RUNNING',
      snapshot: { at: 1, readings: { CONTROL_MODULE_VOLTAGE: ok(14.3, 'volt') } },
    });
    await show(<AnalysisScreen />);
    expect(mockLive).toHaveBeenLastCalledWith(true);
    expect(screen.getByTestId('analysis-battery')).toHaveTextContent(/14,3/);
    expect(screen.getByTestId('analysis-when')).toHaveTextContent(/ao vivo/);
  });

  it('falhas: lista os códigos; sem código, avisa que não é garantia', async () => {
    mockParams = { foco: 'faults' };
    mockResults = [check('a', 90, { codes: ['P0301'] })];
    const view = await show(<AnalysisScreen />);
    await fireEvent.press(screen.getByTestId('analysis-code-P0301'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/falha/[codigo]',
      params: { codigo: 'P0301' },
    });
    await view.unmount();
    mockResults = [check('b', 90)];
    await show(<AnalysisScreen />);
    expect(screen.getByText(copy.analysis.noFaultsNote)).toBeTruthy();
  });

  it('sem nenhuma verificação convida a verificar', async () => {
    mockParams = { foco: 'faults' };
    await show(<AnalysisScreen />);
    expect(screen.getByTestId('analysis-empty')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('analysis-check'));
    expect(mockPush).toHaveBeenLastCalledWith('/conexao');
  });

  it('durante a pré-compra não lê o carro do scanner', async () => {
    mockParams = { foco: 'engine' };
    mockState = { ...state('READY'), purchaseInspection: { requestAt: 1 } };
    await show(<AnalysisScreen />);
    expect(mockLive).toHaveBeenLastCalledWith(false);
  });

  it('o gráfico não mistura verificação simulada com real, e lacuna não vira zero', () => {
    const list = [check('c', 92), check('b', null), check('x', 50, { origin: 'SIMULATED' }), check('a', 88)]; // prettier-ignore
    expect(checksTrend(list, 'COOLANT_TEMP').map((p) => p.value)).toEqual([88, null, 92]);
    expect(trendStats(checksTrend(list, 'COOLANT_TEMP'))).toEqual({
      min: 88,
      max: 92,
      average: 90,
    });
    expect(trendStats([{ value: 90 }])).toBeNull();
    const stale = { status: 'STALE', lastValue: 90, unit: 'celsius' } as Reading<number>;
    expect(
      liveReading({ at: 1, readings: { COOLANT_TEMP: stale } }, 'COOLANT_TEMP'),
    ).toBeUndefined();
  });
});
