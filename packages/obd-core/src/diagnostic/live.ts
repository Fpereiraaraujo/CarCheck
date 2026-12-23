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
  // ADR 0014: nível de combustível, para os alertas da central.
  'FUEL_LEVEL',
] as const satisfies readonly PidRequest[];

/**
 * Sensores extras do Ao vivo (ADR 0010): pedidos só quando a tela mostra e o carro diz que
 * tem, no rodízio das leituras lentas. Fora da verificação completa.
 */
export const LIVE_EXTRA_READINGS = [
  'INTAKE_AIR_TEMP',
  'INTAKE_PRESSURE',
  'MAF_FLOW',
  'TIMING_ADVANCE',
  'SHORT_FUEL_TRIM_1',
  'LONG_FUEL_TRIM_1',
  'BARO_PRESSURE',
] as const satisfies readonly PidRequest[];

export type LiveBaseRequest = (typeof LIVE_READINGS)[number];
export type LiveExtraRequest = (typeof LIVE_EXTRA_READINGS)[number];
export type LiveRequest = LiveBaseRequest | LiveExtraRequest;

/** Todos os sensores que o Ao vivo sabe mostrar, base primeiro. */
export const ALL_LIVE_READINGS: readonly LiveRequest[] = [...LIVE_READINGS, ...LIVE_EXTRA_READINGS];

/**
 * Acima disto (km/h) o carro está andando. O Ao vivo segue lendo (ADR 0025); quem exige carro
 * parado (testes da central, interações da tela) usa este limite.
 */
export const LIVE_MAX_SPEED_KMH = 3;

/**
 * Rodadas curtas (scanner barato leva ~400 ms por pedido): velocidade, rotação e uma das
 * leituras lentas, em rodízio. Assim a rotação atualiza a cada ~1 s em vez de ~3 s.
 */
export const LIVE_SLOW_READINGS = [
  'COOLANT_TEMP',
  'THROTTLE_POS',
  'ENGINE_LOAD',
  'CONTROL_MODULE_VOLTAGE',
  'FUEL_LEVEL',
] as const satisfies readonly LiveRequest[];

/**
 * FULL: todas as leituras (primeira rodada). `{ slow }`: rodada curta com a leitura lenta de
 * índice `slow`.
 */
export type LiveRoundPlan =
  | 'FULL'
  | {
      slow: number;
      /**
       * Rodízio desta rodada (padrão: LIVE_SLOW_READINGS). Quem chama acrescenta os extras que
       * a tela mostra (ADR 0010); rotação e velocidade nunca entram aqui.
       */
      rotation?: readonly LiveRequest[];
    };

export interface LiveSnapshot {
  at: number;
  readings: Partial<Record<LiveRequest, Reading<number>>>;
}

export interface LiveOutcome {
  snapshot: LiveSnapshot;
  /** Por que a rodada parou no meio, se parou. */
  stop: 'CANCELLED' | 'CONNECTION_LOST' | null;
}

export type ReadOne =
  | { kind: 'READING'; reading: Reading<number> }
  | { kind: 'STOP'; stop: 'CANCELLED' | 'CONNECTION_LOST'; at: number };

/** Um pedido do Ao vivo: leitura com status (nunca zero) ou o motivo para parar. */
export async function readLiveRequest(
  ctx: EngineContext,
  token: CancelToken,
  request: LiveRequest,
): Promise<ReadOne> {
  const { clock, origin } = ctx;
  const family = familyFromDescription(ctx.protocolDescription);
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
}

/**
 * Uma rodada de leituras ao vivo: um pedido por vez, pulando o que o carro não suporta.
 * A velocidade vem primeiro. Com o carro andando, ou sem velocidade, as outras seguem (ADR 0025).
 * Valor ausente vira status (NO_DATA, TIMEOUT...), nunca zero.
 */
export async function readLiveSnapshot(
  ctx: EngineContext,
  token: CancelToken,
  plan: LiveRoundPlan = 'FULL',
): Promise<LiveOutcome> {
  const { clock } = ctx;
  const readings: LiveSnapshot['readings'] = {};
  const done = (stop: LiveOutcome['stop'], at = clock.now()): LiveOutcome => ({
    snapshot: { at, readings },
    stop,
  });

  // Rodada completa: tudo. Rodada curta: velocidade, rotação e a próxima leitura lenta que o
  // carro tem (pula as não suportadas).
  let order: readonly LiveRequest[] = [
    'VEHICLE_SPEED',
    ...LIVE_READINGS.filter((r) => r !== 'VEHICLE_SPEED'),
  ];
  if (plan !== 'FULL') {
    const slow = (plan.rotation ?? LIVE_SLOW_READINGS).filter(
      (r) => r !== 'ENGINE_RPM' && r !== 'VEHICLE_SPEED' && ctx.supportedPids.has(PID_OF[r]),
    );
    const pick = slow.length ? slow[plan.slow % slow.length] : undefined;
    order = pick ? ['VEHICLE_SPEED', 'ENGINE_RPM', pick] : ['VEHICLE_SPEED', 'ENGINE_RPM'];
  }

  for (const request of order) {
    const read = await readLiveRequest(ctx, token, request);
    if (read.kind === 'STOP') return done(read.stop, read.at);
    readings[request] = read.reading;
  }
  return done(null);
}
