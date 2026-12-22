import type { DiagnosticResult, LiveSnapshot, Reading } from '@carcheck/obd-core';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { copy } from '@/copy/pt-BR';
import { ThemeProvider } from '@/design-system/theme';
import { XrayScreen } from '@/features/xray/XrayScreen';
import { parseXrayEvent } from '@/features/xray/XrayStage';
import { buildXrayState, xrayFaults, xrayReadings } from '@/features/xray/xrayView';
import type { LiveState } from '@/obd/ObdService';

let mockState: unknown;
let mockParams: Record<string, string> = {};
let mockEntries: unknown[] = [];
const mockPush = jest.fn();
const mockLive = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (f: () => unknown) => jest.requireActual('react').useEffect(f, [f]),
}));
jest.mock('@/obd/ObdProvider', () => ({ useObd: () => ({ state: mockState, service: {} }) }));
jest.mock('@/obd/useLiveWhileFocused', () => ({
  useLiveWhileFocused: (_: unknown, on: boolean) => mockLive(on),
}));
jest.mock('@/history/HistoryProvider', () => ({ useHistory: () => ({ entries: mockEntries }) }));
jest.mock('@/features/shared/navigation', () => ({ useGoBack: () => jest.fn() }));

const ok = (value: number, unit: 'rpm' | 'celsius' = 'rpm'): Reading<number> => ({
  status: 'OK',
  value,
  unit,
  kind: 'MEASURED',
  at: 1,
  origin: 'SIMULATED',
  ecu: '7E8',
  raw: '',
});
const snapshot: LiveSnapshot = {
  at: 1,
  readings: { ENGINE_RPM: ok(812), COOLANT_TEMP: ok(91, 'celsius') },
};
const result = (...codes: string[]) =>
  ({
    id: 'r1',
    origin: 'SIMULATED',
    dtcs: codes.map((code) => ({ code, system: 'P', states: ['STORED'], ecu: null })),
  }) as unknown as DiagnosticResult;
const state = (live: LiveState, lastResult: DiagnosticResult | null = null) => ({
  connection: { step: 'READY' },
  origin: 'SIMULATED',
  live,
  lastResult,
});
const show = () =>
  render(
    <ThemeProvider>
      <XrayScreen />
    </ThemeProvider>,
  );
const ui = { focus: null, view: 'car', exploded: false, sound: false, paused: false } as const;

beforeEach(() => {
  mockParams = {};
  mockEntries = [];
  jest.clearAllMocks();
});

describe('Raio-X: estado da cena', () => {
  it('leitura ausente ou antiga chega como null, nunca zero', () => {
    const stale = { status: 'STALE', lastValue: 90, unit: 'celsius' } as Reading<number>;
    const s = buildXrayState(xrayFaults(null), { COOLANT_TEMP: stale }, ui);
    expect([s.rpm, s.coolantC, s.volts, s.fuelPct]).toEqual([null, null, null, null]);
  });

  it('com o carro andando não usa leitura nenhuma', () => {
    expect(xrayReadings({ status: 'PAUSED_MOVING', snapshot, resuming: true })).toEqual({});
    expect(xrayReadings({ status: 'RUNNING', snapshot })).toBe(snapshot.readings);
  });

  it('junta as peças dos códigos e separa os que não têm peça', () => {
    const f = xrayFaults(result('P0303', 'P0420', 'P1326'));
    expect(f.parts).toEqual(['cyl3', 'catalyst', 'o2Rear']);
    expect(f.unmapped).toEqual(['P1326']);
    expect(buildXrayState(f, {}, ui).misfire).toEqual([3]);
  });

  it('só aceita mensagens conhecidas do desenho', () => {
    expect(parseXrayEvent('{"type":"part","part":"cyl3"}')).toEqual({ type: 'part', part: 'cyl3' });
    expect(parseXrayEvent('{"type":"part","part":"xyz"}')).toBeNull();
    expect(parseXrayEvent('{"type":"outra"}')).toBeNull();
    expect(parseXrayEvent('não é json')).toBeNull();
  });
});

describe('Raio-X: tela', () => {
  it('lê ao vivo, mostra os números e diz que o movimento segue o motor', async () => {
    mockState = state({ status: 'RUNNING', snapshot });
    await show();
    expect(mockLive).toHaveBeenCalledWith(true);
    expect(screen.getByTestId('xray-rpm')).toHaveTextContent(/812/);
    expect(screen.getByTestId('xray-volts')).toHaveTextContent(/—/);
    expect(screen.getByTestId('xray-motion')).toHaveTextContent(copy.xray.motionLive);
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();
  });

  it('andando: pausa, sem números', async () => {
    mockState = state({ status: 'PAUSED_MOVING', snapshot, resuming: true });
    await show();
    expect(screen.getByText(copy.live.pausedTitle)).toBeTruthy();
    expect(screen.getByTestId('xray-rpm')).toHaveTextContent(/—/);
    expect(screen.getByTestId('xray-motion')).toHaveTextContent(copy.xray.motionIllustrative);
  });

  it('aberta por um código, já mostra a peça e leva à explicação', async () => {
    mockParams = { codigo: 'P0303' };
    mockState = state({ status: 'IDLE' }, result('P0303'));
    await show();
    expect(screen.getByTestId('xray-part')).toHaveTextContent('Cilindro 3');
    expect(screen.getByText(copy.xray.whereNote)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('xray-open-P0303'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/falha/[codigo]',
      params: { codigo: 'P0303' },
    });
  });

  it('verificação do histórico não liga a leitura nem mistura números de agora', async () => {
    mockParams = { verificacao: 'v1' };
    mockEntries = [{ id: 'v1', result: result('P0420') }];
    mockState = state({ status: 'RUNNING', snapshot }, result('P0303'));
    await show();
    expect(mockLive).toHaveBeenCalledWith(false);
    expect(screen.queryByTestId('xray-rpm')).toBeNull();
    expect(screen.getByTestId('xray-code-P0420')).toBeTruthy();
    expect(screen.queryByTestId('xray-code-P0303')).toBeNull();
  });

  it('exemplos: faixa própria, não lê o carro e não abre falha de verdade', async () => {
    mockState = state({ status: 'RUNNING', snapshot }, result('P0420'));
    await show();
    await fireEvent.press(screen.getByTestId('xray-examples'));
    expect(screen.getByTestId('xray-example-banner')).toHaveTextContent(copy.xray.exampleBanner);
    expect(mockLive).toHaveBeenLastCalledWith(false);
    expect(screen.getByTestId('xray-part')).toHaveTextContent('Cilindro 3');
    expect(screen.queryByTestId('xray-open-P0303')).toBeNull();
    expect(screen.getByTestId('xray-motion')).toHaveTextContent(copy.xray.motionIllustrative);
    await fireEvent.press(screen.getByTestId('xray-example-leave'));
    expect(screen.queryByTestId('xray-example-banner')).toBeNull();
    expect(screen.getByTestId('xray-code-P0420')).toBeTruthy();
    expect(mockLive).toHaveBeenLastCalledWith(true);
  });

  it('build sem o WebView continua útil: aviso no lugar do desenho e lista de peças', async () => {
    mockState = state({ status: 'IDLE' }, result('P0303', 'P1326'));
    await show();
    expect(screen.getByTestId('xray-unavailable')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('xray-code-P0303'));
    expect(screen.getByTestId('xray-part')).toHaveTextContent('Cilindro 3');
  });
});
