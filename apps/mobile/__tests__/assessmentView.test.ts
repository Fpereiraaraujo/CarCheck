import type { DiagnosticAssessment } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import { assessmentBadges, nextStepsFor } from '@/features/result/assessmentView';

const base: DiagnosticAssessment = {
  severity: 'NO_CODES_DETECTED',
  completeness: 'COMPLETE',
  execution: 'COMPLETED',
  incomplete: [],
  milOnWithoutCodes: false,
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
    expect(nextStepsFor({ ...base, severity: 'ATTENTION', completeness: 'PARTIAL' })).toContain(
      copy.nextStepIncomplete,
    );
    expect(nextStepsFor(base)).not.toContain(copy.nextStepIncomplete);
  });
});
