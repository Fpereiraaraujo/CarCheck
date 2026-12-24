import type { DataOrigin, TripSample } from '@carcheck/obd-core';

import {
  addSegment,
  EMPTY_TOTALS,
  FUEL_PROPERTIES,
  fuelFlow,
  kmPerLiter,
  MAX_GAP_MS,
  type TripFuel,
  type TripTotals,
} from '@/trip/fuel';

/**
 * Análise de uma viagem a partir das rodadas de leitura (ADR 0017). Puro, sem React: soma
 * distância, tempos, consumo estimado (mesma conta da ADR 0016) e os eventos do estilo de
 * direção. Leitura ausente nunca vira zero: o trecho fica de fora.
 */

/** Frenagem ou arrancada forte: variação de pelo menos 11 km/h por segundo (~0,3 g). */
export const HARSH_KMH_PER_S = 11;
/** Rotação alta: acima disto conta como tempo em rotação alta. */
export const HIGH_RPM = 4000;
/** Parado com o motor ligado por mais que isto vira uma "marcha lenta longa". */
export const LONG_IDLE_MS = 120_000;
/** Dois eventos do mesmo tipo a menos que isto contam como um só. */
export const EVENT_DEBOUNCE_MS = 3_000;
/** Velocidade a partir da qual o carro está "andando". */
export const MOVING_KMH = 3;

export interface DriveStyle {
  hardBrakes: number;
  hardAccels: number;
  highRpmMs: number;
  longIdles: number;
  idleMs: number;
}

export interface DriveTotals {
  km: number;
  movingMs: number;
  idleMs: number;
  maxSpeed: number | null;
  /** Combustível estimado (null sem leitura de ar suficiente ou diesel). */
  liters: number | null;
  idleLiters: number | null;
  kmPerL: number | null;
  fuelMethod: TripTotals['method'];
  style: DriveStyle;
  origin: DataOrigin;
  samples: number;
  /** Tempo sem leitura de velocidade: esse trecho não entra na distância. */
  missedMs: number;
}

export const EMPTY_STYLE: DriveStyle = {
  hardBrakes: 0,
  hardAccels: 0,
  highRpmMs: 0,
  longIdles: 0,
  idleMs: 0,
};

export class DriveAccumulator {
  private last: TripSample | null = null;
  private km = 0;
  private movingMs = 0;
  private maxSpeed: number | null = null;
  private fuelTotals: TripTotals = EMPTY_TOTALS;
  private idleGrams = 0;
  private fuelSeen = false;
  private style: DriveStyle = { ...EMPTY_STYLE };
  private idleRunMs = 0;
  private idleRunCounted = false;
  private lastBrakeAt = -Infinity;
  private lastAccelAt = -Infinity;
  private origin: DataOrigin = 'REAL';
  private samples = 0;
  private missedMs = 0;

  constructor(
    private readonly displacementL: number | null,
    /** null: sem estimativa de combustível (diesel). */
    private readonly fuel: TripFuel | null,
  ) {}

  push(s: TripSample): void {
    this.samples++;
    this.origin = s.origin;
    const v = s.values.VEHICLE_SPEED;
    if (v !== undefined) this.maxSpeed = Math.max(this.maxSpeed ?? 0, v);
    const prev = this.last;
    this.last = s;
    if (!prev) return;
    const dt = s.at - prev.at;
    if (dt <= 0 || dt > MAX_GAP_MS) {
      if (dt > 0) this.missedMs += dt;
      this.endIdleRun();
      return;
    }
    const va = prev.values.VEHICLE_SPEED;
    const vb = v;
    if (va !== undefined && vb !== undefined) {
      this.km += ((va + vb) / 2) * (dt / 3_600_000);
      if (va >= MOVING_KMH || vb >= MOVING_KMH) this.movingMs += dt;
      // Eventos só com leituras próximas (até 3 s): com intervalo maior a conta engana.
      if (dt <= 3_000 && dt >= 300) {
        const rate = (vb - va) / (dt / 1000);
        if (rate <= -HARSH_KMH_PER_S && s.at - this.lastBrakeAt >= EVENT_DEBOUNCE_MS) {
          this.style.hardBrakes++;
          this.lastBrakeAt = s.at;
        } else if (rate >= HARSH_KMH_PER_S && s.at - this.lastAccelAt >= EVENT_DEBOUNCE_MS) {
          this.style.hardAccels++;
          this.lastAccelAt = s.at;
        }
      }
    } else this.missedMs += dt;
    const rpm = s.values.ENGINE_RPM;
    const prpm = prev.values.ENGINE_RPM;
    if (rpm !== undefined && prpm !== undefined && rpm >= HIGH_RPM && prpm >= HIGH_RPM)
      this.style.highRpmMs += dt;
    // Marcha lenta: parado e motor girando nas duas pontas.
    const idle =
      va === 0 && vb === 0 && rpm !== undefined && prpm !== undefined && rpm > 300 && prpm > 300;
    if (idle) {
      this.style.idleMs += dt;
      this.idleRunMs += dt;
      if (!this.idleRunCounted && this.idleRunMs >= LONG_IDLE_MS) {
        this.style.longIdles++;
        this.idleRunCounted = true;
      }
    } else this.endIdleRun();

    if (this.fuel) {
      this.fuelTotals = addSegment(this.fuelTotals, prev, s, this.displacementL, this.fuel);
      this.fuelSeen = this.fuelTotals.measuredMs > 0;
      if (idle) {
        const a = fuelFlow(prev.values, this.displacementL, this.fuel);
        const b = fuelFlow(s.values, this.displacementL, this.fuel);
        if (a && b) this.idleGrams += ((a.gs + b.gs) / 2) * (dt / 1000);
      }
    }
  }

  private endIdleRun(): void {
    this.idleRunMs = 0;
    this.idleRunCounted = false;
  }

  /** Viagem em andamento: o carro está andando agora? (última leitura). */
  speedNow(): number | null {
    return this.last?.values.VEHICLE_SPEED ?? null;
  }

  totals(): DriveTotals {
    const fuelOk = this.fuel !== null && this.fuelSeen;
    return {
      km: this.km,
      movingMs: this.movingMs,
      idleMs: this.style.idleMs,
      maxSpeed: this.maxSpeed,
      liters: fuelOk ? this.fuelTotals.liters : null,
      idleLiters:
        fuelOk && this.fuel ? this.idleGrams / FUEL_PROPERTIES[this.fuel].gramsPerLiter : null,
      kmPerL: fuelOk ? kmPerLiter(this.fuelTotals) : null,
      fuelMethod: this.fuelTotals.method,
      style: { ...this.style },
      origin: this.origin,
      samples: this.samples,
      missedMs: this.missedMs,
    };
  }
}

// ---------- Estilo de direção ----------

export type StyleRating = 'SMOOTH' | 'MODERATE' | 'AGITATED';
export type StyleTip = 'BRAKES' | 'ACCELS' | 'RPM' | 'IDLE';

/** Distância mínima para normalizar: viagens curtas não ficam "agitadas" por um evento só. */
export const MIN_NORMALIZE_KM = 5;

/**
 * Classificação em palavras (sem nota numérica): pontos por 10 km. Frenagem e arrancada
 * fortes valem 2; cada minuto em rotação alta e cada marcha lenta longa valem 1.
 */
export function rateStyle(
  style: DriveStyle,
  km: number,
): {
  rating: StyleRating;
  points: number;
  tips: StyleTip[];
} {
  const parts: Record<StyleTip, number> = {
    BRAKES: style.hardBrakes * 2,
    ACCELS: style.hardAccels * 2,
    RPM: style.highRpmMs / 60_000,
    IDLE: style.longIdles,
  };
  const total = parts.BRAKES + parts.ACCELS + parts.RPM + parts.IDLE;
  const per10 = (total / Math.max(km, MIN_NORMALIZE_KM)) * 10;
  const rating: StyleRating = per10 <= 1 ? 'SMOOTH' : per10 <= 3 ? 'MODERATE' : 'AGITATED';
  const tips = (Object.keys(parts) as StyleTip[])
    .filter((k) => parts[k] >= 1)
    .sort((a, b) => parts[b] - parts[a]);
  return { rating, points: per10, tips };
}

export function sumStyles(list: readonly DriveStyle[]): DriveStyle {
  return list.reduce(
    (acc, s) => ({
      hardBrakes: acc.hardBrakes + s.hardBrakes,
      hardAccels: acc.hardAccels + s.hardAccels,
      highRpmMs: acc.highRpmMs + s.highRpmMs,
      longIdles: acc.longIdles + s.longIdles,
      idleMs: acc.idleMs + s.idleMs,
    }),
    { ...EMPTY_STYLE },
  );
}
