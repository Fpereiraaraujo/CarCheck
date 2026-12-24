import { familyFromDescription, parseFrames } from '../decoder/frames';
import { decodePid, ENGINE_ECUS, NEGATIVE_RESPONSE, PID_SPECS } from '../decoder/obd';
import type { DataOrigin } from '../model/types';
import { CommandPolicy, mintServiceCommand } from '../policy/commands';
import type { CancelToken } from '../transport/types';
import type { EngineContext } from './engine';

/** O modo 04 pode demorar: a central apaga a memória antes de responder. */
export const CLEAR_TIMEOUT_MS = 5000;

/**
 * Tensão no conector a partir da qual o carro parece estar carregando a bateria: motor girando,
 * híbrido "pronto para andar" ou Start-Stop. Uma bateria sozinha fica abaixo disso (ADR 0026).
 */
export const CHARGING_VOLTS = 13.2;

/** Negativa 78: a central recebeu o pedido e ainda está trabalhando. */
const RESPONSE_PENDING = 0x78;

/**
 * Resultado de apagar os códigos (ADR 0011).
 *
 * - CLEARED: a central confirmou (resposta 44). Os códigos permanentes (0A) não somem com o
 *   modo 04: só a própria central os apaga depois de confirmar o conserto.
 * - ENGINE_RUNNING / MOVING: recusado pelo app, nada foi enviado ao carro.
 * - CHARGING: rotação 0, mas a tensão é de carro ligado (híbrido, Start-Stop); nada foi enviado.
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
  | { status: 'CHARGING'; volts: number }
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
  {
    status:
      | 'ENGINE_RUNNING'
      | 'MOVING'
      | 'CHARGING'
      | 'ENGINE_STATE_UNKNOWN'
      | 'CANCELLED'
      | 'CONNECTION_LOST';
  }
>;

/**
 * Confere motor desligado e carro parado com leituras da allowlist: rotação 0, velocidade 0 e
 * tensão de bateria em repouso. Rotação ou velocidade que o carro não informa conta como "não
 * sei". Só a tensão pode faltar: alguns adaptadores não têm ATRV. Null = pode seguir.
 * Usado pelo modo 04, pelo apagar de módulos e pela descoberta (ADR 0026).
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
    if (!frames.ok) return { kind: 'UNREADABLE' };
    // Todas as centrais que informam precisam concordar: vale o maior valor, nunca o do motor só.
    const values: number[] = [];
    for (const message of frames.messages) {
      const decoded = decodePid([message], spec);
      if (decoded.status === 'OK') values.push(decoded.value);
    }
    return values.length > 0
      ? { kind: 'VALUE', value: Math.max(...values) }
      : { kind: 'UNREADABLE' };
  };

  const rpm = await read('ENGINE_RPM');
  if (rpm === 'CANCELLED' || rpm === 'CONNECTION_LOST') return { status: rpm };
  if (rpm.kind !== 'VALUE') return { status: 'ENGINE_STATE_UNKNOWN' };
  if (rpm.value > 0) return { status: 'ENGINE_RUNNING', rpm: rpm.value };

  const speed = await read('VEHICLE_SPEED');
  if (speed === 'CANCELLED' || speed === 'CONNECTION_LOST') return { status: speed };
  if (speed.kind !== 'VALUE') return { status: 'ENGINE_STATE_UNKNOWN' };
  if (speed.value > 0) return { status: 'MOVING', speedKmh: speed.value };

  if (ctx.profile.supportsVoltage) {
    const voltage = await ctx.protocol.readVoltage(token);
    if (voltage.kind === 'CANCELLED') return { status: 'CANCELLED' };
    if (voltage.kind === 'DISCONNECTED') return { status: 'CONNECTION_LOST' };
    // O adaptador sabe medir e agora não respondeu direito: não dá para confirmar.
    if (voltage.kind !== 'VOLTAGE' || voltage.volts === null)
      return { status: 'ENGINE_STATE_UNKNOWN' };
    if (voltage.volts >= CHARGING_VOLTS) return { status: 'CHARGING', volts: voltage.volts };
  }

  return null;
}

/**
 * Apaga os códigos de falha do motor (modo 04), só depois de confirmar com leituras da
 * allowlist que o motor está desligado e o carro parado. Sem resposta conta como "não sei",
 * nunca como zero.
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
  const confirmed = new Set(positives.map((m) => m.ecu).filter((ecu) => ecu !== null));
  // Recusa de qualquer central vale mais que o "ok" de outra: o câmbio pode apagar e o motor
  // não. 78 é "aguarde", não é recusa.
  const negative = frames.messages.find(
    (m) =>
      m.data[0] === NEGATIVE_RESPONSE &&
      m.data[1] === 0x04 &&
      m.data[2] !== RESPONSE_PENDING &&
      (m.ecu === null || !confirmed.has(m.ecu)),
  );
  if (negative) return { status: 'REFUSED', detail: hex(negative.data), at };
  // Só o câmbio confirmou e o motor ficou calado: não dá para dizer que apagou.
  if (
    ENGINE_ECUS.some((ecu) => ctx.ecus.has(ecu) && !confirmed.has(ecu)) ||
    (!ctx.profile.headersEnabled && positives.length < ctx.responders)
  )
    return { status: 'NO_REPLY', at };
  if (positives.length > 0) {
    return { status: 'CLEARED', at, origin: ctx.origin, ecus: positives.map((m) => m.ecu) };
  }
  return { status: 'NO_REPLY', at };
}
