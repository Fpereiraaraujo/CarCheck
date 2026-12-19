import {
  decodeFreezeFrameDtc,
  decodeFreezeFramePid,
  decodeFreezeFrameSupport,
  FREEZE_FRAME_PIDS,
  type FreezeFramePid,
} from '../decoder/mode0206';
import { PID_SPECS } from '../decoder/obd';
import type { DataOrigin } from '../model/types';
import { CommandPolicy } from '../policy/commands';
import type { CancelToken } from '../transport/types';
import type { EngineContext } from './engine';
import { readOnce } from './readHelpers';

/**
 * Foto da falha (modo 02, quadro 00, ADR 0013).
 * - DONE: há foto; `values` só tem o que a central respondeu (o resto fica de fora, nunca zero).
 * - NONE: a central não guarda foto agora (sem código, ou já apagada).
 * - UNSUPPORTED: a central não responde ao modo 02.
 */
export type FreezeFrameOutcome =
  | {
      status: 'DONE';
      dtc: string;
      values: Partial<Record<FreezeFramePid, number>>;
      at: number;
      origin: DataOrigin;
    }
  | { status: 'NONE'; at: number }
  | { status: 'UNSUPPORTED'; at: number }
  | { status: 'CANCELLED' }
  | { status: 'CONNECTION_LOST' };

export async function readFreezeFrame(
  ctx: EngineContext,
  token: CancelToken,
): Promise<FreezeFrameOutcome> {
  const first = await readOnce(ctx, CommandPolicy.freezeFrame('DTC'), token, 0x02);
  if (first.kind === 'CANCELLED' || first.kind === 'CONNECTION_LOST') return { status: first.kind };
  if (first.kind !== 'MESSAGES') return { status: 'UNSUPPORTED', at: ctx.clock.now() };
  const dtc = decodeFreezeFrameDtc(first.messages);
  if (dtc === 'INVALID') return { status: 'UNSUPPORTED', at: ctx.clock.now() };
  if (dtc === null) return { status: 'NONE', at: ctx.clock.now() };

  const map = await readOnce(ctx, CommandPolicy.freezeFrame('SUPPORT'), token, 0x02);
  if (map.kind === 'CANCELLED' || map.kind === 'CONNECTION_LOST') return { status: map.kind };
  // Sem mapa, usa o do modo 01 (a maioria das centrais guarda os mesmos PIDs).
  const supported =
    (map.kind === 'MESSAGES' ? decodeFreezeFrameSupport(map.messages) : null) ?? ctx.supportedPids;

  const values: Partial<Record<FreezeFramePid, number>> = {};
  for (const pid of FREEZE_FRAME_PIDS) {
    const spec = PID_SPECS[pid];
    if (!supported.has(spec.pid)) continue;
    const r = await readOnce(ctx, CommandPolicy.freezeFrame(pid), token, 0x02);
    if (r.kind === 'CANCELLED' || r.kind === 'CONNECTION_LOST') return { status: r.kind };
    if (r.kind !== 'MESSAGES') continue;
    const value = decodeFreezeFramePid(r.messages, spec);
    if (value !== null) values[pid] = value;
  }
  return { status: 'DONE', dtc, values, at: ctx.clock.now(), origin: ctx.origin };
}
