import type { DiagnosticResult } from '@carcheck/obd-core';
import {
  analyzeLocally,
  buildVehicleContext,
  LIVE_CONTEXT_MS,
  selectVehicleResults,
  withLiveReadings,
} from '@/intelligence/context';
import { canAttach, emptyDraft } from '@/features/purchase/purchaseDraft';
import { forgetCarAnalysis, saveAnalysis } from '@/intelligence/history';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import type { Car } from '@/vehicle/vehicle';

const car: Car = {
  id: 'car-a',
  make: 'Kia',
  model: 'Cerato',
  engine: '1.6',
  year: 2011,
  fuel: 'GASOLINE',
  transmission: 'AUTOMATIC',
  odometerKm: null,
  odometerAt: null,
};
function result(id = 'result-a'): DiagnosticResult {
  return {
    id,
    context: { vehicleId: car.id, purchaseRequestAt: null },
    origin: 'REAL',
    rulesVersion: 'test',
    startedAt: 10,
    finishedAt: 20,
    planned: [],
    queries: [],
    assessment: {
      severity: 'ATTENTION',
      completeness: 'PARTIAL',
      execution: 'COMPLETED',
      incomplete: [{ request: 'STORED_DTCS', status: 'PARTIAL' }],
      milOnWithoutCodes: false,
      milOnCodesUnread: true,
    },
    systemsNotQueried: [],
    mil: {
      status: 'OK',
      value: { on: true, dtcCount: 1 },
      unit: 'none',
      kind: 'MEASURED',
      at: 20,
      origin: 'REAL',
      ecu: null,
      raw: 'private',
    },
    readiness: { status: 'NOT_REQUESTED', at: null, origin: 'REAL' },
    dtcs: [{ code: 'P0301', system: 'P', states: ['STORED'], ecu: '7E8' }],
    readings: {
      ENGINE_RPM: { status: 'STALE', lastValue: 900, lastAt: 10, origin: 'REAL', unit: 'rpm' },
    },
    batteryVoltage: { status: 'TIMEOUT', at: 20, origin: 'REAL' },
    limitations: [],
  };
}
test('somente histórico real com vínculo inequívoco alimenta o contexto', () => {
  const real = result();
  const cases = [
    real,
    { ...result('demo'), origin: 'SIMULATED' as const },
    { ...result('other'), context: { vehicleId: 'car-b', purchaseRequestAt: null } },
    { ...result('purchase'), context: { vehicleId: null, purchaseRequestAt: 4 } },
  ];
  expect(
    selectVehicleResults(
      cases.map((r) => ({ id: r.id, savedAt: 20, result: r })),
      car.id,
    ),
  ).toEqual([real]);
  const context = buildVehicleContext(car, real, false);
  expect(context.evidence.find((e) => e.id === 'sensor:ENGINE_RPM')?.value).toBeNull();
  expect(context.evidence.find((e) => e.id === 'mil')?.value).toBe(true);
  expect(analyzeLocally(context).findings).toHaveLength(3);
  expect(JSON.stringify(context)).not.toContain('private');
  expect(JSON.stringify(context)).not.toContain(car.id);
});

test('uma leitura de outro veículo não gera análise falsa', () => {
  const context = buildVehicleContext({ ...car, id: 'other' }, result(), true);
  expect(context.checkedAt).toBeNull();
  expect(context.evidence).toEqual([]);
  expect(analyzeLocally(context).available).toBe(0);
});

test('consultas focadas minimizam dados e nunca apresentam leitura antiga como atual', () => {
  const real = result();
  const sensor = buildVehicleContext(car, real, true, 'sensor:COOLANT_TEMP');
  expect(sensor.evidence).toEqual([
    expect.objectContaining({ id: 'sensor:COOLANT_TEMP', value: null, status: 'NOT_REQUESTED' }),
  ]);
  expect(buildVehicleContext(car, real, true, 'maintenance').evidence).toEqual([]);
  const codes = buildVehicleContext(car, real, false, 'codes');
  expect(codes.evidence.some((item) => item.id.startsWith('sensor:'))).toBe(false);
  expect(codes.evidence.some((item) => item.id.startsWith('dtc:P0301'))).toBe(true);
});

test('laudo de compra só vincula uma execução solicitada pelo rascunho e concluída', () => {
  const draft = { ...emptyDraft(1), checkRequestedAt: 10 };
  const real = result();
  const purchase = { ...real, context: { vehicleId: null, purchaseRequestAt: 10 } };
  expect(canAttach(draft, real)).toBe(false);
  expect(canAttach(draft, purchase)).toBe(true);
  expect(canAttach({ ...draft, checkRequestedAt: 11 }, purchase)).toBe(false);
  expect(
    canAttach(draft, {
      ...purchase,
      assessment: { ...purchase.assessment, execution: 'CANCELLED' },
    }),
  ).toBe(false);
});

test('histórico local só guarda relatório solicitado, deduplica e remove por veículo', () => {
  const storage = new MemoryPreferences();
  setPreferencesForTests(storage);
  const report = {
    vehicleId: car.id,
    id: 'r1',
    at: 20,
    source: 'LOCAL' as const,
    report: 'Resumo',
  };
  saveAnalysis(report);
  saveAnalysis(report);
  saveAnalysis({ ...report, vehicleId: 'car-b' });
  expect(JSON.parse(storage.get('ai.history') ?? '[]')).toHaveLength(2);
  forgetCarAnalysis(car.id);
  expect(JSON.parse(storage.get('ai.history') ?? '[]')).toEqual([
    { ...report, vehicleId: 'car-b' },
  ]);
});

describe('pergunta sobre uma peça do Raio-X', () => {
  const context = (part: string) => buildVehicleContext(car, result(), true, `part:${part}`);

  it('leva só a peça e os códigos ligados a ela', () => {
    const ids = (part: string) => context(part).evidence.map((e) => e.id);
    expect(ids('cyl1')).toContain('part:cyl1');
    expect(ids('cyl1').some((id) => id.includes('P0301'))).toBe(true);
    expect(ids('radiator').some((id) => id.includes('P0301'))).toBe(false);
    expect(ids('inventada').some((id) => id.startsWith('part:'))).toBe(false);
  });

  it('usa a leitura ao vivo recente, real e do mesmo carro; nunca outra', () => {
    const at = 1_000_000;
    const log = { carId: car.id, samples: { ENGINE_RPM: [{ at, value: 812 }] } };
    const rpm = (l: typeof log, origin: 'REAL' | 'SIMULATED', now = at) =>
      withLiveReadings(context('cyl1'), car.id, l, origin, now).evidence.find(
        (e) => e.id === 'sensor:ENGINE_RPM',
      )?.value;
    expect(rpm(log, 'REAL')).toBe(812);
    expect(rpm(log, 'SIMULATED')).toBeNull();
    expect(rpm({ ...log, carId: 'car-b' }, 'REAL')).toBeNull();
    expect(rpm(log, 'REAL', at + LIVE_CONTEXT_MS + 1)).toBeNull();
  });
});
