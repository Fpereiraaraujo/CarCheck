import type { DiagnosticResult } from '@carcheck/obd-core';
import type { SQLiteDatabase } from 'expo-sqlite';

import {
  HISTORY_LIMIT,
  HISTORY_SCHEMA,
  parseStoredResult,
  type HistoryEntry,
  type HistoryStore,
} from './HistoryStore';

type SQLiteModule = typeof import('expo-sqlite');

function loadSqlite(): SQLiteModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- módulo nativo opcional
    return require('expo-sqlite') as SQLiteModule;
  } catch {
    return null;
  }
}

interface Row {
  id: string;
  saved_at: number;
  schema: number;
  payload: string;
}

/** Histórico em SQLite local (expo-sqlite). Null quando o módulo nativo não existe. */
export function createSqliteHistoryStore(): HistoryStore | null {
  const sqlite = loadSqlite();
  if (!sqlite) return null;
  let db: Promise<SQLiteDatabase> | null = null;
  const open = () => {
    db ??= sqlite.openDatabaseAsync('carcheck.db').then(async (d) => {
      await d.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS checks (
          id TEXT PRIMARY KEY NOT NULL,
          finished_at INTEGER NOT NULL,
          saved_at INTEGER NOT NULL,
          origin TEXT NOT NULL,
          schema INTEGER NOT NULL,
          payload TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS checks_finished ON checks (finished_at DESC);
      `);
      return d;
    });
    // Falhou ao abrir (celular sem espaço, por exemplo): tenta de novo na próxima vez.
    db.catch(() => {
      db = null;
    });
    return db;
  };

  return {
    async list(): Promise<HistoryEntry[]> {
      const rows = await (
        await open()
      ).getAllAsync<Row>(
        'SELECT id, saved_at, schema, payload FROM checks ORDER BY finished_at DESC',
      );
      const entries: HistoryEntry[] = [];
      for (const row of rows) {
        const result = parseStoredResult(row.payload, row.schema);
        if (result) entries.push({ id: row.id, savedAt: row.saved_at, result });
      }
      return entries;
    },
    async add(result: DiagnosticResult, savedAt: number): Promise<void> {
      const d = await open();
      await d.runAsync(
        'INSERT OR IGNORE INTO checks (id, finished_at, saved_at, origin, schema, payload) VALUES (?, ?, ?, ?, ?, ?)',
        [
          result.id,
          result.finishedAt,
          savedAt,
          result.origin,
          HISTORY_SCHEMA,
          JSON.stringify(result),
        ],
      );
      await d.runAsync(
        'DELETE FROM checks WHERE id NOT IN (SELECT id FROM checks ORDER BY finished_at DESC LIMIT ?)',
        [HISTORY_LIMIT],
      );
    },
    async remove(id: string): Promise<void> {
      await (await open()).runAsync('DELETE FROM checks WHERE id = ?', [id]);
    },
    async clear(): Promise<void> {
      await (await open()).runAsync('DELETE FROM checks');
    },
  };
}
