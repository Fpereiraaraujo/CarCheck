import type { TripProfile } from '@carcheck/car-history';
import { TRIP_READINGS, type LiveSnapshot, type TripSample } from '@carcheck/obd-core';
import { useSyncExternalStore } from 'react';

import { ProfileBuilder } from '@/carHistory/profile';
import type { ObdService } from '@/obd/ObdService';
import { scannerClaimed } from '@/obd/scannerLoops';
import type { TripFuel } from '@/trip/fuel';

import { DriveAccumulator } from './analysis';
import {
  clearActiveDrive,
  getDriveSettings,
  recoverActiveDrive,
  saveActiveDrive,
  saveDrive,
  type DriveEnd,
  type DriveRecord,
} from './driveStore';
import { addPoint, type RoutePoint } from './route';

/**
 * Diário de viagens (ADR 0017). Com o scanner conectado e o app aberto, lê em rodadas (as
 * mesmas leituras do consumo) e percebe sozinho quando a viagem começa e termina. Enquanto
 * grava, nenhuma tela mostra números da viagem: o resumo aparece quando ela termina.
 *
 * Com o Ao vivo ou o HUD abertos, aproveita as leituras deles (ADR 0028). Cede o scanner às
 * outras (verificação, apagar, consumo, desempenho): nesse tempo o trecho fica de fora da conta.
 */

/** A partir desta velocidade a viagem começa. */
export const START_KMH = 8;
/**
 * Motor desligado (rotação 0) e carro parado por este tempo encerra a viagem. Maior que um
 * semáforo: carros que desligam o motor sozinhos na parada não têm a viagem cortada em pedaços.
 */
export const ENGINE_OFF_MS = 90_000;
/** De quanto em quanto tempo a viagem em curso é guardada, para não se perder se o app fechar. */
export const CHECKPOINT_MS = 30_000;
/** Parado por este tempo encerra a viagem (ex.: estacionou com o motor ligado). */
export const LONG_STOP_MS = 5 * 60_000;
/** Viagens mais curtas que isto não são guardadas. */
export const MIN_SAVE_KM = 0.3;
/** Pausa entre rodadas: durante a viagem e esperando ela começar. */
export const RECORD_GAP_MS = 300;
export const WATCH_GAP_MS = 3_000;
/**
 * Ignição ligada com o motor parado: depois de um tempo, pergunta bem menos. Cada pergunta
 * mantém a central acordada, e aí quem alimenta tudo é só a bateria (ADR 0024).
 */
export const ENGINE_OFF_IDLE_MS = 2 * 60_000;
export const IDLE_WATCH_GAP_MS = 20_000;
/** Pausa quando outra tela está usando o scanner ou ele não está pronto. */
export const BUSY_GAP_MS = 1_500;

export type DriveState =
  | { status: 'OFF' }
  | { status: 'WATCHING' }
  | { status: 'RECORDING'; startedAt: number; manual: boolean }
  | { status: 'SAVED'; record: DriveRecord };

export interface DriveContext {
  carId: string | null;
  displacementL: number | null;
  fuel: TripFuel | null;
  fuelAssumed: boolean;
}

export interface RecorderDeps {
  now: () => number;
  wait: (ms: number) => Promise<void>;
  context: () => DriveContext;
  /** GPS: começa a acompanhar e devolve a função que para (null sem GPS). */
  watchGps?: (
    onFix: (lat: number, lng: number, accuracy: number | null) => void,
  ) => Promise<(() => void) | null>;
  newId?: (now: number) => string;
  /** O monitoramento está cuidando da conexão: uma queda curta não encerra a viagem. */
  reconnecting?: () => boolean;
  /** O carro ainda está na garagem? Removido no meio da viagem, ela não é guardada. */
  hasCar?: (carId: string) => boolean;
  /** Resumo para aprender o normal do carro (ADR 0034); só chega viagem de scanner real. */
  saveProfile?: (profile: TripProfile) => void;
}

let state: DriveState = { status: 'OFF' };
const listeners = new Set<() => void>();

function set(next: DriveState) {
  state = next;
  for (const l of listeners) l();
}

export function getDriveState(): DriveState {
  return state;
}

export function subscribeDrive(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useDriveState(): DriveState {
  return useSyncExternalStore(subscribeDrive, getDriveState, getDriveState);
}

/** Leituras do Ao vivo mais velhas que isto não valem para a amostra da viagem. */
const LIVE_FRESH_MS = 1_500;

/** Amostra da viagem a partir de uma rodada do Ao vivo: só o que foi lido agora, nunca zero. */
export function sampleFromLive(snapshot: LiveSnapshot): TripSample | null {
  const values: TripSample['values'] = {};
  let origin: TripSample['origin'] | null = null;
  for (const key of TRIP_READINGS) {
    const r = snapshot.readings[key];
    if (r?.status !== 'OK' || snapshot.at - r.at > LIVE_FRESH_MS) continue;
    values[key] = r.value;
    origin = r.origin;
  }
  return origin ? { at: snapshot.at, origin, values } : null;
}

interface Active {
  /** O mesmo desde o começo: o resumo guardado no meio da viagem é trocado pelo final. */
  id: string;
  profile: ProfileBuilder;
  acc: DriveAccumulator;
  startedAt: number;
  manual: boolean;
  ctx: DriveContext;
  route: RoutePoint[];
  stopGps: (() => void) | null;
  stoppedSince: number | null;
  engineOffSince: number | null;
  savedAt: number;
  /** Horário da última leitura: é até aí que se sabe da viagem. */
  lastAt: number;
}

/** Um laço por serviço; o provedor cria e para. */
export class DriveRecorder {
  private running = false;
  private active: Active | null = null;
  private wantStart = false;
  private wantStop = false;
  /** Desde quando nenhuma leitura mostra o motor girando nem o carro andando. */
  private restingSince: number | null = null;
  private lastLiveAt: number | null = null;

  constructor(
    private readonly service: ObdService,
    private readonly deps: RecorderDeps,
  ) {}

  /** Começa a vigiar. Devolve a promessa do laço (útil nos testes). */
  start(): Promise<void> {
    if (this.running) return Promise.resolve();
    this.running = true;
    recoverActiveDrive(MIN_SAVE_KM);
    set({ status: 'WATCHING' });
    return this.loop();
  }

  /** Para de vigiar; uma viagem em andamento é encerrada e guardada. */
  stop(): void {
    this.running = false;
    if (this.active) this.finish('STOPPED');
    set({ status: 'OFF' });
  }

  /** "Começar agora": a viagem começa na próxima leitura, mesmo parado. */
  startNow(): void {
    this.wantStart = true;
  }

  /** "Encerrar viagem". */
  endNow(): void {
    // Sem viagem em curso, o pedido não pode sobrar para a próxima.
    this.wantStop = this.active !== null;
  }

  private busy(): boolean {
    const s = this.service.getState();
    return (
      s.diagnostic.status === 'RUNNING' || s.clear.status === 'RUNNING' || scannerClaimed('drive')
    );
  }

  private async loop(): Promise<void> {
    while (this.running) {
      if (this.wantStop && this.active) {
        this.wantStop = false;
        this.finish('STOPPED');
      }
      const ready = this.service.getState().connection.step === 'READY';
      if (!ready) {
        this.restingSince = null;
        // "Começar agora" vale para a conexão de agora, não para a próxima.
        this.wantStart = false;
        if (this.active && !this.deps.reconnecting?.()) this.finish(this.lostReason());
        await this.deps.wait(BUSY_GAP_MS);
        continue;
      }
      // Pré-compra (ADR 0020): o carro no scanner não é o da Garagem. Nada é gravado nele.
      if (this.service.getState().purchaseInspection) {
        this.wantStart = false;
        if (this.active) this.finish('STOPPED');
        await this.deps.wait(BUSY_GAP_MS);
        continue;
      }
      const auto = getDriveSettings().auto;
      if (!auto && !this.active && !this.wantStart) {
        await this.deps.wait(WATCH_GAP_MS);
        continue;
      }
      if (this.busy()) {
        await this.deps.wait(this.active ? RECORD_GAP_MS : BUSY_GAP_MS);
        continue;
      }
      const { live } = this.service.getState();
      if (live.status === 'RUNNING') {
        const snapshot = live.snapshot;
        if (snapshot && snapshot.at !== this.lastLiveAt) {
          this.lastLiveAt = snapshot.at;
          const sample = sampleFromLive(snapshot);
          if (sample) this.onSample(sample, false);
          this.onReadings(snapshot);
        }
        await this.deps.wait(this.active ? RECORD_GAP_MS : BUSY_GAP_MS);
        continue;
      }
      const out = await this.service.readTripSample().catch(() => null);
      if (!this.running) break;
      // Queda da conexão: a próxima volta vê o estado e decide se encerra.
      if (out?.status === 'OK') this.onSample(out.sample);
      await this.gap();
    }
  }

  private lostReason(): DriveEnd {
    const { connection } = this.service.getState();
    return connection.step === 'ERROR' && connection.code === 'VEHICLE_OFF'
      ? 'ENGINE_OFF'
      : 'DISCONNECTED';
  }

  private async gap(): Promise<void> {
    if (this.active) return this.deps.wait(RECORD_GAP_MS);
    const resting =
      this.restingSince !== null && this.deps.now() - this.restingSince >= ENGINE_OFF_IDLE_MS;
    if (!resting) return this.deps.wait(WATCH_GAP_MS);
    // Em passos curtos, para "Começar agora" responder logo.
    for (let waited = 0; waited < IDLE_WATCH_GAP_MS; waited += WATCH_GAP_MS) {
      if (!this.running || this.wantStart) return;
      await this.deps.wait(WATCH_GAP_MS);
    }
  }

  /** Temperatura, tensão e tanque lidos pelo monitoramento ou pelo Ao vivo durante a viagem. */
  onReadings(snapshot: LiveSnapshot): void {
    this.active?.profile.readings(snapshot);
  }

  private onSample(s: TripSample, count = true): void {
    const v = s.values.VEHICLE_SPEED;
    const rpm = s.values.ENGINE_RPM;
    if ((rpm ?? 0) > 0 || (v ?? 0) > 0) this.restingSince = null;
    else this.restingSince ??= this.deps.now();
    if (!this.active) {
      if (this.wantStart || (v !== undefined && v >= START_KMH)) this.begin(s);
      return;
    }
    const a = this.active;
    a.acc.push(s);
    a.profile.push(s, count);
    a.lastAt = s.at;
    a.stoppedSince = v === 0 ? (a.stoppedSince ?? s.at) : v === undefined ? a.stoppedSince : null;
    a.engineOffSince =
      // Híbridos andam com o motor desligado: só conta com o carro parado.
      rpm === 0 && !((v ?? 0) > 0)
        ? (a.engineOffSince ?? s.at)
        : rpm === undefined && !((v ?? 0) > 0)
          ? a.engineOffSince
          : null;
    if (a.engineOffSince !== null && s.at - a.engineOffSince >= ENGINE_OFF_MS)
      this.finish('ENGINE_OFF');
    else if (!a.manual && a.stoppedSince !== null && s.at - a.stoppedSince >= LONG_STOP_MS)
      this.finish('LONG_STOP');
    else if (s.at - a.savedAt >= CHECKPOINT_MS) {
      a.savedAt = s.at;
      if (this.keeps(a)) {
        const record = this.recordOf(a, 'APP_CLOSED');
        saveActiveDrive(record);
        this.saveProfile(a, record);
      }
    }
  }

  private begin(s: TripSample): void {
    const manual = this.wantStart;
    this.wantStart = false;
    this.wantStop = false;
    const ctx = this.deps.context();
    const acc = new DriveAccumulator(ctx.displacementL, ctx.fuel);
    acc.push(s);
    const profile = new ProfileBuilder(s.at, ctx.displacementL, ctx.fuel);
    profile.push(s, false);
    const now = this.deps.now();
    const active: Active = {
      id: this.deps.newId?.(now) ?? `drive-${now}`,
      profile,
      acc,
      startedAt: s.at,
      manual,
      ctx,
      route: [],
      stopGps: null,
      stoppedSince: null,
      engineOffSince: null,
      savedAt: s.at,
      lastAt: s.at,
    };
    this.active = active;
    set({ status: 'RECORDING', startedAt: s.at, manual });
    if (getDriveSettings().gps && this.deps.watchGps) {
      void this.deps
        .watchGps((lat, lng, accuracy) => {
          active.route = addPoint(active.route, lat, lng, accuracy);
        })
        .then((stop) => {
          if (this.active === active) active.stopGps = stop;
          else stop?.();
        });
    }
  }

  private keeps({ ctx }: Active): boolean {
    return ctx.carId !== null && (this.deps.hasCar?.(ctx.carId) ?? true);
  }

  private saveProfile(a: Active, record: DriveRecord): void {
    if (record.origin !== 'REAL' || record.km < MIN_SAVE_KM) return;
    this.deps.saveProfile?.(a.profile.profile(record));
  }

  private finish(end: DriveEnd): void {
    const a = this.active;
    if (!a) return;
    this.active = null;
    a.stopGps?.();
    clearActiveDrive();
    const record = this.recordOf(a, end);
    if (record.km >= MIN_SAVE_KM && this.keeps(a)) {
      saveDrive(record);
      this.saveProfile(a, record);
      set({ status: 'SAVED', record });
    } else set({ status: this.running ? 'WATCHING' : 'OFF' });
  }

  private recordOf(a: Active, end: DriveEnd): DriveRecord {
    const t = a.acc.totals();
    return {
      id: a.id,
      carId: a.ctx.carId ?? 'default',
      startedAt: a.startedAt,
      // Nunca a hora de agora: com o app congelado em segundo plano, a queda da conexão só é
      // percebida horas depois. Motor desligado conta desde que desligou, não da confirmação.
      endedAt: end === 'ENGINE_OFF' ? (a.engineOffSince ?? a.lastAt) : a.lastAt,
      km: t.km,
      movingMs: t.movingMs,
      idleMs: t.idleMs,
      maxSpeed: t.maxSpeed,
      liters: t.liters,
      idleLiters: t.idleLiters,
      kmPerL: t.kmPerL,
      fuel: a.ctx.fuel,
      fuelAssumed: a.ctx.fuelAssumed,
      style: t.style,
      route: a.route.length >= 2 ? a.route : null,
      origin: t.origin,
      end,
      ...(t.missedMs > 0 ? { missedMs: t.missedMs } : {}),
    };
  }

  /** Depois de mostrar a viagem guardada, volta a "vigiando". */
  acknowledge(): void {
    if (state.status === 'SAVED') set({ status: this.running ? 'WATCHING' : 'OFF' });
  }
}

/** Só para testes. */
export function resetDriveStateForTests(): void {
  state = { status: 'OFF' };
}
