import type { TripProfile } from '@carcheck/car-history';
import type { TripSample, TripSampleOutcome, Unit } from '@carcheck/obd-core';

import { buildHistoryInput } from '@/carHistory/input';
import { parseTripProfile } from '@/carHistory/parse';
import { ProfileBuilder } from '@/carHistory/profile';
import {
  createSqliteCarHistory,
  forgetCarHistory,
  listTripProfiles,
  MAX_PROFILES_PER_CAR,
  MemoryCarHistory,
  removeTripProfile,
  saveTripProfile,
  setCarHistoryForTests,
  type CarHistoryStore,
} from '@/carHistory/store';
import { DriveRecorder, resetDriveStateForTests } from '@/drives/driveRecorder';
import { getDrives, removeDrive, type DriveRecord } from '@/drives/driveStore';
import type { Expense } from '@/expenses/expenses';
import type { ObdService } from '@/obd/ObdService';
import { resetScannerClaimsForTests } from '@/obd/scannerLoops';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

import { ok as reading, snap } from '../alerts/helpers';
import { profile } from './helpers';

const RECORD = { id: 'd', carId: 'c1', fuel: 'GASOLINE', km: 1 } as unknown as DriveRecord;
const sample = (at: number, values: TripSample['values']): TripSample => ({
  at,
  origin: 'REAL',
  values,
});
const ok = (value: number, unit: Unit, at: number) => ({ ...reading(value, unit), at });
const find = (p: TripProfile, regime: string, engine: string) =>
  p.conditions.find((c) => c.regime === regime && c.engine === engine);

describe('resumo da viagem por condição', () => {
  it('separa marcha lenta, velocidade constante e o resto, com motor frio e quente', () => {
    const b = new ProfileBuilder(0, 1.6, 'GASOLINE');
    let t = 0;
    const run = (n: number, speed: number, rpm: number, coolant: number) => {
      for (let i = 0; i < n; i++) {
        t += 1000;
        b.push(sample(t, { VEHICLE_SPEED: speed, ENGINE_RPM: rpm, MAF_FLOW: 10 }));
        b.readings(snap(t, { COOLANT_TEMP: ok(coolant, 'celsius', t) }));
      }
    };
    run(60, 70, 2000, 30);
    run(60, 70, 2000, 85);
    run(30, 0, 800, 90);
    run(10, 90, 2500, 90);
    const p = b.profile(RECORD);
    expect(find(p, 'CRUISE_60_79', 'COLD')!.ms).toBe(60_000);
    const warm = find(p, 'CRUISE_60_79', 'WARM')!;
    expect(warm.km).toBeCloseTo((70 * 59) / 3600, 3);
    // 10 g/s ÷ 13,2 ÷ 750 g/L durante 59 s.
    expect(warm.liters).toBeCloseTo((10 / 13.2 / 750) * 59, 4);
    expect(warm.fuelKm).toBeCloseTo(warm.km, 4);
    expect(warm.metrics.ENGINE_RPM).toMatchObject({ n: 59, mean: 2000, sd: 0 });
    expect(find(p, 'IDLE', 'WARM')!.km).toBe(0);
    expect(find(p, 'CRUISE_80_99', 'WARM')!.ms).toBe(9_000);
    expect(find(p, 'OTHER', 'WARM')!.ms).toBe(2_000);
    expect(p).toMatchObject({ coolantStart: 30, warmUpMs: 61_000, stops: 1, fuelMethod: 'MAF' });
  });

  it('média e desvio batem com a conta direta', () => {
    const b = new ProfileBuilder(0, null, null);
    [2000, 2100, 2300].forEach((rpm, i) =>
      b.push(sample(i * 1000, { VEHICLE_SPEED: 50, ENGINE_RPM: rpm })),
    );
    const m = b.profile(RECORD).conditions[0]!;
    // A primeira leitura ainda não fecha um trecho.
    expect(m.metrics.ENGINE_RPM).toEqual({ n: 2, mean: 2200, sd: 100, min: 2100, max: 2300 });
    expect(m).toMatchObject({ engine: 'UNKNOWN', liters: null, fuelKm: null, fuelMs: null });
  });

  it('leitura ausente, falha e motor desligado não viram zero nem condição', () => {
    const b = new ProfileBuilder(0, 1.6, 'GASOLINE');
    b.push(sample(0, { VEHICLE_SPEED: 60 }));
    b.push(sample(1000, { ENGINE_RPM: 2000 }));
    b.push(sample(2000, { VEHICLE_SPEED: 0, ENGINE_RPM: 0 }));
    b.push(sample(3000, { VEHICLE_SPEED: 0, ENGINE_RPM: 0 }));
    b.push(sample(60_000, { VEHICLE_SPEED: 60, ENGINE_RPM: 2000 }));
    b.readings(snap(60_000, { COOLANT_TEMP: { status: 'NO_DATA', at: 60_000, origin: 'REAL' } }));
    const p = b.profile(RECORD);
    expect(p.conditions).toEqual([]);
    expect(p).toMatchObject({ coolantStart: null, warmUpMs: null, fuelLevelStart: null });
  });

  it('a mesma leitura repetida pelo Ao vivo conta uma vez', () => {
    const b = new ProfileBuilder(0, null, null);
    for (let t = 1000; t <= 4000; t += 1000) {
      b.push(sample(t, { VEHICLE_SPEED: 50, ENGINE_RPM: 2000 }), false);
      b.readings(
        snap(t, {
          ENGINE_RPM: ok(2000, 'rpm', t),
          COOLANT_TEMP: ok(90, 'celsius', Math.min(t, 2000)),
        }),
      );
    }
    const n = b.profile(RECORD).conditions.flatMap((c) => c.metrics.COOLANT_TEMP?.n ?? []);
    expect(n).toEqual([1]); // a de 1000 chegou antes do primeiro trecho
  });

  it('aquecimento com buraco nas leituras fica sem tempo', () => {
    const b = new ProfileBuilder(0, null, null);
    b.readings(snap(1000, { COOLANT_TEMP: ok(30, 'celsius', 1000) }));
    b.readings(snap(400_000, { COOLANT_TEMP: ok(90, 'celsius', 400_000) }));
    expect(b.profile(RECORD)).toMatchObject({ coolantStart: 30, warmUpMs: null });
  });
});

/** O SQL de verdade, no SQLite do Node. */
function sqliteStore(): CarHistoryStore {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require('node:sqlite') as {
    DatabaseSync: new (path: string) => {
      exec(sql: string): void;
      prepare(sql: string): { run(...p: unknown[]): unknown; all(...p: unknown[]): unknown[] };
    };
  };
  const db = new DatabaseSync(':memory:');
  return createSqliteCarHistory({
    openDatabaseAsync: () =>
      Promise.resolve({
        execAsync: async (sql: string) => db.exec(sql),
        runAsync: async (sql: string, p: unknown[] = []) => db.prepare(sql).run(...p),
        getAllAsync: async (sql: string, p: unknown[] = []) => db.prepare(sql).all(...p),
      }),
  } as unknown as Parameters<typeof createSqliteCarHistory>[0]);
}

describe.each([
  ['SQLite', sqliteStore],
  ['memória', () => new MemoryCarHistory()],
])('armazenamento em %s', (_name, make) => {
  it('guarda, atualiza pelo id, separa por carro e apaga', async () => {
    setCarHistoryForTests(make());
    saveTripProfile(profile({ id: 'b', startedAt: 2000 }));
    saveTripProfile(profile({ id: 'a', km: 1 }));
    saveTripProfile(profile({ id: 'a', km: 5 }));
    saveTripProfile(profile({ id: 'x', carId: 'c2' }));
    expect(await listTripProfiles('c1')).toEqual([
      profile({ id: 'a', km: 5 }),
      profile({ id: 'b', startedAt: 2000 }),
    ]);
    removeTripProfile('a');
    forgetCarHistory('c2');
    expect((await listTripProfiles()).map((p) => p.id)).toEqual(['b']);
  });

  it('passou do limite: saem as mais antigas só daquele carro', async () => {
    const store = make();
    await store.put(profile({ id: 'x', carId: 'c2', startedAt: 0 }));
    for (let i = 0; i <= MAX_PROFILES_PER_CAR; i++)
      await store.put(profile({ id: `p${i}`, startedAt: i + 1, conditions: [] }));
    const mine = await store.list('c1');
    expect(mine).toHaveLength(MAX_PROFILES_PER_CAR);
    expect(mine[0]!.id).toBe('p1');
    expect(await store.list('c2')).toHaveLength(1);
  });
});

it('resumo estranho ou de outro formato é recusado, sem palpite', () => {
  expect(parseTripProfile(profile())).toEqual(profile());
  expect(parseTripProfile({ ...profile(), v: 2 })).toBeNull();
  expect(parseTripProfile(null)).toBeNull();
  const odd = parseTripProfile({
    ...profile(),
    coolantStart: 'x',
    conditions: [
      { regime: 'VOANDO', engine: 'WARM' },
      { regime: 'IDLE', engine: 'WARM' },
    ],
  });
  expect(odd).toMatchObject({ coolantStart: null, conditions: [{ regime: 'IDLE', liters: null }] });
});

describe('gravação durante a viagem', () => {
  beforeEach(() => {
    setPreferencesForTests(new MemoryPreferences());
    setCarHistoryForTests(new MemoryCarHistory());
    resetDriveStateForTests();
    resetScannerClaimsForTests();
  });

  async function drive(origin: 'REAL' | 'SIMULATED', seconds: number) {
    let t = 1_000_000;
    let i = 0;
    let done: () => void = () => undefined;
    const finished = new Promise<void>((r) => (done = r));
    const saved: TripProfile[] = [];
    const service = {
      getState: () => ({
        connection: { step: 'READY' },
        diagnostic: { status: 'IDLE' },
        clear: { status: 'IDLE' },
        live: { status: 'IDLE' },
        purchaseInspection: null,
      }),
      readTripSample: (): Promise<TripSampleOutcome> => {
        if (i++ >= seconds) {
          done();
          return new Promise(() => undefined);
        }
        t += 1000;
        rec.onReadings(snap(t, { COOLANT_TEMP: { ...ok(88, 'celsius', t), origin } }));
        return Promise.resolve({
          status: 'OK',
          sample: { at: t, origin, values: { VEHICLE_SPEED: 60, ENGINE_RPM: 2000, MAF_FLOW: 8 } },
        });
      },
    } as unknown as ObdService;
    const rec: DriveRecorder = new DriveRecorder(service, {
      now: () => t,
      wait: () => Promise.resolve(),
      context: () => ({ carId: 'c1', displacementL: 1.6, fuel: 'GASOLINE', fuelAssumed: false }),
      saveProfile: (p) => {
        saved.push(p);
        saveTripProfile(p);
      },
    });
    void rec.start();
    await finished;
    return { rec, saved };
  }

  it('guarda no meio da viagem e troca pelo final, com o id do diário', async () => {
    const { rec, saved } = await drive('REAL', 100);
    expect(saved.length).toBeGreaterThan(0);
    rec.stop();
    const list = await listTripProfiles('c1');
    expect(list).toHaveLength(1);
    expect(list[0]!.id).toBe(getDrives()[0]!.id);
    expect(find(list[0]!, 'CRUISE_60_79', 'WARM')!.km).toBeCloseTo(getDrives()[0]!.km, 1);
    removeDrive(getDrives()[0]!.id);
    expect(await listTripProfiles()).toEqual([]);
  });

  it('o app fechou no meio: o resumo fica com a mesma viagem recuperada', async () => {
    await drive('REAL', 100);
    await drive('REAL', 0);
    expect((await listTripProfiles()).map((p) => p.id)).toEqual(getDrives().map((d) => d.id));
    expect(getDrives()).toHaveLength(1);
  });

  it('simulação entra no diário, nunca no histórico do carro', async () => {
    const { rec, saved } = await drive('SIMULATED', 100);
    rec.stop();
    expect(getDrives()).toHaveLength(1);
    expect(saved).toEqual([]);
  });
});

it('junta viagens, tanques, preço, bateria e serviços só do carro pedido', () => {
  const fill = (id: string, at: number, km: number, patch: Partial<Expense> = {}): Expense => ({
    id,
    carId: 'c1',
    at,
    category: 'FUEL',
    amountCents: 18_000,
    km,
    liters: 30,
    fullTank: true,
    note: '',
    fuelType: 'GASOLINE',
    ...patch,
  });
  const measure = (volts: number | null, verdict: string) => ({ volts, verdict, tone: 'ok' });
  const battery = (patch: object) => ({
    at: 5,
    carId: 'c1',
    origin: 'REAL',
    resting: measure(12.6, 'RESTING_OK'),
    crank: measure(null, 'CRANK_NOT_SEEN'),
    charging: measure(14.1, 'CHARGING_OK'),
    ...patch,
  });
  const input = buildHistoryInput({
    carId: 'c1',
    now: 99,
    trips: [profile({ id: 'b', startedAt: 9 }), profile({ id: 'a', startedAt: 1 })],
    expenses: [fill('1', 1, 1000), fill('2', 2, 1360), fill('3', 3, 9, { carId: 'c2' })],
    battery: [
      battery({}),
      battery({ at: 6, resting: measure(14, 'RESTING_ENGINE_ON') }),
      battery({ at: 7, origin: 'SIMULATED' }),
    ] as unknown as Parameters<typeof buildHistoryInput>[0]['battery'],
    logs: [{ id: 'l', carId: 'c1', items: ['OIL'], at: 8, km: null, note: '' }],
    repairs: [],
  });
  expect(input.trips.map((t) => t.id)).toEqual(['a', 'b']);
  expect(input.tanks).toEqual([{ endAt: 2, km: 360, liters: 30, kmPerL: 12, fuel: 'GASOLINE' }]);
  expect(input.prices).toEqual([{ fuel: 'GASOLINE', centsPerLiter: 600, at: 2 }]);
  expect(input.battery.map((b) => b.restingV)).toEqual([12.6, null]);
  expect(input.services).toEqual([{ at: 8, items: ['OIL'] }]);
});
