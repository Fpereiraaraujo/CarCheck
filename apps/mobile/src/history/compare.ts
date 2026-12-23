import type { DiagnosticResult } from '@carcheck/obd-core';

import type { HistoryEntry } from './HistoryStore';

export interface Comparison {
  previous: HistoryEntry;
  /** Códigos que não estavam na verificação anterior. */
  newCodes: ReadonlySet<string>;
  /** Códigos da anterior que não apareceram agora (não quer dizer que foram resolvidos). */
  missingCodes: string[];
}

/** Os modos 03 e 07 responderam: só assim a lista de códigos é comparável. */
function codesRead(result: DiagnosticResult): boolean {
  const answered = (r: string) =>
    result.queries.some((q) => q.request === r && q.status === 'ANSWERED');
  return answered('STORED_DTCS') && answered('PENDING_DTCS');
}

/** Baselines selecionáveis: só vínculo explícito com o mesmo veículo e origem. */
export function eligibleComparisonEntries(
  result: DiagnosticResult,
  entries: readonly HistoryEntry[],
): HistoryEntry[] {
  const context = result.context;
  if (!context || context.purchaseRequestAt !== null || !context.vehicleId || !codesRead(result))
    return [];
  return entries
    .filter((entry) => {
      const before = entry.result;
      return (
        entry.id !== result.id &&
        before.finishedAt < result.finishedAt &&
        before.origin === result.origin &&
        before.context?.purchaseRequestAt === null &&
        before.context.vehicleId === context.vehicleId &&
        codesRead(before)
      );
    })
    .sort((a, b) => b.result.finishedAt - a.result.finishedAt);
}

/**
 * Compara com a verificação anterior de mesma origem (simulado nunca se compara com real).
 * Se alguma das duas não leu os códigos por completo, não compara: ausência de resposta
 * não é ausência de código.
 */
export function compareWithPrevious(
  result: DiagnosticResult,
  entries: readonly HistoryEntry[],
): Comparison | null {
  const previous = entries
    .filter(
      (e) =>
        e.id !== result.id &&
        (result.context?.purchaseRequestAt != null
          ? !!result.context.purchaseCandidateId &&
            e.result.context?.purchaseCandidateId === result.context.purchaseCandidateId
          : e.result.context?.purchaseRequestAt == null &&
            (!result.context ||
              !e.result.context ||
              result.context.vehicleId === e.result.context.vehicleId)) &&
        e.result.origin === result.origin &&
        e.result.finishedAt < result.finishedAt,
    )
    .sort((a, b) => b.result.finishedAt - a.result.finishedAt)[0];
  if (!previous || !codesRead(result) || !codesRead(previous.result)) return null;
  const before = new Set(previous.result.dtcs.map((d) => d.code));
  const now = new Set(result.dtcs.map((d) => d.code));
  return {
    previous,
    newCodes: new Set([...now].filter((c) => !before.has(c))),
    missingCodes: [...before].filter((c) => !now.has(c)),
  };
}
