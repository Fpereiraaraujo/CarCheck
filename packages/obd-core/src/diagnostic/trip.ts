import { decodePid, PID_SPECS } from '../decoder/obd';
import type { DataOrigin } from '../model/types';
import { CommandPolicy } from '../policy/commands';
import type { CancelToken } from '../transport/types';
import type { EngineContext, PidRequest } from './engine';
import { readOnce } from './readHelpers';

/**
 * Leituras para estimar o consumo com o carro andando (ADR 0016). Todas já estão na allowlist
 * de leitura. A tela não mostra números enquanto o carro anda: só o resultado ao parar.
 */
export const TRIP_READINGS = [
  'VEHICLE_SPEED',
  'ENGINE_RPM',
  'MAF_FLOW',
  'INTAKE_PRESSURE',
  'INTAKE_AIR_TEMP',
  'SHORT_FUEL_TRIM_1',
  'LONG_FUEL_TRIM_1',
] as const satisfies readonly PidRequest[];

export type TripReading = (typeof TRIP_READINGS)[number];

export interface TripSample {
  at: number;
  origin: DataOrigin;
  /** Só o que respondeu nesta rodada; ausente nunca vira zero. */
  values: Partial<Record<TripReading, number>>;
}

export type TripSampleOutcome =
  { status: 'OK'; sample: TripSample } | { status: 'CANCELLED' } | { status: 'CONNECTION_LOST' };

/**
 * Uma rodada de leituras da viagem. Com fluxo de ar (MAF) disponível, pula pressão e
 * temperatura de admissão (só servem para estimar o ar quando não há MAF).
 */
export async function readTripSample(
  ctx: EngineContext,
  token: CancelToken,
): Promise<TripSampleOutcome> {
  const values: TripSample['values'] = {};
  const hasMaf = ctx.supportedPids.has(PID_SPECS.MAF_FLOW.pid);
  for (const request of TRIP_READINGS) {
    const spec = PID_SPECS[request];
    if (!ctx.supportedPids.has(spec.pid)) continue;
    if (hasMaf && (request === 'INTAKE_PRESSURE' || request === 'INTAKE_AIR_TEMP')) continue;
    const r = await readOnce(ctx, CommandPolicy.ecu(request), token, 0x01);
    if (r.kind === 'CANCELLED' || r.kind === 'CONNECTION_LOST') return { status: r.kind };
    if (r.kind !== 'MESSAGES') continue;
    const decoded = decodePid(r.messages, spec);
    if (decoded.status === 'OK') values[request] = decoded.value;
  }
  return { status: 'OK', sample: { at: ctx.clock.now(), origin: ctx.origin, values } };
}

/**
 * Só a velocidade, o mais rápido que o scanner deixar (medidor de desempenho, ADR 0017).
 * Mesma leitura da allowlist; a tela não mostra números enquanto o carro anda.
 */
export async function readSpeedSample(
  ctx: EngineContext,
  token: CancelToken,
): Promise<TripSampleOutcome> {
  const values: TripSample['values'] = {};
  const spec = PID_SPECS.VEHICLE_SPEED;
  if (ctx.supportedPids.has(spec.pid)) {
    const r = await readOnce(ctx, CommandPolicy.ecu('VEHICLE_SPEED'), token, 0x01);
    if (r.kind === 'CANCELLED' || r.kind === 'CONNECTION_LOST') return { status: r.kind };
    if (r.kind === 'MESSAGES') {
      const decoded = decodePid(r.messages, spec);
      if (decoded.status === 'OK') values.VEHICLE_SPEED = decoded.value;
    }
  }
  return { status: 'OK', sample: { at: ctx.clock.now(), origin: ctx.origin, values } };
}
