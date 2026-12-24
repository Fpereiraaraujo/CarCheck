import type { DiagnosticResult } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import { explainDtc } from '@/copy/dtcCatalog';
import { isCleanCheck } from '@/obd/cleanCheck';

import { openKeys } from '../engine';
import type { AlertsState, Observation } from '../types';

const a = copy.alerts;

/**
 * Os modos 03 e 07 responderam de fato? Só aí a ausência de um código conta como "não apareceu".
 * Sem resposta, timeout ou queda não querem dizer "sem códigos" (ADR 0006).
 */
export function dtcQueriesAnswered(result: DiagnosticResult): boolean {
  const answered = (req: 'STORED_DTCS' | 'PENDING_DTCS') =>
    result.queries.some((q) => q.request === req && q.status === 'ANSWERED');
  return answered('STORED_DTCS') && answered('PENDING_DTCS');
}

/**
 * Observações de uma verificação concluída: um episódio por código (pendente = 1, confirmado ou
 * permanente = 2), o fechamento dos códigos que sumiram numa leitura válida e o evento
 * "verificação concluída". A central só lê: nunca apaga códigos.
 */
export function diagnosticObservations(
  result: DiagnosticResult,
  carId: string,
  state: AlertsState,
  enabled: { diagnostic: boolean },
): Observation[] {
  const out: Observation[] = [];
  const base = { carId, origin: result.origin, at: result.finishedAt };
  const codes = result.dtcs.length;
  // "Nenhum código" só com leitura completa; interrompida também é incompleta.
  const incomplete =
    result.assessment.incomplete.length > 0 || (codes === 0 && !isCleanCheck(result));
  out.push({
    ...base,
    key: `diagnostic.done:${carId}:${result.id}`,
    ruleId: 'diagnostic.done',
    category: 'diagnostic',
    level: 1,
    event: true,
    notify: false,
    present: {
      title: a.diagnosticDone.title,
      body: incomplete
        ? `${codes ? a.diagnosticDone.codes(codes) : ''} ${a.diagnosticDone.incomplete}`.trim()
        : codes
          ? a.diagnosticDone.codes(codes)
          : a.diagnosticDone.none,
      severity: 'info',
      source: 'ecu',
      route: '/resultado',
    },
  });
  if (!enabled.diagnostic) return out;

  const prefix = `dtc.new:${carId}:`;
  const seen = new Set<string>();
  for (const dtc of result.dtcs) {
    const key = `${prefix}${dtc.code}`;
    seen.add(key);
    const confirmed = dtc.states.includes('STORED') || dtc.states.includes('PERMANENT');
    const meaning = explainDtc(dtc.code)?.title ?? a.dtc.unknownMeaning;
    const stateLabel = dtc.states.map((s) => copy.dtcStates[s].label.toLowerCase()).join(', ');
    out.push({
      ...base,
      key,
      ruleId: 'dtc.new',
      category: 'diagnostic',
      level: confirmed ? 2 : 1,
      notify: true,
      close: { status: 'unconfirmed', note: a.dtc.gone },
      present: {
        title: confirmed ? a.dtc.title(dtc.code) : a.dtc.pendingTitle(dtc.code),
        body: a.dtc.body(meaning, stateLabel),
        // Sem catálogo revisado por mecânico, nenhum código vira "crítico" sozinho (ADR 0006).
        severity: confirmed ? 'warning' : 'info',
        source: 'ecu',
        code: dtc.code,
        note: a.dtc.note,
        route: `/falha/${dtc.code}`,
      },
    });
  }
  const answered = dtcQueriesAnswered(result);
  for (const key of openKeys(state, prefix)) {
    if (seen.has(key)) continue;
    out.push({
      ...base,
      key,
      ruleId: 'dtc.new',
      category: 'diagnostic',
      level: answered ? 0 : null,
      close: { status: 'unconfirmed', note: a.dtc.gone },
    });
  }
  return out;
}
