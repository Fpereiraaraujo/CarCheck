import {
  ALL_LIVE_READINGS,
  type DataOrigin,
  type LiveRequest,
  type LiveSnapshot,
} from '@carcheck/obd-core';
import { useSyncExternalStore } from 'react';

import { preferences } from '@/preferences/preferences';

import {
  EMPTY_SENSOR_LOG,
  LIVE_UNITS,
  recordSnapshot,
  type SensorLog,
  type SensorSample,
} from './sensorLog';

/**
 * Gravação de sessão do Ao vivo: só começa quando a pessoa toca em "Gravar sessão" e fica
 * só no celular. Guarda as leituras que chegaram (com horário) enquanto o Ao vivo estava
 * lendo; o que não chegou fica como lacuna. Leva a origem (simulado nunca vira real).
 */
export type RecordingEnd = 'USER' | 'DISCONNECTED' | 'LIMIT';

export interface LiveRecording {
  id: string;
  startedAt: number;
  endedAt: number;
  origin: DataOrigin;
  carId: string | null;
  /** Nome do carro informado pela pessoa (modelo e ano), para a lista. */
  carName: string | null;
  end: RecordingEnd;
  samples: Partial<Record<LiveRequest, SensorSample[]>>;
}

export const MAX_RECORDINGS = 10;
/** Gravação mais longa que isso para sozinha (cabe no celular e no limite por sensor). */
export const RECORDING_MAX_MS = 20 * 60_000;
/** Leituras por sensor: 10 por segundo durante o tempo máximo, para o começo não se perder. */
export const RECORDING_CAP = 12_000;
const KEY = 'live.recordings' as const;
const VERSION = 1;

interface ActiveRecording {
  startedAt: number;
  origin: DataOrigin;
  carId: string | null;
  carName: string | null;
  log: SensorLog;
}

// Formato guardado: horário relativo ao início e valor (null = lacuna), para ocupar menos.
type Compact = Omit<LiveRecording, 'samples'> & {
  samples: Partial<Record<LiveRequest, [number, number | null][]>>;
};

function compact(r: LiveRecording): Compact {
  const samples: Compact['samples'] = {};
  for (const req of ALL_LIVE_READINGS) {
    const list = r.samples[req];
    if (list?.length) samples[req] = list.map((s) => [s.at - r.startedAt, s.value]);
  }
  return { ...r, samples };
}

const ORIGINS: readonly DataOrigin[] = ['SIMULATED', 'REPLAY', 'REAL'];
const ENDS: readonly RecordingEnd[] = ['USER', 'DISCONNECTED', 'LIMIT'];

export function parseRecordings(json: string | null): LiveRecording[] {
  if (!json) return [];
  try {
    const raw = JSON.parse(json) as { v?: unknown; items?: unknown };
    if (raw.v !== VERSION || !Array.isArray(raw.items)) return [];
    const out: LiveRecording[] = [];
    for (const item of raw.items as Partial<Compact>[]) {
      if (
        typeof item?.id !== 'string' ||
        typeof item.startedAt !== 'number' ||
        typeof item.endedAt !== 'number' ||
        !ORIGINS.includes(item.origin as DataOrigin)
      ) {
        continue;
      }
      const samples: LiveRecording['samples'] = {};
      for (const req of ALL_LIVE_READINGS) {
        const list = item.samples?.[req];
        if (!Array.isArray(list)) continue;
        samples[req] = list.flatMap((p) =>
          Array.isArray(p) &&
          typeof p[0] === 'number' &&
          (p[1] === null || typeof p[1] === 'number')
            ? [{ at: item.startedAt! + p[0], value: p[1] }]
            : [],
        );
      }
      out.push({
        id: item.id,
        startedAt: item.startedAt,
        endedAt: item.endedAt,
        origin: item.origin as DataOrigin,
        carId: typeof item.carId === 'string' ? item.carId : null,
        carName: typeof item.carName === 'string' ? item.carName : null,
        end: ENDS.includes(item.end as RecordingEnd) ? (item.end as RecordingEnd) : 'USER',
        samples,
      });
    }
    return out;
  } catch {
    return [];
  }
}

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let cache: { json: string | null; list: LiveRecording[] } | null = null;
let active: ActiveRecording | null = null;
let lastSaved: string | null = null;
let seq = 0;

function stored(): LiveRecording[] {
  const json = preferences().get(KEY);
  if (!cache || cache.json !== json) cache = { json, list: parseRecordings(json) };
  return cache.list;
}

function save(list: LiveRecording[]): void {
  const kept = [...list].sort((a, b) => b.startedAt - a.startedAt).slice(0, MAX_RECORDINGS);
  preferences().set(KEY, JSON.stringify({ v: VERSION, items: kept.map(compact) }));
  emit();
}

export function startRecording(input: {
  origin: DataOrigin;
  carId: string | null;
  carName: string | null;
  now: number;
}): void {
  if (active) return;
  active = { ...input, startedAt: input.now, log: EMPTY_SENSOR_LOG };
  lastSaved = null;
  emit();
}

/** Leituras novas da rodada entram na gravação ativa; passou do limite, para sozinha. */
export function feedRecording(snapshot: LiveSnapshot): void {
  if (!active) return;
  if (snapshot.at - active.startedAt > RECORDING_MAX_MS) {
    stopRecording('LIMIT', active.startedAt + RECORDING_MAX_MS);
    return;
  }
  const log = recordSnapshot(active.log, snapshot, RECORDING_CAP);
  if (log === active.log) return;
  active = { ...active, log };
  emit();
}

/**
 * Para e guarda. Sem nenhuma leitura (válida ou lacuna), não guarda nada e devolve null.
 * Leituras antigas de antes do início não entram.
 */
export function stopRecording(end: RecordingEnd, now: number): string | null {
  const rec = active;
  if (!rec) return null;
  active = null;
  const samples: LiveRecording['samples'] = {};
  let total = 0;
  for (const req of ALL_LIVE_READINGS) {
    const list = (rec.log.samples[req] ?? []).filter((s) => s.at >= rec.startedAt);
    if (list.length) {
      samples[req] = list;
      total += list.length;
    }
  }
  // A conexão caiu: a sessão vai até a última leitura, não até a hora em que o app percebeu.
  const lastAt = Math.max(...Object.values(samples).map((list) => list.at(-1)?.at ?? 0));
  const endedAt = end === 'DISCONNECTED' ? Math.min(now, lastAt) : now;
  if (total === 0) {
    lastSaved = null;
    emit();
    return null;
  }
  seq += 1;
  const id = `rec-${rec.startedAt.toString(36)}-${seq}`;
  save([
    {
      id,
      startedAt: rec.startedAt,
      endedAt: Math.max(endedAt, rec.startedAt),
      origin: rec.origin,
      carId: rec.carId,
      carName: rec.carName,
      end,
      samples,
    },
    ...stored(),
  ]);
  lastSaved = id;
  emit();
  return id;
}

export function deleteRecording(id: string): void {
  save(stored().filter((r) => r.id !== id));
}

/** Carro removido da garagem: as gravações dele também saem, inclusive a que está em curso. */
export function forgetCarRecordings(carId: string): void {
  if (active?.carId === carId) {
    active = null;
    emit();
  }
  const list = stored();
  if (list.some((r) => r.carId === carId)) save(list.filter((r) => r.carId !== carId));
}

/** Gravações da sessão terminam com o app em teste: só para os testes. */
export function resetRecordingForTests(): void {
  active = null;
  lastSaved = null;
  cache = null;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export interface RecordingState {
  active: { startedAt: number; origin: DataOrigin; samples: number } | null;
  /** Id da última gravação guardada nesta abertura do app (para "Ver sessão"). */
  lastSaved: string | null;
}

let stateCache: { a: ActiveRecording | null; s: string | null; v: RecordingState } | null = null;
function recordingState(): RecordingState {
  if (!stateCache || stateCache.a !== active || stateCache.s !== lastSaved) {
    const samples = active
      ? ALL_LIVE_READINGS.reduce((n, r) => n + (active?.log.samples[r]?.length ?? 0), 0)
      : 0;
    stateCache = {
      a: active,
      s: lastSaved,
      v: {
        active: active ? { startedAt: active.startedAt, origin: active.origin, samples } : null,
        lastSaved,
      },
    };
  }
  return stateCache.v;
}

export function useRecordingState(): RecordingState {
  return useSyncExternalStore(subscribe, recordingState, recordingState);
}

export function useRecordings(): LiveRecording[] {
  return useSyncExternalStore(subscribe, stored, stored);
}

export function getRecordingState(): RecordingState {
  return recordingState();
}

const ORIGIN_CSV: Record<DataOrigin, string> = {
  SIMULATED: 'SIMULADO',
  REPLAY: 'GRAVACAO',
  REAL: 'REAL',
};
const UNIT_CSV: Record<string, string> = {
  rpm: 'rpm',
  'km/h': 'km/h',
  celsius: '°C',
  percent: '%',
  volt: 'V',
};

/**
 * CSV com uma linha por leitura (formato longo: cada sensor com seus próprios horários, sem
 * misturar amostras numa mesma linha). Separador ";" e vírgula decimal (planilhas em pt-BR).
 * Lacuna: valor vazio e estado "sem_resposta".
 */
export function recordingCsv(rec: LiveRecording): string {
  const lines = ['origem;sensor;unidade;horario;segundos_desde_inicio;valor;estado'];
  for (const req of ALL_LIVE_READINGS) {
    for (const s of rec.samples[req] ?? []) {
      lines.push(
        [
          ORIGIN_CSV[rec.origin],
          req,
          UNIT_CSV[LIVE_UNITS[req]] ?? '',
          new Date(s.at).toISOString(),
          ((s.at - rec.startedAt) / 1000).toFixed(3).replace('.', ','),
          s.value === null ? '' : String(s.value).replace('.', ','),
          s.value === null ? 'sem_resposta' : 'ok',
        ].join(';'),
      );
    }
  }
  return `${lines.join('\n')}\n`;
}
