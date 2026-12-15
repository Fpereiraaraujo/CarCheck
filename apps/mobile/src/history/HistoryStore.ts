import type { DiagnosticResult } from '@carcheck/obd-core';

/** Verificações guardadas no celular. Nada sai do aparelho; sem VIN, placa ou localização. */
export interface HistoryEntry {
  id: string;
  savedAt: number;
  result: DiagnosticResult;
}

export interface HistoryStore {
  /** Mais recentes primeiro. */
  list(): Promise<HistoryEntry[]>;
  /** Ignora se já existir uma entrada com o mesmo id de resultado. */
  add(result: DiagnosticResult, savedAt: number): Promise<void>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

/** Quantas verificações ficam guardadas; as mais antigas saem primeiro. */
export const HISTORY_LIMIT = 200;
/** Versão do formato salvo. Entradas de outra versão são ignoradas, nunca mal interpretadas. */
export const HISTORY_SCHEMA = 1;

export class MemoryHistoryStore implements HistoryStore {
  private entries: HistoryEntry[] = [];

  async list(): Promise<HistoryEntry[]> {
    return [...this.entries].sort((a, b) => b.result.finishedAt - a.result.finishedAt);
  }

  async add(result: DiagnosticResult, savedAt: number): Promise<void> {
    if (this.entries.some((e) => e.id === result.id)) return;
    this.entries.push({ id: result.id, savedAt, result });
    const sorted = await this.list();
    this.entries = sorted.slice(0, HISTORY_LIMIT);
  }

  async remove(id: string): Promise<void> {
    this.entries = this.entries.filter((e) => e.id !== id);
  }

  async clear(): Promise<void> {
    this.entries = [];
  }
}

/** Lê o JSON salvo com cuidado: formato desconhecido vira null, não um resultado inventado. */
export function parseStoredResult(json: string, schema: number): DiagnosticResult | null {
  if (schema !== HISTORY_SCHEMA) return null;
  try {
    const value = JSON.parse(json) as Partial<DiagnosticResult>;
    const valid =
      typeof value.id === 'string' &&
      (value.origin === 'REAL' || value.origin === 'SIMULATED' || value.origin === 'REPLAY') &&
      typeof value.finishedAt === 'number' &&
      typeof value.assessment === 'object' &&
      Array.isArray(value.dtcs);
    if (!valid) return null;
    const result = value as DiagnosticResult;
    // Verificações gravadas antes dos autotestes não têm o campo: fica "não consultado".
    if (typeof result.readiness !== 'object' || result.readiness === null)
      result.readiness = { status: 'NOT_REQUESTED', at: null, origin: result.origin };
    return result;
  } catch {
    return null;
  }
}
