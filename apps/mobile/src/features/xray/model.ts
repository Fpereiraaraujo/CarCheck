import {
  coverageOf,
  EMPTY_XRAY_STATE,
  hasPart,
  misfireCylinders,
  partsForDtc,
  READING_PART,
  readingsForPart,
  SIMULATIONS,
  SYSTEM_IDS,
  SYSTEM_PARTS,
  systemOf,
  type PartId,
  type SimState,
  type Simulation,
  type SystemId,
  type VehicleShape,
  type XrayReading,
  type XrayState,
} from '@carcheck/car-xray';
import type { DiagnosticResult, DtcState, LiveRequest, Reading } from '@carcheck/obd-core';

import type { Alert } from '@/alerts/types';
import type { HistoryEntry } from '@/history/HistoryStore';
import { selectVehicleResults } from '@/intelligence/context';
import type { LiveState, ObdViewState } from '@/obd/ObdService';
import { LIVE_UNITS } from '@/obd/sensorLog';

/** Regras do Raio-X sem React: o que cada região mostra e de onde veio cada dado. */

/**
 * O que a tela mostra agora. Para a pessoa são dois lugares: "Meu carro" (`diagnostic` quando há
 * verificação ou achado, `explore` quando ainda não há nada, `live` com o botão Ao vivo ligado)
 * e "Simular defeito" (`simulate`).
 */
export type XrayMode = 'diagnostic' | 'live' | 'explore' | 'simulate';

export type XrayReadings = Partial<Record<LiveRequest, Reading<number>>>;

/** Só leitura atual: parado de ler ou desconectado, nada de valor antigo. */
export function liveReadings(live: LiveState): XrayReadings {
  return live.status === 'RUNNING' ? (live.snapshot?.readings ?? {}) : {};
}

const current = (r: Reading<number> | undefined) => (r?.status === 'OK' ? r.value : null);

/** Leituras que o desenho sabe mostrar. Ausente, antiga ou inválida vira null, nunca zero. */
export function sceneReadings(readings: XrayReadings) {
  return {
    rpm: current(readings.ENGINE_RPM),
    coolantC: current(readings.COOLANT_TEMP),
    volts: current(readings.CONTROL_MODULE_VOLTAGE),
    fuelPct: current(readings.FUEL_LEVEL),
    throttlePct: current(readings.THROTTLE_POS),
  } satisfies Partial<XrayState>;
}

/** Leituras da simulação, com origem SIMULATED (ADR 0005). */
export function simulatedReadings(sim: Simulation, now: SimState): XrayReadings {
  const fake = (request: LiveRequest, value: number): Reading<number> =>
    request === sim.invalid
      ? { status: 'INVALID', at: null, origin: 'SIMULATED' }
      : {
          status: 'OK',
          value,
          unit: LIVE_UNITS[request],
          kind: 'ESTIMATED',
          at: 0,
          origin: 'SIMULATED',
          ecu: null,
          raw: '',
        };
  const out: XrayReadings = { ENGINE_RPM: fake('ENGINE_RPM', Math.round(now.rpm / 10) * 10) };
  for (const [key, value] of Object.entries(now.values) as [XrayReading, number][])
    out[key] = fake(key, value);
  return out;
}

export interface XrayCode {
  code: string;
  states: readonly DtcState[];
  parts: readonly PartId[];
}

export interface XrayFaults {
  codes: readonly XrayCode[];
  /** Peças a acender, sem repetir, na ordem dos códigos. */
  parts: PartId[];
  /** Códigos que não apontam para nenhuma peça do desenho. */
  unmapped: string[];
}

export function faultsFrom(
  dtcs: readonly { code: string; states: readonly DtcState[] }[],
  shape: VehicleShape,
): XrayFaults {
  const codes = dtcs.map(({ code, states }) => ({
    code,
    states,
    parts: partsForDtc(code).filter((p) => hasPart(shape, p)),
  }));
  return {
    codes,
    parts: [...new Set(codes.flatMap((c) => c.parts))],
    unmapped: codes.filter((c) => c.parts.length === 0).map((c) => c.code),
  };
}

export function simulatedFaults(sim: Simulation, shape: VehicleShape): XrayFaults {
  return faultsFrom(sim.code ? [{ code: sim.code, states: ['STORED'] }] : [], shape);
}

/**
 * De qual verificação o modo Diagnóstico fala. Um carro em avaliação de compra nunca se mistura
 * com o carro da pessoa: sem pedido explícito, só entra a verificação do carro em uso.
 */
export function diagnosticSource(
  state: Pick<ObdViewState, 'lastResult'>,
  entries: readonly HistoryEntry[],
  vehicleId: string | null,
  requested: { id: string; extra: readonly DiagnosticResult[] } | null,
): DiagnosticResult | null {
  if (requested)
    return (
      entries.find((e) => e.id === requested.id)?.result ??
      requested.extra.find((r) => r.id === requested.id) ??
      (state.lastResult?.id === requested.id ? state.lastResult : null)
    );
  const last = state.lastResult;
  if (last && !isPurchase(last) && ownedBy(last, vehicleId)) return last;
  return vehicleId ? (selectVehicleResults(entries, vehicleId)[0] ?? null) : null;
}

export const isPurchase = (r: DiagnosticResult) => r.context?.purchaseRequestAt != null;
/** Verificação sem vínculo (antiga ou de demonstração) vale como a da conexão atual. */
const ownedBy = (r: DiagnosticResult, vehicleId: string | null) =>
  r.context?.vehicleId == null || r.context.vehicleId === vehicleId;

export type PartState =
  | 'serious'
  | 'problem'
  | 'attention'
  | 'warning'
  | 'pending'
  | 'clear'
  | 'partial'
  | 'old'
  | 'notChecked'
  | 'otherModule'
  | 'noCode';

export const STATE_TONE = {
  serious: 'serious',
  problem: 'serious',
  attention: 'attention',
  warning: 'attention',
  pending: 'attention',
  clear: 'ok',
  partial: 'neutral',
  old: 'neutral',
  notChecked: 'neutral',
  otherModule: 'neutral',
  noCode: 'neutral',
} as const satisfies Record<PartState, string>;

export const OLD_AFTER_MS = 30 * 86_400_000;

export interface StateInput {
  faults: XrayFaults;
  serious: readonly PartId[];
  /** Peças apontadas por outro achado do app, além dos códigos (ADR 0030). */
  found?: { problem: readonly PartId[]; warning: readonly PartId[] };
  /** Verificação que sustenta os estados; null = nada consultado. */
  result: Pick<DiagnosticResult, 'finishedAt' | 'assessment'> | null;
  now: number;
}

/** O verde só existe com verificação completa, recente e que cobre a peça. */
export function partState(part: PartId, input: StateInput): PartState {
  const { faults, serious, found, result, now } = input;
  if (serious.includes(part)) return 'serious';
  if (found?.problem.includes(part)) return 'problem';
  const codes = faults.codes.filter((c) => c.parts.includes(part));
  if (codes.some((c) => c.states.some((s) => s !== 'PENDING'))) return 'attention';
  if (found?.warning.includes(part)) return 'warning';
  if (codes.length) return 'pending';
  const coverage = coverageOf(part);
  if (coverage !== 'codes') return coverage === 'none' ? 'noCode' : 'otherModule';
  if (!result) return 'notChecked';
  const { completeness, milOnWithoutCodes } = result.assessment;
  if (completeness !== 'COMPLETE' || milOnWithoutCodes) return 'partial';
  return now - result.finishedAt > OLD_AFTER_MS ? 'old' : 'clear';
}

const RANK: readonly PartState[] = [
  'serious',
  'problem',
  'attention',
  'warning',
  'pending',
  'partial',
  'old',
  'notChecked',
  'clear',
  'otherModule',
  'noCode',
];
/** Sistemas que o motor não vigia: uma peça sem código não pinta o sistema de verde. */
const NOT_COVERED: ReadonlySet<SystemId> = new Set(['transmission', 'chassis']);

export function systemState(system: SystemId, input: StateInput): PartState {
  const states = SYSTEM_PARTS[system].map((p) => partState(p, input));
  const worst = RANK.find((s) => states.includes(s)) ?? 'noCode';
  return NOT_COVERED.has(system) && RANK.indexOf(worst) > RANK.indexOf('pending')
    ? 'otherModule'
    : worst;
}

export function systemStates(input: StateInput): { id: SystemId; state: PartState }[] {
  return SYSTEM_IDS.map((id) => ({ id, state: systemState(id, input) }));
}

/** Regiões ligadas a um alerta da central. */
export function partsForAlert(alert: Pick<Alert, 'code' | 'ruleId' | 'sensor'>): readonly PartId[] {
  if (alert.code) return partsForDtc(alert.code);
  switch (alert.ruleId) {
    case 'temperature.high':
      return ['radiator', 'fan', 'thermostat', 'waterPump', 'reservoir'];
    case 'electrical.charging':
      return ['alternator', 'battery', 'belt'];
    case 'fuel.low':
      return ['fuelTank'];
    case 'sensor.limit':
      return alert.sensor && alert.sensor in READING_PART
        ? [READING_PART[alert.sensor as XrayReading]]
        : [];
    default:
      return [];
  }
}

/** Regiões de aviso crítico, ativo e do mesmo carro e origem do que está na tela. */
export function seriousParts(alerts: readonly Alert[], carId: string): PartId[] {
  return [
    ...new Set(
      alerts
        .filter(
          (a) =>
            a.carId === carId &&
            a.status === 'active' &&
            a.severity === 'critical' &&
            a.archivedAt === undefined,
        )
        .flatMap(partsForAlert),
    ),
  ];
}

export function buildScene(
  faults: XrayFaults,
  readings: XrayReadings,
  ui: Partial<XrayState> & Pick<XrayState, 'shape' | 'quality'>,
  /** Peças de atenção que não vieram de código. */
  warning: readonly PartId[] = [],
): XrayState {
  return {
    ...EMPTY_XRAY_STATE,
    ...sceneReadings(readings),
    ...ui,
    faults: [...new Set([...faults.parts, ...warning])],
    misfire: misfireCylinders(faults.codes.map((c) => c.code)).filter(
      (n) => n <= ui.shape.cylinders,
    ),
  };
}

/** Peças de um sistema que existem no desenho desta configuração. */
export function visibleParts(system: SystemId, shape: VehicleShape): PartId[] {
  return SYSTEM_PARTS[system].filter((p) => hasPart(shape, p));
}

/** Vizinha no mesmo sistema, para o passeio com "próxima peça". */
export function neighbour(part: PartId, step: 1 | -1, shape: VehicleShape): PartId {
  const list = visibleParts(systemOf(part), shape);
  return list[(list.indexOf(part) + step + list.length) % list.length] ?? part;
}

export const partReadings = (part: PartId): readonly LiveRequest[] => readingsForPart(part);

export const simulationById = (id: Simulation['id']): Simulation =>
  SIMULATIONS.find((s) => s.id === id) as Simulation;
