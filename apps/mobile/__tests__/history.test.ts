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

  it('falha ao ler não vira "histórico vazio": mantém o que já tinha e tenta de novo', async () => {
    const store = new MemoryHistoryStore();
    const repo = new HistoryRepository(store);
    await repo.save(result('a', 1));
    const list = jest.spyOn(store, 'list').mockRejectedValue(new Error('disco'));
    await repo.retry();
    expect(repo.getSnapshot()).toMatchObject({ failed: true, entries: [{ id: 'a' }] });
    list.mockRestore();
    await repo.retry();
    expect(repo.getSnapshot()).toMatchObject({ failed: false, entries: [{ id: 'a' }] });
    await repo.removeMany(['a']);
    expect(repo.getSnapshot().entries).toEqual([]);
  });

  it('verificação que não pôde ser guardada avisa e pode ser guardada depois', async () => {
    const store = new MemoryHistoryStore();
    const repo = new HistoryRepository(store);
    const add = jest.spyOn(store, 'add').mockRejectedValue(new Error('disco cheio'));
    await repo.save(result('b', 1));
    expect(repo.getSnapshot().failed).toBe(true);
    add.mockRestore();
    await repo.save(result('b', 1));
    expect(repo.getSnapshot()).toMatchObject({ failed: false, entries: [{ id: 'b' }] });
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

  it('não conseguiu apagar: a verificação continua na lista e a falha aparece', async () => {
    const store = new MemoryHistoryStore();
    const repo = new HistoryRepository(store);
    await repo.save(result('a', 1));
    store.remove = () => Promise.reject(new Error('banco ocupado'));
    await repo.remove('a');
    expect(repo.getSnapshot()).toMatchObject({ failed: true, entries: [{ id: 'a' }] });
    await repo.removeMany(['a']);
    expect(repo.getSnapshot()).toMatchObject({ failed: true, entries: [{ id: 'a' }] });
  });

  it('falha ao ler o armazenamento avisa a falha, sem travar', async () => {
    const broken = new MemoryHistoryStore();
    broken.list = () => Promise.reject(new Error('disco'));
    const repo = new HistoryRepository(broken);
    await flush();
    expect(repo.getSnapshot()).toEqual({ entries: [], loaded: true, failed: true });
  });
});
