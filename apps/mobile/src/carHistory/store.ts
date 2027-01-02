import type { TripProfile } from '@carcheck/car-history';
import type { SQLiteDatabase } from 'expo-sqlite';

import { parseTripProfileJson } from './parse';

/**
 * Onde ficam os resumos das viagens (ADR 0034): só no celular, numa tabela própria. O diário é
 * uma lista curta regravada inteira; aqui cada viagem é uma linha, para caber anos de uso.
 */
export interface CarHistoryStore {
  /** Guarda ou atualiza (a viagem em curso é regravada a cada checkpoint). */
  put(profile: TripProfile): Promise<void>;
  /** Da mais antiga para a mais nova; sem carro, as de todos. */
  list(carId?: string): Promise<TripProfile[]>;
  remove(id: string): Promise<void>;
  forgetCar(carId: string): Promise<void>;
}

/** Duas viagens por dia dão mais de um ano. Passou disto, as mais antigas saem. */
export const MAX_PROFILES_PER_CAR = 1000;

type SQLiteModule = typeof import('expo-sqlite');

export function createSqliteCarHistory(sqlite: Pick<SQLiteModule, 'openDatabaseAsync'>) {
  let db: Promise<SQLiteDatabase> | null = null;
  const open = () => {
    db ??= sqlite.openDatabaseAsync('carcheck.db').then(async (d) => {
      await d.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS trip_profiles (
          id TEXT PRIMARY KEY NOT NULL,
          car_id TEXT NOT NULL,
          started_at INTEGER NOT NULL,
          payload TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS trip_profiles_car ON trip_profiles (car_id, started_at);
      `);
      return d;
    });
    // Falhou ao abrir (celular sem espaço, por exemplo): tenta de novo na próxima vez.
    db.catch(() => {
      db = null;
    });
    return db;
  };
  const store: CarHistoryStore = {
    async put(p) {
      const d = await open();
      await d.runAsync(
        'INSERT OR REPLACE INTO trip_profiles (id, car_id, started_at, payload) VALUES (?, ?, ?, ?)',
        [p.id, p.carId, p.startedAt, JSON.stringify(p)],
      );
      await d.runAsync(
        `DELETE FROM trip_profiles WHERE car_id = ? AND id NOT IN (
           SELECT id FROM trip_profiles WHERE car_id = ? ORDER BY started_at DESC LIMIT ?)`,
        [p.carId, p.carId, MAX_PROFILES_PER_CAR],
      );
    },
    async list(carId) {
      const d = await open();
      const rows = carId
        ? await d.getAllAsync<{ payload: string }>(
            'SELECT payload FROM trip_profiles WHERE car_id = ? ORDER BY started_at',
            [carId],
          )
        : await d.getAllAsync<{ payload: string }>(
            'SELECT payload FROM trip_profiles ORDER BY started_at',
          );
      return rows.flatMap((r) => parseTripProfileJson(r.payload) ?? []);
    },
    async remove(id) {
      await (await open()).runAsync('DELETE FROM trip_profiles WHERE id = ?', [id]);
    },
    async forgetCar(carId) {
      await (await open()).runAsync('DELETE FROM trip_profiles WHERE car_id = ?', [carId]);
    },
  };
  return store;
}

export class MemoryCarHistory implements CarHistoryStore {
  private items: TripProfile[] = [];

  async put(p: TripProfile): Promise<void> {
    const sorted = [...this.items.filter((i) => i.id !== p.id), p].sort(
      (a, b) => a.startedAt - b.startedAt,
    );
    const mine = sorted.filter((i) => i.carId === p.carId).slice(-MAX_PROFILES_PER_CAR);
    this.items = sorted.filter((i) => i.carId !== p.carId || mine.includes(i));
  }

  async list(carId?: string): Promise<TripProfile[]> {
    return this.items.filter((i) => !carId || i.carId === carId);
  }

  async remove(id: string): Promise<void> {
    this.items = this.items.filter((i) => i.id !== id);
  }

  async forgetCar(carId: string): Promise<void> {
    this.items = this.items.filter((i) => i.carId !== carId);
  }
}

function createDeviceStore(): CarHistoryStore | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- módulo nativo opcional
    return createSqliteCarHistory(require('expo-sqlite') as SQLiteModule);
  } catch {
    return null;
  }
}

let shared: CarHistoryStore | null = null;
/** Uma operação por vez, na ordem pedida: apagar nunca é ultrapassado por uma gravação anterior. */
let queue: Promise<unknown> = Promise.resolve();

export function setCarHistoryForTests(store: CarHistoryStore): void {
  shared = store;
  queue = Promise.resolve();
}

function enqueue<T>(run: (store: CarHistoryStore) => Promise<T>): Promise<T> {
  const out = queue.then(() => run((shared ??= createDeviceStore() ?? new MemoryCarHistory())));
  queue = out.catch(() => undefined);
  return out;
}

/** Banco ocupado ou sem espaço: tenta mais uma vez e desiste. Nunca atrapalha a viagem. */
function quietly(run: (store: CarHistoryStore) => Promise<void>): void {
  void enqueue((s) => run(s).catch(() => run(s))).catch(() => undefined);
}

export const saveTripProfile = (p: TripProfile): void => quietly((s) => s.put(p));
export const removeTripProfile = (id: string): void => quietly((s) => s.remove(id));
export const forgetCarHistory = (carId: string): void => quietly((s) => s.forgetCar(carId));

/** Rejeita se o banco não abrir: "não consegui ler" não é "não há histórico". */
export const listTripProfiles = (carId?: string): Promise<TripProfile[]> =>
  enqueue((s) => s.list(carId));

/** Traz os resumos de uma cópia de segurança; os de mesmo id são trocados pelos da cópia. */
export const importTripProfiles = (profiles: readonly TripProfile[]): Promise<void> =>
  enqueue(async (s) => {
    for (const p of profiles) await s.put(p);
  });
