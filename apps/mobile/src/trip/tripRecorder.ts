import type { DataOrigin, TripSample } from '@carcheck/obd-core';
import { useSyncExternalStore } from 'react';

import type { ObdService } from '@/obd/ObdService';
import { claimScanner, releaseScanner } from '@/obd/scannerLoops';
import { preferences } from '@/preferences/preferences';

import { addSegment, EMPTY_TOTALS, kmPerLiter, type TripFuel, type TripTotals } from './fuel';

/**
 * Medição de consumo (ADR 0016): lê em rodadas seguidas com o carro andando e só soma.
 * Nada disto aparece na tela até a pessoa encerrar. Guarda só no celular, sem localização.
 */
export interface TripRecord {
  at: number;
  carId: string;
  startedAt: number;
  endedAt: number;
  km: number;
  liters: number;
  kmPerL: number | null;
  method: TripTotals['method'];
  fuel: TripFuel;
  origin: DataOrigin;
  measuredMs: number;
}

export type TripEnd = 'STOPPED' | 'DISCONNECTED' | 'UNAVAILABLE' | 'ENGINE_OFF';

export type TripState =
  | { status: 'IDLE' }
  | { status: 'RUNNING'; startedAt: number; samples: number }
  | { status: 'DONE'; record: TripRecord; end: TripEnd };

const KEY = 'trip.history' as const;
export const MAX_TRIPS_PER_CAR = 20;
/** Pausa mínima entre rodadas (o scanner já leva ~2 s por rodada). */
export const ROUND_GAP_MS = 300;
/** Rodadas seguidas sem resposta antes de encerrar. */
export const MAX_EMPTY_ROUNDS = 10;
/**
 * Motor parado por este tempo encerra sozinho: a pessoa esqueceu de encerrar, e continuar
 * perguntando mantém a central acordada só com a bateria (ADR 0024). Folga para o start-stop.
 */
export const ENGINE_OFF_STOP_MS = 5 * 60_000;

let state: TripState = { status: 'IDLE' };
let run: { cancelled: boolean } | null = null;
const listeners = new Set<() => void>();

function set(next: TripState) {
  state = next;
  for (const l of listeners) l();
}

export function getTripState(): TripState {
  return state;
}

export interface TripOptions {
  carId: string;
  fuel: TripFuel;
  displacementL: number | null;
  now: () => number;
  wait?: (ms: number) => Promise<void>;
}

const defaultWait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Começa a medir. Devolve a promessa do laço (útil nos testes). */
export function startTrip(service: ObdService, options: TripOptions): Promise<void> {
  if (state.status === 'RUNNING') return Promise.resolve();
  const token = { cancelled: false };
  run = token;
  const startedAt = options.now();
  const wait = options.wait ?? defaultWait;
  set({ status: 'RUNNING', startedAt, samples: 0 });
  claimScanner('trip');

  let totals: TripTotals = EMPTY_TOTALS;
  let last: TripSample | null = null;
  let origin: DataOrigin = 'REAL';
  let empty = 0;
  let samples = 0;
  let engineOffSince: number | null = null;
  /** Totais de quando o motor desligou: a espera de 5 min não entra na duração medida. */
  let totalsAtOff: TripTotals = EMPTY_TOTALS;

  const finish = (end: TripEnd) => {
    if (run === token) run = null;
    releaseScanner('trip');
    if (end === 'ENGINE_OFF') totals = totalsAtOff;
    const record: TripRecord = {
      at: options.now(),
      carId: options.carId,
      startedAt,
      // Até a última leitura: a queda pode só ser percebida bem depois (app em segundo plano), e
      // o tempo de espera com o motor desligado não é trecho perdido.
      endedAt:
        end === 'ENGINE_OFF' && engineOffSince !== null ? engineOffSince : (last?.at ?? startedAt),
      km: totals.km,
      liters: totals.liters,
      kmPerL: kmPerLiter(totals),
      method: totals.method,
      fuel: options.fuel,
      origin,
      measuredMs: totals.measuredMs,
    };
    if (totals.measuredMs > 0) saveTrip(record);
    set({ status: 'DONE', record, end });
  };

  return (async () => {
    while (!token.cancelled) {
      const out = await service.readTripSample().catch(() => null);
      if (token.cancelled) break;
      if (out === null) {
        if (++empty >= MAX_EMPTY_ROUNDS) return finish('UNAVAILABLE');
      } else if (out.status === 'CONNECTION_LOST') {
        return finish('DISCONNECTED');
      } else if (out.status === 'OK') {
        empty = 0;
        origin = out.sample.origin;
        if (last)
          totals = addSegment(totals, last, out.sample, options.displacementL, options.fuel);
        last = out.sample;
        samples++;
        // Só a contagem muda: a tela não mostra número nenhum enquanto mede.
        if (samples === 1) set({ status: 'RUNNING', startedAt, samples });
        const { ENGINE_RPM: rpm, VEHICLE_SPEED: speed } = out.sample.values;
        // Rotação sem resposta não prova motor desligado nem ligado: não muda a contagem.
        const wasOff = engineOffSince !== null;
        if (rpm !== undefined)
          engineOffSince = rpm === 0 && !speed ? (engineOffSince ?? out.sample.at) : null;
        if (engineOffSince !== null && !wasOff) totalsAtOff = totals;
        if (engineOffSince !== null && out.sample.at - engineOffSince >= ENGINE_OFF_STOP_MS)
          return finish('ENGINE_OFF');
      }
      await wait(ROUND_GAP_MS);
    }
    finish('STOPPED');
  })();
}

export function stopTrip(): void {
  if (run) run.cancelled = true;
}

/** Tempo da viagem que ficou fora da conta (sem leitura), em ms. */
export function unmeasuredMs(r: TripRecord): number {
  return Math.max(0, r.endedAt - r.startedAt - r.measuredMs);
}

export function resetTrip(): void {
  if (state.status === 'DONE') set({ status: 'IDLE' });
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useTripState(): TripState {
  return useSyncExternalStore(subscribe, getTripState, getTripState);
}

// ---------- Histórico ----------

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function parseTrips(json: string | null): TripRecord[] {
  if (!json) return [];
  try {
    const raw = JSON.parse(json) as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (t): t is TripRecord =>
        typeof t === 'object' &&
        t !== null &&
        isNum((t as TripRecord).at) &&
        typeof (t as TripRecord).carId === 'string' &&
        isNum((t as TripRecord).km) &&
        isNum((t as TripRecord).liters) &&
        ((t as TripRecord).fuel === 'GASOLINE' || (t as TripRecord).fuel === 'ETHANOL'),
    );
  } catch {
    return [];
  }
}

const historyListeners = new Set<() => void>();
let cache: { json: string | null; trips: TripRecord[] } | null = null;

function trips(): TripRecord[] {
  const json = preferences().get(KEY);
  if (!cache || cache.json !== json) cache = { json, trips: parseTrips(json) };
  return cache.trips;
}

export function saveTrip(record: TripRecord): void {
  const all = trips().filter((t) => t.at !== record.at);
  const mine = [record, ...all.filter((t) => t.carId === record.carId)].slice(0, MAX_TRIPS_PER_CAR);
  const others = all.filter((t) => t.carId !== record.carId);
  preferences().set(KEY, JSON.stringify([...mine, ...others]));
  for (const l of historyListeners) l();
}

export function forgetCarTrips(carId: string): void {
  const all = trips();
  if (!all.some((t) => t.carId === carId)) return;
  preferences().set(KEY, JSON.stringify(all.filter((t) => t.carId !== carId)));
  for (const l of historyListeners) l();
}

function subscribeHistory(l: () => void) {
  historyListeners.add(l);
  return () => {
    historyListeners.delete(l);
  };
}

export function useTrips(carId: string): TripRecord[] {
  const all = useSyncExternalStore(subscribeHistory, trips, trips);
  return all.filter((t) => t.carId === carId);
}

/** Só para testes: volta ao estado inicial. */
export function resetTripForTests(): void {
  run = null;
  state = { status: 'IDLE' };
  cache = null;
}
