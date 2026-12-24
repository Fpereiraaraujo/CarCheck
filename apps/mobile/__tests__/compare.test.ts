import type { DiagnosticResult, QueryStatus } from '@carcheck/obd-core';

import { compareWithPrevious } from '@/history/compare';
import type { HistoryEntry } from '@/history/HistoryStore';

function result(
  id: string,
  finishedAt: number,
  codes: string[],
  opts: { origin?: DiagnosticResult['origin']; pending?: QueryStatus } = {},
): DiagnosticResult {
  return {
    id,
    origin: opts.origin ?? 'REAL',
    finishedAt,
    queries: [
      { request: 'STORED_DTCS', status: 'ANSWERED' },
      { request: 'PENDING_DTCS', status: opts.pending ?? 'ANSWERED' },
    ],
    dtcs: codes.map((code) => ({ code, system: 'P', states: ['STORED'], ecu: '7E8' })),
  } as unknown as DiagnosticResult;
}
const entry = (r: DiagnosticResult): HistoryEntry => ({
  id: r.id,
  savedAt: r.finishedAt,
  result: r,
});

describe('comparação com a verificação anterior', () => {
  it('marca códigos novos e os que não apareceram', () => {
    const before = result('a', 1, ['P0171', 'P0420']);
    const now = result('b', 2, ['P0420', 'P0301']);
    const c = compareWithPrevious(now, [entry(now), entry(before)]);
    expect([...(c?.newCodes ?? [])]).toEqual(['P0301']);
    expect(c?.missingCodes).toEqual(['P0171']);
    expect(c?.previous.id).toBe('a');
  });

  it('usa a anterior mais recente, nunca uma posterior', () => {
    const old = result('a', 1, ['P0100']);
    const prev = result('b', 2, ['P0171']);
    const now = result('c', 3, ['P0171']);
    const later = result('d', 4, []);
    expect(compareWithPrevious(now, [entry(old), entry(prev), entry(later)])?.previous.id).toBe(
      'b',
    );
  });

  it('simulado não se compara com real', () => {
    const real = result('a', 1, ['P0171']);
    const sim = result('b', 2, [], { origin: 'SIMULATED' });
    expect(compareWithPrevious(sim, [entry(real)])).toBeNull();
  });

  it('leitura incompleta (agora ou antes) não compara: sem resposta não é sem código', () => {
    const before = result('a', 1, ['P0171']);
    const partialNow = result('b', 2, [], { pending: 'NO_DATA' });
    expect(compareWithPrevious(partialNow, [entry(before)])).toBeNull();
    const partialBefore = result('c', 1, [], { pending: 'TIMEOUT' });
    expect(compareWithPrevious(result('d', 2, ['P0171']), [entry(partialBefore)])).toBeNull();
  });

  it('pula a verificação interrompida e compara com a última que leu os códigos', () => {
    const full = result('a', 1, ['P0171']);
    const cut = result('b', 2, [], { pending: 'TIMEOUT' });
    const c = compareWithPrevious(result('c', 3, ['P0171']), [entry(cut), entry(full)]);
    expect(c?.previous.id).toBe('a');
    expect([...(c?.newCodes ?? [])]).toEqual([]);
  });

  it('primeira verificação não tem comparação', () => {
    const only = result('a', 1, ['P0171']);
    expect(compareWithPrevious(only, [entry(only)])).toBeNull();
  });
});
