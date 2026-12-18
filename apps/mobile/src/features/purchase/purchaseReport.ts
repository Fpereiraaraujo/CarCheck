import type { DataOrigin, DiagnosticResult, TroubleCode } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import { SERIOUS_LIGHTS, type LightsAnswer } from '@/dashboard/dashboardLights';
import { formatDateTime, formatReading } from '@/design-system/format';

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
] as const;
export type PurchaseCheckId = (typeof PURCHASE_CHECKS)[number];

/** GOOD = resposta tranquila; BAD = merece atenção. Sem resposta = não conferido. */
export type CheckAnswer = 'GOOD' | 'BAD';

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
}

export interface PurchaseReport {
  car: InspectedCar;
  origin: DataOrigin;
  checkedAt: number;
  resultId: string;
  findings: Finding[];
  serious: number;
  attention: number;
  codes: TroubleCode[];
  readiness: ReadinessView | null;
  /** Leituras no momento da verificação, já formatadas (ausente nunca vira zero). */
  readings: { label: string; text: string }[];
  answers: Partial<Record<PurchaseCheckId, CheckAnswer>>;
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
};

/**
 * Abaixo disto, a memória de falhas foi zerada "há pouco" (ADR 0009). Proposta sem validação
 * com dados reais: revisar depois do teste no Cerato.
 */
export const RECENT_CLEAR_MAX_KM = 200;
export const RECENT_CLEAR_MAX_MINUTES = 300;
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
      tone: 'serious',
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
  result: DiagnosticResult,
  car: InspectedCar,
  answers: Partial<Record<PurchaseCheckId, CheckAnswer>>,
  lights: LightsAnswer | null = null,
  /** Vezes em que o app apagou códigos durante esta avaliação (ADR 0011). */
  clearedByApp: readonly { at: number }[] = [],
): PurchaseReport {
  const findings: Finding[] = [];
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
  } else if (readiness.recentlyClearedHint && !countersSayRecent(result)) {
    // Se os contadores (ADR 0009) já dizem que a memória foi zerada há pouco, o aviso dos
    // autotestes repetiria o mesmo ponto.
    findings.push({
      tone: 'attention',
      source: 'SCANNER',
      text: copy.purchase.findings.recentlyCleared(readiness.incomplete),
    });
  }

  findings.push(...counterFindings(result));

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

  for (const id of PURCHASE_CHECKS) {
    if (answers[id] !== 'BAD') continue;
    const item = copy.purchase.checks[id];
    // Luz que não acende no teste da chave e central dizendo "apagada": o caso clássico de
    // lâmpada retirada para esconder falha.
    const text =
      id === 'BULB_CHECK' && milOff ? copy.purchase.checks.BULB_CHECK.findingMilOff : item.finding;
    findings.push({ tone: BAD_TONE[id], source: 'BUYER', text });
  }

  findings.sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone]);
  return {
    car,
    origin: result.origin,
    checkedAt: result.finishedAt,
    resultId: result.id,
    findings,
    serious: findings.filter((f) => f.tone === 'serious').length,
    attention: findings.filter((f) => f.tone === 'attention').length,
    codes: result.dtcs,
    readiness,
    readings: reportReadings(result),
    answers,
  };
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
function countersSayRecent(result: DiagnosticResult): boolean {
  const km = okValue(result, 'DISTANCE_SINCE_CLEAR');
  const minutes = okValue(result, 'TIME_SINCE_CLEAR');
  return (
    (km !== null && km < RECENT_CLEAR_MAX_KM) ||
    (minutes !== null && minutes < RECENT_CLEAR_MAX_MINUTES)
  );
}

function counterFindings(result: DiagnosticResult): Finding[] {
  const out: Finding[] = [];
  const km = okValue(result, 'DISTANCE_SINCE_CLEAR');
  const minutes = okValue(result, 'TIME_SINCE_CLEAR');
  const since = [km !== null ? kmText(km) : null, minutes !== null ? engineTimeText(minutes) : null]
    .filter((t): t is string => t !== null)
    .join(' e ');
  if (since) {
    out.push(
      countersSayRecent(result)
        ? {
            tone: 'attention',
            source: 'SCANNER',
            text: copy.purchase.findings.recentlyClearedCounters(since),
          }
        : { tone: 'info', source: 'SCANNER', text: copy.purchase.findings.clearedLongAgo(since) },
    );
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

const READINGS = [
  'COOLANT_TEMP',
  'ENGINE_RPM',
  'ENGINE_LOAD',
  'THROTTLE_POS',
  'DISTANCE_SINCE_CLEAR',
  'TIME_SINCE_CLEAR',
  'DISTANCE_WITH_MIL',
] as const;

function reportReadings(result: DiagnosticResult): { label: string; text: string }[] {
  const rows = READINGS.flatMap((r) => {
    const reading = result.readings[r];
    const label = copy.result.readings[r];
    if (!reading || !label) return [];
    // Contadores no mesmo formato do resumo ("350 h 0 min", "65.535 km ou mais").
    if (reading.status === 'OK' && r === 'TIME_SINCE_CLEAR')
      return [{ label, text: engineTimeText(reading.value) }];
    if (reading.status === 'OK' && (r === 'DISTANCE_SINCE_CLEAR' || r === 'DISTANCE_WITH_MIL'))
      return [{ label, text: kmText(reading.value) }];
    return [{ label, text: formatReading(reading).text }];
  });
  rows.push({ label: copy.result.batteryVoltage, text: formatReading(result.batteryVoltage).text });
  return rows;
}

export function carName(car: InspectedCar): string | null {
  const name = [car.make, car.model, car.year ?? ''].filter(Boolean).join(' ').trim();
  return name || null;
}

/** "123456" → "123.456". */
export function formatKm(km: number): string {
  return String(Math.round(km)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
