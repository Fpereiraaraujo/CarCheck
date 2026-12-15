import type { DiagnosticResult } from '@carcheck/obd-core';

import { HistoryRepository } from '@/history/HistoryProvider';
import {
  HISTORY_LIMIT,
  HISTORY_SCHEMA,
  MemoryHistoryStore,
  parseStoredResult,
} from '@/history/HistoryStore';

const result = (id: string, finishedAt: number, origin: DiagnosticResult['origin'] = 'REAL') =>
  ({
    id,
    origin,
    finishedAt,
    startedAt: finishedAt - 1000,
    assessment: { severity: 'NO_CODES_DETECTED' },
    dtcs: [],
  }) as unknown as DiagnosticResult;

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('histórico local', () => {
  it('lista mais recentes primeiro e não duplica o mesmo resultado', async () => {
    const store = new MemoryHistoryStore();
    await store.add(result('a', 1), 10);
    await store.add(result('b', 2), 11);
    await store.add(result('a', 1), 12);
    expect((await store.list()).map((e) => e.id)).toEqual(['b', 'a']);
  });

  it(`guarda no máximo ${HISTORY_LIMIT}, apagando as mais antigas`, async () => {
    const store = new MemoryHistoryStore();
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) await store.add(result(`r${i}`, i), i);
    const list = await store.list();
    expect(list).toHaveLength(HISTORY_LIMIT);
    expect(list.at(-1)?.id).toBe('r5');
  });

  it('formato salvo inválido ou de outra versão vira null, nunca um resultado inventado', () => {
    const ok = JSON.stringify(result('x', 5, 'SIMULATED'));
    expect(parseStoredResult(ok, HISTORY_SCHEMA)?.origin).toBe('SIMULATED');
    expect(parseStoredResult(ok, HISTORY_SCHEMA + 1)).toBeNull();
    expect(parseStoredResult('{quebrado', HISTORY_SCHEMA)).toBeNull();
    expect(
      parseStoredResult(JSON.stringify({ id: 'y', origin: 'FAKE' }), HISTORY_SCHEMA),
    ).toBeNull();
  });

  it('repositório guarda uma vez, mantém a origem e apaga', async () => {
    const repo = new HistoryRepository(new MemoryHistoryStore());
    await repo.save(result('s', 1, 'SIMULATED'));
    await repo.save(result('s', 1, 'SIMULATED'));
    await flush();
    expect(repo.getSnapshot().entries.map((e) => [e.id, e.result.origin])).toEqual([
      ['s', 'SIMULATED'],
    ]);
    await repo.remove('s');
    expect(repo.getSnapshot().entries).toEqual([]);
  });

  it('falha ao ler o armazenamento mostra histórico vazio, sem travar', async () => {
    const broken = new MemoryHistoryStore();
    broken.list = () => Promise.reject(new Error('disco'));
    const repo = new HistoryRepository(broken);
    await flush();
    expect(repo.getSnapshot()).toEqual({ entries: [], loaded: true });
  });
});
