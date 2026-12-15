import { describe, expect, it } from 'vitest';

import { deriveOutcome, type OutcomeInput } from '../src';

const ok = (request: OutcomeInput['queries'][number]['request']) =>
  ({ request, status: 'OK' }) as const;

const base: OutcomeInput = {
  queries: [ok('MONITOR_STATUS'), ok('STORED_DTCS'), ok('PENDING_DTCS')],
  dtcs: [],
  mil: {
    status: 'OK',
    value: { on: false, dtcCount: 0 },
    unit: 'none',
    kind: 'MEASURED',
    at: 0,
    origin: 'SIMULATED',
    ecu: null,
    raw: '',
  },
  cancelled: false,
};

describe('deriveOutcome', () => {
  it('sem códigos, MIL apagada e modos 03/07 respondendo → NO_FAULTS_FOUND', () => {
    expect(deriveOutcome(base)).toBe('NO_FAULTS_FOUND');
  });

  it('qualquer código → ATTENTION', () => {
    expect(
      deriveOutcome({
        ...base,
        dtcs: [{ code: 'P0301', system: 'P', states: ['STORED'], ecu: null }],
      }),
    ).toBe('ATTENTION');
  });

  it('MIL acesa sem código lido → ATTENTION', () => {
    expect(
      deriveOutcome({
        ...base,
        mil: { ...base.mil, value: { on: true, dtcCount: 1 } } as OutcomeInput['mil'],
      }),
    ).toBe('ATTENTION');
  });

  it('modo 07 sem resposta → PARTIAL, nunca "sem falhas"', () => {
    expect(
      deriveOutcome({
        ...base,
        queries: [ok('STORED_DTCS'), { request: 'PENDING_DTCS', status: 'TIMEOUT' }],
      }),
    ).toBe('PARTIAL');
  });

  it('nenhuma consulta de códigos respondeu → INCONCLUSIVE', () => {
    expect(
      deriveOutcome({
        ...base,
        queries: [
          { request: 'STORED_DTCS', status: 'TIMEOUT' },
          { request: 'PENDING_DTCS', status: 'INVALID' },
        ],
      }),
    ).toBe('INCONCLUSIVE');
  });

  it('consulta ausente (não feita) não conta como resposta', () => {
    expect(deriveOutcome({ ...base, queries: [] })).toBe('INCONCLUSIVE');
  });

  it('cancelado depois de ler os códigos → PARTIAL', () => {
    expect(deriveOutcome({ ...base, cancelled: true })).toBe('PARTIAL');
  });
});
