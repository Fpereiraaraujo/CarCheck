import { familyFromDescription, parseFrames } from '../decoder/frames';
import { NEGATIVE_RESPONSE } from '../decoder/obd';
import type { AdapterReply } from '../elm327/response';
import { CommandPolicy, mintProbeCommand, type ProbeCommandId } from '../policy/commands';
import { CancelToken } from '../transport/types';
import { checkEngineOffAndStopped, type SafetyRefusal } from './clear';
import type { EngineContext } from './engine';

/** Módulos procurados nos Hyundai/Kia (endereços de pedido → resposta). */
export const PROBE_MODULES = [
  { id: 'ABS', header: 'HEADER_ABS', filter: 'FILTER_ABS' },
  { id: 'SRS', header: 'HEADER_SRS', filter: 'FILTER_SRS' },
  { id: 'TCM', header: 'HEADER_TCM', filter: 'FILTER_TCM' },
] as const satisfies readonly { id: string; header: ProbeCommandId; filter: ProbeCommandId }[];

export type ProbeModuleId = (typeof PROBE_MODULES)[number]['id'];

export type ProbeReply =
  | { kind: 'DATA'; lines: string[] }
  | { kind: 'NEGATIVE'; lines: string[] }
  | { kind: 'NO_DATA' }
  | { kind: 'ERROR'; detail: string };

export interface ProbeModuleResult {
  module: ProbeModuleId;
  uds: ProbeReply;
  kwp: ProbeReply;
}

export type ProbeOutcome =
  | { status: 'DONE'; modules: ProbeModuleResult[]; restored: boolean }
  | SafetyRefusal
  | { status: 'CANCELLED'; restored: boolean }
  | { status: 'CONNECTION_LOST' };

function toProbeReply(reply: AdapterReply, ctx: EngineContext): ProbeReply {
  if (reply.kind === 'NO_DATA' || reply.kind === 'UNABLE_TO_CONNECT') return { kind: 'NO_DATA' };
  if (reply.kind === 'DATA') {
    // 7F = negativa (serviço não suportado nesse módulo, condições etc.).
    const frames = parseFrames(reply.lines, {
      headers: ctx.profile.headersEnabled,
      family: familyFromDescription(ctx.protocolDescription),
    });
    const negative =
      frames.ok &&
      frames.messages.length > 0 &&
      frames.messages.every((m) => m.data[0] === NEGATIVE_RESPONSE);
    return negative
      ? { kind: 'NEGATIVE', lines: reply.lines }
      : { kind: 'DATA', lines: reply.lines };
  }
  if (reply.kind === 'BUS_ERROR') return { kind: 'ERROR', detail: reply.detail };
  return { kind: 'ERROR', detail: reply.kind };
}

/**
 * Procura ABS, airbag e câmbio e pede só a leitura dos códigos, nos dois protocolos usados
 * pelos Hyundai/Kia. As respostas brutas ficam na gravação da conversa para análise. No fim,
 * sempre tenta voltar cabeçalho e filtro ao padrão; se não der, `restored: false` e a sessão
 * deve ser reconectada.
 */
export async function probeModules(ctx: EngineContext, token: CancelToken): Promise<ProbeOutcome> {
  // Trocar o cabeçalho deixa a central do motor sem conversa: só com o carro parado (ADR 0026).
  const refusal = await checkEngineOffAndStopped(ctx, token);
  if (refusal) return refusal;
  const send = async (id: ProbeCommandId, timeoutMs?: number) =>
    ctx.protocol.request(mintProbeCommand(id), token, timeoutMs);

  const restore = async (): Promise<boolean> => {
    // Sem o token da pessoa: mesmo cancelado, o cabeçalho precisa voltar ao padrão.
    const always = new CancelToken();
    const a = await ctx.protocol.request(mintProbeCommand('FILTER_DEFAULT'), always);
    const b = await ctx.protocol.request(mintProbeCommand('HEADER_DEFAULT'), always);
    return (
      a.kind === 'REPLY' && a.reply.kind === 'OK' && b.kind === 'REPLY' && b.reply.kind === 'OK'
    );
  };

  const modules: ProbeModuleResult[] = [];
  try {
    for (const m of PROBE_MODULES) {
      const results: ProbeReply[] = [];
      for (const id of [m.header, m.filter] as const) {
        const r = await send(id);
        if (r.kind === 'CANCELLED') return { status: 'CANCELLED', restored: await restore() };
        if (r.kind === 'DISCONNECTED') return { status: 'CONNECTION_LOST' };
      }
      for (const id of ['READ_DTC_UDS', 'READ_DTC_KWP'] as const) {
        const r = await send(id, 3000);
        if (r.kind === 'CANCELLED') return { status: 'CANCELLED', restored: await restore() };
        if (r.kind === 'DISCONNECTED') return { status: 'CONNECTION_LOST' };
        results.push(r.kind === 'TIMEOUT' ? { kind: 'NO_DATA' } : toProbeReply(r.reply, ctx));
      }
      modules.push({ module: m.id, uds: results[0]!, kwp: results[1]! });
    }
    return { status: 'DONE', modules, restored: await restore() };
  } catch (error) {
    await restore();
    throw error;
  }
}

/** Módulos procurados na linha K (endereço físico KWP2000 de airbag e ABS dos Hyundai/Kia). */
export const KLINE_MODULES = [
  { id: 'SRS', header: 'HEADER_SRS_K' },
  { id: 'ABS', header: 'HEADER_ABS_K' },
] as const satisfies readonly { id: ProbeModuleId; header: ProbeCommandId }[];

export interface KLineModuleResult {
  module: ProbeModuleId;
  /** Resultado do ATFI (inicialização rápida da linha K com o endereço do módulo). */
  init: 'OK' | 'ERROR' | 'NO_REPLY';
  /** 18 00 FF 00 e 18 02 FF 00 (KWP, ler falhas). Só pedidos se a inicialização deu certo. */
  reads: ProbeReply[];
}

export type KLineProbeOutcome =
  | { status: 'DONE'; modules: KLineModuleResult[]; restored: boolean }
  | SafetyRefusal
  | { status: 'CANCELLED'; restored: boolean }
  | { status: 'CONNECTION_LOST' };

/**
 * Procura airbag e ABS na linha K (ADR 0012, segunda etapa): muda o scanner para ISO 14230,
 * inicializa com o endereço de cada módulo e pede só a leitura das falhas. No fim, sempre volta
 * ao protocolo automático e confirma que a central do motor responde de novo (0100).
 */
export async function probeKLine(
  ctx: EngineContext,
  token: CancelToken,
): Promise<KLineProbeOutcome> {
  const refusal = await checkEngineOffAndStopped(ctx, token);
  if (refusal) return refusal;
  const send = (id: ProbeCommandId, timeoutMs?: number) =>
    ctx.protocol.request(mintProbeCommand(id), token, timeoutMs);

  const restore = async (): Promise<boolean> => {
    const always = new CancelToken();
    await ctx.protocol.request(CommandPolicy.adapter('PROTOCOL_AUTO'), always);
    await ctx.protocol.request(mintProbeCommand('FILTER_DEFAULT'), always);
    await ctx.protocol.request(mintProbeCommand('HEADER_DEFAULT'), always);
    const check = await ctx.protocol.request(CommandPolicy.ecu('PIDS_01_20'), always, 15_000);
    return check.kind === 'REPLY' && check.reply.kind === 'DATA';
  };

  const modules: KLineModuleResult[] = [];
  try {
    const sp = await send('PROTOCOL_KWP_FAST');
    if (sp.kind === 'CANCELLED') return { status: 'CANCELLED', restored: await restore() };
    if (sp.kind === 'DISCONNECTED') return { status: 'CONNECTION_LOST' };
    for (const m of KLINE_MODULES) {
      const h = await send(m.header);
      if (h.kind === 'CANCELLED') return { status: 'CANCELLED', restored: await restore() };
      if (h.kind === 'DISCONNECTED') return { status: 'CONNECTION_LOST' };
      const fi = await send('FAST_INIT', 5000);
      if (fi.kind === 'CANCELLED') return { status: 'CANCELLED', restored: await restore() };
      if (fi.kind === 'DISCONNECTED') return { status: 'CONNECTION_LOST' };
      // O framer tira "BUS INIT: ...OK"; erro de inicialização vem como BUS INIT: ...ERROR.
      const init: KLineModuleResult['init'] =
        fi.kind !== 'REPLY' || fi.reply.kind === 'UNKNOWN_COMMAND'
          ? 'NO_REPLY'
          : fi.reply.kind === 'BUS_ERROR' || fi.reply.kind === 'UNABLE_TO_CONNECT'
            ? 'ERROR'
            : 'OK';
      const reads: ProbeReply[] = [];
      if (init === 'OK') {
        for (const id of ['READ_DTC_KWP', 'READ_DTC_KWP_STORED'] as const) {
          const r = await send(id, 3000);
          if (r.kind === 'CANCELLED') return { status: 'CANCELLED', restored: await restore() };
          if (r.kind === 'DISCONNECTED') return { status: 'CONNECTION_LOST' };
          reads.push(r.kind === 'TIMEOUT' ? { kind: 'NO_DATA' } : toProbeReply(r.reply, ctx));
        }
      }
      modules.push({ module: m.id, init, reads });
    }
    return { status: 'DONE', modules, restored: await restore() };
  } catch (error) {
    await restore();
    throw error;
  }
}
