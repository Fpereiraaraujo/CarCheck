import { parseFrames } from '../decoder/frames';
import { PID_SPECS } from '../decoder/obd';
import type { Reading } from '../model/types';
import { CommandPolicy, mintExpandedCommand } from '../policy/commands';
import type { CancelToken } from '../transport/types';
import type { EngineContext } from './engine';
import { decodeExpandedPid, EXPANDED_PID_SPECS, type ExpandedPidId } from './expandedCatalog';
import { matchingPilotReply } from './expandedPilot';

export type ExpandedOutcome =
  | { status: 'DONE'; id: ExpandedPidId; reading: Reading<number> }
  | {
      status:
        | 'REVIEW_REQUIRED'
        | 'PILOT_INELIGIBLE'
        | 'SPEED_UNKNOWN'
        | 'MOVING'
        | 'CANCELLED'
        | 'CONNECTION_LOST';
    };

type SpeedCheck = 'STOPPED' | 'SPEED_UNKNOWN' | 'MOVING' | 'CANCELLED' | 'CONNECTION_LOST';
async function checkSpeed(
  ctx: EngineContext,
  token: CancelToken,
  ecu: string,
): Promise<SpeedCheck> {
  if (token.cancelled) return 'CANCELLED';
  const r = await ctx.protocol.request(CommandPolicy.ecu('VEHICLE_SPEED'), token);
  if (r.kind === 'CANCELLED' || token.cancelled) return 'CANCELLED';
  if (r.kind === 'DISCONNECTED') return 'CONNECTION_LOST';
  if (r.kind !== 'REPLY' || r.reply.kind !== 'DATA') return 'SPEED_UNKNOWN';
  const parsed = parseFrames(r.reply.lines, {
    headers: true,
    family: ctx.expandedPilot?.family ?? null,
  });
  const m = parsed.ok ? matchingPilotReply(parsed.messages, ecu) : null;
  if (!m || m.data.length !== 3 || m.data[0] !== 0x41 || m.data[1] !== PID_SPECS.VEHICLE_SPEED.pid)
    return 'SPEED_UNKNOWN';
  // Outra central (câmbio, por exemplo) dizendo que o carro anda também vale.
  const moving =
    parsed.ok &&
    parsed.messages.some(
      (o) =>
        o.data[0] === 0x41 && o.data[1] === PID_SPECS.VEHICLE_SPEED.pid && (o.data[2] ?? 0) > 0,
    );
  return moving ? 'MOVING' : 'STOPPED';
}

/**
 * Uma consulta pedida pela pessoa: velocidade zero, o parâmetro, velocidade zero de novo. Quem
 * libera o scanner real é `ObdSession.readExpanded` (ADR 0104); gravação nunca.
 */
export async function readExpanded(
  ctx: EngineContext,
  token: CancelToken,
  id: ExpandedPidId,
): Promise<ExpandedOutcome> {
  if (ctx.origin === 'REPLAY') return { status: 'REVIEW_REQUIRED' };
  if (token.cancelled) return { status: 'CANCELLED' };
  const at = () => ctx.clock.now();
  const done = (reading: Reading<number>): ExpandedOutcome => ({ status: 'DONE', id, reading });
  const missing = (status: 'UNSUPPORTED' | 'INVALID' | 'NO_DATA' | 'TIMEOUT') =>
    done({ status, origin: ctx.origin, at: at() });
  if (!Object.prototype.hasOwnProperty.call(EXPANDED_PID_SPECS, id)) return missing('INVALID');
  const spec = EXPANDED_PID_SPECS[id];
  const evidence = ctx.expandedPilot;
  if (
    !evidence?.ecu ||
    !ctx.profile.headersEnabled ||
    !ctx.ecus.has(evidence.ecu) ||
    !evidence.readiness.candidateIds.includes(id)
  )
    return { status: 'PILOT_INELIGIBLE' };
  const before = await checkSpeed(ctx, token, evidence.ecu);
  if (before !== 'STOPPED') return { status: before };
  if (token.cancelled) return { status: 'CANCELLED' };
  const r = await ctx.protocol.request(mintExpandedCommand(id), token);
  if (r.kind === 'CANCELLED' || token.cancelled) return { status: 'CANCELLED' };
  if (r.kind === 'DISCONNECTED') return { status: 'CONNECTION_LOST' };
  if (r.kind === 'TIMEOUT') return missing('TIMEOUT');
  if (r.reply.kind !== 'DATA') return missing(r.reply.kind === 'NO_DATA' ? 'NO_DATA' : 'INVALID');
  const parsed = parseFrames(r.reply.lines, { headers: true, family: evidence.family });
  const m = parsed.ok ? matchingPilotReply(parsed.messages, evidence.ecu) : null;
  if (!m) return missing('INVALID');
  const decoded = decodeExpandedPid(id, [m]);
  if (decoded.status !== 'OK')
    return missing(decoded.status === 'UNSUPPORTED' ? 'UNSUPPORTED' : 'INVALID');
  const sampledAt = at();
  // Não apresenta uma amostra caso o carro virtual se mova ou a velocidade fique incerta
  // durante a operação. Não repetir o PID nem adicionar consultas após erro.
  const after = await checkSpeed(ctx, token, evidence.ecu);
  if (after !== 'STOPPED') return { status: after };
  if (token.cancelled) return { status: 'CANCELLED' };
  return done({
    status: 'OK',
    value: decoded.value,
    unit: spec.unit,
    kind: spec.kind,
    origin: ctx.origin,
    at: sampledAt,
    ecu: decoded.ecu,
    raw: decoded.raw,
  });
}
