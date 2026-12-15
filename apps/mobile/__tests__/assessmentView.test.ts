import type { DiagnosticAssessment } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import {
  assessmentBadges,
  assessmentSummary,
  nextStepsFor,
} from '@/features/result/assessmentView';

const base: DiagnosticAssessment = {
  severity: 'NO_CODES_DETECTED',
  completeness: 'COMPLETE',
  execution: 'COMPLETED',
  incomplete: [],
  milOnWithoutCodes: false,
  milOnCodesUnread: false,
};

describe('selos do resultado', () => {
  it('verde só com leitura completa', () => {
    expect(assessmentBadges(base)).toEqual([{ tone: 'ok', label: 'Sem códigos de falha' }]);
    expect(assessmentBadges({ ...base, completeness: 'PARTIAL' })[0]?.tone).toBe('neutral');
  });

  it('atenção aparece junto com leitura incompleta e cancelamento', () => {
    const labels = assessmentBadges({
      ...base,
      severity: 'ATTENTION',
      completeness: 'PARTIAL',
      execution: 'CANCELLED',
    }).map((b) => b.label);
    expect(labels).toEqual(['Atenção', 'Leitura incompleta', 'Cancelada']);
  });

  it('leitura incompleta acrescenta o passo de verificar de novo', () => {
    expect(nextStepsFor({ ...base, severity: 'ATTENTION', completeness: 'PARTIAL' }, 1)).toContain(
      copy.nextStepIncomplete,
    );
    expect(nextStepsFor(base, 0)).not.toContain(copy.nextStepIncomplete);
  });

  it('inconclusivo mostra um selo só', () => {
    expect(
      assessmentBadges({ ...base, severity: 'UNKNOWN', completeness: 'INCONCLUSIVE' }).map(
        (b) => b.label,
      ),
    ).toEqual([copy.severity.UNKNOWN.label]);
  });

  it('luz acesa sem código: não manda mostrar códigos que não existem', () => {
    const a = { ...base, severity: 'ATTENTION' as const, milOnWithoutCodes: true };
    const steps = nextStepsFor(a, 0);
    expect(steps[0]).toBe(copy.nextStepMilWithoutCodes);
    expect(steps.join(' ')).not.toMatch(/códigos de falha desta tela/);
    expect(nextStepsFor(a, 2)[0]).toMatch(/códigos de falha desta tela/);
  });

  it('cancelado antes dos códigos não diz que o carro não informou código', () => {
    const summary = assessmentSummary({
      ...base,
      severity: 'ATTENTION',
      completeness: 'INCONCLUSIVE',
      execution: 'CANCELLED',
      milOnCodesUnread: true,
    });
    expect(summary).toBe(copy.milOnCodesUnread);
    expect(summary).not.toMatch(/não informou/);
    expect(copy.completeness.INCONCLUSIVE.body).not.toMatch(/não respondeu/);
  });
});
