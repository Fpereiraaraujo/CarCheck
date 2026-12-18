import { familyFromDescription, parseFrames } from '../decoder/frames';
import { NEGATIVE_RESPONSE } from '../decoder/obd';
import type { AdapterReply } from '../elm327/response';
import { mintProbeCommand, type ProbeCommandId } from '../policy/commands';
import { CancelToken } from '../transport/types';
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
