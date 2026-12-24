import type { TripSample, TripSampleOutcome } from '@carcheck/obd-core';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { ThemeProvider } from '@/design-system/theme';
import { TripScreen } from '@/features/trip/TripScreen';
import type { ObdService } from '@/obd/ObdService';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import {
  addSegment,
  airFlow,
  EMPTY_TOTALS,
  fuelFlow,
  kmPerLiter,
  MAX_GAP_MS,
  parseDisplacement,
} from '@/trip/fuel';
import {
  getTripState,
  parseTrips,
  resetTripForTests,
  startTrip,
  stopTrip,
  unmeasuredMs,
} from '@/trip/tripRecorder';

const cruise: TripSample['values'] = {
  VEHICLE_SPEED: 60,
  ENGINE_RPM: 2200,
  INTAKE_PRESSURE: 45,
  INTAKE_AIR_TEMP: 30,
};
const sample = (at: number, values = cruise): TripSample => ({ at, origin: 'SIMULATED', values });

describe('cálculo do consumo (ADR 0016)', () => {
  it('cilindrada do texto do motor', () => {
    expect(parseDisplacement('1.6 16V')).toBe(1.6);
    expect(parseDisplacement('2,0 turbo')).toBe(2);
    expect(parseDisplacement('Gamma')).toBeNull();
  });

  it('ar pelo MAF ou estimado pelo MAP; sem leitura ou sem cilindrada, null', () => {
    expect(airFlow({ MAF_FLOW: 8 }, null)).toEqual({ gs: 8, method: 'MAF' });
    const est = airFlow(cruise, 1.6);
    expect(est?.method).toBe('MAP');
    expect(est?.gs).toBeCloseTo(12.9, 1);
    expect(airFlow(cruise, null)).toBeNull();
    expect(airFlow({ ENGINE_RPM: 800 }, 1.6)).toBeNull();
  });

  it('motor desligado não consome; correções entram no cálculo', () => {
    expect(fuelFlow({ ENGINE_RPM: 0 }, 1.6, 'GASOLINE')?.gs).toBe(0);
    const base = fuelFlow({ MAF_FLOW: 13.2 }, null, 'GASOLINE')?.gs ?? 0;
    const rich = fuelFlow({ MAF_FLOW: 13.2, LONG_FUEL_TRIM_1: 10 }, null, 'GASOLINE')?.gs ?? 0;
    expect(base).toBeCloseTo(1);
    expect(rich).toBeCloseTo(1.1);
  });

  it('a 60 km/h com 1.6 dá um km/l plausível; intervalo longo não conta', () => {
    let totals = EMPTY_TOTALS;
    for (let i = 0; i < 60; i++) {
      totals = addSegment(totals, sample(i * 2000), sample((i + 1) * 2000), 1.6, 'GASOLINE');
    }
    expect(totals.km).toBeCloseTo(2, 1);
    const kml = kmPerLiter(totals);
    expect(kml).toBeGreaterThan(10);
    expect(kml).toBeLessThan(16);
    const gap = addSegment(totals, sample(0), sample(MAX_GAP_MS + 1), 1.6, 'GASOLINE');
    expect(gap.km).toBe(totals.km);
    expect(gap.skipped).toBe(totals.skipped + 1);
    // Velocidade ausente: o trecho fica de fora, não vira 0 km.
    const noSpeed = addSegment(
      EMPTY_TOTALS,
      sample(0, { ENGINE_RPM: 0 }),
      sample(1000),
      1.6,
      'GASOLINE',
    );
    expect(noSpeed).toMatchObject({ km: 0, skipped: 1 });
    expect(kmPerLiter(EMPTY_TOTALS)).toBeNull();
  });
});

describe('medição da viagem', () => {
  beforeEach(() => {
    setPreferencesForTests(new MemoryPreferences());
    resetTripForTests();
  });

  it('soma as rodadas, encerra pelo botão e guarda no histórico', async () => {
    let now = 0;
    const service = {
      readTripSample: (): Promise<TripSampleOutcome> => {
        now += 2000;
        if (now > 2000 * 40) stopTrip();
        return Promise.resolve({ status: 'OK', sample: sample(now) });
      },
    } as unknown as ObdService;
    await startTrip(service, {
      carId: 'car-a',
      fuel: 'GASOLINE',
      displacementL: 1.6,
      now: () => now,
      wait: () => Promise.resolve(),
    });
    const s = getTripState();
    expect(s.status).toBe('DONE');
    if (s.status !== 'DONE') return;
    expect(s.end).toBe('STOPPED');
    expect(s.record.km).toBeCloseTo(1.3, 1);
    expect(s.record.kmPerL).not.toBeNull();
    expect(parseTrips(JSON.stringify([s.record]))).toHaveLength(1);
  });

  it('motor parado por 5 minutos encerra sozinho; start-stop curto não', async () => {
    let now = 0;
    const service = {
      readTripSample: (): Promise<TripSampleOutcome> => {
        now += 2000;
        const off = (now > 20_000 && now < 80_000) || now > 120_000;
        return Promise.resolve({
          status: 'OK',
          sample: sample(now, off ? { ...cruise, VEHICLE_SPEED: 0, ENGINE_RPM: 0 } : cruise),
        });
      },
    } as unknown as ObdService;
    await startTrip(service, {
      carId: 'car-a',
      fuel: 'GASOLINE',
      displacementL: 1.6,
      now: () => now,
      wait: () => Promise.resolve(),
    });
    const s = getTripState();
    expect(s.status === 'DONE' && s.end).toBe('ENGINE_OFF');
    expect(now).toBe(122_000 + 300_000);
    if (s.status !== 'DONE') return;
    expect(unmeasuredMs(s.record)).toBeLessThan(60_000);
    expect(unmeasuredMs({ ...s.record, measuredMs: 60_000 })).toBe(62_000);
    // Os 5 minutos de espera não contam: a medição vai até o motor desligar.
    expect(s.record.endedAt).toBe(122_000);
    expect(s.record.measuredMs).toBeLessThanOrEqual(122_000);
  });

  it('conexão caída encerra com o que já foi medido', async () => {
    let n = 0;
    const service = {
      readTripSample: (): Promise<TripSampleOutcome> =>
        Promise.resolve(
          ++n > 3 ? { status: 'CONNECTION_LOST' } : { status: 'OK', sample: sample(n * 2000) },
        ),
    } as unknown as ObdService;
    await startTrip(service, {
      carId: 'car-a',
      fuel: 'GASOLINE',
      displacementL: 1.6,
      now: () => n * 2000,
      wait: () => Promise.resolve(),
    });
    const s = getTripState();
    expect(s.status === 'DONE' && s.end).toBe('DISCONNECTED');
  });
});

let mockService: unknown = null;
jest.mock('@/obd/ObdProvider', () => ({
  useObd: () => ({
    state: { connection: { step: 'READY' }, origin: 'SIMULATED' },
    service: mockService,
  }),
}));
jest.mock('@/features/shared/navigation', () => ({ useGoBack: () => jest.fn() }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/design-system/components/Screen', () => {
  const { View } = jest.requireActual('react-native');
  return {
    Screen: ({ children, footer }: { children: unknown; footer?: unknown }) => (
      <View>
        {children}
        {footer}
      </View>
    ),
  };
});

describe('tela de consumo', () => {
  beforeEach(() => {
    setPreferencesForTests(new MemoryPreferences());
    resetTripForTests();
  });

  it('enquanto mede, nenhum número na tela; ao encerrar, mostra o resultado', async () => {
    let now = 0;
    let release: () => void = () => undefined;
    mockService = {
      readTripSample: async (): Promise<TripSampleOutcome> => {
        now += 2000;
        if (now > 2000 * 3) await new Promise<void>((r) => (release = r));
        // Sem carro cadastrado (sem cilindrada): central com MAF.
        return { status: 'OK', sample: sample(now, { ...cruise, MAF_FLOW: 12 }) };
      },
    };
    await render(
      <ThemeProvider>
        <TripScreen />
      </ThemeProvider>,
    );
    await fireEvent.press(screen.getByTestId('trip-start'));
    expect(await screen.findByTestId('trip-measuring')).toBeTruthy();
    // Espera algumas rodadas: mesmo com leituras somadas, a tela segue sem números.
    await waitFor(() => expect(now).toBeGreaterThan(2000 * 3), { timeout: 3000 });
    expect(screen.queryAllByText(/\d/)).toEqual([]);
    await fireEvent.press(screen.getByTestId('trip-stop'));
    release();
    expect(await screen.findByTestId('trip-result')).toBeTruthy();
    // A mesma busca acha os números do resultado: a conferência de cima vale.
    expect(screen.queryAllByText(/\d/).length).toBeGreaterThan(0);
  });
});
