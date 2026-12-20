import { decodeMonitorStatus } from '../decoder/obd';
import type { DataOrigin } from '../model/types';
import { CommandPolicy } from '../policy/commands';
import type { CancelToken } from '../transport/types';
import { PID_OF, type EngineContext } from './engine';
import { readLiveRequest, type LiveRequest, type LiveSnapshot } from './live';
import { readOnce } from './readHelpers';

/**
 * Monitoramento em segundo plano (ADR 0019). Rodadas curtas com leituras que já estão na
 * allowlist (modo 01): velocidade e rotação sempre, mais uma leitura lenta em rodízio. Diferente
 * do Ao vivo, não para quando o carro anda: ninguém olha números, só os alertas da central
 * avisam (por notificação). Nada aqui escreve na central do carro.
 */
export type WatchSlot = 'COOLANT_TEMP' | 'CONTROL_MODULE_VOLTAGE' | 'FUEL_LEVEL' | 'MIL';

/** Temperatura entra em uma de cada duas rodadas: é o alerta mais urgente. */
export const WATCH_ROTATION: readonly WatchSlot[] = [
  'COOLANT_TEMP',
  'CONTROL_MODULE_VOLTAGE',
  'COOLANT_TEMP',
  'FUEL_LEVEL',
  'COOLANT_TEMP',
  'MIL',
];

export interface MilStatus {
  on: boolean;
  dtcCount: number;
  at: number;
  origin: DataOrigin;
}

export interface WatchOutcome {
  snapshot: LiveSnapshot;
  /** Luz de injeção (PID 0101), quando lida nesta rodada e válida. */
  mil: MilStatus | null;
  stop: 'CANCELLED' | 'CONNECTION_LOST' | null;
}

export async function readWatchRound(
  ctx: EngineContext,
  token: CancelToken,
  slot: number,
): Promise<WatchOutcome> {
  const readings: LiveSnapshot['readings'] = {};
  const done = (stop: WatchOutcome['stop'], mil: MilStatus | null = null): WatchOutcome => ({
    snapshot: { at: ctx.clock.now(), readings },
    mil,
    stop,
  });
  const available = WATCH_ROTATION.filter((s) => ctx.supportedPids.has(PID_OF[slotPid(s)]));
  const pick = available.length ? available[slot % available.length] : undefined;
  const order: LiveRequest[] = ['VEHICLE_SPEED', 'ENGINE_RPM'];
  if (pick && pick !== 'MIL') order.push(pick);
  for (const request of order) {
    const read = await readLiveRequest(ctx, token, request);
    if (read.kind === 'STOP') return done(read.stop);
    readings[request] = read.reading;
  }
  if (pick !== 'MIL') return done(null);
  const r = await readOnce(ctx, CommandPolicy.ecu('MONITOR_STATUS'), token, 0x01);
  if (r.kind === 'CANCELLED' || r.kind === 'CONNECTION_LOST') return done(r.kind);
  if (r.kind !== 'MESSAGES') return done(null);
  const decoded = decodeMonitorStatus(r.messages);
  if (typeof decoded === 'string') return done(null);
  return done(null, {
    on: decoded.milOn,
    dtcCount: decoded.dtcCount,
    at: ctx.clock.now(),
    origin: ctx.origin,
  });
}

function slotPid(slot: WatchSlot): LiveRequest | 'MONITOR_STATUS' {
  return slot === 'MIL' ? 'MONITOR_STATUS' : slot;
}
