import { describe, expect, it } from 'vitest';

import {
  assessDiagnostic,
  type AssessmentInput,
  type EcuRequestId,
  type QueryStatus,
  type TroubleCode,
} from '../src';

const PLANNED: EcuRequestId[] = ['MONITOR_STATUS', 'STORED_DTCS', 'PENDING_DTCS', 'PERMANENT_DTCS'];

const milOff: AssessmentInput['mil'] = {
  status: 'OK',
  value: { on: false, dtcCount: 0 },
  unit: 'none',
  kind: 'MEASURED',
  at: 0,
  origin: 'SIMULATED',
  ecu: null,
  raw: '',
};
const milOn: AssessmentInput['mil'] = { ...milOff, value: { on: true, dtcCount: 1 } };
const milUnknown: AssessmentInput['mil'] = { status: 'TIMEOUT', at: 0, origin: 'SIMULATED' };

const P0301: TroubleCode = { code: 'P0301', system: 'P', states: ['STORED'], ecu: null };

/** Monta a entrada: todas as consultas ANSWERED, exceto as sobrescritas. */
function input(
  overrides: Partial<Record<EcuRequestId, QueryStatus | 'OMIT'>> = {},
  extra: Partial<AssessmentInput> = {},
): AssessmentInput {
  const queries = PLANNED.flatMap((request) => {
    const status = overrides[request] ?? 'ANSWERED';
    return status === 'OMIT' ? [] : [{ request, status }];
  });
  return { planned: PLANNED, queries, dtcs: [], mil: milOff, execution: 'COMPLETED', ...extra };
}

describe('assessDiagnostic: semântica de cada consulta', () => {
  it('tudo respondido, sem códigos, luz apagada → sem códigos, completo', () => {
    expect(assessDiagnostic(input())).toMatchObject({
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
      incomplete: [],
      milOnWithoutCodes: false,
      milOnCodesUnread: false,
    });
  });

  it('três consultas de códigos esperadas e só duas respondem → parcial', () => {
    const r = assessDiagnostic(input({ PERMANENT_DTCS: 'TIMEOUT' }));
    expect(r.completeness).toBe('PARTIAL');
    expect(r.incomplete).toEqual([{ request: 'PERMANENT_DTCS', status: 'TIMEOUT' }]);
  });

  it.each(['NO_DATA', 'TIMEOUT', 'INVALID', 'NOT_RUN'] as const)(
    'modo 07 com %s não vira "sem códigos": gravidade desconhecida, parcial',
    (status) => {
      const r = assessDiagnostic(input({ PENDING_DTCS: status }));
      expect(r.severity).toBe('UNKNOWN');
      expect(r.completeness).toBe('PARTIAL');
      expect(r.incomplete).toEqual([{ request: 'PENDING_DTCS', status }]);
    },
  );

  it('consulta planejada que nem aparece nas executadas conta como não executada', () => {
    const r = assessDiagnostic(input({ PENDING_DTCS: 'OMIT' }));
    expect(r.incomplete).toEqual([{ request: 'PENDING_DTCS', status: 'NOT_RUN' }]);
    expect(r.severity).toBe('UNKNOWN');
  });

  it('modo 0A não suportado pelo carro é resposta válida: continua completo', () => {
    const r = assessDiagnostic(input({ PERMANENT_DTCS: 'UNSUPPORTED' }));
    expect(r).toMatchObject({ severity: 'NO_CODES_DETECTED', completeness: 'COMPLETE' });
  });

  it('modo 03 "não suportado" não é aceito como conclusão (é obrigatório no OBD2)', () => {
    const r = assessDiagnostic(input({ STORED_DTCS: 'UNSUPPORTED' }));
    expect(r.severity).toBe('UNKNOWN');
    expect(r.incomplete).toEqual([{ request: 'STORED_DTCS', status: 'UNSUPPORTED' }]);
  });

  it('carro que fica em silêncio no modo 0A (NO DATA), com 03 e 07 respondidos → completa', () => {
    const r = assessDiagnostic(input({ PERMANENT_DTCS: 'NO_DATA' }));
    expect(r.completeness).toBe('COMPLETE');
    expect(r.severity).toBe('NO_CODES_DETECTED');
    expect(r.incomplete).toEqual([]);
  });

  it('silêncio no modo 0A sem 07 respondido continua parcial', () => {
    const r = assessDiagnostic(input({ PENDING_DTCS: 'TIMEOUT', PERMANENT_DTCS: 'NO_DATA' }));
    expect(r.completeness).toBe('PARTIAL');
    expect(r.incomplete.map((i) => i.request)).toEqual(['PENDING_DTCS', 'PERMANENT_DTCS']);
  });

  it('resposta inválida em falhas permanentes → parcial, mas sem códigos nos modos 03/07', () => {
    const r = assessDiagnostic(input({ PERMANENT_DTCS: 'INVALID' }));
    expect(r).toMatchObject({ severity: 'NO_CODES_DETECTED', completeness: 'PARTIAL' });
  });

  it('nenhum código encontrado e modo 03 sem resposta → desconhecido, parcial', () => {
    const r = assessDiagnostic(input({ STORED_DTCS: 'TIMEOUT' }));
    expect(r).toMatchObject({ severity: 'UNKNOWN', completeness: 'PARTIAL' });
  });

  it('luz de injeção sem resposta deixa a leitura parcial mesmo sem códigos', () => {
    const r = assessDiagnostic(input({ MONITOR_STATUS: 'TIMEOUT' }, { mil: milUnknown }));
    expect(r).toMatchObject({ severity: 'NO_CODES_DETECTED', completeness: 'PARTIAL' });
  });
});

describe('assessDiagnostic: gravidade e completude são independentes', () => {
  it('código encontrado + consulta não concluída → atenção E parcial', () => {
    const r = assessDiagnostic(input({ PENDING_DTCS: 'TIMEOUT' }, { dtcs: [P0301] }));
    expect(r).toMatchObject({ severity: 'ATTENTION', completeness: 'PARTIAL' });
    expect(r.incomplete).toHaveLength(1);
  });

  it('cancelamento depois de identificar um código → atenção, parcial, cancelada', () => {
    const r = assessDiagnostic(
      input(
        { PENDING_DTCS: 'OMIT', PERMANENT_DTCS: 'OMIT' },
        { dtcs: [P0301], execution: 'CANCELLED' },
      ),
    );
    expect(r).toMatchObject({
      severity: 'ATTENTION',
      completeness: 'PARTIAL',
      execution: 'CANCELLED',
    });
    expect(r.incomplete.map((item) => item.status)).toEqual(['NOT_RUN', 'NOT_RUN']);
  });

  it('cancelamento nunca resulta em completo, mesmo com as consultas de falha feitas', () => {
    expect(assessDiagnostic(input({}, { execution: 'CANCELLED' })).completeness).toBe('PARTIAL');
  });

  it('queda de conexão → execução FAILED e parcial', () => {
    const r = assessDiagnostic(input({ PERMANENT_DTCS: 'NOT_RUN' }, { execution: 'FAILED' }));
    expect(r).toMatchObject({ completeness: 'PARTIAL', execution: 'FAILED' });
  });

  it('luz acesa sem códigos disponíveis (modos 03/07 sem resposta) → atenção, inconclusivo', () => {
    const r = assessDiagnostic(
      input({ STORED_DTCS: 'TIMEOUT', PENDING_DTCS: 'NO_DATA' }, { mil: milOn }),
    );
    expect(r).toMatchObject({
      severity: 'ATTENTION',
      completeness: 'INCONCLUSIVE',
      milOnWithoutCodes: false,
      milOnCodesUnread: true,
    });
  });

  it('luz acesa com modos 03/07 respondendo vazio → atenção, completo, sinalizado', () => {
    const r = assessDiagnostic(input({}, { mil: milOn }));
    expect(r).toMatchObject({
      severity: 'ATTENTION',
      completeness: 'COMPLETE',
      milOnWithoutCodes: true,
      milOnCodesUnread: false,
    });
  });

  it('cancelado depois da luz e antes dos códigos → não diz que o carro não informou códigos', () => {
    const r = assessDiagnostic(
      input(
        { STORED_DTCS: 'NOT_RUN', PENDING_DTCS: 'NOT_RUN', PERMANENT_DTCS: 'NOT_RUN' },
        { mil: milOn, execution: 'CANCELLED' },
      ),
    );
    expect(r).toMatchObject({
      severity: 'ATTENTION',
      completeness: 'INCONCLUSIVE',
      execution: 'CANCELLED',
      milOnWithoutCodes: false,
      milOnCodesUnread: true,
    });
  });

  it('nenhuma consulta de códigos respondida → desconhecido, inconclusivo', () => {
    const r = assessDiagnostic(
      input({ STORED_DTCS: 'TIMEOUT', PENDING_DTCS: 'INVALID', PERMANENT_DTCS: 'NO_DATA' }),
    );
    expect(r).toMatchObject({ severity: 'UNKNOWN', completeness: 'INCONCLUSIVE' });
    expect(r.incomplete).toHaveLength(3);
  });

  it('nada executado → desconhecido, inconclusivo', () => {
    const r = assessDiagnostic({ ...input(), queries: [], mil: milUnknown });
    expect(r).toMatchObject({ severity: 'UNKNOWN', completeness: 'INCONCLUSIVE' });
    expect(r.incomplete).toHaveLength(4);
  });

  it('nenhuma regra emite POTENTIALLY_SERIOUS antes do catálogo revisado (M4)', () => {
    const r = assessDiagnostic(input({}, { dtcs: [P0301], mil: milOn }));
    expect(r.severity).toBe('ATTENTION');
  });
});
