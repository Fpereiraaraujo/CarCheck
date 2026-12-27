import type { DiagnosticResult } from '@carcheck/obd-core';
import { CancelToken, ObdSession } from '@carcheck/obd-core';
import { findScenario, MockTransport, VirtualClock } from '@carcheck/obd-sim';
import { evaluateBattery, type BatteryRecord } from '@/battery/batteryTest';
import { restingTrend } from '@/battery/batteryTrend';
import { copy } from '@/copy/pt-BR';
import type { Expense } from '@/expenses/expenses';
import type { DriveRecord } from '@/drives/driveStore';
import { driveCsv } from '@/features/drives/driveCsv';
import { diagnosticDocument } from '@/features/history/diagnosticDocument';
import { expenseCsv } from '@/features/expenses/expenseCsv';
import { summarizeCandidate } from '@/features/purchase/candidateComparison';
import { emptyDraft } from '@/features/purchase/purchaseDraft';
import { eligibleComparisonEntries } from '@/history/compare';
import type { HistoryEntry } from '@/history/HistoryStore';

const record = (
  at: number,
  voltage: number,
  patch: Partial<BatteryRecord> = {},
): BatteryRecord => ({
  ...evaluateBattery([voltage], []),
  at,
  origin: 'REAL',
  carId: 'car-a',
  ...patch,
});

describe('melhorias do benchmark', () => {
  it('relatório PDF reutiliza o diagnóstico e identifica a simulação', async () => {
    const clock = new VirtualClock();
    const session = new ObdSession(new MockTransport(findScenario('permanente'), clock), clock);
    await clock.drive(session.scan());
    await clock.drive(session.connect('sim-obdii', new CancelToken()));
    const outcome = await clock.drive(session.runDiagnostic(new CancelToken(), () => undefined));
    if (!outcome) throw new Error('sem resultado');
    const lit = diagnosticDocument(outcome.result, { lights: ['AIRBAG'], at: 1 });
    expect(lit.text).toContain(copy.dashboard.short.AIRBAG);
    expect(lit.html).toContain(copy.dashboard.short.AIRBAG);
    const document = diagnosticDocument(outcome.result);
    expect(document.text).toContain(copy.benchmark.origins.SIMULATED);
    expect(document.html).toContain('P0420');
    expect(document.html).toContain('<!doctype html>');
  });
  it('comparação antes/depois exige vínculo explícito, mesma origem e consultas completas', () => {
    const context = { vehicleId: 'car-a', purchaseRequestAt: null };
    const queries = [
      { request: 'STORED_DTCS', status: 'ANSWERED' },
      { request: 'PENDING_DTCS', status: 'ANSWERED' },
    ];
    const result = {
      id: 'current',
      origin: 'REAL',
      finishedAt: 9,
      context,
      queries,
    } as unknown as DiagnosticResult;
    const entry = (id: string, patch: Partial<DiagnosticResult> = {}): HistoryEntry => ({
      id,
      savedAt: 1,
      result: { ...result, id, finishedAt: 2, ...patch },
    });
    expect(
      eligibleComparisonEntries(result, [
        entry('good'),
        entry('other-origin', { origin: 'SIMULATED' }),
        entry('other-car', { context: { ...context, vehicleId: 'car-b' } }),
        entry('partial', { queries: [] }),
        entry('purchase', { context: { ...context, purchaseRequestAt: 1 } }),
      ]).map((e) => e.id),
    ).toEqual(['good']);
    expect(
      eligibleComparisonEntries(
        { ...result, context: { vehicleId: null, purchaseRequestAt: null } },
        [entry('good')],
      ),
    ).toEqual([]);
  });
  it('CSV de viagens não inclui rota, mantém origem e isola veículo', () => {
    const record = {
      id: 'private-id',
      carId: 'car-a',
      startedAt: 0,
      endedAt: 60000,
      km: 1.5,
      movingMs: 50000,
      idleMs: 10000,
      maxSpeed: null,
      liters: null,
      kmPerL: null,
      origin: 'SIMULATED',
      end: 'STOPPED',
      route: [{ lat: -25.123456, lng: -49.123456 }],
    } as unknown as DriveRecord;
    const csv = driveCsv([record, { ...record, carId: 'car-b', km: 999 }], 'car-a');
    expect(csv).toContain(copy.benchmark.origins.SIMULATED);
    expect(csv).toContain('"1,50"');
    expect(csv).not.toMatch(/private-id|car-a|25\.123456|49\.123456|999,00/);
  });
  it('tendência não mistura carros, simulação, reprodução e repouso com motor ligado', () => {
    expect(
      restingTrend(
        [
          record(5, 12.4),
          record(1, 12.6),
          record(3, 12.5),
          record(4, 12.0, { carId: 'car-b' }),
          record(6, 12.0, { origin: 'SIMULATED' }),
          record(7, 12.0, { origin: 'REPLAY' }),
          record(8, 14.2),
          record(9, NaN),
          record(5, 11.9),
        ],
        'car-a',
      ),
    ).toEqual([
      { at: 1, value: 12.6 },
      { at: 3, value: 12.5 },
      { at: 5, value: 12.4 },
    ]);
    expect(restingTrend([record(1, 12.6)], null)).toEqual([]);
  });

  it('candidatos preservam preço zero declarado e ausência de informação como null', () => {
    const draft = emptyDraft(1);
    expect(summarizeCandidate(draft)).toMatchObject({
      price: null,
      km: null,
      codes: null,
      origin: null,
    });
    expect(
      summarizeCandidate({
        ...draft,
        askingPrice: '0,00',
        odometer: '0',
        answers: { COLD_START: 'BAD' },
      }),
    ).toMatchObject({ price: 0, km: 0, checklistConcerns: 1, checklistAnswered: 1 });
    expect(summarizeCandidate({ ...draft, askingPrice: 'abc', odometer: '-1' })).toMatchObject({
      price: null,
      km: null,
    });
  });

  it('comparação recusa resultado de outro candidato ou sem identificação explícita', () => {
    const draft = emptyDraft(1);
    const result = {
      id: 'r',
      origin: 'SIMULATED',
      dtcs: [{ code: 'P0300' }],
      context: { purchaseCandidateId: 'purchase-2' },
    } as unknown as DiagnosticResult;
    expect(
      summarizeCandidate({ ...draft, resultId: 'r', resultSnapshot: result }).codes,
    ).toBeNull();
    expect(
      summarizeCandidate({
        ...draft,
        resultId: 'r',
        resultSnapshot: {
          ...result,
          context: { ...result.context!, purchaseCandidateId: draft.id },
        },
      }),
    ).toMatchObject({ codes: ['P0300'], origin: 'SIMULATED' });
  });

  it('CSV preserva centavos, valores ausentes e não inclui identificadores ou notas', () => {
    const expense: Expense = {
      id: 'secret-id',
      carId: 'secret-car',
      category: 'MAINTENANCE',
      at: new Date(2026, 11, 1).getTime(),
      amountCents: 12050,
      km: null,
      liters: null,
      fullTank: false,
      note: '=INJECTION()',
    };
    const csv = expenseCsv([expense]);
    expect(csv).toContain(copy.benchmark.expenseColumns[0]);
    expect(csv).toContain('"01/12/2026"');
    expect(csv).toContain('"120,50";"";""');
    expect(csv).not.toMatch(/secret|INJECTION/);
  });
});
