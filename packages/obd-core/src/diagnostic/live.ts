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

/** Acima disto (km/h) o carro está andando e o ao vivo para. */
export const LIVE_MAX_SPEED_KMH = 3;

/** A velocidade é lida de novo depois de tantas outras leituras na mesma rodada. */
export const LIVE_SPEED_RECHECK_EVERY = 2;

export interface LiveSnapshot {
  at: number;
  readings: Partial<Record<LiveRequest, Reading<number>>>;
}

export interface LiveOutcome {
  snapshot: LiveSnapshot;
  /**
   * Por que a rodada parou no meio, se parou.
   * MOVING: velocidade acima do limite. SPEED_UNAVAILABLE: não deu para confirmar que o carro
   * está parado (PID 0D não suportado ou sem resposta válida mesmo após uma nova tentativa).
   */
  stop: 'CANCELLED' | 'CONNECTION_LOST' | 'MOVING' | 'SPEED_UNAVAILABLE' | null;
}

type ReadOne =
  | { kind: 'READING'; reading: Reading<number> }
  | { kind: 'STOP'; stop: 'CANCELLED' | 'CONNECTION_LOST'; at: number };

/**
 * Uma rodada de leituras ao vivo: um pedido por vez, pulando o que o carro não suporta.
 * A velocidade vem primeiro e é conferida de novo durante a rodada: sem velocidade válida
 * (uma nova tentativa só dela) ou com o carro andando, nenhuma outra leitura é feita.
 * Valor ausente vira status (NO_DATA, TIMEOUT...), nunca zero.
 */
export async function readLiveSnapshot(
  ctx: EngineContext,
  token: CancelToken,
): Promise<LiveOutcome> {
  const { clock, origin } = ctx;
  const family = familyFromDescription(ctx.protocolDescription);
  const readings: LiveSnapshot['readings'] = {};
  const done = (stop: LiveOutcome['stop'], at = clock.now()): LiveOutcome => ({
    snapshot: { at, readings },
    stop,
  });

  const readOne = async (request: LiveRequest): Promise<ReadOne> => {
    if (!ctx.supportedPids.has(PID_OF[request])) {
      return { kind: 'READING', reading: { status: 'UNSUPPORTED', at: clock.now(), origin } };
    }
    const outcome = await ctx.protocol.request(CommandPolicy.ecu(request), token);
    const at = clock.now();
    if (outcome.kind === 'CANCELLED') return { kind: 'STOP', stop: 'CANCELLED', at };
    if (outcome.kind === 'DISCONNECTED') return { kind: 'STOP', stop: 'CONNECTION_LOST', at };
    if (outcome.kind === 'TIMEOUT') {
      return { kind: 'READING', reading: { status: 'TIMEOUT', at, origin } };
    }
    const reply = outcome.reply;
    if (reply.kind !== 'DATA') {
      return {
        kind: 'READING',
        reading: {
          status:
            reply.kind === 'NO_DATA' || reply.kind === 'UNABLE_TO_CONNECT' ? 'NO_DATA' : 'INVALID',
          at,
          origin,
        },
      };
    }
    const spec = PID_SPECS[request];
    const frames = parseFrames(reply.lines, { headers: ctx.profile.headersEnabled, family });
    const decoded = frames.ok ? decodePid(frames.messages, spec) : null;
    return {
      kind: 'READING',
      reading:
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
          : { status: decoded?.status === 'UNSUPPORTED' ? 'UNSUPPORTED' : 'INVALID', at, origin },
    };
  };

  /** Confere a velocidade. null = pode seguir; senão, o motivo para parar. */
  const checkSpeed = async (): Promise<LiveOutcome['stop']> => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const read = await readOne('VEHICLE_SPEED');
      if (read.kind === 'STOP') return read.stop;
      readings.VEHICLE_SPEED = read.reading;
      if (read.reading.status === 'OK') {
        return read.reading.value > LIVE_MAX_SPEED_KMH ? 'MOVING' : null;
      }
      // Não suportado não melhora com nova tentativa.
      if (read.reading.status === 'UNSUPPORTED') break;
    }
    return 'SPEED_UNAVAILABLE';
  };

  const first = await checkSpeed();
  if (first !== null) return done(first);

  let sinceCheck = 0;
  for (const request of LIVE_READINGS) {
    if (request === 'VEHICLE_SPEED') continue;
    if (sinceCheck >= LIVE_SPEED_RECHECK_EVERY) {
      const again = await checkSpeed();
      if (again !== null) return done(again);
      sinceCheck = 0;
    }
    const read = await readOne(request);
    if (read.kind === 'STOP') return done(read.stop, read.at);
    readings[request] = read.reading;
    if (ctx.supportedPids.has(PID_OF[request])) sinceCheck++;
  }
  return done(null);
}
