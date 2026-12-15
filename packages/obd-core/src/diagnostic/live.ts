import { decodePid, PID_SPECS } from '../decoder/obd';
import { familyFromDescription, parseFrames } from '../decoder/frames';
import type { Reading } from '../model/types';
import { CommandPolicy } from '../policy/commands';
import type { CancelToken } from '../transport/types';
import { PID_OF, type EngineContext, type PidRequest } from './engine';

/** Leituras da tela "ao vivo", na ordem. Todas no modo 01 da allowlist (ADR 0004). */
export const LIVE_READINGS = [
  'ENGINE_RPM',
  'VEHICLE_SPEED',
  'COOLANT_TEMP',
  'ENGINE_LOAD',
  'THROTTLE_POS',
  'CONTROL_MODULE_VOLTAGE',
] as const satisfies readonly PidRequest[];

export type LiveRequest = (typeof LIVE_READINGS)[number];

export interface LiveSnapshot {
  at: number;
  readings: Partial<Record<LiveRequest, Reading<number>>>;
}

export interface LiveOutcome {
  snapshot: LiveSnapshot;
  /** Por que a leitura parou no meio, se parou. */
  stop: 'CANCELLED' | 'CONNECTION_LOST' | null;
}

/**
 * Uma rodada de leituras ao vivo: um pedido por vez, pulando o que o carro não suporta.
 * Valor ausente vira status (NO_DATA, TIMEOUT...), nunca zero.
 */
export async function readLiveSnapshot(
  ctx: EngineContext,
  token: CancelToken,
): Promise<LiveOutcome> {
  const { clock, origin } = ctx;
  const family = familyFromDescription(ctx.protocolDescription);
  const readings: LiveSnapshot['readings'] = {};
  for (const request of LIVE_READINGS) {
    if (!ctx.supportedPids.has(PID_OF[request])) {
      readings[request] = { status: 'UNSUPPORTED', at: clock.now(), origin };
      continue;
    }
    const outcome = await ctx.protocol.request(CommandPolicy.ecu(request), token);
    const at = clock.now();
    if (outcome.kind === 'CANCELLED') return { snapshot: { at, readings }, stop: 'CANCELLED' };
    if (outcome.kind === 'DISCONNECTED')
      return { snapshot: { at, readings }, stop: 'CONNECTION_LOST' };
    if (outcome.kind === 'TIMEOUT') {
      readings[request] = { status: 'TIMEOUT', at, origin };
      continue;
    }
    const reply = outcome.reply;
    if (reply.kind !== 'DATA') {
      readings[request] = {
        status:
          reply.kind === 'NO_DATA' || reply.kind === 'UNABLE_TO_CONNECT' ? 'NO_DATA' : 'INVALID',
        at,
        origin,
      };
      continue;
    }
    const spec = PID_SPECS[request];
    const frames = parseFrames(reply.lines, { headers: ctx.profile.headersEnabled, family });
    const decoded = frames.ok ? decodePid(frames.messages, spec) : null;
    readings[request] =
      decoded?.status === 'OK'
        ? {
            status: 'OK',
            value: decoded.value,
            unit: spec.unit,
            kind: spec.kind,
            at,
            origin,
            ecu: decoded.ecu,
            raw: decoded.raw,
          }
        : { status: decoded?.status === 'UNSUPPORTED' ? 'UNSUPPORTED' : 'INVALID', at, origin };
  }
  return { snapshot: { at: clock.now(), readings }, stop: null };
}
