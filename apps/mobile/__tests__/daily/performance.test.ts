import { createSimulatedObdService } from '@/obd/createObdService';
import type { ObdService } from '@/obd/ObdService';
import { armMeter, getMeterState, resetMeterForTests } from '@/performance/performanceMeter';
import { parseRuns } from '@/performance/performanceStore';
import { findRuns } from '@/performance/runs';
import { MemoryPreferences, preferences, setPreferencesForTests } from '@/preferences/preferences';

describe('achar as medições', () => {
  const ramp = (from: number, to: number, seconds: number, start: number, hz = 5) => {
    const out = [];
    const n = seconds * hz;
    for (let i = 0; i <= n; i++)
      out.push({ at: start + (i * 1000) / hz, kmh: from + ((to - from) * i) / n });
    return out;
  };

  it('0 a 100 a partir do parado, com interpolação', () => {
    const pts = [{ at: 0, kmh: 0 }, ...ramp(0, 110, 11, 1000)];
    const [r] = findRuns(pts);
    expect(r?.kind).toBe('ZERO_100');
    expect(r?.seconds).toBeCloseTo(10, 0); // conta da última leitura parada até 100
  });

  it('tirou o pé no meio: não vale', () => {
    const pts = [...ramp(0, 70, 5, 0), { at: 5400, kmh: 60 }, ...ramp(60, 105, 5, 5600)];
    expect(findRuns(pts).filter((r) => r.kind === 'ZERO_100')).toHaveLength(0);
  });

  it('retomada de 60 a 100 vindo de cruzeiro', () => {
    const pts = [...ramp(55, 55, 2, 0), ...ramp(55, 105, 10, 2200)];
    const r = findRuns(pts).find((x) => x.kind === 'SIXTY_100');
    expect(r?.seconds).toBeCloseTo(8, 0);
  });

  it('intervalo longo entre leituras: não mede', () => {
    expect(
      findRuns([
        { at: 0, kmh: 0 },
        { at: 5000, kmh: 50 },
        { at: 9000, kmh: 101 },
      ]),
    ).toEqual([]);
  });
});

describe('medidor no simulador (cenário viagem)', () => {
  let service: ObdService;
  beforeEach(() => {
    jest.useFakeTimers();
    setPreferencesForTests(new MemoryPreferences());
    resetMeterForTests();
  });
  afterEach(() => {
    service?.dispose();
    jest.useRealTimers();
  });

  it('mede o 0 a 100 e só mostra depois de parar', async () => {
    service = createSimulatedObdService({ isDev: true }, 'viagem');
    service.startScan();
    for (let i = 0; i < 400 && service.getState().connection.step !== 'DEVICE_FOUND'; i++)
      await jest.advanceTimersByTimeAsync(25);
    const c = service.getState().connection;
    if (c.step !== 'DEVICE_FOUND') throw new Error('sem aparelho');
    service.connect(c.devices[0]!.id);
    for (let i = 0; i < 400 && service.getState().connection.step !== 'READY'; i++)
      await jest.advanceTimersByTimeAsync(25);
    void armMeter(service, { carId: 'c1', now: () => Date.now(), newId: (i) => `r${i}` });
    await jest.advanceTimersByTimeAsync(500);
    expect(getMeterState().status).toBe('ARMED');
    // Andando (aos 30 s da volta): continua "Medindo", sem resultado.
    await jest.advanceTimersByTimeAsync(25_000);
    expect(getMeterState().status).toBe('ARMED');
    for (let i = 0; i < 1500 && getMeterState().status !== 'DONE'; i++)
      await jest.advanceTimersByTimeAsync(100);
    const st = getMeterState();
    if (st.status !== 'DONE') throw new Error(st.status);
    const zero = st.runs.find((r) => r.kind === 'ZERO_100');
    expect(zero?.seconds).toBeGreaterThan(9.5);
    expect(zero?.seconds).toBeLessThan(11.5);
    expect(zero?.origin).toBe('SIMULATED');
    expect(parseRuns(preferences().get('performance.runs')).length).toBe(st.runs.length);
  });
});
