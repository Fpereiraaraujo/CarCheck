import type { XrayState } from '@carcheck/car-xray';
import type { DiagnosticResult, LiveSnapshot, Reading } from '@carcheck/obd-core';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/design-system/theme';
import { XrayScreen } from '@/features/xray/XrayScreen';
import type { LiveState } from '@/obd/ObdService';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

/** Tela do Raio-X com o desenho 3D disponível; a cena em si é testada em `packages/car-xray`. */

let mockState: Record<string, unknown>;
let mockParams: Record<string, string> = {};
let mockEntries: unknown[] = [];
let mockAlerts: unknown[] = [];
let mockGarage: unknown;
const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockLive = jest.fn();
const mockExtras = jest.fn();
/** Qualquer chamada direta ao serviço do scanner por esta tela é um erro. */
const mockService = new Proxy({}, { get: (_, key) => mockTouch(String(key)) });
const mockTouch = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: mockNavigate }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (f: () => unknown) => jest.requireActual('react').useEffect(f, [f]),
}));
let mockScene: XrayState;
jest.mock('@/features/xray/XrayStage', () => ({
  canDraw3d: () => true,
  XrayStage: ({ state: scene }: { state: XrayState }) => {
    mockScene = scene;
    return null;
  },
}));
jest.mock('@/obd/ObdProvider', () => ({
  useObd: () => ({ state: mockState, service: mockService }),
}));
jest.mock('@/obd/useLiveWhileFocused', () => ({
  useLiveWhileFocused: (_: unknown, on: boolean) => mockLive(on),
  useLiveExtrasWhileFocused: (_: unknown, list: unknown) => mockExtras(list),
}));
jest.mock('@/history/HistoryProvider', () => ({ useHistory: () => ({ entries: mockEntries }) }));
jest.mock('@/alerts/store', () => ({ useAlertsState: () => ({ alerts: mockAlerts }) }));
jest.mock('@/vehicle/vehicle', () => ({
  ...jest.requireActual('@/vehicle/vehicle'),
  useGarage: () => mockGarage,
}));
jest.mock('@/features/shared/navigation', () => ({ useGoBack: () => jest.fn() }));

const ok = (value: number, unit: 'rpm' | 'celsius' | 'km/h' = 'rpm'): Reading<number> => ({
  status: 'OK',
  value,
  unit,
  kind: 'MEASURED',
  at: 1,
  origin: 'REAL',
  ecu: '7E8',
  raw: '',
});
const snapshot: LiveSnapshot = {
  at: 1,
  readings: { ENGINE_RPM: ok(812), COOLANT_TEMP: ok(91, 'celsius'), VEHICLE_SPEED: ok(0, 'km/h') },
};
const result = (codes: string[], over: object = {}) =>
  ({
    id: 'r1',
    origin: 'REAL',
    finishedAt: Date.now(),
    readings: {},
    assessment: { completeness: 'COMPLETE', milOnWithoutCodes: false },
    context: { vehicleId: 'car' },
    dtcs: codes.map((code) => ({ code, system: 'P', states: ['STORED'], ecu: null })),
    ...over,
  }) as unknown as DiagnosticResult;
const state = (live: LiveState, lastResult: DiagnosticResult | null = null, step = 'READY') => ({
  connection: { step, capabilities: { supportedRequests: ['MAF_FLOW', 'INTAKE_AIR_TEMP'] } },
  origin: 'REAL',
  live,
  lastResult,
  purchaseInspection: null,
});
const show = () =>
  render(
    <ThemeProvider>
      <XrayScreen />
    </ThemeProvider>,
  );
const tap = (id: string) => fireEvent.press(screen.getByTestId(id));

beforeEach(() => {
  setPreferencesForTests(new MemoryPreferences());
  mockParams = {};
  mockEntries = [];
  mockAlerts = [];
  mockGarage = {
    activeId: 'car',
    cars: [{ id: 'car', make: 'Kia', model: 'Cerato', year: 2011, nickname: '' }],
  };
  jest.clearAllMocks();
});
afterEach(() => {
  // Nenhum modo fala com o scanner fora da leitura compartilhada do Ao vivo.
  expect(mockTouch).not.toHaveBeenCalled();
});

describe('botões do desenho', () => {
  it('com uma falha aberta, todos continuam na tela e os sistemas dão lugar ao desenho', async () => {
    mockParams = { modo: 'live' };
    mockState = state({ status: 'RUNNING', snapshot }, result(['P0303']));
    await show();
    expect(screen.getByTestId('xray-system-all')).toBeTruthy();
    await tap('xray-list-toggle');
    await tap('xray-item-cyl3');
    for (const id of ['recenter', 'view-engine', 'explode', 'shell', 'sound'])
      expect(screen.getByTestId(`xray-${id}`)).toBeTruthy();
    expect(screen.queryByTestId('xray-system-all')).toBeNull();
    await tap('xray-sound');
    expect(mockScene.sound).toBe(true);
  });

  it('"Centralizar" solta a peça e volta ao carro inteiro, sem perder a falha acesa', async () => {
    mockParams = { codigo: 'P0303' };
    mockState = state({ status: 'IDLE' }, result(['P0303']));
    await show();
    expect(mockScene.focus).toBe('cyl3');
    const before = mockScene.recenter;
    await tap('xray-recenter');
    expect(mockScene).toMatchObject({
      focus: null,
      system: null,
      view: 'car',
      exploded: false,
      recenter: before + 1,
    });
    expect(mockScene.faults).toContain('cyl3');
    expect(screen.queryByTestId('xray-part')).toBeNull();
  });

  it('andando, os botões somem e o desenho segue as leituras', async () => {
    mockParams = { modo: 'live' };
    mockState = state({
      status: 'RUNNING',
      snapshot: { at: 1, readings: { ...snapshot.readings, VEHICLE_SPEED: ok(40, 'km/h') } },
    });
    await show();
    expect(screen.queryByTestId('xray-recenter')).toBeNull();
    expect(mockScene.rpm).toBe(812);
    expect(mockScene.sound).toBe(false);
  });
});
