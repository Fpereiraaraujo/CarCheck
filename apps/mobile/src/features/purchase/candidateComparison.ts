import { parseBrlMinor } from './marketPrice';
import { parseOdometer, type PurchaseDraft } from './purchaseDraft';

/** Sem pontuação ou inferência de saúde. Dados de documentos e OBD possuem origem distinta. */
export function summarizeCandidate(draft: PurchaseDraft) {
  const price = parseBrlMinor(draft.askingPrice);
  const km = parseOdometer(draft.odometer);
  const result = draft.resultSnapshot;
  const bound =
    result && result.id === draft.resultId && result.context?.purchaseCandidateId === draft.id;
  const codes = bound ? result.dtcs.map((d) => d.code) : null;
  return {
    price: typeof price === 'number' ? price : null,
    km: typeof km === 'number' ? km : null,
    codes,
    origin: bound ? result.origin : null,
    completeness: bound ? (result.assessment?.completeness ?? null) : null,
    checklistConcerns: Object.values(draft.answers).filter((a) => a === 'BAD').length,
    checklistAnswered: Object.values(draft.answers).length,
    history: draft.history?.environment ?? null,
    historyFindings:
      draft.history?.categories.filter((category) => category.status === 'FOUND').length ?? null,
  };
}
