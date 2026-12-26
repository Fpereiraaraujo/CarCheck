import { AutoConnectController, setAutoSettings } from '@/autoConnect/autoConnect';
import { DriveRecorder, resetDriveStateForTests } from '@/drives/driveRecorder';
import { getDrives } from '@/drives/driveStore';
import {
  getMonitorState,
  startMonitoring,
  resetMonitorForTests,
  type MonitorEnd,
} from '@/monitor/monitor';
import { createSimulatedObdService } from '@/obd/createObdService';
import type { ObdService } from '@/obd/ObdService';
import { resetScannerClaimsForTests } from '@/obd/scannerLoops';
import { MemoryPreferences, preferences, setPreferencesForTests } from '@/preferences/preferences';
import { ENGINE_OFF_CLOSE_MS, watchEngineOff } from '@/safety/SafetyWatcher';
import { getSafetyLog } from '@/safety/safetyLog';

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

  async function connect(scenario = 'carro-desliga') {
    service = createSimulatedObdService({ isDev: true }, scenario);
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

  const ended: MonitorEnd[] = [];
  const monitor = () => {
    ended.length = 0;
    return startMonitoring(service, {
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
  };

  it('o monitoramento em segundo plano termina dizendo que o carro parou de responder', async () => {
    await connect();
    const out = await monitor();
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

  it('central que só acorda para responder ao app: as reconexões acabam', async () => {
    preferences().set('scanner.last', JSON.stringify({ id: 'x', name: 'OBDII' }));
    setAutoSettings({ enabled: true, quickCheck: false });
    let connection: unknown = { step: 'IDLE' };
    let notify: () => void = () => undefined;
    let scans = 0;
    const set = (next: unknown) => {
      connection = next;
      notify();
    };
    const fake = {
      getState: () => ({ connection, diagnostic: { status: 'IDLE' }, live: { status: 'IDLE' } }),
      activity: () => ({ at: 0, engineSeen: false }),
      subscribe: (l: () => void) => {
        notify = l;
        return () => undefined;
      },
      startScan: () => {
        scans++;
        const device = { id: 'x', name: 'OBDII' };
        setTimeout(() => set({ step: 'DEVICE_FOUND', devices: [device] }), 10);
        setTimeout(() => set({ step: 'READY', device }), 20);
        setTimeout(() => set({ step: 'ERROR', code: 'VEHICLE_OFF' }), 15_000);
      },
      connect: () => undefined,
      cancel: () => undefined,
    } as unknown as ObdService;
    const auto = new AutoConnectController(fake);
    auto.wake();
    await jest.advanceTimersByTimeAsync(60 * 60_000);
    expect(scans).toBeLessThanOrEqual(3);
    expect(auto.getStatus().status).toBe('GAVE_UP');
    auto.dispose();
  });

  describe('chave ligada com o motor parado e o app na tela', () => {
    /** Tudo o que lê sozinho, ligado ao mesmo tempo, sem ninguém tocar em nada. */
    it.each(['diário', 'monitoramento', 'Ao vivo', 'nada'])(
      'com %s: em 10 minutos solta o Bluetooth e não pergunta mais',
      async (what) => {
        await connect('apagar-codigos');
        const stop = watchEngineOff(service);
        if (what === 'diário') startDiary();
        if (what === 'monitoramento') await monitor();
        if (what === 'Ao vivo') service.startLive();
        await jest.advanceTimersByTimeAsync(ENGINE_OFF_CLOSE_MS - 5_000);
        expect(service.getState().connection.step).toBe('READY');
        await jest.advanceTimersByTimeAsync(15_000);
        expect(service.getState()).toMatchObject({
          connection: { step: 'IDLE' },
          live: { status: 'IDLE' },
        });
        expect(getMonitorState().status).toBe('OFF');
        if (what === 'monitoramento') expect(ended).toEqual(['ENGINE_OFF']);
        expect(getSafetyLog()[0]?.kind).toBe('ENGINE_OFF_CLOSED');
        const reads = [
          jest.spyOn(service, 'readTripSample'),
          jest.spyOn(service, 'readWatchRound'),
          jest.spyOn(service, 'startScan'),
        ];
        await jest.advanceTimersByTimeAsync(60 * 60_000);
        for (const r of reads) expect(r).not.toHaveBeenCalled();
        expect(service.getState().connection.step).toBe('IDLE');
        stop();
      },
    );

    it('um pedido da pessoa recomeça a contagem', async () => {
      await connect('apagar-codigos');
      const stop = watchEngineOff(service);
      await jest.advanceTimersByTimeAsync(ENGINE_OFF_CLOSE_MS - 60_000);
      const volts = service.readVoltage();
      await jest.advanceTimersByTimeAsync(2 * 60_000);
      await volts;
      expect(service.getState().connection.step).toBe('READY');
      await jest.advanceTimersByTimeAsync(ENGINE_OFF_CLOSE_MS);
      expect(service.getState().connection.step).toBe('IDLE');
      stop();
    });

    it('com o motor ligado, a conexão continua', async () => {
      await connect('sem-falhas');
      const stop = watchEngineOff(service);
      startDiary();
      await jest.advanceTimersByTimeAsync(2 * ENGINE_OFF_CLOSE_MS);
      expect(service.getState().connection.step).toBe('READY');
      expect(service.activity().engineSeen).toBe(true);
      stop();
    });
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
