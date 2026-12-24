import type { ConnectionState } from '@carcheck/obd-core';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { copy } from '@/copy/pt-BR';
import { ThemeProvider } from '@/design-system/theme';
import { SafetyScreen } from '@/features/safety/SafetyScreen';
import { createSimulatedObdService } from '@/obd/createObdService';
import type { ObdService } from '@/obd/ObdService';
import { claimScanner, resetScannerClaimsForTests } from '@/obd/scannerLoops';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import { carPower } from '@/safety/engineState';
import { closeIfIdle, scannerInUse } from '@/safety/SafetyWatcher';
import {
  getSafetyLog,
  interruptionOf,
  MAX_SAFETY_EVENTS,
  parseSafetyLog,
  recordSafetyEvent,
  unstableScanner,
  UNSTABLE_WINDOW_MS,
} from '@/safety/safetyLog';

const mockDisconnect = jest.fn();
let mockVolts = 12.4;
jest.mock('@/obd/ObdProvider', () => ({
  useObd: () => ({
    state: {
      connection: { step: 'READY', device: { id: 'x', name: 'OBDII' }, capabilities: {} },
      origin: 'SIMULATED',
      diagnostic: { status: 'IDLE' },
      clear: { status: 'IDLE' },
    },
    service: {
      disconnect: mockDisconnect,
      readTripSample: () =>
        Promise.resolve({
          status: 'OK',
          sample: { at: 1, origin: 'SIMULATED', values: { ENGINE_RPM: 0, VEHICLE_SPEED: 0 } },
        }),
      readVoltage: () =>
        Promise.resolve({ status: 'OK', volts: mockVolts, at: 1, origin: 'SIMULATED' }),
    },
  }),
}));
jest.mock('@/features/shared/navigation', () => ({ useGoBack: () => jest.fn() }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

beforeEach(() => {
  setPreferencesForTests(new MemoryPreferences());
  resetScannerClaimsForTests();
  mockDisconnect.mockClear();
  mockVolts = 12.4;
});

const show = () =>
  render(
    <ThemeProvider>
      <SafetyScreen />
    </ThemeProvider>,
  );

describe('estado do carro', () => {
  it('rotação 0 só é "motor desligado" com velocidade lida e sem carga na bateria', () => {
    expect(carPower({ rpm: 0, speedKmh: 0, volts: 12.4 })).toBe('ENGINE_OFF');
    expect(carPower({ rpm: 0, speedKmh: 0, volts: 14.1 })).toBe('READY_TO_DRIVE');
    expect(carPower({ rpm: 0, speedKmh: undefined, volts: 12.4 })).toBe('UNKNOWN');
    expect(carPower({ rpm: undefined, speedKmh: 0, volts: 12.4 })).toBe('UNKNOWN');
    expect(carPower({ rpm: 800, speedKmh: 0, volts: 14.1 })).toBe('ENGINE_ON');
    expect(carPower({ rpm: 0, speedKmh: 20, volts: 14.1 })).toBe('MOVING');
  });
});

describe('registro de interrupções', () => {
  const ready: ConnectionState = {
    step: 'READY',
    device: { id: 'x', name: 'x' },
    capabilities: { protocol: null, supportedRequests: [] },
  };

  it('só conta queda de conexão que estava pronta', () => {
    const off = { step: 'ERROR', code: 'VEHICLE_OFF', recoverable: true } as const;
    expect(interruptionOf(ready, off)).toBe('VEHICLE_OFF');
    expect(interruptionOf({ step: 'SCANNING' }, off)).toBeNull();
    expect(interruptionOf(ready, { step: 'IDLE' })).toBeNull();
  });

  it('guarda os mais recentes e ignora lixo', () => {
    for (let i = 1; i <= MAX_SAFETY_EVENTS + 5; i++)
      recordSafetyEvent({ at: i, kind: 'BUS_FAULT', origin: 'REAL' });
    expect(getSafetyLog()).toHaveLength(MAX_SAFETY_EVENTS);
    expect(getSafetyLog()[0]?.at).toBe(MAX_SAFETY_EVENTS + 5);
    expect(parseSafetyLog('[{"at":1,"kind":"XX","origin":"REAL"},3]')).toEqual([]);
    expect(parseSafetyLog('{')).toEqual([]);
  });
});

describe('scanner que falha muito', () => {
  it('só avisa com três quedas de verdade na mesma semana', () => {
    const now = 10 * UNSTABLE_WINDOW_MS;
    const e = (kind: 'ADAPTER_RESET' | 'CONNECTION_LOST', ago = 0, origin = 'REAL' as const) => ({
      at: now - ago,
      kind,
      origin,
    });
    const drop = e('ADAPTER_RESET');
    expect(unstableScanner([drop, drop, drop], now)).toBe(true);
    expect(unstableScanner([drop, drop, e('CONNECTION_LOST')], now)).toBe(false);
    expect(unstableScanner([drop, drop, e('ADAPTER_RESET', UNSTABLE_WINDOW_MS + 1)], now)).toBe(
      false,
    );
    expect(unstableScanner([drop, drop, { ...drop, origin: 'SIMULATED' }], now)).toBe(false);
  });
});

describe('conexão esquecida em segundo plano', () => {
  let service: ObdService;
  beforeEach(async () => {
    jest.useFakeTimers();
    service = createSimulatedObdService({ isDev: true }, 'sem-falhas');
    service.startScan();
    const until = async (step: string) => {
      for (let i = 0; i < 400 && service.getState().connection.step !== step; i++)
        await jest.advanceTimersByTimeAsync(25);
    };
    await until('DEVICE_FOUND');
    const c = service.getState().connection;
    if (c.step !== 'DEVICE_FOUND') throw new Error('sem aparelho');
    service.connect(c.devices[0]!.id);
    await until('READY');
  });
  afterEach(() => {
    service.dispose();
    jest.useRealTimers();
  });

  it('fecha e registra quando nada está lendo', async () => {
    expect(closeIfIdle(service, 5)).toBe(true);
    await jest.advanceTimersByTimeAsync(1000);
    expect(service.getState().connection.step).toBe('IDLE');
    expect(getSafetyLog()).toEqual([{ at: 5, kind: 'IDLE_CLOSED', origin: 'SIMULATED' }]);
  });

  it('Ao vivo esquecido aberto não segura o Bluetooth', async () => {
    service.startLive();
    await jest.advanceTimersByTimeAsync(3000);
    expect(service.getState().live.status).toBe('RUNNING');
    expect(scannerInUse(service)).toBe(true);
    expect(closeIfIdle(service, 5)).toBe(true);
    await jest.advanceTimersByTimeAsync(3000);
    expect(service.getState()).toMatchObject({
      connection: { step: 'IDLE' },
      live: { status: 'IDLE' },
    });
  });

  it('não fecha com uma medição usando o scanner', () => {
    claimScanner('trip');
    expect(closeIfIdle(service, 5)).toBe(false);
    expect(service.getState().connection.step).toBe('READY');
  });
});

describe('tela', () => {
  it('confere o carro e encerra a conexão', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('safety-check'));
    expect(await screen.findByTestId('safety-power-ENGINE_OFF')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('safety-end'));
    expect(mockDisconnect).toHaveBeenCalled();
  });

  it('bateria carregando com o motor parado: avisa que o carro parece ligado', async () => {
    mockVolts = 14.2;
    recordSafetyEvent({ at: 1, kind: 'VEHICLE_OFF', origin: 'SIMULATED' });
    await show();
    await fireEvent.press(screen.getByTestId('safety-check'));
    expect(await screen.findByTestId('safety-power-READY_TO_DRIVE')).toBeTruthy();
    expect(screen.getByText(copy.safety.events.VEHICLE_OFF)).toBeTruthy();
  });
});
