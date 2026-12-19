import { familyFromDescription, parseFrames } from '../decoder/frames';
import { decodePid, NEGATIVE_RESPONSE, PID_SPECS } from '../decoder/obd';
import type { DataOrigin } from '../model/types';
import { CommandPolicy, mintServiceCommand } from '../policy/commands';
import type { CancelToken } from '../transport/types';
import type { EngineContext } from './engine';

/** O modo 04 pode demorar: a central apaga a memória antes de responder. */
export const CLEAR_TIMEOUT_MS = 5000;

/**
 * Resultado de apagar os códigos (ADR 0011).
 *
 * - CLEARED: a central confirmou (resposta 44). Os códigos permanentes (0A) não somem com o
 *   modo 04: só a própria central os apaga depois de confirmar o conserto.
 * - ENGINE_RUNNING / MOVING: recusado pelo app, nada foi enviado ao carro.
 * - ENGINE_STATE_UNKNOWN: o app não conseguiu confirmar motor desligado e carro parado; nada foi
 *   enviado.
 * - REFUSED: a central respondeu com negativa (ex.: 22, condições não atendidas).
 * - NO_REPLY: o pedido foi enviado e não houve confirmação. Não dá para saber se apagou: o app
 *   pede para verificar de novo.
 */
export type ClearOutcome =
  | { status: 'CLEARED'; at: number; origin: DataOrigin; ecus: (string | null)[] }
  | { status: 'ENGINE_RUNNING'; rpm: number }
  | { status: 'MOVING'; speedKmh: number }
  | { status: 'ENGINE_STATE_UNKNOWN' }
  | { status: 'REFUSED'; detail: string; at: number }
  | { status: 'NO_REPLY'; at: number }
  | { status: 'CANCELLED' }
  | { status: 'CONNECTION_LOST' };

type Check = { kind: 'VALUE'; value: number } | { kind: 'UNSUPPORTED' } | { kind: 'UNREADABLE' };

const hex = (bytes: number[]) =>
  bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');

export type SafetyRefusal = Extract<
  ClearOutcome,
  { status: 'ENGINE_RUNNING' | 'MOVING' | 'ENGINE_STATE_UNKNOWN' | 'CANCELLED' | 'CONNECTION_LOST' }
>;

/**
 * Confere motor desligado (rotação 0) e carro parado (velocidade 0, quando o carro informa),
 * com leituras da allowlist. Null = pode seguir. Usado pelo modo 04 e pelo apagar de módulos.
 */
export async function checkEngineOffAndStopped(
  ctx: EngineContext,
  token: CancelToken,
): Promise<SafetyRefusal | null> {
  const family = familyFromDescription(ctx.protocolDescription);
  const parse = (lines: string[]) =>
    parseFrames(lines, { headers: ctx.profile.headersEnabled, family });
  const read = async (
    request: 'ENGINE_RPM' | 'VEHICLE_SPEED',
  ): Promise<Check | 'CANCELLED' | 'CONNECTION_LOST'> => {
    const spec = PID_SPECS[request];
    if (!ctx.supportedPids.has(spec.pid)) return { kind: 'UNSUPPORTED' };
    const outcome = await ctx.protocol.request(CommandPolicy.ecu(request), token);
    if (outcome.kind === 'CANCELLED') return 'CANCELLED';
    if (outcome.kind === 'DISCONNECTED') return 'CONNECTION_LOST';
    if (outcome.kind !== 'REPLY' || outcome.reply.kind !== 'DATA') return { kind: 'UNREADABLE' };
    const frames = parse(outcome.reply.lines);
    const decoded = frames.ok ? decodePid(frames.messages, spec) : null;
    return decoded?.status === 'OK'
      ? { kind: 'VALUE', value: decoded.value }
      : { kind: 'UNREADABLE' };
  };

  const rpm = await read('ENGINE_RPM');
  if (rpm === 'CANCELLED' || rpm === 'CONNECTION_LOST') return { status: rpm };
  if (rpm.kind !== 'VALUE') return { status: 'ENGINE_STATE_UNKNOWN' };
  if (rpm.value > 0) return { status: 'ENGINE_RUNNING', rpm: rpm.value };

  const speed = await read('VEHICLE_SPEED');
  if (speed === 'CANCELLED' || speed === 'CONNECTION_LOST') return { status: speed };
  if (speed.kind === 'UNREADABLE') return { status: 'ENGINE_STATE_UNKNOWN' };
  if (speed.kind === 'VALUE' && speed.value > 0) return { status: 'MOVING', speedKmh: speed.value };

  return null;
}

/**
 * Apaga os códigos de falha do motor (modo 04), só depois de confirmar com leituras da
 * allowlist que o motor está desligado (rotação 0) e o carro parado (velocidade 0, quando o
 * carro informa). Rotação sem resposta conta como "não sei", nunca como zero.
 */
export async function clearTroubleCodes(
  ctx: EngineContext,
  token: CancelToken,
): Promise<ClearOutcome> {
  const family = familyFromDescription(ctx.protocolDescription);
  const parse = (lines: string[]) =>
    parseFrames(lines, { headers: ctx.profile.headersEnabled, family });

  const safety = await checkEngineOffAndStopped(ctx, token);
  if (safety) return safety;

  if (token.cancelled) return { status: 'CANCELLED' };
  const outcome = await ctx.protocol.request(
    mintServiceCommand('CLEAR_DTCS'),
    token,
    CLEAR_TIMEOUT_MS,
  );
  const at = ctx.clock.now();
  // Cancelado depois de escrito: o pedido pode ter chegado. Para quem vê, é "sem confirmação".
  if (outcome.kind === 'CANCELLED') return { status: 'NO_REPLY', at };
  if (outcome.kind === 'DISCONNECTED') return { status: 'CONNECTION_LOST' };
  if (outcome.kind === 'TIMEOUT') return { status: 'NO_REPLY', at };
  if (outcome.reply.kind !== 'DATA') return { status: 'NO_REPLY', at };
  const frames = parse(outcome.reply.lines);
  if (!frames.ok) return { status: 'NO_REPLY', at };
  const positives = frames.messages.filter((m) => m.data[0] === 0x44);
  if (positives.length > 0) {
    return { status: 'CLEARED', at, origin: ctx.origin, ecus: positives.map((m) => m.ecu) };
  }
  const negative = frames.messages.find(
    (m) => m.data[0] === NEGATIVE_RESPONSE && m.data[1] === 0x04,
  );
  if (negative) return { status: 'REFUSED', detail: hex(negative.data), at };
  return { status: 'NO_REPLY', at };
}
