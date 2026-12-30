import type { DiagnosticResult } from '@carcheck/obd-core';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

import { useObd } from '@/obd/ObdProvider';
import { getGarage } from '@/vehicle/vehicle';
import { rememberPurchaseResult } from '@/features/purchase/purchaseDraft';

import { recordCheckCar } from './checkCars';
import { forgetFreezes } from './freezeLog';

import { MemoryHistoryStore, type HistoryEntry, type HistoryStore } from './HistoryStore';
import { createSqliteHistoryStore } from './sqliteHistoryStore';

interface Snapshot {
  entries: HistoryEntry[];
  loaded: boolean;
  /** Não deu para ler ou guardar agora. Nunca é o mesmo que "não há verificações". */
  failed: boolean;
}

/** Estado do histórico em memória, sincronizado com o armazenamento do celular. */
export class HistoryRepository {
  private snapshot: Snapshot = { entries: [], loaded: false, failed: false };
  private readonly listeners = new Set<() => void>();
  private readonly saved = new Set<string>();

  constructor(private readonly store: HistoryStore) {
    void this.refresh();
  }

  getSnapshot = (): Snapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Guarda um resultado uma única vez (pelo id), com a origem que ele já tem. */
  async save(result: DiagnosticResult): Promise<void> {
    if (this.saved.has(result.id)) return;
    this.saved.add(result.id);
    try {
      await this.store.add(result, Date.now());
    } catch {
      this.saved.delete(result.id);
      this.set({ ...this.snapshot, loaded: true, failed: true });
      return;
    }
    await this.refresh();
  }

  remove = (id: string): Promise<void> => this.removeMany([id]);

  /** Apaga várias de uma vez, relendo o histórico só no fim. */
  removeMany = (ids: readonly string[]): Promise<void> =>
    this.change(async () => {
      for (const id of ids) {
        await this.store.remove(id);
        forgetFreezes([id]);
      }
    });

  clear = (): Promise<void> => this.change(() => this.store.clear());

  /** Apagar falhou: relê o que ficou e marca a falha, em vez de sumir com o pedido calado. */
  private async change(action: () => Promise<void>): Promise<void> {
    let failed = false;
    try {
      await action();
    } catch {
      failed = true;
    }
    await this.refresh();
    if (failed) this.set({ ...this.snapshot, failed: true });
  }

  /** Traz verificações de uma cópia de segurança. As que já existem ficam como estão. */
  importEntries = async (entries: readonly HistoryEntry[]): Promise<void> => {
    for (const e of entries) await this.store.add(e.result, e.savedAt);
    await this.refresh();
  };

  private async refresh(): Promise<void> {
    let entries: HistoryEntry[];
    try {
      entries = await this.store.list();
    } catch {
      this.set({ ...this.snapshot, loaded: true, failed: true });
      return;
    }
    for (const e of entries) this.saved.add(e.id);
    this.set({ entries, loaded: true, failed: false });
  }

  retry = (): Promise<void> => this.refresh();

  private set(next: Snapshot): void {
    this.snapshot = next;
    for (const l of this.listeners) l();
  }
}

interface HistoryContextValue extends Snapshot {
  remove: (id: string) => Promise<void>;
  removeMany: (ids: readonly string[]) => Promise<void>;
  retry: () => Promise<void>;
  clear: () => Promise<void>;
  importEntries: (entries: readonly HistoryEntry[]) => Promise<void>;
}

const HistoryContext = createContext<HistoryRepository | null>(null);

/**
 * Guarda no celular cada verificação que terminou com algo lido. Um resultado simulado
 * continua marcado como simulado.
 */
export function HistoryProvider({
  children,
  store,
}: {
  children: ReactNode;
  store?: HistoryStore;
}) {
  const repository = useMemo(
    () => new HistoryRepository(store ?? createSqliteHistoryStore() ?? new MemoryHistoryStore()),
    [store],
  );
  const { state } = useObd();
  const result = state.lastResult;
  useEffect(() => {
    if (!result) return;
    if (result.context?.purchaseRequestAt != null) rememberPurchaseResult(result);
    // O carro em uso quando a verificação terminou (Diagnóstico e Início mostram por carro).
    recordCheckCar(result.id, result.context ? result.context.vehicleId : getGarage().activeId);
    void repository.save(result);
  }, [result, repository]);
  return <HistoryContext.Provider value={repository}>{children}</HistoryContext.Provider>;
}

export function useHistory(): HistoryContextValue {
  const repository = useContext(HistoryContext);
  if (!repository) throw new Error('useHistory precisa estar dentro de <HistoryProvider>');
  const snapshot = useSyncExternalStore(
    repository.subscribe,
    repository.getSnapshot,
    repository.getSnapshot,
  );
  return {
    ...snapshot,
    remove: repository.remove,
    removeMany: repository.removeMany,
    retry: repository.retry,
    clear: repository.clear,
    importEntries: repository.importEntries,
  };
}
