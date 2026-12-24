import { AutoConnectController, setAutoSettings } from '@/autoConnect/autoConnect';
import { DriveRecorder, resetDriveStateForTests } from '@/drives/driveRecorder';
import { getDrives } from '@/drives/driveStore';
import { startMonitoring, resetMonitorForTests, type MonitorEnd } from '@/monitor/monitor';
import { createSimulatedObdService } from '@/obd/createObdService';
import type { ObdService } from '@/obd/ObdService';
import { resetScannerClaimsForTests } from '@/obd/scannerLoops';
import { MemoryPreferences, preferences, setPreferencesForTests } from '@/preferences/preferences';

/**
 * ADR 0024: o carro é desligado 60 s depois de conectar e o app fica aberto. O app precisa
 * perceber, parar de perguntar e soltar o Bluetooth, sem ninguém tocar em nada.
 */
describe('carro desligado com o app aberto', () => {
  let service: ObdService;
  let rec: DriveRecorder | null = null;
  beforeEach(() => {
    jest.useFakeTimers();
    setPreferencesForTests(new MemoryPreferences());
    resetDriveStateForTests();
    resetMonitorForTests();
    resetScannerClaimsForTests();
  });
  afterEach(() => {
    rec?.stop();
    rec = null;
    service?.dispose();
    jest.useRealTimers();
  });

  async function connect() {
    service = createSimulatedObdService({ isDev: true }, 'carro-desliga');
    service.startScan();
    for (let i = 0; i < 400 && service.getState().connection.step !== 'DEVICE_FOUND'; i++)
      await jest.advanceTimersByTimeAsync(25);
    const c = service.getState().connection;
    if (c.step !== 'DEVICE_FOUND') throw new Error('sem aparelho');
    service.connect(c.devices[0]!.id);
    for (let i = 0; i < 400 && service.getState().connection.step !== 'READY'; i++)
      await jest.advanceTimersByTimeAsync(25);
    expect(service.getState().connection.step).toBe('READY');
  }

  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

  function startDiary() {
    rec = new DriveRecorder(service, {
      now: () => Date.now(),
      wait,
      context: () => ({ carId: 'c1', displacementL: 1.6, fuel: 'GASOLINE', fuelAssumed: false }),
    });
    void rec.start();
  }

  it('o diário para de ler e a conexão termina como "carro desligado"', async () => {
    await connect();
    const read = jest.spyOn(service, 'readTripSample');
    startDiary();
    await jest.advanceTimersByTimeAsync(90_000);
    expect(service.getState().connection).toMatchObject({ step: 'ERROR', code: 'VEHICLE_OFF' });
    const calls = read.mock.calls.length;
    await jest.advanceTimersByTimeAsync(60 * 60_000);
    expect(read.mock.calls.length).toBe(calls);
  });

  it('o monitoramento em segundo plano termina dizendo que o carro parou de responder', async () => {
    await connect();
    const ended: MonitorEnd[] = [];
    const out = await startMonitoring(service, {
      now: () => Date.now(),
      wait,
      native: () => null,
      ingest: () => undefined,
      notifyEnded: (e) => ended.push(e),
      carName: () => 'Carro',
      clockText: () => '10:00',
      texts: {
        title: '',
        titleDemo: '',
        text: () => '',
        textAt: () => '',
        stop: '',
        channel: '',
      },
    });
    expect(out).toBe('STARTED');
    await jest.advanceTimersByTimeAsync(100_000);
    expect(ended).toEqual(['NO_DATA']);
  });

  it('com o app na tela tenta reconectar poucas vezes; fora da tela, nenhuma', async () => {
    preferences().set('scanner.last', JSON.stringify({ id: 'sim-obdii', name: 'OBDII' }));
    setAutoSettings({ enabled: true, quickCheck: true });
    for (const asleep of [false, true]) {
      await connect();
      const scan = jest.spyOn(service, 'startScan').mockImplementation(() => undefined);
      const auto = new AutoConnectController(service);
      auto.wake();
      expect(auto.getStatus().status).toBe('CONNECTED');
      if (asleep) auto.sleep();
      startDiary();
      await jest.advanceTimersByTimeAsync(90_000);
      expect(service.getState().connection).toMatchObject({ code: 'VEHICLE_OFF' });
      expect(auto.getStatus().status).toBe(asleep ? 'IDLE' : 'WAITING');
      await jest.advanceTimersByTimeAsync(61_000);
      expect(scan).toHaveBeenCalledTimes(asleep ? 0 : 1);
      auto.dispose();
      rec?.stop();
      service.dispose();
    }
  });
});

describe('ignição ligada com o motor parado', () => {
  it('depois de dois minutos o diário pergunta bem menos', async () => {
    jest.useFakeTimers();
    setPreferencesForTests(new MemoryPreferences());
    resetDriveStateForTests();
    let reads = 0;
    const service = {
      getState: () => ({
        connection: { step: 'READY' },
        live: { status: 'IDLE' },
        diagnostic: { status: 'IDLE' },
        clear: { status: 'IDLE' },
      }),
      readTripSample: () => {
        reads++;
        return Promise.resolve({
          status: 'OK',
          sample: { at: Date.now(), origin: 'REAL', values: { ENGINE_RPM: 0, VEHICLE_SPEED: 0 } },
        });
      },
    } as unknown as ObdService;
    const rec = new DriveRecorder(service, {
      now: () => Date.now(),
      wait: (ms) => new Promise((r) => setTimeout(r, ms)),
      context: () => ({ carId: 'c1', displacementL: 1.6, fuel: 'GASOLINE', fuelAssumed: false }),
    });
    void rec.start();
    await jest.advanceTimersByTimeAsync(2 * 60_000);
    const first = reads;
    await jest.advanceTimersByTimeAsync(2 * 60_000);
    const second = reads - first;
    rec.stop();
    jest.useRealTimers();
    expect(first).toBeGreaterThan(35);
    expect(second).toBeLessThan(10);
  });
});

describe('carro removido no meio da viagem', () => {
  it.each([true, false])('guarda a viagem só se o carro ainda existe (%s)', async (kept) => {
    jest.useFakeTimers();
    setPreferencesForTests(new MemoryPreferences());
    resetDriveStateForTests();
    resetScannerClaimsForTests();
    const service = {
      getState: () => ({
        connection: { step: 'READY' },
        live: { status: 'IDLE' },
        diagnostic: { status: 'IDLE' },
        clear: { status: 'IDLE' },
      }),
      readTripSample: () =>
        Promise.resolve({
          status: 'OK',
          sample: {
            at: Date.now(),
            origin: 'REAL',
            values: { ENGINE_RPM: 2000, VEHICLE_SPEED: 60 },
          },
        }),
    } as unknown as ObdService;
    const rec = new DriveRecorder(service, {
      now: () => Date.now(),
      wait: (ms) => new Promise((r) => setTimeout(r, ms)),
      context: () => ({ carId: 'c1', displacementL: 1.6, fuel: 'GASOLINE', fuelAssumed: false }),
      hasCar: () => kept,
    });
    void rec.start();
    await jest.advanceTimersByTimeAsync(2 * 60_000);
    expect(preferences().get('drives.active') !== null).toBe(kept);
    rec.stop();
    jest.useRealTimers();
    expect(getDrives()).toHaveLength(kept ? 1 : 0);
  });
});
