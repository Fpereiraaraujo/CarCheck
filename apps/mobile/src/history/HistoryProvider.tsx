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

import { MemoryHistoryStore, type HistoryEntry, type HistoryStore } from './HistoryStore';
import { createSqliteHistoryStore } from './sqliteHistoryStore';

interface Snapshot {
  entries: HistoryEntry[];
  loaded: boolean;
}

/** Estado do histórico em memória, sincronizado com o armazenamento do celular. */
export class HistoryRepository {
  private snapshot: Snapshot = { entries: [], loaded: false };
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
    }
    await this.refresh();
  }

  remove = async (id: string): Promise<void> => {
    await this.store.remove(id);
    await this.refresh();
  };

  clear = async (): Promise<void> => {
    await this.store.clear();
    await this.refresh();
  };

  /** Traz verificações de uma cópia de segurança. As que já existem ficam como estão. */
  importEntries = async (entries: readonly HistoryEntry[]): Promise<void> => {
    for (const e of entries) await this.store.add(e.result, e.savedAt);
    await this.refresh();
  };

  private async refresh(): Promise<void> {
    let entries: HistoryEntry[] = [];
    try {
      entries = await this.store.list();
    } catch {
      entries = [];
    }
    for (const e of entries) this.saved.add(e.id);
    this.snapshot = { entries, loaded: true };
    for (const l of this.listeners) l();
  }
}

interface HistoryContextValue extends Snapshot {
  remove: (id: string) => Promise<void>;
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
    clear: repository.clear,
    importEntries: repository.importEntries,
  };
}
