import { familyFromDescription, parseFrames, type EcuMessage } from '../decoder/frames';
import { decodeDtcBytes, NEGATIVE_RESPONSE } from '../decoder/obd';
import type { DataOrigin } from '../model/types';
import {
  mintModuleServiceCommand,
  mintProbeCommand,
  type AllowedCommand,
  type ProbeCommandId,
} from '../policy/commands';
import { CancelToken } from '../transport/types';
import { CLEAR_TIMEOUT_MS, checkEngineOffAndStopped, type SafetyRefusal } from './clear';
import type { EngineContext } from './engine';
import { PROBE_MODULES, type ProbeModuleId } from './probe';

/**
 * Ler e apagar códigos de airbag (SRS), ABS e câmbio (ADR 0018). Troca o cabeçalho para o
 * módulo, usa UDS (19/14) ou KWP2000 (18/14), e SEMPRE volta cabeçalho e filtro ao padrão.
 */
export type ModuleProtocol = 'UDS' | 'KWP';

export interface ModuleCode {
  code: string;
  /** Byte de status do módulo (bit 0 = falha agora, no UDS). */
  status: number;
}

export type ModuleReadOutcome =
  | {
      status: 'DONE';
      module: ProbeModuleId;
      protocol: ModuleProtocol;
      codes: ModuleCode[];
      at: number;
      origin: DataOrigin;
      restored: boolean;
    }
  | { status: 'NO_REPLY'; module: ProbeModuleId; at: number; restored: boolean }
  | SafetyRefusal
  | { status: 'CANCELLED'; restored: boolean }
  | { status: 'CONNECTION_LOST' };

export type ModuleClearOutcome =
  | {
      status: 'CLEARED';
      module: ProbeModuleId;
      /** Códigos que voltaram logo depois (defeito presente): a luz deve continuar acesa. */
      remaining: ModuleCode[] | null;
      at: number;
      origin: DataOrigin;
      restored: boolean;
    }
  | { status: 'REFUSED'; module: ProbeModuleId; detail: string; at: number; restored: boolean }
  | { status: 'NO_REPLY'; module: ProbeModuleId; at: number; restored: boolean }
  | SafetyRefusal
  | { status: 'CANCELLED'; restored: boolean }
  | { status: 'CONNECTION_LOST' };

const hex = (bytes: number[]) =>
  bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');

/** UDS 59 02 máscara + registros de 4 bytes (DTC de 3 bytes + status). */
export function decodeUdsCodes(messages: EcuMessage[]): ModuleCode[] | null {
  const m = messages.find((x) => x.data[0] === 0x59 && x.data[1] === 0x02);
  if (!m) return null;
  const body = m.data.slice(3);
  const out: ModuleCode[] = [];
  for (let i = 0; i + 3 < body.length; i += 4) {
    const [hi = 0, lo = 0, ftb = 0, status = 0] = body.slice(i, i + 4);
    if (status === 0) continue;
    const base = decodeDtcBytes(hi, lo);
    out.push({ code: ftb ? `${base}-${hex([ftb])}` : base, status });
  }
  return out;
}

/** KWP 58 quantidade + registros de 3 bytes (DTC de 2 bytes + status). */
export function decodeKwpCodes(messages: EcuMessage[]): ModuleCode[] | null {
  const m = messages.find((x) => x.data[0] === 0x58);
  if (!m) return null;
  const count = m.data[1] ?? 0;
  const body = m.data.slice(2);
  const out: ModuleCode[] = [];
  for (let i = 0; i < count && i * 3 + 2 < body.length; i++) {
    const [hi = 0, lo = 0, status = 0] = body.slice(i * 3, i * 3 + 3);
    if (hi === 0 && lo === 0) continue;
    out.push({ code: decodeDtcBytes(hi, lo), status });
  }
  return out;
}

type Raw =
  | { kind: 'MESSAGES'; messages: EcuMessage[] }
  | { kind: 'NONE' }
  | { kind: 'CANCELLED' }
  | { kind: 'CONNECTION_LOST' };

function session(ctx: EngineContext, token: CancelToken, module: ProbeModuleId) {
  const m = PROBE_MODULES.find((x) => x.id === module);
  if (!m) throw new Error(`módulo desconhecido: ${module}`);
  const family = familyFromDescription(ctx.protocolDescription);

  const raw = async (command: AllowedCommand, timeoutMs?: number): Promise<Raw> => {
    const r = await ctx.protocol.request(command, token, timeoutMs);
    if (r.kind === 'CANCELLED') return { kind: 'CANCELLED' };
    if (r.kind === 'DISCONNECTED') return { kind: 'CONNECTION_LOST' };
    if (r.kind !== 'REPLY' || r.reply.kind !== 'DATA') return { kind: 'NONE' };
    const frames = parseFrames(r.reply.lines, { headers: ctx.profile.headersEnabled, family });
    return frames.ok && frames.messages.length
      ? { kind: 'MESSAGES', messages: frames.messages }
      : { kind: 'NONE' };
  };
  const probe = (id: ProbeCommandId, timeoutMs?: number) => raw(mintProbeCommand(id), timeoutMs);

  const enter = async (): Promise<Raw['kind'] | 'OK'> => {
    for (const id of [m.header, m.filter] as const) {
      const r = await ctx.protocol.request(mintProbeCommand(id), token);
      if (r.kind === 'CANCELLED') return 'CANCELLED';
      if (r.kind === 'DISCONNECTED') return 'CONNECTION_LOST';
    }
    return 'OK';
  };

  const restore = async (): Promise<boolean> => {
    // Sem o token da pessoa: mesmo cancelado, o cabeçalho precisa voltar ao padrão.
    const always = new CancelToken();
    const a = await ctx.protocol.request(mintProbeCommand('FILTER_DEFAULT'), always);
    const b = await ctx.protocol.request(mintProbeCommand('HEADER_DEFAULT'), always);
    return (
      a.kind === 'REPLY' && a.reply.kind === 'OK' && b.kind === 'REPLY' && b.reply.kind === 'OK'
    );
  };

  /** Lê os códigos: UDS primeiro, KWP se o UDS não responder. */
  const readCodes = async (
    only?: ModuleProtocol,
  ): Promise<
    | { kind: 'CODES'; protocol: ModuleProtocol; codes: ModuleCode[] }
    | { kind: 'NONE' }
    | { kind: 'CANCELLED' }
    | { kind: 'CONNECTION_LOST' }
  > => {
    for (const protocol of only ? [only] : (['UDS', 'KWP'] as const)) {
      const r = await probe(protocol === 'UDS' ? 'READ_DTC_UDS' : 'READ_DTC_KWP', 3000);
      if (r.kind === 'CANCELLED' || r.kind === 'CONNECTION_LOST') return r;
      if (r.kind !== 'MESSAGES') continue;
      const codes = protocol === 'UDS' ? decodeUdsCodes(r.messages) : decodeKwpCodes(r.messages);
      if (codes) return { kind: 'CODES', protocol, codes };
    }
    return { kind: 'NONE' };
  };

  return { raw, enter, restore, readCodes };
}

export async function readModuleCodes(
  ctx: EngineContext,
  token: CancelToken,
  module: ProbeModuleId,
): Promise<ModuleReadOutcome> {
  const refusal = await checkEngineOffAndStopped(ctx, token);
  if (refusal) return refusal;
  const s = session(ctx, token, module);
  try {
    const entered = await s.enter();
    if (entered === 'CONNECTION_LOST') return { status: 'CONNECTION_LOST' };
    if (entered === 'CANCELLED') return { status: 'CANCELLED', restored: await s.restore() };
    const r = await s.readCodes();
    if (r.kind === 'CONNECTION_LOST') return { status: 'CONNECTION_LOST' };
    if (r.kind === 'CANCELLED') return { status: 'CANCELLED', restored: await s.restore() };
    const restored = await s.restore();
    const at = ctx.clock.now();
    if (r.kind === 'NONE') return { status: 'NO_REPLY', module, at, restored };
    return {
      status: 'DONE',
      module,
      protocol: r.protocol,
      codes: r.codes,
      at,
      origin: ctx.origin,
      restored,
    };
  } catch (error) {
    await s.restore();
    throw error;
  }
}

/**
 * Apaga os códigos de um módulo: confere motor desligado e carro parado, troca o cabeçalho,
 * envia 14 FF FF FF (UDS) ou 14 FF 00 (KWP) no protocolo que o módulo respondeu na leitura, e
 * lê de novo para ver se algum código voltou na hora (defeito presente).
 */
export async function clearModuleCodes(
  ctx: EngineContext,
  token: CancelToken,
  module: ProbeModuleId,
  protocol: ModuleProtocol,
): Promise<ModuleClearOutcome> {
  const safety = await checkEngineOffAndStopped(ctx, token);
  if (safety) return safety;
  const s = session(ctx, token, module);
  try {
    const entered = await s.enter();
    if (entered === 'CONNECTION_LOST') return { status: 'CONNECTION_LOST' };
    if (entered === 'CANCELLED') return { status: 'CANCELLED', restored: await s.restore() };
    const service = 0x14;
    const r = await s.raw(
      mintModuleServiceCommand(protocol === 'UDS' ? 'CLEAR_DTC_UDS' : 'CLEAR_DTC_KWP'),
      CLEAR_TIMEOUT_MS,
    );
    if (r.kind === 'CONNECTION_LOST') return { status: 'CONNECTION_LOST' };
    const at = ctx.clock.now();
    if (r.kind !== 'MESSAGES')
      return { status: 'NO_REPLY', module, at, restored: await s.restore() };
    if (!r.messages.some((m) => m.data[0] === service + 0x40)) {
      const negative = r.messages.find(
        (m) => m.data[0] === NEGATIVE_RESPONSE && m.data[1] === service,
      );
      const restored = await s.restore();
      return negative
        ? { status: 'REFUSED', module, detail: hex(negative.data), at, restored }
        : { status: 'NO_REPLY', module, at, restored };
    }
    // Confere na hora: com defeito presente, o módulo grava o código de novo.
    const again = await s.readCodes(protocol);
    if (again.kind === 'CONNECTION_LOST') return { status: 'CONNECTION_LOST' };
    const restored = await s.restore();
    return {
      status: 'CLEARED',
      module,
      remaining: again.kind === 'CODES' ? again.codes : null,
      at,
      origin: ctx.origin,
      restored,
    };
  } catch (error) {
    await s.restore();
    throw error;
  }
}
