import { DEFAULT_SHAPE } from '@carcheck/car-xray';
import {
  FREEZE_FRAME_PIDS,
  type DataOrigin,
  type DiagnosticResult,
  type TroubleCode,
} from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import { faultsFrom, STATE_TONE, systemStates, type PartState } from '@/features/xray/model';
import { SERIOUS_LIGHTS, type LightsAnswer } from '@/dashboard/dashboardLights';
import { formatDateTime, formatReading, withUnit } from '@/design-system/format';
import { LIVE_UNITS } from '@/obd/sensorLog';
import type { FipeReference } from './marketPrice';
import type { VehicleHistory } from './vehicleHistory';

import { readinessView, type ReadinessView } from '../result/readinessView';

/** Conferências que o comprador faz sem o scanner. A ordem é a do roteiro na tela. */
export const PURCHASE_CHECKS = [
  'COLD_START',
  'BULB_CHECK',
  'OTHER_LIGHTS',
  'SMOKE',
  'NOISE',
  'LEAKS',
  'CAUTELAR',
  'RECALL',
  'DOCUMENTS',
  'BODY',
  'TIRES',
  'MAINTENANCE',
  'RESET_CONTEXT',
] as const;
export type PurchaseCheckId = (typeof PURCHASE_CHECKS)[number];

/** GOOD = resposta tranquila; BAD = merece atenção. Sem resposta = não conferido. */
export type CheckAnswer = 'GOOD' | 'BAD' | 'NA';

export type FindingTone = 'serious' | 'attention' | 'info';

export interface Finding {
  tone: FindingTone;
  text: string;
  /** De onde veio: leitura do scanner ou resposta do comprador (ADR 0005). */
  source: 'SCANNER' | 'BUYER';
}

/** O carro avaliado. Sem placa, chassi ou dono (LGPD). */
export interface InspectedCar {
  make: string;
  model: string;
  year: number | null;
  /** Como aparece no painel, informado pelo comprador. */
  odometerKm: number | null;
  version?: string;
  fuel?: string;
  transmission?: string;
  askingPriceMinor?: number | null;
  fipeReference?: FipeReference;
  /** Valor FIPE digitado pelo comprador, quando não há cotação. */
  declaredReferenceMinor?: number;
  /** Histórico documental consultado por placa (a placa em si não entra no laudo). */
  history?: VehicleHistory;
}

export interface PurchaseReport {
  car: InspectedCar;
  origin: DataOrigin | 'DECLARED';
  checkedAt: number | null;
  resultId: string | null;
  electronic: 'NOT_PERFORMED' | 'PARTIAL' | 'COMPLETED';
  ruleVersion: 'purchase-2';
  codeQueries: { label: string; status: string }[];
  freezeFrame: string | null;
  notes: string;
  findings: Finding[];
  serious: number;
  attention: number;
  codes: TroubleCode[];
  readiness: ReadinessView | null;
  /** Mapa do Raio-X: o que foi consultado em cada sistema do carro. */
  systems: SystemLine[];
  /** Leituras no momento da verificação, já formatadas (ausente nunca vira zero). */
  readings: {
    label: string;
    text: string;
    at: number | null;
    status: string;
    ecu: string | null;
    source: 'ECU' | 'SCANNER';
  }[];
  answers: Partial<Record<PurchaseCheckId, CheckAnswer>>;
}

export interface SystemLine {
  name: string;
  state: PartState;
  label: string;
  /** O que conferir pessoalmente, nos sistemas com falha ou que o scanner não lê. */
  check: string | null;
}

function systemLines(result: DiagnosticResult): SystemLine[] {
  const x = copy.xray;
  return systemStates({
    faults: faultsFrom(result.dtcs, DEFAULT_SHAPE),
    serious: [],
    result,
    // O laudo fala do dia da verificação, que já vai impresso nele.
    now: result.finishedAt,
  }).map(({ id, state }) => ({
    name: x.systems[id].name,
    state,
    label: x.states[state],
    check: STATE_TONE[state] === 'attention' || state === 'otherModule' ? x.checks[id] : null,
  }));
}

/** Tom de uma resposta "BAD" de cada conferência. */
const BAD_TONE: Record<PurchaseCheckId, FindingTone> = {
  BULB_CHECK: 'serious',
  OTHER_LIGHTS: 'serious',
  COLD_START: 'attention',
  SMOKE: 'attention',
  NOISE: 'attention',
  LEAKS: 'attention',
  CAUTELAR: 'attention',
  RECALL: 'info',
  DOCUMENTS: 'attention',
  BODY: 'attention',
  TIRES: 'attention',
  MAINTENANCE: 'attention',
  RESET_CONTEXT: 'info',
};

/** Contadores de 16 bits param aqui (SAE J1979). */
const COUNTER_MAX = 0xffff;

const TONE_ORDER: Record<FindingTone, number> = { serious: 0, attention: 1, info: 2 };

function codeTitle(code: string): string | null {
  return copy.fault.explain(code)?.title ?? null;
}

function codeFinding(dtc: TroubleCode): Finding {
  const title = codeTitle(dtc.code);
  if (dtc.states.includes('PERMANENT'))
    return {
      tone: 'attention',
      source: 'SCANNER',
      text: copy.purchase.findings.permanent(dtc.code, title),
    };
  if (dtc.states.includes('STORED'))
    return {
      tone: 'attention',
      source: 'SCANNER',
      text: copy.purchase.findings.stored(dtc.code, title),
    };
  return {
    tone: 'attention',
    source: 'SCANNER',
    text: copy.purchase.findings.pending(dtc.code, title),
  };
}

/**
 * Monta o laudo de compra a partir de uma verificação e das respostas do comprador.
 * Regras fixas e explicáveis, sem nota: lista o que merece atenção e o que não foi possível
 * conferir. Nunca conclui que o carro está bom (CLAUDE.md).
 */
export function buildPurchaseReport(
  result: DiagnosticResult | null,
  car: InspectedCar,
  answers: Partial<Record<PurchaseCheckId, CheckAnswer>>,
  lights: LightsAnswer | null = null,
  /** Vezes em que o app apagou códigos durante esta avaliação (ADR 0011). */
  clearedByApp: readonly { at: number }[] = [],
  notes = '',
): PurchaseReport {
  const findings: Finding[] = [];
  if (!result) {
    findings.push({ tone: 'info', source: 'BUYER', text: copy.purchase.electronicNotDone });
    addChecklistFindings(findings, answers, false);
    findings.sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone]);
    return {
      car,
      origin: 'DECLARED',
      checkedAt: null,
      resultId: null,
      electronic: 'NOT_PERFORMED',
      ruleVersion: 'purchase-2',
      findings,
      serious: findings.filter((f) => f.tone === 'serious').length,
      attention: findings.filter((f) => f.tone === 'attention').length,
      codes: [],
      codeQueries: [],
      readiness: null,
      systems: [],
      readings: [],
      answers,
      freezeFrame: null,
      notes,
    };
  }
  // Quem avalia não pode "maquiar" o laudo: apagar durante a avaliação vira alerta sério.
  const lastClear = [...clearedByApp].sort((a, b) => b.at - a.at)[0];
  if (lastClear)
    findings.push({
      tone: 'serious',
      source: 'SCANNER',
      text: copy.purchase.findings.clearedByApp(formatDateTime(lastClear.at)),
    });
  // Luzes do painel marcadas pelo comprador: o scanner genérico não lê airbag, ABS etc.
  for (const light of lights?.lights ?? []) {
    findings.push({
      tone: SERIOUS_LIGHTS.has(light) ? 'serious' : 'attention',
      source: 'BUYER',
      text: copy.purchase.findings.panelLight(copy.dashboard.alerts[light].title),
    });
  }
  const mil = result.mil;
  const milOn = mil.status === 'OK' && mil.value.on;
  const milOff = mil.status === 'OK' && !mil.value.on;

  if (milOn)
    findings.push({ tone: 'serious', source: 'SCANNER', text: copy.purchase.findings.milOn });
  else if (!milOff)
    findings.push({
      tone: 'attention',
      source: 'SCANNER',
      text: copy.purchase.findings.milUnknown,
    });

  for (const dtc of result.dtcs) findings.push(codeFinding(dtc));

  const readiness = readinessView(result.readiness);
  if (!readiness || readiness.total === 0) {
    findings.push({
      tone: 'attention',
      source: 'SCANNER',
      text: copy.purchase.findings.readinessUnknown,
    });
  } else if (readiness.incomplete > 0) {
    findings.push({
      tone: 'attention',
      source: 'SCANNER',
      text: copy.purchase.findings.readinessPending(readiness.incomplete),
    });
  }

  findings.push(...counterFindings(result), ...odometerFindings(result, car.odometerKm));

  const { assessment } = result;
  if (assessment.incomplete.length > 0) {
    const what = assessment.incomplete
      .map(({ request }) => copy.faultQueries[request] ?? request)
      .join(', ');
    findings.push({
      tone: 'attention',
      source: 'SCANNER',
      text: copy.purchase.findings.incomplete(what),
    });
  } else if (assessment.execution !== 'COMPLETED') {
    findings.push({
      tone: 'attention',
      source: 'SCANNER',
      text: copy.purchase.findings.interrupted,
    });
  }

  addChecklistFindings(findings, answers, milOff);

  findings.sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone]);
  return {
    car,
    origin: result.origin,
    checkedAt: result.finishedAt,
    resultId: result.id,
    electronic:
      result.assessment.execution === 'COMPLETED' &&
      result.assessment.completeness === 'COMPLETE' &&
      result.purchaseFreezeFrame?.status !== 'CONNECTION_LOST' &&
      result.purchaseFreezeFrame?.status !== 'CANCELLED'
        ? 'COMPLETED'
        : 'PARTIAL',
    ruleVersion: 'purchase-2',
    findings,
    serious: findings.filter((f) => f.tone === 'serious').length,
    attention: findings.filter((f) => f.tone === 'attention').length,
    codes: result.dtcs,
    codeQueries: ['STORED_DTCS', 'PENDING_DTCS', 'PERMANENT_DTCS'].map((request) => {
      const id = request as 'STORED_DTCS' | 'PENDING_DTCS' | 'PERMANENT_DTCS';
      return {
        label: copy.faultQueries[id] ?? id,
        status: copy.queryStatus[result.queries.find((q) => q.request === id)?.status ?? 'NOT_RUN'],
      };
    }),
    readiness,
    systems: systemLines(result),
    readings: reportReadings(result),
    answers,
    freezeFrame: freezeFrameSummary(result.purchaseFreezeFrame),
    notes,
  };
}

function freezeFrameSummary(frame: DiagnosticResult['purchaseFreezeFrame']): string | null {
  if (!frame) return null;
  if (frame.status !== 'DONE') return copy.purchase.freezeFrameUnavailable;
  const values = FREEZE_FRAME_PIDS.flatMap((pid) => {
    const value = frame.values[pid];
    return value === undefined
      ? []
      : [`${copy.live.tiles[pid]}: ${withUnit(value, LIVE_UNITS[pid])}`];
  });
  return [
    copy.purchase.freezeFrameFound(frame.dtc),
    formatDateTime(frame.at),
    ...values,
    copy.centralTests.freeze.missing,
  ].join(' · ');
}

function addChecklistFindings(
  findings: Finding[],
  answers: PurchaseReport['answers'],
  milOff: boolean,
) {
  for (const id of PURCHASE_CHECKS) {
    if (answers[id] !== 'BAD') continue;
    const item = copy.purchase.checks[id];
    const text =
      id === 'BULB_CHECK' && milOff ? copy.purchase.checks.BULB_CHECK.findingMilOff : item.finding;
    findings.push({ tone: BAD_TONE[id], source: 'BUYER', text });
  }
}

function okValue(
  result: DiagnosticResult,
  request: keyof DiagnosticResult['readings'],
): number | null {
  const r = result.readings[request];
  return r?.status === 'OK' ? r.value : null;
}

export function kmText(km: number): string {
  return copy.purchase.km(formatKm(km), km >= COUNTER_MAX);
}

export function engineTimeText(minutes: number): string {
  return copy.purchase.engineTime(Math.floor(minutes / 60), minutes % 60, minutes >= COUNTER_MAX);
}

/** ADR 0009: distância e tempo desde que a memória de falhas foi zerada, e km com a luz acesa. */
function counterFindings(result: DiagnosticResult): Finding[] {
  const out: Finding[] = [];
  const km = okValue(result, 'DISTANCE_SINCE_CLEAR');
  const minutes = okValue(result, 'TIME_SINCE_CLEAR');
  const since = [km !== null ? kmText(km) : null, minutes !== null ? engineTimeText(minutes) : null]
    .filter((t): t is string => t !== null)
    .join(' e ');
  if (since) {
    out.push({
      tone: 'info',
      source: 'SCANNER',
      text: copy.purchase.findings.counterObserved(since),
    });
  }
  const milKm = okValue(result, 'DISTANCE_WITH_MIL');
  if (milKm !== null && milKm > 0)
    out.push({
      tone: 'attention',
      source: 'SCANNER',
      text: copy.purchase.findings.distanceWithMil(kmText(milKm)),
    });
  return out;
}

/** Folga para arredondamento e para o km digitado antes da volta de teste. */
const ODOMETER_MARGIN_KM = 100;

/**
 * A central conta os km desde que a memória de falhas foi zerada. Esse número nunca pode ser
 * maior que o do painel: se for, um dos dois não é do carro como ele saiu de fábrica.
 */
function odometerFindings(result: DiagnosticResult, odometerKm: number | null): Finding[] {
  if (odometerKm === null) return [];
  const counted = Math.max(
    okValue(result, 'DISTANCE_SINCE_CLEAR') ?? 0,
    okValue(result, 'DISTANCE_WITH_MIL') ?? 0,
  );
  if (counted <= odometerKm + ODOMETER_MARGIN_KM) return [];
  return [
    {
      tone: 'serious',
      source: 'SCANNER',
      text: copy.purchase.findings.odometerMismatch(kmText(counted), formatKm(odometerKm)),
    },
  ];
}

const READINGS = [
  'COOLANT_TEMP',
  'ENGINE_RPM',
  'VEHICLE_SPEED',
  'ENGINE_LOAD',
  'THROTTLE_POS',
  'CONTROL_MODULE_VOLTAGE',
  'FUEL_LEVEL',
  'DISTANCE_SINCE_CLEAR',
  'TIME_SINCE_CLEAR',
  'DISTANCE_WITH_MIL',
] as const;

function reportReadings(result: DiagnosticResult): PurchaseReport['readings'] {
  const rows = READINGS.flatMap((r) => {
    const reading = result.readings[r];
    const label = copy.result.readings[r];
    if (!reading || !label) return [];
    const details = {
      at: reading.status === 'STALE' ? reading.lastAt : reading.at,
      status: reading.status,
      ecu: reading.status === 'OK' ? reading.ecu : null,
      source: 'ECU' as const,
    };
    // Contadores no mesmo formato do resumo ("350 h 0 min", "65.535 km ou mais").
    if (reading.status === 'OK' && r === 'TIME_SINCE_CLEAR')
      return [{ label, text: engineTimeText(reading.value), ...details }];
    if (reading.status === 'OK' && (r === 'DISTANCE_SINCE_CLEAR' || r === 'DISTANCE_WITH_MIL'))
      return [{ label, text: kmText(reading.value), ...details }];
    return [{ label, text: formatReading(reading).text, ...details }];
  });
  const voltage = result.batteryVoltage;
  return [
    ...rows,
    {
      label: copy.result.batteryVoltage,
      text: formatReading(voltage).text,
      at: voltage.status === 'STALE' ? voltage.lastAt : voltage.at,
      status: voltage.status,
      ecu: null,
      source: 'SCANNER',
    },
  ];
}

export function purchaseSummary(report: PurchaseReport): string {
  if (report.electronic === 'NOT_PERFORMED' && report.serious + report.attention === 0)
    return copy.purchase.declaredSummary;
  return copy.purchase.summary(report.serious, report.attention);
}

export function purchaseReadingDetails(row: PurchaseReport['readings'][number]): string {
  const labels: Record<string, string> = {
    OK: copy.ai.intelligence.readingAvailable,
    STALE: copy.common.stale,
    NOT_REQUESTED: copy.common.notRequested,
    ...copy.queryStatus,
  };
  return [
    copy.ai.intelligence.sourceLabels[row.source],
    labels[row.status] ?? copy.common.unavailable,
    row.ecu,
    row.at === null ? null : formatDateTime(row.at),
  ]
    .filter(Boolean)
    .join(' · ');
}

export function carName(car: InspectedCar): string | null {
  const name = [car.make, car.model, car.year ?? ''].filter(Boolean).join(' ').trim();
  return name || null;
}

/** "123456" → "123.456". */
export function formatKm(km: number): string {
  return String(Math.round(km)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
