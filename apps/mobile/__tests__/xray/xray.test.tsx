import type { DiagnosticResult, LiveSnapshot, Reading } from '@carcheck/obd-core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { evaluateBattery, saveBatteryTest } from '@/battery/batteryTest';
import { copy } from '@/copy/pt-BR';
import { ThemeProvider } from '@/design-system/theme';
import { XrayScreen } from '@/features/xray/XrayScreen';
import type { LiveState } from '@/obd/ObdService';
import { MemoryPreferences, preferences, setPreferencesForTests } from '@/preferences/preferences';

/** Tela do Raio-X sem o WebView nativo: é também o caminho do desenho simples em 2D. */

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
const withSpeed = (kmh: number | null): LiveSnapshot => {
  const { VEHICLE_SPEED: _, ...rest } = snapshot.readings;
  return { at: 1, readings: kmh === null ? rest : { ...rest, VEHICLE_SPEED: ok(kmh, 'km/h') } };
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
const x = copy.xray;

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

describe('Diagnóstico', () => {
  it('lista falhas, estados e o que não está no desenho, sem ler o carro', async () => {
    mockState = state({ status: 'IDLE' }, result(['P0303', 'P1326']));
    await show();
    expect(mockLive).toHaveBeenLastCalledWith(false);
    expect(screen.getByTestId('xray-car')).toHaveTextContent(/Cerato/);
    expect(screen.getByTestId('xray-unmapped')).toHaveTextContent(/P1326/);
    expect(screen.getByTestId('xray-state-attention')).toHaveTextContent(new RegExp(x.systems.engine.short)); // prettier-ignore
    expect(screen.getByTestId('xray-state-otherModule')).toHaveTextContent(new RegExp(x.systems.chassis.short)); // prettier-ignore
    await tap('xray-code-P0303');
    expect(screen.getByTestId('xray-part')).toHaveTextContent(x.parts.cyl3.name);
    await tap('xray-open-P0303');
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/falha/[codigo]',
      params: { codigo: 'P0303' },
    });
  });

  it('pergunta rápida responde no celular; a IA só abre no toque', async () => {
    mockParams = { codigo: 'P0303' };
    mockState = state({ status: 'IDLE' }, result(['P0303']));
    await show();
    await tap('xray-ask-cost');
    expect(screen.getByTestId('xray-answer')).toHaveTextContent(x.ask.cost);
    expect(mockNavigate).not.toHaveBeenCalled();
    await tap('xray-ask-ai');
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/ia', params: { foco: 'part:cyl3' } });
  });

  it('verificação do histórico não liga a leitura nem mistura a de agora', async () => {
    mockParams = { verificacao: 'v1' };
    mockEntries = [{ id: 'v1', result: result(['P0420'], { id: 'v1' }) }];
    mockState = state({ status: 'RUNNING', snapshot }, result(['P0303']));
    await show();
    expect(mockLive).toHaveBeenLastCalledWith(false);
    expect(screen.getByTestId('xray-code-P0420')).toBeTruthy();
    expect(screen.queryByTestId('xray-code-P0303')).toBeNull();
  });

  it('carro em avaliação: outro nome, sem IA e sem os avisos do carro da pessoa', async () => {
    mockParams = { verificacao: 'v1', peca: 'radiator' };
    mockEntries = [
      { id: 'v1', result: result([], { id: 'v1', context: { purchaseRequestAt: 9 } }) },
    ];
    mockAlerts = [
      { carId: 'car', status: 'active', severity: 'critical', ruleId: 'temperature.high' },
    ];
    mockState = state({ status: 'IDLE' });
    await show();
    expect(screen.getByTestId('xray-car')).toHaveTextContent(new RegExp(x.purchaseCar));
    expect(screen.getByTestId('xray-part-state')).toHaveTextContent(x.states.clear);
    expect(screen.queryByTestId('xray-ask-ai')).toBeNull();
  });

  it('aviso crítico do carro em uso deixa a região vermelha, com texto', async () => {
    mockParams = { peca: 'radiator' };
    mockAlerts = [
      { carId: 'car', status: 'active', severity: 'critical', ruleId: 'temperature.high' },
    ];
    mockState = state({ status: 'IDLE' }, result([]));
    await show();
    expect(screen.getByTestId('xray-part-state')).toHaveTextContent(x.states.serious);
  });

  it('teste de bateria reprovado abre no Diagnóstico e aponta a bateria, mesmo sem verificação', async () => {
    saveBatteryTest({
      ...evaluateBattery([12.6], [9.1, 14.1, 14.1, 14.1]),
      at: Date.now(),
      origin: 'REAL',
      carId: 'car',
    });
    mockState = state({ status: 'IDLE' }, null, 'IDLE');
    await show();
    expect(screen.getByText(x.pointsTitle(1))).toBeTruthy();
    await tap('xray-finding-battery.crank');
    expect(screen.getByTestId('xray-part')).toHaveTextContent(x.parts.battery.name);
    expect(screen.getByTestId('xray-part-state')).toHaveTextContent(x.states.problem);
    expect(screen.getByTestId('xray-battery-fact')).toHaveTextContent(/9,1 V/);
    await tap('xray-open-battery.crank');
    expect(mockPush).toHaveBeenCalledWith('/bateria');
  });

  it('com a verificação sem código, o achado tira o "nenhuma falha" do título', async () => {
    saveBatteryTest({
      ...evaluateBattery([11.8], [9.1]),
      at: Date.now(),
      origin: 'REAL',
      carId: 'car',
    });
    mockState = state({ status: 'IDLE' }, result([]));
    await show();
    expect(screen.queryByText(x.noFaults)).toBeNull();
    expect(screen.getByText(x.pointsTitle(2))).toBeTruthy();
    expect(screen.getByTestId('xray-state-problem')).toHaveTextContent(new RegExp(x.systems.electrical.short)); // prettier-ignore
  });

  it('demonstração: verificação simulada mostra o teste simulado, nunca o real', async () => {
    const save = (origin: 'SIMULATED' | 'REAL', volts: number, at: number) =>
      saveBatteryTest({ ...evaluateBattery([12.6], [volts, 14.1, 14.1, 14.1]), at, origin, carId: 'car' }); // prettier-ignore
    save('SIMULATED', 9.1, Date.now() - 1000);
    save('REAL', 8.8, Date.now());
    mockParams = { verificacao: 'v1' };
    mockEntries = [{ id: 'v1', result: result([], { id: 'v1', origin: 'SIMULATED' }) }];
    mockState = state({ status: 'IDLE' }, null, 'IDLE');
    await show();
    expect(screen.getByTestId('xray-finding-battery.crank')).toHaveTextContent(/9,1 V/);
  });

  it('sem teste de bateria, a peça oferece fazer o teste', async () => {
    mockParams = { peca: 'battery' };
    mockState = state({ status: 'IDLE' }, result([]));
    await show();
    await tap('xray-test-battery');
    expect(mockPush).toHaveBeenCalledWith('/bateria');
  });

  it('sem verificação leva a verificar, sem afirmar nada', async () => {
    mockState = state({ status: 'IDLE' }, null, 'IDLE');
    mockParams = { modo: 'diagnostic' };
    await show();
    expect(screen.queryByTestId(/^xray-state-/)).toBeNull();
    await tap('xray-check');
    expect(mockPush).toHaveBeenCalledWith('/conexao');
  });
});

describe('Meu carro com o botão Ao vivo', () => {
  it('só dois lugares; ligar e desligar o Ao vivo mantém a peça aberta', async () => {
    mockState = state({ status: 'RUNNING', snapshot }, result(['P0303']));
    await show();
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(mockLive).toHaveBeenLastCalledWith(false);
    await tap('xray-code-P0303');
    await tap('xray-live-toggle');
    expect(mockLive).toHaveBeenLastCalledWith(true);
    expect(screen.getByTestId('xray-part')).toHaveTextContent(x.parts.cyl3.name);
    await tap('xray-live-toggle');
    expect(mockLive).toHaveBeenLastCalledWith(false);
    await tap('xray-sheet-close');
    expect(screen.queryByTestId('xray-part')).toBeNull();
    expect(screen.getByTestId('xray-code-P0303')).toBeTruthy();
  });

  it('na simulação não existe botão Ao vivo', async () => {
    mockParams = { modo: 'simulate' };
    mockState = state({ status: 'RUNNING', snapshot });
    await show();
    expect(screen.queryByTestId('xray-live-toggle')).toBeNull();
    expect(mockLive).toHaveBeenLastCalledWith(false);
  });
});

describe('Ao vivo', () => {
  beforeEach(() => {
    mockParams = { modo: 'live' };
  });

  it('lê pela sessão do app e só pede os extras da peça aberta', async () => {
    mockState = state({ status: 'RUNNING', snapshot });
    await show();
    expect(mockLive).toHaveBeenLastCalledWith(true);
    expect(mockExtras).toHaveBeenLastCalledWith([]);
    expect(screen.getByTestId('xray-reading-ENGINE_RPM')).toHaveTextContent(/812/);
    expect(screen.getByTestId('xray-reading-CONTROL_MODULE_VOLTAGE')).not.toHaveTextContent(/\d/);
    await tap('xray-list-toggle');
    await tap('xray-item-mafSensor');
    expect(mockExtras).toHaveBeenLastCalledWith(['MAF_FLOW', 'INTAKE_AIR_TEMP']);
  });

  it('andando: números seguem, sem trocar de modo e sem abrir peças', async () => {
    mockState = state({ status: 'RUNNING', snapshot: withSpeed(40) });
    await show();
    expect(screen.getByText(x.moving.title)).toBeTruthy();
    expect(screen.getByTestId('xray-reading-ENGINE_RPM')).toHaveTextContent(/812/);
    expect(screen.queryByTestId('xray-list-toggle')).toBeNull();
    await tap('xray-mode-simulate');
    expect(screen.queryByTestId('xray-simulation-banner')).toBeNull();
    await tap('xray-live-toggle');
    expect(mockLive).toHaveBeenLastCalledWith(true);
  });

  it('sem velocidade não assume que está parado: números sim, peças não', async () => {
    mockState = state({ status: 'RUNNING', snapshot: withSpeed(null) });
    await show();
    expect(screen.getByText(x.moving.noSpeedTitle)).toBeTruthy();
    expect(screen.getByTestId('xray-reading-ENGINE_RPM')).toHaveTextContent(/812/);
    expect(screen.queryByTestId('xray-list-toggle')).toBeNull();
  });

  it('sem scanner não lê nem repete valor antigo; reconectando, volta a ler', async () => {
    mockState = state({ status: 'IDLE' }, null, 'IDLE');
    const { rerender } = await show();
    expect(mockLive).toHaveBeenLastCalledWith(false);
    expect(screen.queryByTestId('xray-reading-ENGINE_RPM')).toBeNull();
    expect(screen.getByTestId('xray-connect')).toBeTruthy();
    mockState = state({ status: 'RUNNING', snapshot });
    await rerender(
      <ThemeProvider>
        <XrayScreen />
      </ThemeProvider>,
    );
    expect(mockLive).toHaveBeenLastCalledWith(true);
    expect(screen.getByTestId('xray-reading-ENGINE_RPM')).toHaveTextContent(/812/);
  });

  it('scanner em carro avaliado não usa as falhas do carro da pessoa', async () => {
    mockState = {
      ...state({ status: 'RUNNING', snapshot }, result(['P0420'])),
      purchaseInspection: { requestAt: 1 },
    };
    await show();
    await tap('xray-list-toggle');
    await tap('xray-item-catalyst');
    expect(screen.getByTestId('xray-part-state')).toHaveTextContent(x.states.notChecked);
    expect(screen.queryByTestId('xray-ask-ai')).toBeNull();
  });
});

describe('sem nada do carro, e simulação', () => {
  it('sem scanner nem verificação mostra só as peças, sem estado nem leitura', async () => {
    mockState = state({ status: 'IDLE' }, null, 'IDLE');
    await show();
    expect(screen.getByText(x.exploreTitle)).toBeTruthy();
    await tap('xray-list-toggle');
    await tap('xray-item-catalyst');
    expect(screen.getByTestId('xray-part')).toHaveTextContent(x.parts.catalyst.name);
    expect(screen.queryByTestId('xray-part-state')).toBeNull();
    expect(screen.queryByTestId('xray-ask-ai')).toBeNull();
    expect(mockLive).toHaveBeenLastCalledWith(false);
  });

  it('simulação: faixa fixa, não lê o carro, não abre falha, IA nem alerta', async () => {
    jest.useFakeTimers();
    try {
      mockState = state({ status: 'RUNNING', snapshot }, result(['P0420']));
      mockAlerts = [
        { carId: 'car', status: 'active', severity: 'critical', ruleId: 'temperature.high' },
      ];
      await show();
      await tap('xray-mode-simulate');
      expect(screen.getByTestId('xray-simulation-banner')).toHaveTextContent(
        'SIMULAÇÃO — DADOS FICTÍCIOS',
      );
      expect(mockLive).toHaveBeenLastCalledWith(false);
      expect(mockExtras).toHaveBeenLastCalledWith([]);
      expect(screen.queryByText(/812/)).toBeNull();
      await tap('xray-sim-misfire');
      expect(screen.getByTestId('xray-part')).toHaveTextContent(x.parts.cyl3.name);
      expect(screen.queryByTestId('xray-open-P0303')).toBeNull();
      expect(screen.queryByTestId('xray-ask-ai')).toBeNull();
      await fireEvent(screen.getByTestId('xray-rev'), 'pressIn');
      await act(async () => jest.advanceTimersByTime(3000));
      expect(screen.getAllByTestId('xray-reading-ENGINE_RPM')[0]).toHaveTextContent(/4[.,]?[0-9]{3}/); // prettier-ignore
      expect(screen.getByTestId('xray-simulation-banner')).toBeTruthy();
      await tap('xray-mode-car');
      expect(screen.queryByTestId('xray-simulation-banner')).toBeNull();
      expect(screen.getByTestId('xray-code-P0420')).toBeTruthy();
      expect(screen.queryByTestId('xray-code-P0303')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('não guarda nada da simulação no celular', async () => {
    const saved = new MemoryPreferences();
    const set = jest.spyOn(saved, 'set');
    setPreferencesForTests(saved);
    mockParams = { modo: 'simulate' };
    mockState = state({ status: 'IDLE' }, null, 'IDLE');
    await show();
    await tap('xray-sim-overheat');
    expect(set).not.toHaveBeenCalled();
  });
});

describe('ajustes e desenho simples', () => {
  it('sem o 3D continua útil: sistemas em 2D com estado em texto', async () => {
    mockState = state({ status: 'IDLE' }, result(['P0303']));
    await show();
    expect(screen.queryByTestId('xray-stage')).toBeNull();
    await tap('xray-flat-engine');
    await tap('xray-item-cyl3');
    expect(screen.getByTestId('xray-part-state')).toHaveTextContent(x.states.attention);
  });

  it('guarda o formato por carro', async () => {
    mockState = state({ status: 'IDLE' }, null, 'IDLE');
    await show();
    await tap('xray-settings');
    await fireEvent.press(screen.getByText(x.settings.cylinderOptions.three));
    expect(JSON.parse(preferences().get('xray.settings') ?? '{}').shapes).toEqual({
      car: { body: 'sedan', cylinders: 3, turbo: false },
    });
    await tap('xray-settings-done');
    await tap('xray-list-toggle');
    expect(screen.queryByTestId('xray-item-cyl4')).toBeNull();
  });
});

describe('tela deitada (multimídia)', () => {
  const dimensions = jest.spyOn(jest.requireActual('react-native'), 'useWindowDimensions');
  beforeEach(() => {
    dimensions.mockReturnValue({ width: 1024, height: 540, scale: 1, fontScale: 1 });
  });
  afterAll(() => dimensions.mockRestore());

  it('mostra carro e lista lado a lado, sem o painel que cobria os botões', async () => {
    mockState = state({ status: 'IDLE' }, null, 'IDLE');
    await show();
    expect(screen.getByTestId('xray-wide-car')).toBeTruthy();
    expect(screen.queryByTestId('xray-expand')).toBeNull();
    expect(screen.queryByTestId('xray-flat')).toBeNull();
    await tap('xray-wide-engine');
    await tap('xray-item-cyl3');
    await tap('xray-wide-back');
    await tap('xray-wide-back');
    expect(screen.getByTestId('xray-wide-fuel')).toBeTruthy();
  });

  it('o estado aparece em texto na lista e a falha continua no topo', async () => {
    mockState = state({ status: 'IDLE' }, result(['P0303']));
    await show();
    expect(screen.getByTestId('xray-code-P0303')).toBeTruthy();
    expect(screen.getByTestId('xray-wide-engine')).toHaveTextContent(
      new RegExp(x.states.attention),
    );
    expect(screen.queryByTestId(/^xray-state-/)).toBeNull();
  });

  it('ajustes têm título e o Pronto no alto, fora da rolagem', async () => {
    mockState = state({ status: 'IDLE' }, null, 'IDLE');
    await show();
    await tap('xray-settings');
    await tap('xray-settings-done');
    expect(screen.queryByText(x.settings.title)).toBeNull();
  });
});
