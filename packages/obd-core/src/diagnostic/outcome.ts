import type {
  DiagnosticOutcome,
  DiagnosticResult,
  EcuRequestId,
  ReadingStatus,
} from '../model/types';

export type OutcomeInput = Pick<DiagnosticResult, 'queries' | 'dtcs' | 'mil' | 'cancelled'>;

function statusOf(
  queries: OutcomeInput['queries'],
  request: EcuRequestId,
): ReadingStatus | undefined {
  return queries.find((q) => q.request === request)?.status;
}

/**
 * Regras estruturais do resultado (plano técnico, seção 7.6). Não classifica gravidade
 * por código: POTENTIALLY_SERIOUS só existirá com o catálogo revisado (M4).
 *
 * - Código encontrado ou luz de injeção acesa → ATTENTION.
 * - Nenhuma consulta de códigos respondeu → INCONCLUSIVE.
 * - Só parte das consultas respondeu, ou o usuário cancelou → PARTIAL.
 * - Modos 03 e 07 responderam sem códigos e a MIL está apagada → NO_FAULTS_FOUND.
 */
export function deriveOutcome(input: OutcomeInput): DiagnosticOutcome {
  const milOn = input.mil.status === 'OK' && input.mil.value.on;
  if (input.dtcs.length > 0 || milOn) return 'ATTENTION';

  const storedOk = statusOf(input.queries, 'STORED_DTCS') === 'OK';
  const pendingOk = statusOf(input.queries, 'PENDING_DTCS') === 'OK';
  if (!storedOk && !pendingOk) return 'INCONCLUSIVE';
  if (!storedOk || !pendingOk || input.cancelled) return 'PARTIAL';

  return 'NO_FAULTS_FOUND';
}
