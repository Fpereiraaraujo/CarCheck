import type { LiveSnapshot } from '@carcheck/obd-core';

import { CHANNELS, LEGACY_CHANNELS, channelFor } from '@/notifications/channels';
import { getAlertsState, resetAlertsForTests } from '@/alerts/store';
import { updateAlertSettings } from '@/alerts/settings';
import { announceDrive } from '@/drives/announceDrive';
import { EMPTY_STYLE } from '@/drives/analysis';
import {
  DriveRecorder,
  getDriveState,
  resetDriveStateForTests,
  sampleFromLive,
} from '@/drives/driveRecorder';
import { getDrives, type DriveRecord } from '@/drives/driveStore';
import { AutoMonitorController } from '@/monitor/autoMonitorController';
import type { MonitorState } from '@/monitor/monitor';
import { reconnectOnce } from '@/monitor/reconnect';
import type { ObdService } from '@/obd/ObdService';
import { MemoryPreferences, preferences, setPreferencesForTests } from '@/preferences/preferences';

import { ok } from '../alerts/helpers';

beforeEach(() => {
  setPreferencesForTests(new MemoryPreferences());
  resetAlertsForTests();
  resetDriveStateForTests();
});

const at = (r: ReturnType<typeof ok>, when: number) => ({ ...r, at: when });

describe('continuar lendo ao dirigir (ADR 0028)', () => {
  function setup() {
    const view = {
      connection: { step: 'READY' },
      origin: 'REAL',
      purchaseInspection: null as unknown,
    };
    let monitor: MonitorState = { status: 'OFF', lastEnd: null };
    const flags = { enabled: true, visible: true };
    const running = { status: 'RUNNING' } as MonitorState;
    const start = jest.fn(() => {
      monitor = running;
      return Promise.resolve('STARTED' as const);
    });
    const control = new AutoMonitorController({ getState: () => view } as unknown as ObdService, {
      enabled: () => flags.enabled,
      visible: () => flags.visible,
      monitor: () => monitor,
      start,
    });
    return {
      view,
      flags,
      start,
      control,
      end: (lastEnd: 'USER' | 'NOTIFICATION' | 'ENGINE_OFF') => {
        control.check();
        monitor = { status: 'OFF', lastEnd };
        control.check();
      },
    };
  }

  it('liga quando o scanner fica pronto, uma vez por conexão', () => {
    const s = setup();
    s.control.check();
    s.control.check();
    expect(s.start).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['desligado', (s: ReturnType<typeof setup>) => (s.flags.enabled = false)],
    ['app fora da tela', (s: ReturnType<typeof setup>) => (s.flags.visible = false)],
    ['dado simulado', (s: ReturnType<typeof setup>) => (s.view.origin = 'SIMULATED')],
    ['pré-compra', (s: ReturnType<typeof setup>) => (s.view.purchaseInspection = {})],
    ['sem scanner', (s: ReturnType<typeof setup>) => (s.view.connection.step = 'IDLE')],
  ])('não liga: %s', (_name, change) => {
    const s = setup();
    change(s);
    s.control.check();
    s.control.again();
    expect(s.start).not.toHaveBeenCalled();
  });

  it.each(['USER', 'NOTIFICATION'] as const)('a pessoa parou (%s): só na próxima conexão', (e) => {
    const s = setup();
    s.control.check();
    s.end(e);
    s.control.again();
    expect(s.start).toHaveBeenCalledTimes(1);
    s.view.connection.step = 'IDLE';
    s.control.check();
    s.view.connection.step = 'READY';
    s.control.check();
    expect(s.start).toHaveBeenCalledTimes(2);
  });

  it('parou com o motor desligado: volta quando a viagem começa', () => {
    const s = setup();
    s.control.check();
    s.end('ENGINE_OFF');
    expect(s.start).toHaveBeenCalledTimes(1);
    s.control.again();
    expect(s.start).toHaveBeenCalledTimes(2);
  });
});

describe('diário com o Ao vivo aberto', () => {
  it('usa só o que foi lido agora; valor velho ou sem resposta fica ausente', () => {
    const snapshot: LiveSnapshot = {
      at: 10_000,
      readings: {
        VEHICLE_SPEED: at(ok(60, 'km/h'), 9_800),
        MAF_FLOW: at(ok(9, 'g/s'), 2_000),
        ENGINE_RPM: { status: 'NO_DATA', at: 9_900, origin: 'REAL' },
      },
    };
    expect(sampleFromLive(snapshot)).toEqual({
      at: 10_000,
      origin: 'REAL',
      values: { VEHICLE_SPEED: 60 },
    });
    expect(sampleFromLive({ at: 1, readings: {} })).toBeNull();
  });

  it('grava a viagem com o Ao vivo aberto e não a corta numa queda curta', async () => {
    let t = 1_000_000;
    let n = 0;
    const view = {
      connection: { step: 'READY' },
      diagnostic: { status: 'IDLE' },
      clear: { status: 'IDLE' },
      purchaseInspection: null,
      live: { status: 'RUNNING', snapshot: null as LiveSnapshot | null },
    };
    const readTripSample = jest.fn();
    let finish: () => void = () => undefined;
    const done = new Promise<void>((r) => (finish = r));
    const rec = new DriveRecorder(
      { getState: () => view, readTripSample } as unknown as ObdService,
      {
        now: () => t,
        wait: () => {
          if (++n > 120) {
            finish();
            return new Promise(() => undefined);
          }
          t += 1000;
          view.connection.step = n > 60 && n < 65 ? 'ERROR' : 'READY';
          view.live.snapshot = {
            at: t,
            readings: { VEHICLE_SPEED: at(ok(60, 'km/h'), t), ENGINE_RPM: at(ok(2000, 'rpm'), t) },
          };
          return Promise.resolve();
        },
        context: () => ({ carId: 'c1', displacementL: 1.6, fuel: 'GASOLINE', fuelAssumed: false }),
        reconnecting: () => true,
      },
    );
    void rec.start();
    await done;
    expect(getDriveState().status).toBe('RECORDING');
    expect(getDrives()).toHaveLength(0);
    rec.stop();
    expect(getDrives()).toHaveLength(1);
    expect(getDrives()[0]!.km).toBeGreaterThan(1.5);
    expect(readTripSample).not.toHaveBeenCalled();
  });
});

describe('reconectar', () => {
  it('só volta ao scanner salvo', async () => {
    preferences().set('scanner.last', JSON.stringify({ id: 'a', name: 'OBDII' }));
    const run = async (ids: string[]) => {
      let connection: unknown = { step: 'ERROR', code: 'CONNECTION_LOST' };
      let listener: () => void = () => undefined;
      const connect = jest.fn((id: string) => {
        connection = { step: 'READY', device: { id } };
        listener();
      });
      const service = {
        getState: () => ({ connection }),
        subscribe: (l: () => void) => {
          listener = l;
          return () => undefined;
        },
        startScan: () =>
          (connection = { step: 'DEVICE_FOUND', devices: ids.map((id) => ({ id, name: id })) }),
        connect,
        cancel: jest.fn(),
      } as unknown as ObdService;
      return { back: await reconnectOnce(service), connect };
    };
    expect((await run(['b', 'a'])).back).toBe(true);
    const other = await run(['b']);
    expect(other.back).toBe(false);
    expect(other.connect).not.toHaveBeenCalled();
  });
});

describe('resumo da viagem', () => {
  const drive: DriveRecord = {
    id: 'd1',
    carId: 'c1',
    startedAt: 0,
    endedAt: 72 * 60_000,
    km: 43.26,
    movingMs: 0,
    idleMs: 0,
    maxSpeed: 90,
    liters: null,
    idleLiters: null,
    kmPerL: null,
    fuel: null,
    fuelAssumed: false,
    style: { ...EMPTY_STYLE },
    route: null,
    origin: 'REAL',
    end: 'ENGINE_OFF',
  };

  it('entra uma vez na central, sem consumo quando não há estimativa', () => {
    announceDrive(drive);
    announceDrive(drive);
    const { alerts } = getAlertsState();
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      body: '43,3 km em 1 h 12 min',
      category: 'trip',
      route: '/viagens/d1',
    });
  });

  it('viagem simulada não vai para o carro real; desligado não avisa', () => {
    announceDrive({ ...drive, id: 'd2', origin: 'SIMULATED' });
    expect(getAlertsState().alerts[0]?.carId).toBe('demo');
    updateAlertSettings({ tripSummary: false });
    announceDrive({ ...drive, id: 'd3' });
    expect(getAlertsState().alerts).toHaveLength(1);
  });
});

it('alerta crítico usa o canal próprio', () => {
  expect(channelFor('temperature', 'critical')).toBe('alertas-criticos');
  expect(channelFor('temperature', 'warning')).toBe('alertas-temperatura-v2');
});

it('alertas do carro vibram, e nenhum canal em uso está na lista dos apagados', () => {
  for (const c of ['fuel', 'temperature', 'electrical', 'diagnostic', 'sensor'] as const)
    expect(CHANNELS.find((x) => x.id === channelFor(c))?.vibration?.length).toBeGreaterThan(0);
  for (const c of CHANNELS) expect(LEGACY_CHANNELS).not.toContain(c.id);
});
