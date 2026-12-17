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
 * Muitos carros sem o modo 0A não recusam (7F 0A 11): simplesmente não respondem (NO DATA).
 * Se, na mesma verificação, os modos 03 e 07 responderam, a comunicação estava funcionando e o
 * silêncio no 0A é tratado como "não disponível neste carro" (adendo de 17/12 da ADR 0006).
 * O resultado registra a limitação; nunca diz que não há falhas permanentes.
 */
export function permanentSilentlyUnsupported(input: Pick<AssessmentInput, 'queries'>): boolean {
  const status = (r: EcuRequestId) => input.queries.find((q) => q.request === r)?.status;
  return (
    status('PERMANENT_DTCS') === 'NO_DATA' &&
    status('STORED_DTCS') === 'ANSWERED' &&
    status('PENDING_DTCS') === 'ANSWERED'
  );
}

/**
 * Avalia o resultado em três dimensões independentes (ADR 0006):
 * gravidade (o que foi encontrado), completude (o que foi lido) e execução (como terminou).
 * Ausência de resposta nunca vira ausência de códigos.
 */
export function assessDiagnostic(input: AssessmentInput): DiagnosticAssessment {
  const answered = (r: EcuRequestId) => statusOf(input, r) === 'ANSWERED';
  const silentPermanent = permanentSilentlyUnsupported(input);
  const incomplete = FAULT_QUERIES.filter((q) => input.planned.includes(q))
    .map((request) => ({ request, status: statusOf(input, request) }))
    .filter(
      ({ request, status }) =>
        !isConcluded(request, status) && !(request === 'PERMANENT_DTCS' && silentPermanent),
    );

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
