import { familyFromDescription } from '../decoder/frames';
import {
  decodeMonitorTests,
  decodeSupportedMids,
  type MonitorTestResult,
} from '../decoder/mode0206';
import { decodePid, PID_SPECS } from '../decoder/obd';
import type { DataOrigin } from '../model/types';
import { CommandPolicy, type MonitorTestRequestId } from '../policy/commands';
import type { CancelToken } from '../transport/types';
import type { EngineContext } from './engine';
import { LIVE_MAX_SPEED_KMH } from './live';
import { readOnce } from './readHelpers';

/** MIDs que o app pede (lista fechada da ADR 0013), na ordem de exibição. */
export const MONITOR_TEST_MIDS = [
  ...Array.from({ length: 16 }, (_, i) => 0x01 + i),
  0x21,
  0x22,
  0x23,
  0x24,
  ...Array.from({ length: 13 }, (_, i) => 0x31 + i),
  ...Array.from({ length: 8 }, (_, i) => 0xa1 + i),
] as const;

const SUPPORT_BASES = [0x00, 0x20, 0x40, 0x60, 0x80, 0xa0, 0xc0, 0xe0] as const;
const midId = (mid: number) =>
  `MID_${mid.toString(16).toUpperCase().padStart(2, '0')}` as MonitorTestRequestId;

/**
 * Resultados dos autotestes da central (modo 06, ADR 0013), só com o carro parado.
 * - DONE: `tests` com o veredito de cada teste pelos limites da própria central; `unreadable`
 *   conta os MIDs que responderam fora do formato (ficam só na gravação).
 * - MOVING / SPEED_UNKNOWN: nada do modo 06 foi pedido.
 * - NOT_CAN: protocolo antigo, cujo formato o app não interpreta; nada foi pedido.
 * - UNSUPPORTED: a central não responde ao modo 06.
 */
export type MonitorTestsOutcome =
  | {
      status: 'DONE';
      tests: MonitorTestResult[];
      unreadable: number;
      at: number;
      origin: DataOrigin;
    }
  | { status: 'MOVING'; speedKmh: number }
  | { status: 'SPEED_UNKNOWN' }
  | { status: 'NOT_CAN' }
  | { status: 'UNSUPPORTED'; at: number }
  | { status: 'CANCELLED' }
  | { status: 'CONNECTION_LOST' };

export async function readMonitorTests(
  ctx: EngineContext,
  token: CancelToken,
): Promise<MonitorTestsOutcome> {
  if (familyFromDescription(ctx.protocolDescription) === 'LEGACY') return { status: 'NOT_CAN' };

  // Mesma regra do Ao vivo: sem confirmar que está parado, não roda.
  if (!ctx.supportedPids.has(PID_SPECS.VEHICLE_SPEED.pid)) return { status: 'SPEED_UNKNOWN' };
  const sp = await readOnce(ctx, CommandPolicy.ecu('VEHICLE_SPEED'), token, 0x01);
  if (sp.kind === 'CANCELLED' || sp.kind === 'CONNECTION_LOST') return { status: sp.kind };
  const speed = sp.kind === 'MESSAGES' ? decodePid(sp.messages, PID_SPECS.VEHICLE_SPEED) : null;
  if (speed?.status !== 'OK') return { status: 'SPEED_UNKNOWN' };
  if (speed.value > LIVE_MAX_SPEED_KMH) return { status: 'MOVING', speedKmh: speed.value };

  const supported = new Set<number>();
  for (const base of SUPPORT_BASES) {
    if (base !== 0x00 && !supported.has(base)) break;
    const r = await readOnce(ctx, CommandPolicy.monitorTest(midId(base)), token, 0x06);
    if (r.kind === 'CANCELLED' || r.kind === 'CONNECTION_LOST') return { status: r.kind };
    const map = r.kind === 'MESSAGES' ? decodeSupportedMids(r.messages, base) : null;
    if (!map) {
      if (base === 0x00) return { status: 'UNSUPPORTED', at: ctx.clock.now() };
      break;
    }
    for (const m of map) supported.add(m);
  }

  const tests: MonitorTestResult[] = [];
  let unreadable = 0;
  for (const mid of MONITOR_TEST_MIDS) {
    if (!supported.has(mid)) continue;
    const r = await readOnce(ctx, CommandPolicy.monitorTest(midId(mid)), token, 0x06);
    if (r.kind === 'CANCELLED' || r.kind === 'CONNECTION_LOST') return { status: r.kind };
    if (r.kind !== 'MESSAGES') continue;
    const decoded = decodeMonitorTests(r.messages, mid);
    if (decoded) tests.push(...decoded);
    else unreadable++;
  }
  return { status: 'DONE', tests, unreadable, at: ctx.clock.now(), origin: ctx.origin };
}
