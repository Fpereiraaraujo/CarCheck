import { copy } from '@/copy/pt-BR';
import {
  addMonths,
  calendarDays,
  carStatus,
  forgetCar,
  GENERIC_INTERVALS,
  getMaintenance,
  itemStatus,
  parseMaintenance,
  recordService,
  removeService,
  setItemHidden,
  setItemInterval,
  type CarMaintenance,
} from '@/maintenance/maintenance';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

const day = 86_400_000;
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();
const NOW = at(2026, 12, 15);

const withOil = (lastAt: number, km: number | null): CarMaintenance => ({
  intervals: {},
  last: { OIL: { at: lastAt, km } },
});

describe('manutenção: situação de cada item', () => {
  it('soma meses de calendário sem pular para o mês seguinte', () => {
    expect(new Date(addMonths(at(2026, 1, 31), 1)).getDate()).toBe(28);
    expect(new Date(addMonths(at(2024, 1, 31), 1)).getDate()).toBe(29);
    expect(new Date(addMonths(at(2026, 3, 10), 12)).getFullYear()).toBe(2027);
  });

  it('sem a última troca registrada o app não chuta: UNKNOWN', () => {
    const s = itemStatus(undefined, 'OIL', 50_000, NOW);
    expect(s.status).toBe('UNKNOWN');
    expect(s.interval).toEqual(GENERIC_INTERVALS.OIL);
    expect(s.custom).toBe(false);
  });

  it('em dia, perto de vencer e vencido por km', () => {
    const data = withOil(at(2026, 10, 1), 40_000);
    expect(itemStatus(data, 'OIL', 45_000, NOW)).toMatchObject({
      status: 'OK',
      dueKm: 50_000,
      remainingKm: 5_000,
    });
    expect(itemStatus(data, 'OIL', 49_200, NOW).status).toBe('SOON');
    expect(itemStatus(data, 'OIL', 50_300, NOW)).toMatchObject({
      status: 'OVERDUE',
      remainingKm: -300,
    });
  });

  it('no dia do vencimento ainda não está atrasado; no seguinte, sim', () => {
    const data = withOil(NOW, null);
    const due = itemStatus(data, 'OIL', null, NOW).dueAt ?? 0;
    expect(itemStatus(data, 'OIL', null, due)).toMatchObject({ status: 'SOON', remainingDays: 0 });
    expect(itemStatus(data, 'OIL', null, due + 86_400_000).status).toBe('OVERDUE');
  });

  it('vence pelo tempo mesmo rodando pouco (o que vier primeiro)', () => {
    const data = withOil(at(2025, 12, 1), 40_000);
    const s = itemStatus(data, 'OIL', 41_000, NOW);
    expect(s.status).toBe('OVERDUE');
    expect(s.remainingKm).toBe(9_000);
    expect(s.remainingDays).toBeLessThan(0);
  });

  it('perto de vencer pela data (30 dias)', () => {
    const data = withOil(at(2026, 1, 1), 40_000);
    const s = itemStatus(data, 'OIL', null, NOW);
    expect(s.status).toBe('SOON');
    expect(s.remainingKm).toBeNull(); // sem km atual, não conta km
    expect(s.remainingDays).toBe(17); // 15/12/2026 → 01/01/2027
  });

  it('sem km atual e item só por km: continua UNKNOWN, não vira "em dia"', () => {
    const data: CarMaintenance = {
      intervals: {},
      last: { SPARK_PLUGS: { at: NOW - day, km: 10_000 } },
    };
    expect(itemStatus(data, 'SPARK_PLUGS', null, NOW).status).toBe('UNKNOWN');
    expect(itemStatus(data, 'SPARK_PLUGS', 20_000, NOW).status).toBe('OK');
  });

  it('intervalo ajustado pelo usuário vale no lugar do genérico', () => {
    const data: CarMaintenance = {
      intervals: { OIL: { km: 5_000, months: 6 } },
      last: { OIL: { at: at(2026, 11, 1), km: 40_000 } },
    };
    expect(itemStatus(data, 'OIL', 44_500, NOW)).toMatchObject({
      custom: true,
      dueKm: 45_000,
      status: 'SOON',
    });
  });

  it('dias por calendário, sem depender da hora do registro', () => {
    expect(calendarDays(at(2026, 12, 15) + 3 * 3_600_000, at(2027, 12, 15) - 11 * 3_600_000)).toBe(
      365,
    );
    expect(calendarDays(NOW, NOW)).toBe(0);
    expect(copy.maintenance.interval(null, 24)).toBe('a cada 24 meses');
    expect(copy.maintenance.interval('10.000', 12)).toBe('a cada 10.000 km ou 12 meses');
  });

  it('item oculto sai da lista', () => {
    const data: CarMaintenance = { intervals: {}, last: {}, hidden: ['TIMING_BELT'] };
    const list = carStatus(data, 50_000, NOW);
    expect(list).toHaveLength(8);
    expect(list.some((s) => s.item === 'TIMING_BELT')).toBe(false);
  });

  it('lista com os mais urgentes primeiro', () => {
    const data: CarMaintenance = {
      intervals: {},
      last: {
        OIL: { at: at(2025, 1, 1), km: 10_000 },
        AIR_FILTER: { at: at(2026, 11, 1), km: 49_500 },
      },
    };
    const list = carStatus(data, 50_000, NOW);
    expect(list[0]).toMatchObject({ item: 'OIL', status: 'OVERDUE' });
    expect(list.at(-1)).toMatchObject({ item: 'AIR_FILTER', status: 'OK' });
    expect(list).toHaveLength(9);
  });
});

describe('manutenção: armazenamento', () => {
  beforeEach(() => setPreferencesForTests(new MemoryPreferences()));

  it('leitura descarta item, número e data estranhos', () => {
    expect(parseMaintenance('{quebrado')).toEqual({ cars: {}, logs: [] });
    const parsed = parseMaintenance(
      JSON.stringify({
        cars: {
          a: {
            intervals: { OIL: { km: -1, months: 6 }, XYZ: { km: 1 }, COOLANT: { km: 'x' } },
            last: { OIL: { at: 'ontem' }, BATTERY: { at: 1000, km: 5.5 } },
          },
        },
        logs: [
          { id: 'l1', carId: 'a', items: ['OIL', 'NADA'], at: 1000, km: 10 },
          { id: 'l2', carId: 'a', items: [], at: 1000 },
        ],
      }),
    );
    expect(parsed.cars.a).toEqual({
      intervals: { OIL: { km: null, months: 6 } },
      last: { BATTERY: { at: 1000, km: null } },
    });
    expect(parsed.logs).toEqual([
      { id: 'l1', carId: 'a', items: ['OIL'], at: 1000, km: 10, note: '' },
    ]);
  });

  it('registro antigo não substitui a última troca mais recente', () => {
    recordService({
      id: 'n',
      carId: 'a',
      items: ['OIL'],
      at: at(2026, 6, 1),
      km: 40_000,
      note: '',
    });
    recordService({
      id: 'o',
      carId: 'a',
      items: ['OIL'],
      at: at(2025, 6, 1),
      km: 30_000,
      note: '',
    });
    expect(getMaintenance().cars.a?.last.OIL).toEqual({ at: at(2026, 6, 1), km: 40_000 });
    expect(getMaintenance().logs.map((l) => l.id)).toEqual(['n', 'o']);
  });

  it('remover o registro mais novo volta para o anterior; remover o último limpa', () => {
    recordService({
      id: 'o',
      carId: 'a',
      items: ['OIL'],
      at: at(2025, 6, 1),
      km: 30_000,
      note: '',
    });
    recordService({
      id: 'n',
      carId: 'a',
      items: ['OIL'],
      at: at(2026, 6, 1),
      km: 40_000,
      note: '',
    });
    removeService('n');
    expect(getMaintenance().cars.a?.last.OIL).toEqual({ at: at(2025, 6, 1), km: 30_000 });
    removeService('o');
    expect(getMaintenance().cars.a?.last.OIL).toBeUndefined();
  });

  it('ocultar e voltar a acompanhar um item; leitura descarta item oculto inválido', () => {
    setItemHidden('a', 'TIMING_BELT', true);
    setItemHidden('a', 'TIMING_BELT', true);
    expect(getMaintenance().cars.a?.hidden).toEqual(['TIMING_BELT']);
    setItemHidden('a', 'TIMING_BELT', false);
    expect(getMaintenance().cars.a).not.toHaveProperty('hidden');
    expect(
      parseMaintenance(JSON.stringify({ cars: { a: { hidden: ['OIL', 'X', 'OIL'] } } })).cars.a
        ?.hidden,
    ).toEqual(['OIL']);
  });

  it('intervalo vazio volta ao genérico; carro removido some com tudo', () => {
    setItemInterval('a', 'OIL', { km: 5_000, months: null });
    expect(getMaintenance().cars.a?.intervals.OIL).toEqual({ km: 5_000, months: null });
    setItemInterval('a', 'OIL', { km: null, months: null });
    expect(getMaintenance().cars.a?.intervals.OIL).toBeUndefined();
    recordService({ id: 'x', carId: 'a', items: ['OIL'], at: NOW, km: null, note: '' });
    recordService({ id: 'y', carId: 'b', items: ['OIL'], at: NOW, km: null, note: '' });
    forgetCar('a');
    expect(getMaintenance().cars.a).toBeUndefined();
    expect(getMaintenance().logs.map((l) => l.id)).toEqual(['y']);
  });
});
