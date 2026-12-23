import { familyFromDescription, parseFrames } from '../decoder/frames';
import { decodePid, PID_SPECS } from '../decoder/obd';
import type { Reading } from '../model/types';
import { CommandPolicy, mintExpandedSimulationCommand } from '../policy/commands';
import type { CancelToken } from '../transport/types';
import type { EngineContext } from './engine';
import { decodeExpandedPid, EXPANDED_PID_SPECS, type ExpandedPidId } from './expandedCatalog';

export type ExpandedOutcome =
  | { status: 'DONE'; id: ExpandedPidId; reading: Reading<number> }
  | { status: 'REVIEW_REQUIRED' | 'SPEED_UNKNOWN' | 'MOVING' | 'CANCELLED' | 'CONNECTION_LOST' };

/** Uma consulta selecionada pelo usuário. Até revisão independente, somente laboratório simulado. */
export async function readExpandedSimulation(
  ctx: EngineContext,
  token: CancelToken,
  id: ExpandedPidId,
): Promise<ExpandedOutcome> {
  if (ctx.origin !== 'SIMULATED') return { status: 'REVIEW_REQUIRED' };
  if (token.cancelled) return { status: 'CANCELLED' };
  const spec = EXPANDED_PID_SPECS[id];
  const at = () => ctx.clock.now();
  const done = (reading: Reading<number>): ExpandedOutcome => ({ status: 'DONE', id, reading });
  const missing = (status: 'UNSUPPORTED' | 'INVALID' | 'NO_DATA' | 'TIMEOUT') =>
    done({ status, origin: ctx.origin, at: at() });
  if (!Object.prototype.hasOwnProperty.call(EXPANDED_PID_SPECS, id)) return missing('INVALID');
  if (!ctx.supportedPids.has(spec.pid)) return missing('UNSUPPORTED');
  if (!ctx.supportedPids.has(PID_SPECS.VEHICLE_SPEED.pid)) return { status: 'SPEED_UNKNOWN' };

  const frameFormat = {
    headers: ctx.profile.headersEnabled,
    family: familyFromDescription(ctx.protocolDescription),
  };
  const speed = await ctx.protocol.request(CommandPolicy.ecu('VEHICLE_SPEED'), token);
  if (speed.kind === 'CANCELLED') return { status: 'CANCELLED' };
  if (speed.kind === 'DISCONNECTED') return { status: 'CONNECTION_LOST' };
  if (speed.kind !== 'REPLY' || speed.reply.kind !== 'DATA') return { status: 'SPEED_UNKNOWN' };
  const sf = parseFrames(speed.reply.lines, frameFormat);
  if (!sf.ok) return { status: 'SPEED_UNKNOWN' };
  const positiveSpeeds = sf.messages.filter((m) => m.data[0] === 0x41 && m.data[1] === 0x0d);
  if (!positiveSpeeds.length || positiveSpeeds.some((m) => m.data.length !== 3)) {
    return { status: 'SPEED_UNKNOWN' };
  }
  // Qualquer central que informe movimento bloqueia a leitura, sem escolher a primeira.
  const value = decodePid(sf.messages, PID_SPECS.VEHICLE_SPEED);
  if (value.status !== 'OK') return { status: 'SPEED_UNKNOWN' };
  if (positiveSpeeds.some((m) => m.data[2] !== 0)) return { status: 'MOVING' };
  if (token.cancelled) return { status: 'CANCELLED' };

  const r = await ctx.protocol.request(mintExpandedSimulationCommand(id), token);
  if (r.kind === 'CANCELLED') return { status: 'CANCELLED' };
  if (r.kind === 'DISCONNECTED') return { status: 'CONNECTION_LOST' };
  if (r.kind === 'TIMEOUT') return missing('TIMEOUT');
  if (r.reply.kind !== 'DATA') return missing(r.reply.kind === 'NO_DATA' ? 'NO_DATA' : 'INVALID');
  const parsed = parseFrames(r.reply.lines, frameFormat);
  if (!parsed.ok) return missing('INVALID');
  const decoded = decodeExpandedPid(id, parsed.messages);
  if (decoded.status !== 'OK')
    return missing(decoded.status === 'UNSUPPORTED' ? 'UNSUPPORTED' : 'INVALID');
  return done({
    status: 'OK',
    value: decoded.value,
    unit: spec.unit,
    kind: spec.kind,
    origin: ctx.origin,
    at: at(),
    ecu: decoded.ecu,
    raw: decoded.raw,
  });
}
