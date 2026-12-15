import type {
  Completeness,
  DiagnosticAssessment,
  DiagnosticResult,
  EcuRequestId,
  ExecutionStatus,
  QueryStatus,
  Severity,
} from '../model/types';

/** Consultas que detectam falhas. Leituras (temperatura, rotação...) não entram na completude. */
export const FAULT_QUERIES = [
  'MONITOR_STATUS',
  'STORED_DTCS',
  'PENDING_DTCS',
  'PERMANENT_DTCS',
] as const satisfies readonly EcuRequestId[];

/**
 * Consultas cuja recusa explícita (UNSUPPORTED) ainda conta como concluída. O modo 0A (falhas
 * permanentes) não existe em muitos carros anteriores a 2010; recusá-lo é uma resposta válida.
 * Modo 01 PID 01 e modos 03/07 são obrigatórios no OBD2: recusa = não concluída.
 */
const UNSUPPORTED_IS_CONCLUSIVE: ReadonlySet<EcuRequestId> = new Set(['PERMANENT_DTCS']);

export interface AssessmentInput {
  planned: readonly EcuRequestId[];
  queries: DiagnosticResult['queries'];
  dtcs: DiagnosticResult['dtcs'];
  mil: DiagnosticResult['mil'];
  execution: ExecutionStatus;
}

export function isConcluded(request: EcuRequestId, status: QueryStatus): boolean {
  return (
    status === 'ANSWERED' || (status === 'UNSUPPORTED' && UNSUPPORTED_IS_CONCLUSIVE.has(request))
  );
}

function statusOf(input: AssessmentInput, request: EcuRequestId): QueryStatus {
  // Consulta planejada que não aparece nas executadas = não executada.
  return input.queries.find((q) => q.request === request)?.status ?? 'NOT_RUN';
}

/**
 * Avalia o resultado em três dimensões independentes (ADR 0006):
 * gravidade (o que foi encontrado), completude (o que foi lido) e execução (como terminou).
 * Ausência de resposta nunca vira ausência de códigos.
 */
export function assessDiagnostic(input: AssessmentInput): DiagnosticAssessment {
  const incomplete = FAULT_QUERIES.filter((q) => input.planned.includes(q))
    .map((request) => ({ request, status: statusOf(input, request) }))
    .filter(({ request, status }) => !isConcluded(request, status));

  const answered = (r: EcuRequestId) => statusOf(input, r) === 'ANSWERED';
  const milOn = input.mil.status === 'OK' && input.mil.value.on;
  const hasCodes = input.dtcs.length > 0;
  const codesAnswered = answered('STORED_DTCS') && answered('PENDING_DTCS');

  let severity: Severity;
  if (hasCodes || milOn) severity = 'ATTENTION';
  else if (codesAnswered) severity = 'NO_CODES_DETECTED';
  else severity = 'UNKNOWN';

  let completeness: Completeness;
  if (!answered('STORED_DTCS') && !answered('PENDING_DTCS')) completeness = 'INCONCLUSIVE';
  else if (incomplete.length > 0 || input.execution !== 'COMPLETED') completeness = 'PARTIAL';
  else completeness = 'COMPLETE';

  return {
    severity,
    completeness,
    execution: input.execution,
    incomplete,
    milOnWithoutCodes: milOn && !hasCodes && codesAnswered,
    milOnCodesUnread: milOn && !hasCodes && !codesAnswered,
  };
}
