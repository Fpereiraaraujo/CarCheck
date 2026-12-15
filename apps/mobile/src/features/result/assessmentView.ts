import type { DiagnosticAssessment } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import type { StatusTone } from '@/design-system/tokens';

export interface AssessmentBadge {
  tone: StatusTone;
  label: string;
}

/**
 * Selos do topo do resultado: gravidade sempre; completude e execução sempre que não forem
 * normais. Assim uma "Atenção" nunca esconde que a leitura ficou incompleta, e um verde
 * só aparece quando a leitura está completa.
 */
export function assessmentBadges(a: DiagnosticAssessment): AssessmentBadge[] {
  const severityTone: StatusTone =
    a.severity === 'ATTENTION'
      ? 'attention'
      : a.severity === 'POTENTIALLY_SERIOUS'
        ? 'serious'
        : a.severity === 'NO_CODES_DETECTED' && a.completeness === 'COMPLETE'
          ? 'ok'
          : 'neutral';
  const badges: AssessmentBadge[] = [
    { tone: severityTone, label: copy.severity[a.severity].label },
  ];
  // "Não foi possível concluir" já diz o mesmo que "Leitura inconclusiva": um selo só.
  if (
    a.completeness !== 'COMPLETE' &&
    !(a.severity === 'UNKNOWN' && a.completeness === 'INCONCLUSIVE')
  ) {
    badges.push({ tone: 'neutral', label: copy.completeness[a.completeness].label });
  }
  if (a.execution !== 'COMPLETED') {
    badges.push({ tone: 'info', label: copy.execution[a.execution].label });
  }
  return badges;
}

export function assessmentSummary(a: DiagnosticAssessment): string {
  if (a.milOnWithoutCodes) return copy.milOnWithoutCodes;
  if (a.milOnCodesUnread) return copy.milOnCodesUnread;
  return copy.severity[a.severity].summary;
}

export function nextStepsFor(a: DiagnosticAssessment, codeCount: number): string[] {
  const steps = [...copy.nextSteps[a.severity]];
  // Sem código na tela, "mostre os códigos desta tela" não faz sentido.
  if (a.severity === 'ATTENTION' && codeCount === 0) steps[0] = copy.nextStepMilWithoutCodes;
  if (a.completeness !== 'COMPLETE' && a.severity !== 'UNKNOWN')
    steps.push(copy.nextStepIncomplete);
  return steps;
}
