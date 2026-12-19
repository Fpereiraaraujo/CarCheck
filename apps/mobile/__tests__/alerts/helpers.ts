import type { DiagnosticResult, LiveSnapshot, Reading, Unit } from '@carcheck/obd-core';

export const ok = (
  value: number,
  unit: Unit = 'percent',
  origin: 'REAL' | 'SIMULATED' = 'REAL',
): Reading<number> => ({
  status: 'OK',
  value,
  unit,
  kind: 'MEASURED',
  at: 1,
  origin,
  ecu: '7E8',
  raw: '',
});

export const noData = (): Reading<number> => ({ status: 'NO_DATA', at: 1, origin: 'REAL' });
export const unsupported = (): Reading<number> => ({
  status: 'UNSUPPORTED',
  at: 1,
  origin: 'REAL',
});

export const snap = (at: number, readings: LiveSnapshot['readings']): LiveSnapshot => ({
  at,
  readings,
});

export function result(
  id: string,
  dtcs: DiagnosticResult['dtcs'],
  opts: {
    answered?: boolean;
    at?: number;
    fuel?: Reading<number>;
    origin?: 'REAL' | 'SIMULATED';
  } = {},
): DiagnosticResult {
  const answered = opts.answered ?? true;
  const status = answered ? 'ANSWERED' : 'TIMEOUT';
  return {
    id,
    origin: opts.origin ?? 'REAL',
    rulesVersion: 'test',
    startedAt: (opts.at ?? 1000) - 10,
    finishedAt: opts.at ?? 1000,
    planned: ['STORED_DTCS', 'PENDING_DTCS'],
    queries: [
      { request: 'STORED_DTCS', status },
      { request: 'PENDING_DTCS', status },
    ],
    assessment: {
      severity: dtcs.length ? 'ATTENTION' : 'NO_CODES_DETECTED',
      completeness: answered ? 'COMPLETE' : 'PARTIAL',
      execution: 'COMPLETED',
      incomplete: answered ? [] : [{ request: 'STORED_DTCS', status: 'TIMEOUT' }],
      milOnWithoutCodes: false,
      milOnCodesUnread: false,
    },
    systemsNotQueried: [],
    mil: { status: 'NOT_REQUESTED', at: null, origin: 'REAL' },
    readiness: { status: 'NOT_REQUESTED', at: null, origin: 'REAL' },
    dtcs,
    readings: opts.fuel ? { FUEL_LEVEL: opts.fuel } : {},
    batteryVoltage: { status: 'NOT_REQUESTED', at: null, origin: 'REAL' },
    limitations: [],
  } as unknown as DiagnosticResult;
}
