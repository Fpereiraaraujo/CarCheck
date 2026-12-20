import { familyFromDescription, parseFrames, type EcuMessage } from '../decoder/frames';
import { NEGATIVE_RESPONSE } from '../decoder/obd';
import type { AllowedCommand } from '../policy/commands';
import type { CancelToken } from '../transport/types';
import type { QueuePriority } from '../elm327/queue';
import type { EngineContext } from './engine';

export type SimpleRead =
  | { kind: 'MESSAGES'; messages: EcuMessage[] }
  | { kind: 'NEGATIVE' }
  | { kind: 'NONE' }
  | { kind: 'CANCELLED' }
  | { kind: 'CONNECTION_LOST' };

/** Um pedido da allowlist, já separado em mensagens; negativa e silêncio viram tipos próprios. */
export async function readOnce(
  ctx: EngineContext,
  command: AllowedCommand,
  token: CancelToken,
  service: number,
  priority: QueuePriority = 'INTERACTIVE',
): Promise<SimpleRead> {
  const outcome = await ctx.protocol.request(command, token, undefined, priority);
  if (outcome.kind === 'CANCELLED') return { kind: 'CANCELLED' };
  if (outcome.kind === 'DISCONNECTED') return { kind: 'CONNECTION_LOST' };
  if (outcome.kind !== 'REPLY' || outcome.reply.kind !== 'DATA') return { kind: 'NONE' };
  const frames = parseFrames(outcome.reply.lines, {
    headers: ctx.profile.headersEnabled,
    family: familyFromDescription(ctx.protocolDescription),
  });
  if (!frames.ok || frames.messages.length === 0) return { kind: 'NONE' };
  const positives = frames.messages.filter((m) => m.data[0] === service + 0x40);
  if (positives.length > 0) return { kind: 'MESSAGES', messages: positives };
  if (frames.messages.some((m) => m.data[0] === NEGATIVE_RESPONSE)) return { kind: 'NEGATIVE' };
  return { kind: 'NONE' };
}
