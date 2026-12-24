import type { DiagnosticResult } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import type { Expense } from '@/expenses/expenses';
import { carRecordDocument, carRecordRows } from '@/features/maintenance/carRecord';
import type { HistoryEntry } from '@/history/HistoryStore';
import type { Car } from '@/vehicle/vehicle';

const day = (d: number) => new Date(2026, 10, d, 12).getTime();
const car: Car = {
  id: 'a',
  make: 'Kia',
  model: 'Cerato',
  year: 2011,
  engine: '1.6',
  transmission: null,
  fuel: 'GASOLINE',
  odometerKm: 84200,
  odometerAt: day(20),
};
const expense = (p: Partial<Expense>): Expense => ({
  id: 'x',
  carId: 'a',
  at: day(5),
  category: 'PARTS',
  amountCents: 12345,
  km: null,
  liters: null,
  fullTank: false,
  note: '',
  ...p,
});
const check = (id: string, origin: 'REAL' | 'SIMULATED', codes: string[], complete = true) =>
  ({
    id,
    savedAt: day(10),
    result: {
      id,
      origin,
      finishedAt: day(10),
      dtcs: codes.map((code) => ({ code, states: ['STORED'] })),
      assessment: {
        completeness: complete ? 'COMPLETE' : 'PARTIAL',
        execution: 'COMPLETED',
        severity: codes.length ? 'CODES' : 'NO_CODES_DETECTED',
        incomplete: [],
      },
    } as unknown as DiagnosticResult,
  }) as HistoryEntry;

const input = {
  car,
  logs: [
    { id: 's1', carId: 'a', items: ['OIL' as const], at: day(1), km: 80000, note: '5W30 <b>' },
    { id: 's2', carId: 'b', items: ['OIL' as const], at: day(2), km: 1, note: 'outro carro' },
  ],
  expenses: [
    expense({ id: 's1-e', category: 'MAINTENANCE', at: day(1) }), // custo do serviço s1
    expense({ id: 'p1', note: 'Pastilha' }),
    expense({ id: 'f1', category: 'FUEL' }),
    expense({ id: 'p2', carId: 'b', note: 'outro carro' }),
  ],
  checks: [
    check('c1', 'REAL', ['P0420']),
    check('c2', 'SIMULATED', ['P0300']),
    check('c3', 'REAL', [], false),
    check('c4', 'REAL', []),
  ],
};

describe('caderneta do carro', () => {
  it('só este carro, sem repetir o serviço pelo custo e sem verificação simulada', () => {
    const rows = carRecordRows(input);
    expect(rows.services.map((s) => s.note)).toEqual(['Pastilha', '5W30 <b>']);
    expect(rows.checks.map((c) => c.text)).toEqual([
      copy.carRecord.codes('P0420'),
      copy.carRecord.incomplete,
      copy.carRecord.noCodes,
    ]);
  });

  it('documento escapa o que a pessoa digitou e não leva valores pagos', () => {
    const { html, text } = carRecordDocument({ ...input, now: day(24) });
    expect(html).toContain('5W30 &lt;b&gt;');
    expect(html).not.toContain('<b>');
    expect(html + text).not.toMatch(/123,45|outro carro|P0300/);
    expect(text).toContain('84.200 km em 20/11/2026');
    expect(text).toContain(copy.carRecord.disclaimer);
  });
});
