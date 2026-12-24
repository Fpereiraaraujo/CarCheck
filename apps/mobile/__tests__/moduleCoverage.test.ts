import type { KLineProbeOutcome, ProbeOutcome } from '@carcheck/obd-core';
import {
  loadModuleCoverage,
  moduleCoverageForCar,
  saveModuleCoverage,
  summarizeProbe,
} from '@/features/expanded/moduleCoverage';
import { MemoryPreferences } from '@/preferences/preferences';
import type { Car } from '@/vehicle/vehicle';

const car: Car = {
  id: 'cerato',
  make: 'Kia',
  model: 'Cerato',
  year: 2011,
  engine: '1.6',
  fuel: 'GASOLINE',
  transmission: 'AUTOMATIC',
  version: 'EX',
  odometerKm: null,
  odometerAt: null,
};
const can: ProbeOutcome = {
  status: 'DONE',
  restored: true,
  modules: [
    {
      module: 'ABS',
      uds: { kind: 'DATA', lines: ['raw-data-never-store'] },
      kwp: { kind: 'NEGATIVE', lines: ['raw-negative'] },
    },
    { module: 'SRS', uds: { kind: 'NO_DATA' }, kwp: { kind: 'ERROR', detail: 'raw-error' } },
    { module: 'TCM', uds: { kind: 'NO_DATA' }, kwp: { kind: 'NO_DATA' } },
  ],
};
const kline: KLineProbeOutcome = {
  status: 'DONE',
  restored: true,
  modules: [
    { module: 'SRS', init: 'ERROR', reads: [] },
    {
      module: 'ABS',
      init: 'OK',
      reads: [{ kind: 'NEGATIVE', lines: ['raw'] }, { kind: 'NO_DATA' }],
    },
  ],
};

describe('evidências locais de módulos por veículo', () => {
  it('salva apenas estados de resposta (sem dados brutos) e não confunde silêncio com suporte', () => {
    const store = new MemoryPreferences();
    expect(saveModuleCoverage(car, 'ISO 15765-4', 'CAN', can, 'REAL', 100, store)).toBe(true);
    const records = loadModuleCoverage(store);
    expect(records[0]?.observations).toEqual([
      { module: 'ABS', readings: ['DATA', 'NEGATIVE'] },
      { module: 'SRS', readings: ['NO_DATA', 'ERROR'] },
      { module: 'TCM', readings: ['NO_DATA', 'NO_DATA'] },
    ]);
    expect(store.get('expanded.modules')).not.toContain('raw');
    expect(store.get('expanded.modules')).not.toContain('lines');
    expect(store.get('expanded.modules')).not.toContain('codes');
  });
  it('rejeita simulação, replay, marca fora do escopo, carro incompleto e sessão não restaurada', () => {
    const store = new MemoryPreferences();
    for (const origin of ['SIMULATED', 'REPLAY'] as const)
      expect(saveModuleCoverage(car, 'CAN', 'CAN', can, origin, 1, store)).toBe(false);
    expect(
      saveModuleCoverage({ ...car, make: 'Toyota' }, 'CAN', 'CAN', can, 'REAL', 1, store),
    ).toBe(false);
    expect(saveModuleCoverage({ ...car, year: null }, 'CAN', 'CAN', can, 'REAL', 1, store)).toBe(
      false,
    );
    expect(saveModuleCoverage({ ...car, engine: '' }, 'CAN', 'CAN', can, 'REAL', 1, store)).toBe(
      false,
    );
    expect(saveModuleCoverage(car, null, 'CAN', can, 'REAL', 1, store)).toBe(false);
    expect(
      saveModuleCoverage(car, 'CAN', 'CAN', { ...can, restored: false }, 'REAL', 1, store),
    ).toBe(false);
    expect(
      saveModuleCoverage(
        car,
        'CAN',
        'CAN',
        { status: 'CANCELLED', restored: true },
        'REAL',
        1,
        store,
      ),
    ).toBe(false);
    expect(
      saveModuleCoverage(car, 'CAN', 'CAN', { status: 'CONNECTION_LOST' }, 'REAL', 1, store),
    ).toBe(false);
    expect(loadModuleCoverage(store)).toEqual([]);
  });
  it('separa variante, carro, protocolo e método; substitui somente a mesma combinação', () => {
    const store = new MemoryPreferences();
    expect(saveModuleCoverage(car, 'CAN', 'CAN', can, 'REAL', 1, store)).toBe(true);
    expect(saveModuleCoverage(car, 'CAN', 'CAN', can, 'REAL', 2, store)).toBe(true);
    expect(saveModuleCoverage(car, 'ISO 14230', 'KLINE', kline, 'REAL', 3, store)).toBe(true);
    expect(saveModuleCoverage(car, 'ISO 14230', 'CAN', can, 'REAL', 4, store)).toBe(true);
    const records = loadModuleCoverage(store);
    expect(moduleCoverageForCar(car, records).map((p) => p.at)).toEqual([4, 3, 2]);
    for (const changed of [
      { id: 'other' },
      { make: 'Hyundai' },
      { model: 'Rio' },
      { year: 2012 },
      { engine: '2.0' },
      { transmission: 'MANUAL' as const },
      { fuel: 'FLEX' as const },
      { version: 'LX' },
    ]) {
      expect(moduleCoverageForCar({ ...car, ...changed }, records)).toEqual([]);
    }
    expect(summarizeProbe('CAN', kline)).toBeNull();
    expect(summarizeProbe('KLINE', can)).toBeNull();
    expect(summarizeProbe('KLINE', kline)).toEqual([
      { module: 'SRS', readings: ['ERROR', 'ERROR'] },
      { module: 'ABS', readings: ['NEGATIVE', 'NO_DATA'] },
    ]);
  });
  it('não aceita armazenamento danificado nem anuncia gravação falsa', () => {
    const store = new MemoryPreferences({ 'expanded.modules': '[null,{},"CAN"]' });
    expect(loadModuleCoverage(store)).toEqual([]);
    store.set('expanded.modules', '{');
    expect(loadModuleCoverage(store)).toEqual([]);
    jest.spyOn(store, 'set').mockImplementation(() => undefined);
    expect(saveModuleCoverage(car, 'CAN', 'CAN', can, 'REAL', 1, store)).toBe(false);
  });
});
