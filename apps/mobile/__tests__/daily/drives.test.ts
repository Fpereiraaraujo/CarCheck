import type { TripSample } from '@carcheck/obd-core';

import { DriveAccumulator, rateStyle } from '@/drives/analysis';
import { DriveRecorder, getDriveState, resetDriveStateForTests } from '@/drives/driveRecorder';
import { getDrives, parseDrives, setDriveSettings } from '@/drives/driveStore';
import { addPoint, projectRoute } from '@/drives/route';
import { createSimulatedObdService } from '@/obd/createObdService';
import type { ObdService } from '@/obd/ObdService';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

const s = (at: number, speed: number, rpm = 2000): TripSample => ({
  at,
  origin: 'SIMULATED',
  values: { VEHICLE_SPEED: speed, ENGINE_RPM: rpm, MAF_FLOW: 8 },
});

describe('análise da viagem', () => {
  it('distância, frenagem forte, rotação alta e marcha lenta longa', () => {
    const acc = new DriveAccumulator(1.6, 'GASOLINE');
    let t = 0;
    for (let i = 0; i < 60; i++) acc.push(s((t += 1000), 60)); // 1 min a 60 km/h
    acc.push(s((t += 1000), 45)); // -15 km/h em 1 s: forte
    acc.push(s((t += 1000), 30)); // dentro do intervalo de 3 s: não conta de novo
    for (let i = 0; i < 5; i++) acc.push(s((t += 1000), 50, 4500));
    for (let i = 0; i < 130; i++) acc.push(s((t += 1000), 0, 800));
    const r = acc.totals();
    expect(r.km).toBeGreaterThan(0.9);
    // 60→45 conta; 45→30 cai no intervalo de 3 s; 50→0 no fim conta de novo.
    expect(r.style.hardBrakes).toBe(2);
    expect(r.style.highRpmMs).toBe(4000);
    expect(r.style.longIdles).toBe(1);
    expect(r.idleMs).toBeGreaterThan(120_000);
    expect(r.liters).toBeGreaterThan(0);
    expect(r.idleLiters).toBeGreaterThan(0);
  });

  it('leitura ausente não vira zero; diesel fica sem combustível', () => {
    const acc = new DriveAccumulator(null, null);
    acc.push({ at: 0, origin: 'REAL', values: {} });
    acc.push({ at: 1000, origin: 'REAL', values: { VEHICLE_SPEED: 50 } });
    expect(acc.totals().km).toBe(0);
    expect(acc.totals().liters).toBeNull();
  });

  it('tempo sem leitura fica anotado, porque a distância sai menor', () => {
    const acc = new DriveAccumulator(1.6, 'GASOLINE');
    acc.push(s(0, 60));
    acc.push(s(1000, 60));
    acc.push(s(181_000, 60)); // 3 min sem leitura
    acc.push({ at: 182_000, origin: 'REAL', values: { ENGINE_RPM: 2000 } });
    expect(acc.totals().missedMs).toBe(181_000);
    expect(acc.totals().km).toBeCloseTo(60 / 3600, 5);
  });

  it('estilo em palavras, normalizado pela distância', () => {
    const calm = { hardBrakes: 1, hardAccels: 0, highRpmMs: 0, longIdles: 0, idleMs: 0 };
    expect(rateStyle(calm, 30).rating).toBe('SMOOTH');
    expect(rateStyle({ ...calm, hardBrakes: 6, hardAccels: 4 }, 10).rating).toBe('AGITATED');
    expect(rateStyle({ ...calm, hardBrakes: 3 }, 10).tips[0]).toBe('BRAKES');
  });

  it('traçado: descarta ponto impreciso ou muito perto, desenha na caixa', () => {
    let r = addPoint([], -23.55, -46.63, 10);
    r = addPoint(r, -23.55001, -46.63001, 10); // ~1 m: fora
    r = addPoint(r, -23.552, -46.632, 200); // impreciso: fora
    r = addPoint(r, -23.552, -46.632, 10);
    expect(r).toHaveLength(2);
    const pts = projectRoute(r, 100, 100);
    for (const p of pts) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(100);
    }
  });

  it('JSON ruim não quebra o diário', () => {
    expect(parseDrives('{')).toEqual([]);
    expect(parseDrives('[{"id":1}]')).toEqual([]);
  });
});

describe('gravação no simulador (cenário viagem)', () => {
  let service: ObdService;
  beforeEach(() => {
    jest.useFakeTimers();
    setPreferencesForTests(new MemoryPreferences());
    resetDriveStateForTests();
  });
  afterEach(() => {
    service?.dispose();
    jest.useRealTimers();
  });

  async function connect() {
    service = createSimulatedObdService({ isDev: true }, 'viagem');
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

  it('começa sozinho quando o carro anda e guarda ao encerrar', async () => {
    await connect();
    const rec = new DriveRecorder(service, {
      now: () => Date.now(),
      wait: (ms) => new Promise((r) => setTimeout(r, ms)),
      context: () => ({ carId: 'c1', displacementL: 1.6, fuel: 'GASOLINE', fuelAssumed: false }),
    });
    void rec.start();
    expect(getDriveState().status).toBe('WATCHING');
    for (let i = 0; i < 300 && getDriveState().status !== 'RECORDING'; i++)
      await jest.advanceTimersByTimeAsync(100);
    expect(getDriveState().status).toBe('RECORDING');
    await jest.advanceTimersByTimeAsync(100_000);
    rec.endNow();
    for (let i = 0; i < 100 && getDriveState().status !== 'SAVED'; i++)
      await jest.advanceTimersByTimeAsync(100);
    rec.stop();
    const [d] = getDrives();
    expect(d).toBeDefined();
    expect(d!.km).toBeGreaterThan(1.5);
    expect(d!.style.hardBrakes).toBeGreaterThanOrEqual(1);
    expect(d!.origin).toBe('SIMULATED');
    expect(d!.kmPerL).not.toBeNull();
  });

  it('pré-compra: não grava viagem do carro avaliado', async () => {
    await connect();
    await jest.advanceTimersByTimeAsync(100);
    expect(service.beginPurchaseInspection(1, 'purchase-1')).toBe(true);
    const read = jest.spyOn(service, 'readTripSample');
    const rec = new DriveRecorder(service, {
      now: () => Date.now(),
      wait: (ms) => new Promise((r) => setTimeout(r, ms)),
      context: () => ({ carId: 'c1', displacementL: 1.6, fuel: 'GASOLINE', fuelAssumed: false }),
    });
    void rec.start();
    rec.startNow();
    await jest.advanceTimersByTimeAsync(60_000);
    rec.stop();
    expect(read).not.toHaveBeenCalled();
    expect(getDrives()).toEqual([]);
  });

  it('com o automático desligado, só grava quando pedem', async () => {
    setDriveSettings({ auto: false });
    await connect();
    const rec = new DriveRecorder(service, {
      now: () => Date.now(),
      wait: (ms) => new Promise((r) => setTimeout(r, ms)),
      context: () => ({ carId: 'c1', displacementL: 1.6, fuel: 'GASOLINE', fuelAssumed: false }),
    });
    void rec.start();
    await jest.advanceTimersByTimeAsync(30_000);
    expect(getDriveState().status).toBe('WATCHING');
    rec.stop();
  });
});
