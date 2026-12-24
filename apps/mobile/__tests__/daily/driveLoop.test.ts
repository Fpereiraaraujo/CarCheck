import type { TripSample, TripSampleOutcome, WatchOutcome } from '@carcheck/obd-core';

import {
  CHECKPOINT_MS,
  DriveRecorder,
  ENGINE_OFF_MS,
  getDriveState,
  resetDriveStateForTests,
} from '@/drives/driveRecorder';
import { getDrives } from '@/drives/driveStore';
import {
  ENGINE_OFF_STOP_MS,
  resetMonitorForTests,
  startMonitoring,
  type MonitorEnd,
} from '@/monitor/monitor';
import type { ObdService } from '@/obd/ObdService';
import { resetScannerClaimsForTests } from '@/obd/scannerLoops';
import { MemoryPreferences, preferences, setPreferencesForTests } from '@/preferences/preferences';

import { ok } from '../alerts/helpers';

const view = {
  mode: 'LIVE',
  origin: 'REAL',
  connection: { step: 'READY' },
  diagnostic: { status: 'IDLE' },
  clear: { status: 'IDLE' },
  live: { status: 'IDLE' },
  purchaseInspection: null,
};

beforeEach(() => {
  setPreferencesForTests(new MemoryPreferences());
  resetDriveStateForTests();
  resetMonitorForTests();
  resetScannerClaimsForTests();
});

/** Roda o diário com uma leitura por segundo, na ordem dada. */
async function drive(
  samples: [speed: number, rpm: number][],
  after?: (r: DriveRecorder) => void,
  lateMs = 0,
) {
  let t = 1_000_000;
  let i = 0;
  let done: () => void = () => undefined;
  const finished = new Promise<void>((r) => (done = r));
  const service = {
    getState: () => view,
    readTripSample: (): Promise<TripSampleOutcome | null> => {
      const next = samples[i++];
      if (!next) {
        t += lateMs;
        done();
        return new Promise(() => undefined);
      }
      t += 1000;
      const sample: TripSample = {
        at: t,
        origin: 'REAL',
        values: { VEHICLE_SPEED: next[0], ENGINE_RPM: next[1], MAF_FLOW: 8 },
      };
      return Promise.resolve({ status: 'OK', sample });
    },
  } as unknown as ObdService;
  const rec = new DriveRecorder(service, {
    now: () => t,
    wait: () => Promise.resolve(),
    context: () => ({ carId: 'c1', displacementL: 1.6, fuel: 'GASOLINE', fuelAssumed: false }),
  });
  void rec.start();
  await finished;
  after?.(rec);
  return rec;
}

const many = (n: number, speed: number, rpm: number) =>
  Array.from({ length: n }, (): [number, number] => [speed, rpm]);

describe('diário de viagens', () => {
  it('motor que desliga no semáforo (start-stop) não corta a viagem', async () => {
    await drive([...many(60, 60, 2000), ...many(60, 0, 0), ...many(60, 60, 2000)]);
    expect(getDriveState().status).toBe('RECORDING');
    expect(getDrives()).toHaveLength(0);
  });

  it('híbrido andando com o motor desligado não encerra', async () => {
    await drive(many(ENGINE_OFF_MS / 1000 + 30, 50, 0));
    expect(getDriveState().status).toBe('RECORDING');
  });

  it('motor desligado e parado por bastante tempo encerra e guarda', async () => {
    await drive([...many(60, 60, 2000), ...many(ENGINE_OFF_MS / 1000 + 5, 0, 0)]);
    expect(getDrives()[0]?.end).toBe('ENGINE_OFF');
    // Termina quando o motor desligou (61ª leitura), não 90 segundos depois.
    expect(getDrives()[0]!.endedAt - getDrives()[0]!.startedAt).toBe(60_000);
    expect(preferences().get('drives.active')).toBeNull();
  });

  it('queda percebida horas depois: a viagem vai só até a última leitura', async () => {
    const rec = await drive(many(60, 60, 2000), undefined, 8 * 3_600_000);
    rec.stop();
    expect(getDrives()[0]!.endedAt - getDrives()[0]!.startedAt).toBe(59_000);
  });

  it('o app fechou no meio: a viagem entra no diário na próxima abertura, uma vez só', async () => {
    await drive(many(CHECKPOINT_MS / 1000 + 5, 60, 2000));
    expect(getDrives()).toHaveLength(0);
    // Sem stop(): é o que acontece quando o Android mata o app.
    await drive([]);
    await drive([]);
    expect(getDrives()).toHaveLength(1);
    expect(getDrives()[0]).toMatchObject({ end: 'APP_CLOSED', carId: 'c1', origin: 'REAL' });
    expect(getDrives()[0]!.km).toBeGreaterThan(0.4);
  });
});

it('monitoramento para sozinho com o motor desligado e a ignição ligada', async () => {
  let t = 0;
  const ended: MonitorEnd[] = [];
  const outcome: WatchOutcome = {
    snapshot: { at: 1, readings: { VEHICLE_SPEED: ok(0, 'km/h'), ENGINE_RPM: ok(0, 'rpm') } },
    mil: null,
    stop: null,
  };
  const service = {
    getState: () => view,
    readWatchRound: () => Promise.resolve(outcome),
  } as unknown as ObdService;
  const finished = new Promise<void>((resolve) => {
    void startMonitoring(service, {
      now: () => t,
      wait: (ms) => {
        t += ms;
        return Promise.resolve();
      },
      native: () => null,
      ingest: () => undefined,
      notifyEnded: (e) => {
        ended.push(e);
        resolve();
      },
      carName: () => '',
      clockText: () => '',
      texts: { title: '', titleDemo: '', text: () => '', textAt: () => '', stop: '', channel: '' },
    });
  });
  await finished;
  expect(ended).toEqual(['ENGINE_OFF']);
  expect(t).toBeGreaterThanOrEqual(ENGINE_OFF_STOP_MS);
  expect(t).toBeLessThan(ENGINE_OFF_STOP_MS + 10_000);
});
