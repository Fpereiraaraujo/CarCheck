import type { DataOrigin, DiagnosticResult, TroubleCode } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import { formatReading } from '@/design-system/format';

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
): PurchaseReport {
  const findings: Finding[] = [];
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
  } else if (readiness.recentlyClearedHint) {
    findings.push({
      tone: 'attention',
      source: 'SCANNER',
      text: copy.purchase.findings.recentlyCleared(readiness.incomplete),
    });
  }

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

const READINGS = ['COOLANT_TEMP', 'ENGINE_RPM', 'ENGINE_LOAD', 'THROTTLE_POS'] as const;

function reportReadings(result: DiagnosticResult): { label: string; text: string }[] {
  const rows = READINGS.flatMap((r) => {
    const reading = result.readings[r];
    const label = copy.result.readings[r];
    return reading && label ? [{ label, text: formatReading(reading).text }] : [];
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
