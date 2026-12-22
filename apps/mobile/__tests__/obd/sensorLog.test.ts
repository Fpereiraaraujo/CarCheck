import type { LiveSnapshot, Reading } from '@carcheck/obd-core';
import { act, renderHook } from '@testing-library/react-native';

import {
  chartPoints,
  chartSamples,
  EMPTY_SENSOR_LOG,
  observedInterval,
  recordLiveSnapshot,
  recordSnapshot,
  resetSensorLog,
  SENSOR_GAP_MS,
  sensorStats,
  useSensorLog,
  windowSamples,
  type SensorSample,
} from '@/obd/sensorLog';

const ok = (value: number, at: number): Reading<number> => ({
  status: 'OK',
  value,
  unit: 'rpm',
  kind: 'MEASURED',
  at,
  origin: 'REAL',
  ecu: '7E8',
  raw: '',
});
const snap = (at: number, readings: LiveSnapshot['readings']): LiveSnapshot => ({ at, readings });

describe('registro das leituras ao vivo da sessão', () => {
  it('guarda leituras novas, ignora repetidas e limita o tamanho', () => {
    let log = EMPTY_SENSOR_LOG;
    for (let i = 1; i <= 5; i++) {
      log = recordSnapshot(log, snap(i * 1000, { ENGINE_RPM: ok(800 + i, i * 1000) }), 3);
    }
    expect(log.samples.ENGINE_RPM).toEqual([
      { at: 3000, value: 803 },
      { at: 4000, value: 804 },
      { at: 5000, value: 805 },
    ]);
    // Sensor lento: a rodada seguinte repete a mesma leitura (mesmo horário). Não entra de novo.
    expect(recordSnapshot(log, snap(6000, { ENGINE_RPM: ok(805, 5000) }), 3)).toBe(log);
  });

  it('falha vira buraco (null), nunca zero; antiga, sem suporte e não pedida não entram', () => {
    let log = recordSnapshot(EMPTY_SENSOR_LOG, snap(1000, { COOLANT_TEMP: ok(80, 1000) }));
    log = recordSnapshot(
      log,
      snap(2000, {
        COOLANT_TEMP: { status: 'TIMEOUT', at: 2000, origin: 'REAL' },
        ENGINE_LOAD: { status: 'UNSUPPORTED', at: 2000, origin: 'REAL' },
        THROTTLE_POS: { status: 'NOT_REQUESTED', at: null, origin: 'REAL' },
        ENGINE_RPM: { status: 'STALE', lastValue: 900, unit: 'rpm', lastAt: 500, origin: 'REAL' },
      }),
    );
    expect(log.samples.COOLANT_TEMP).toEqual([
      { at: 1000, value: 80 },
      { at: 2000, value: null },
    ]);
    expect(log.samples.ENGINE_LOAD).toBeUndefined();
    expect(log.samples.THROTTLE_POS).toBeUndefined();
    expect(log.samples.ENGINE_RPM).toBeUndefined();
  });

  const series = (pairs: [number, number | null][]): SensorSample[] =>
    pairs.map(([at, value]) => ({ at, value }));

  it('períodos contam a partir da leitura mais recente', () => {
    const s = series([
      [0, 1],
      [200_000, 2],
      [290_000, 3],
      [310_000, 4],
    ]);
    expect(windowSamples(s, '30S').map((x) => x.value)).toEqual([3, 4]);
    expect(windowSamples(s, '5MIN').map((x) => x.value)).toEqual([2, 3, 4]);
    expect(windowSamples(s, 'SESSION')).toHaveLength(4);
    expect(windowSamples([], '30S')).toEqual([]);
  });

  it('mínimo, máximo e média só das válidas; sem válidas, nada', () => {
    const stats = sensorStats(
      series([
        [0, 10],
        [1, null],
        [2, 20],
        [3, 30],
      ]),
    );
    expect(stats).toEqual({ min: 10, max: 30, average: 20, valid: 3, missing: 1 });
    expect(sensorStats(series([[0, null]]))).toBeNull();
    expect(sensorStats([])).toBeNull();
  });

  it('frequência medida ignora pausas longas', () => {
    expect(
      observedInterval(
        series([
          [0, 1],
          [400, 1],
          [800, 1],
          [800 + SENSOR_GAP_MS + 1, 1],
          [1200 + SENSOR_GAP_MS + 1, 1],
        ]),
      ),
    ).toBe(400);
    expect(
      observedInterval(
        series([
          [0, 1],
          [400, 1],
        ]),
      ),
    ).toBeNull();
  });

  it('gráfico: pausa longa quebra a linha e o resumo não inventa valores', () => {
    expect(
      chartPoints(
        series([
          [0, 1],
          [1000, 2],
          [1000 + SENSOR_GAP_MS + 1, 3],
        ]),
      ),
    ).toEqual([1, 2, null, 3]);
    const many = series(Array.from({ length: 8 }, (_, i) => [i * 100, i < 4 ? null : i]));
    // 8 leituras em grupos de 4: grupo só com falha fica null; o outro, menor e maior.
    expect(chartPoints(many, 4)).toEqual([null, 4, 7]);
    // Pico isolado não some na decimação (média achataria 900 em ~1.000).
    const spike = series(
      Array.from({ length: 12 }, (_, i) => [i * 100, i === 5 ? 3000 : 800] as [number, number]),
    );
    expect(Math.max(...(chartPoints(spike, 4) as number[]))).toBe(3000);
  });

  it('gráfico com tempo: lacuna marcada no horário certo e picos mantidos com o horário', () => {
    expect(
      chartSamples(
        series([
          [0, 1],
          [1000 + SENSOR_GAP_MS, 2],
        ]),
      ),
    ).toEqual([
      { at: 0, value: 1 },
      { at: 1, value: null },
      { at: 1000 + SENSOR_GAP_MS, value: 2 },
    ]);
    const spike = series(
      Array.from({ length: 12 }, (_, i) => [i * 100, i === 5 ? 3000 : 800] as [number, number]),
    );
    expect(chartSamples(spike, 4)).toContainEqual({ at: 500, value: 3000 });
  });
});

it('trocar de carro com o scanner ligado não leva as leituras do anterior', async () => {
  resetSensorLog();
  const { result } = await renderHook(() => useSensorLog());
  await act(async () => recordLiveSnapshot(snap(1000, { ENGINE_RPM: ok(800, 1000) }), 'a'));
  expect(result.current).toMatchObject({ carId: 'a', samples: { ENGINE_RPM: [{ value: 800 }] } });
  await act(async () => recordLiveSnapshot(snap(2000, { COOLANT_TEMP: ok(90, 2000) }), 'b'));
  expect(result.current.carId).toBe('b');
  expect(result.current.samples.ENGINE_RPM).toBeUndefined();
  await act(async () => resetSensorLog());
});
