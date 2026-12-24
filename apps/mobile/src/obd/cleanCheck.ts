import type { DiagnosticResult } from '@carcheck/obd-core';

/**
 * A verificação leu tudo e não achou código. É a única situação em que se pode dizer "sem
 * códigos de falha": consulta sem resposta não é ausência de falha.
 */
export function isCleanCheck(result: Pick<DiagnosticResult, 'dtcs' | 'assessment'>): boolean {
  const { dtcs, assessment } = result;
  return (
    dtcs.length === 0 &&
    assessment.completeness === 'COMPLETE' &&
    assessment.execution === 'COMPLETED' &&
    assessment.severity === 'NO_CODES_DETECTED'
  );
}
