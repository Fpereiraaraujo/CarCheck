import {
  decodeDtcs,
  decodeMonitorStatus,
  decodePid,
  dtcFamilyFromShape,
  ENGINE_ECUS,
  mergeDtcs,
  PID_SPECS,
} from '../decoder/obd';
import {
  familyFromDescription,
  parseFrames,
  type FrameParse,
  type ProtocolFamily,
} from '../decoder/frames';
import type { Elm327Protocol } from '../elm327/protocol';
import type {
  AdapterProfile,
  ConnectionErrorCode,
  DataOrigin,
  DiagnosticProgress,
  DiagnosticResult,
  DtcState,
  EcuRequestId,
  ExecutionStatus,
  LimitationCode,
  QueryStatus,
  Reading,
} from '../model/types';
import { CommandPolicy } from '../policy/commands';
import type { CancelToken, Clock } from '../transport/types';
import { assessDiagnostic, FAULT_QUERIES, permanentSilentlyUnsupported } from './assessment';

export const RULES_VERSION = 'm4-2';

/** Consultas da verificação, na ordem. Todas na allowlist (ADR 0004). */
export const DIAGNOSTIC_PLAN = [
  'MONITOR_STATUS',
  'COOLANT_TEMP',
  'ENGINE_RPM',
  'VEHICLE_SPEED',
  'ENGINE_LOAD',
  'THROTTLE_POS',
  'CONTROL_MODULE_VOLTAGE',
  // ADR 0014: nível de combustível (alertas da central).
  'FUEL_LEVEL',
  'DISTANCE_WITH_MIL',
  'DISTANCE_SINCE_CLEAR',
  'TIME_SINCE_CLEAR',
  'STORED_DTCS',
  'PENDING_DTCS',
  'PERMANENT_DTCS',
] as const satisfies readonly EcuRequestId[];

export type PidRequest = keyof typeof PID_SPECS;
const DTC_REQUESTS: Record<'STORED_DTCS' | 'PENDING_DTCS' | 'PERMANENT_DTCS', DtcState> = {
  STORED_DTCS: 'STORED',
  PENDING_DTCS: 'PENDING',
  PERMANENT_DTCS: 'PERMANENT',
};
export const PID_OF: Record<PidRequest | 'MONITOR_STATUS', number> = {
  MONITOR_STATUS: 0x01,
  COOLANT_TEMP: PID_SPECS.COOLANT_TEMP.pid,
  ENGINE_RPM: PID_SPECS.ENGINE_RPM.pid,
  VEHICLE_SPEED: PID_SPECS.VEHICLE_SPEED.pid,
  ENGINE_LOAD: PID_SPECS.ENGINE_LOAD.pid,
  THROTTLE_POS: PID_SPECS.THROTTLE_POS.pid,
  CONTROL_MODULE_VOLTAGE: PID_SPECS.CONTROL_MODULE_VOLTAGE.pid,
  DISTANCE_WITH_MIL: PID_SPECS.DISTANCE_WITH_MIL.pid,
  DISTANCE_SINCE_CLEAR: PID_SPECS.DISTANCE_SINCE_CLEAR.pid,
  TIME_SINCE_CLEAR: PID_SPECS.TIME_SINCE_CLEAR.pid,
  INTAKE_PRESSURE: PID_SPECS.INTAKE_PRESSURE.pid,
  INTAKE_AIR_TEMP: PID_SPECS.INTAKE_AIR_TEMP.pid,
  MAF_FLOW: PID_SPECS.MAF_FLOW.pid,
  TIMING_ADVANCE: PID_SPECS.TIMING_ADVANCE.pid,
  SHORT_FUEL_TRIM_1: PID_SPECS.SHORT_FUEL_TRIM_1.pid,
  LONG_FUEL_TRIM_1: PID_SPECS.LONG_FUEL_TRIM_1.pid,
  BARO_PRESSURE: PID_SPECS.BARO_PRESSURE.pid,
  FUEL_LEVEL: PID_SPECS.FUEL_LEVEL.pid,
};

export interface EngineContext {
  protocol: Elm327Protocol;
  clock: Clock;
  origin: DataOrigin;
  profile: AdapterProfile;
  protocolDescription: string | null;
  supportedPids: ReadonlySet<number>;
  /** Centrais que responderam ao conectar (vazio sem cabeçalhos). */
  ecus: ReadonlySet<string>;
  /** Quantas mensagens vieram ao conectar: sem cabeçalhos, é o que há para contar centrais. */
  responders: number;
  profileReadAt: number;
  expandedPilot?: import('./expandedPilot').ExpandedPilotEvidence;
}

export interface EngineOutcome {
  result: DiagnosticResult;
  /** Preenchido quando a execução falhou (ex.: CONNECTION_LOST). */
  error: ConnectionErrorCode | null;
}

/**
 * Uma central que respondeu ao conectar e ficou de fora de uma consulta de falhas pode ter tido
 * o quadro perdido, e o silêncio dela pareceria "sem códigos". Pergunta mais uma vez e junta as
 * respostas. Se ela continuar calada, é assim mesmo (nem toda central responde a todo modo).
 */
async function askMissingEcus(
  ctx: EngineContext,
  token: CancelToken,
  request: EcuRequestId,
  first: Extract<FrameParse, { ok: true }>,
): Promise<FrameParse> {
  const heard = new Set(first.messages.map((m) => m.ecu));
  if (first.family === null || [...ctx.ecus].every((ecu) => heard.has(ecu))) return first;
  const outcome = await ctx.protocol.request(CommandPolicy.ecu(request), token);
  if (outcome.kind !== 'REPLY' || outcome.reply.kind !== 'DATA') return first;
  const again = parseFrames(outcome.reply.lines, {
    headers: ctx.profile.headersEnabled,
    family: first.family,
  });
  if (!again.ok) return first;
  const late = again.messages.filter((m) => !heard.has(m.ecu));
  return { ...first, messages: [...first.messages, ...late] };
}

/**
 * Sem cabeçalhos não há como conferir a resposta (nem central, nem tamanho anunciado, nem
 * checksum): `47 01 03 00` que perde dois caracteres vira `47 00`, "nenhum código". Por isso
 * cada consulta de falhas é feita duas vezes e só vale como concluída se as duas baterem.
 */
async function confirmWithoutHeaders(
  ctx: EngineContext,
  token: CancelToken,
  request: EcuRequestId,
  first: Extract<FrameParse, { ok: true }>,
): Promise<{ messages: FrameParse; same: boolean }> {
  const key = (p: Extract<FrameParse, { ok: true }>) =>
    p.messages
      .map((m) => m.data.join(' '))
      .sort()
      .join('|');
  const outcome = await ctx.protocol.request(CommandPolicy.ecu(request), token);
  const again =
    outcome.kind === 'REPLY' && outcome.reply.kind === 'DATA'
      ? parseFrames(outcome.reply.lines, { headers: false, family: first.family })
      : null;
  if (!again?.ok) return { messages: first, same: false };
  const same = key(first) === key(again) && first.messages.length >= ctx.responders;
  return { messages: key(again).length > key(first).length ? again : first, same };
}

/**
 * Executa a verificação: só consultas da allowlist, uma por vez, pulando PIDs que o carro
 * declarou não suportar. Para no primeiro cancelamento ou queda, preservando o que foi lido.
 */
export async function runDiagnostic(
  ctx: EngineContext,
  token: CancelToken,
  onProgress: (p: DiagnosticProgress) => void,
): Promise<EngineOutcome> {
  const { clock, origin } = ctx;
  const startedAt = clock.now();
  const family: ProtocolFamily | null = familyFromDescription(ctx.protocolDescription);
  const headers = ctx.profile.headersEnabled;

  const toSend = DIAGNOSTIC_PLAN.filter(
    (r) => !(r in PID_OF) || ctx.supportedPids.has(PID_OF[r as keyof typeof PID_OF]),
  );
  const total = toSend.length;
  let done = 0;

  const queries: DiagnosticResult['queries'] = [];
  const readings: DiagnosticResult['readings'] = {};
  const dtcsByState: Partial<Record<DtcState, { code: string; ecu: string | null }[]>> = {};
  let mil: DiagnosticResult['mil'] = { status: 'NOT_REQUESTED', at: null, origin };
  let readiness: DiagnosticResult['readiness'] = { status: 'NOT_REQUESTED', at: null, origin };
  const limitations: LimitationCode[] = ['GENERIC_OBD_ONLY'];
  let execution: ExecutionStatus = 'COMPLETED';
  let error: ConnectionErrorCode | null = null;

  const unavailable = (
    status: Exclude<QueryStatus, 'ANSWERED' | 'NOT_RUN'>,
    at: number,
  ): Reading<never> => ({
    status:
      status === 'BUS_ERROR' || status === 'REFUSED' || status === 'PARTIAL' ? 'INVALID' : status,
    at,
    origin,
  });

  for (const request of DIAGNOSTIC_PLAN) {
    if (!toSend.includes(request)) {
      // Fora da tabela de PIDs suportados: não é enviado.
      queries.push({ request, status: 'UNSUPPORTED' });
      if (request === 'MONITOR_STATUS') {
        mil = { status: 'UNSUPPORTED', at: clock.now(), origin };
        readiness = { status: 'UNSUPPORTED', at: clock.now(), origin };
      } else
        readings[request] = {
          status: 'UNSUPPORTED',
          at: clock.now(),
          origin,
          detail: 'fora da tabela de suportados',
        };
      continue;
    }
    if (execution !== 'COMPLETED') break;

    onProgress({ done, total, current: request });
    const outcome = await ctx.protocol.request(CommandPolicy.ecu(request), token);
    const at = clock.now();

    if (outcome.kind === 'CANCELLED') {
      execution = 'CANCELLED';
      break;
    }
    if (outcome.kind === 'DISCONNECTED') {
      execution = 'FAILED';
      error = 'CONNECTION_LOST';
      break;
    }

    let status: QueryStatus;
    let messages: FrameParse | null = null;
    let unconfirmed = false;
    if (outcome.kind === 'TIMEOUT') status = 'TIMEOUT';
    else {
      const reply = outcome.reply;
      switch (reply.kind) {
        case 'NO_DATA':
        case 'UNABLE_TO_CONNECT':
          status = 'NO_DATA';
          break;
        case 'BUS_ERROR':
          status = 'BUS_ERROR';
          break;
        case 'DATA':
          messages = parseFrames(reply.lines, { headers, family });
          status = messages.ok ? 'ANSWERED' : 'INVALID';
          if (messages.ok && FAULT_QUERIES.some((q) => q === request)) {
            if (headers) messages = await askMissingEcus(ctx, token, request, messages);
            else if (request !== 'PERMANENT_DTCS') {
              const confirmed = await confirmWithoutHeaders(ctx, token, request, messages);
              messages = confirmed.messages;
              unconfirmed = !confirmed.same;
            }
          }
          break;
        default:
          status = 'INVALID';
      }
    }

    if (request === 'MONITOR_STATUS') {
      if (status === 'ANSWERED' && messages?.ok) {
        const decoded = decodeMonitorStatus(messages.messages);
        if (typeof decoded === 'string') status = decoded;
        else {
          if (decoded.partial) status = 'PARTIAL';
          mil = {
            status: 'OK',
            value: { on: decoded.milOn, dtcCount: decoded.dtcCount },
            unit: 'none',
            kind: 'MEASURED',
            at,
            origin,
            ecu: decoded.ecu,
            raw: decoded.raw,
          };
          readiness = {
            status: 'OK',
            value: decoded.readiness,
            unit: 'none',
            kind: 'MEASURED',
            at,
            origin,
            ecu: decoded.ecu,
            raw: decoded.raw,
          };
        }
      }
      if (status === 'PARTIAL') {
        if (mil.status === 'OK' && !mil.value.on) mil = unavailable('PARTIAL', at);
      } else if (status !== 'ANSWERED') {
        mil = unavailable(status as Exclude<QueryStatus, 'ANSWERED' | 'NOT_RUN'>, at);
        readiness = unavailable(status as Exclude<QueryStatus, 'ANSWERED' | 'NOT_RUN'>, at);
      }
    } else if (request in DTC_REQUESTS) {
      const state = DTC_REQUESTS[request as keyof typeof DTC_REQUESTS];
      if (status === 'ANSWERED' && messages?.ok) {
        // O formato dos códigos depende da família (CAN traz a quantidade; o legado não).
        // Família vem do ATDP ou dos cabeçalhos; sem os dois, só pela forma inequívoca da
        // resposta. Sem nenhuma, não adivinha: a consulta fica não concluída (INVALID).
        const dtcFamily =
          messages.family === null
            ? dtcFamilyFromShape(messages.messages, state)
            : messages.family === 'LEGACY'
              ? 'LEGACY'
              : 'CAN';
        if (dtcFamily === null) status = 'INVALID';
        else {
          const decoded = decodeDtcs(messages.messages, state, dtcFamily);
          if (decoded.status === 'OK' || decoded.status === 'PARTIAL') {
            dtcsByState[state] = decoded.codes;
            if (decoded.status === 'PARTIAL') status = 'PARTIAL';
          } else status = decoded.status;
        }
      }
      if (state === 'PERMANENT' && status === 'UNSUPPORTED')
        limitations.push('PERMANENT_DTCS_UNSUPPORTED');
    } else {
      const spec = PID_SPECS[request as PidRequest];
      if (status === 'ANSWERED' && messages?.ok) {
        const decoded = decodePid(messages.messages, spec);
        if (decoded.status === 'OK') {
          readings[request] = {
            status: 'OK',
            value: decoded.value,
            unit: spec.unit,
            kind: spec.kind,
            at,
            origin,
            ecu: decoded.ecu,
            raw: decoded.raw,
          };
        } else {
          status = decoded.status;
        }
      }
      if (status !== 'ANSWERED') {
        readings[request] = {
          ...unavailable(status as Exclude<QueryStatus, 'ANSWERED' | 'NOT_RUN'>, at),
        };
      }
    }

    if (status === 'ANSWERED' && unconfirmed) {
      status = 'PARTIAL';
      if (request === 'MONITOR_STATUS' && mil.status === 'OK' && !mil.value.on)
        mil = unavailable('PARTIAL', at);
    }

    // A central do motor é obrigada a responder a estas três (SAE J1979). Se só as outras
    // responderam, mesmo perguntando de novo, não dá para dizer que o motor não tem código.
    if (
      status === 'ANSWERED' &&
      messages?.ok &&
      (request === 'MONITOR_STATUS' || request === 'STORED_DTCS' || request === 'PENDING_DTCS')
    ) {
      const heard = new Set(messages.messages.map((m) => m.ecu));
      if (ENGINE_ECUS.some((ecu) => ctx.ecus.has(ecu) && !heard.has(ecu))) {
        status = 'PARTIAL';
        if (request === 'MONITOR_STATUS' && mil.status === 'OK' && !mil.value.on)
          mil = unavailable('PARTIAL', at);
      }
    }

    queries.push({ request, status });
    done++;
  }
  onProgress({ done, total, current: null });

  // A central diz no PID 01 quantos códigos confirmados tem. Se a lista veio menor, algum se
  // perdeu no caminho: mostra os que vieram, mas não dá a consulta por concluída.
  const storedQuery = queries.find((q) => q.request === 'STORED_DTCS');
  if (
    storedQuery?.status === 'ANSWERED' &&
    mil.status === 'OK' &&
    mil.value.dtcCount > (dtcsByState.STORED?.length ?? 0)
  )
    storedQuery.status = 'PARTIAL';

  // Consultas planejadas que não chegaram a ser feitas.
  for (const request of DIAGNOSTIC_PLAN) {
    if (queries.some((q) => q.request === request)) continue;
    queries.push({ request, status: 'NOT_RUN' });
    if (request in PID_SPECS) readings[request] = { status: 'NOT_REQUESTED', at: null, origin };
  }

  if (permanentSilentlyUnsupported({ queries })) limitations.push('PERMANENT_DTCS_NO_REPLY');
  if (Object.values(readings).some((r) => r && r.status !== 'OK' && r.status !== 'NOT_REQUESTED')) {
    limitations.push('SOME_READINGS_UNAVAILABLE');
  }

  const dtcs = mergeDtcs(dtcsByState);
  const planned = [...DIAGNOSTIC_PLAN];
  const finishedAt = clock.now();
  const batteryVoltage: Reading<number> =
    ctx.profile.voltage !== null
      ? {
          status: 'OK',
          value: ctx.profile.voltage,
          unit: 'volt',
          kind: 'MEASURED',
          at: ctx.profileReadAt,
          origin,
          ecu: null,
          raw: `ATRV ${ctx.profile.voltage}V`,
        }
      : { status: 'UNSUPPORTED', at: ctx.profileReadAt, origin, detail: 'adaptador sem ATRV' };

  const result: DiagnosticResult = {
    id: `${origin.toLowerCase()}-${startedAt}`,
    origin,
    rulesVersion: RULES_VERSION,
    startedAt,
    finishedAt,
    planned,
    queries,
    assessment: assessDiagnostic({ planned, queries, dtcs, mil, execution }),
    systemsNotQueried: (['ABS', 'AIRBAG', 'TRANSMISSION', 'BODY'] as const).map((system) => ({
      system,
      reason: 'OUT_OF_SCOPE' as const,
    })),
    mil,
    readiness,
    dtcs,
    readings,
    batteryVoltage,
    limitations,
  };
  return { result, error };
}
