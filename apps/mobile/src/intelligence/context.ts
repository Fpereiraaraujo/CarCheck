import {
  coverageOf,
  isPartId,
  partsForDtc,
  readingsForPart,
  systemOf,
  type PartId,
} from '@carcheck/car-xray';
import type { DiagnosticResult, EcuRequestId, LiveRequest, Reading } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import { resolveSelection } from '@/catalog/catalog';
import { getCatalog } from '@/catalog/store';
import type { HistoryEntry } from '@/history/HistoryStore';
import type { Car } from '@/vehicle/vehicle';
import type { Alert } from '@/alerts/types';
import type { ItemStatus } from '@/maintenance/maintenance';
import { LIVE_UNITS, type SensorLog } from '@/obd/sensorLog';
import type { TripRecord } from '@/trip/tripRecorder';

export const CONTEXT_VERSION = 1;
export type Intent =
  | 'analysis'
  | 'question'
  | 'dtc'
  | 'sensor'
  | 'report'
  | 'alert'
  | 'trip'
  | 'purchase'
  | 'component';

export interface Evidence {
  id: string;
  label: string;
  status: string;
  at: number | null;
  source: 'ECU' | 'SCANNER' | 'USER' | 'CATALOG' | 'RULE' | 'TRIP';
  value: string | number | boolean | null;
  unit: string | null;
  kind: string | null;
}

export interface VehicleContext {
  version: typeof CONTEXT_VERSION;
  vehicle: {
    make: string;
    model: string;
    year: number | null;
    engine: string;
    fuel: string | null;
  };
  checkedAt: number | null;
  connected: boolean;
  completeness: DiagnosticResult['assessment']['completeness'] | null;
  execution: DiagnosticResult['assessment']['execution'] | null;
  severity: DiagnosticResult['assessment']['severity'] | null;
  evidence: Evidence[];
  limitations: string[];
}

/** Só verificações reais com vínculo explícito capturado antes da leitura. */
export function selectVehicleResults(
  entries: readonly HistoryEntry[],
  carId: string,
): DiagnosticResult[] {
  return entries
    .map((entry) => entry.result)
    .filter(
      (result) =>
        result.origin === 'REAL' &&
        result.context?.vehicleId === carId &&
        result.context.purchaseRequestAt === null,
    )
    .sort((a, b) => b.finishedAt - a.finishedAt);
}

function readingEvidence(
  id: string,
  label: string,
  reading: Reading<number>,
  source: Evidence['source'],
): Evidence {
  const valid =
    reading.origin === 'REAL' && reading.status === 'OK' && Number.isFinite(reading.value);
  return {
    id,
    label,
    source,
    status: valid ? 'OK' : reading.status === 'OK' ? 'INVALID' : reading.status,
    value: valid ? reading.value : null,
    at: reading.status === 'STALE' ? reading.lastAt : reading.at,
    unit: valid ? reading.unit : null,
    kind: valid ? reading.kind : null,
  };
}

/** Peça do Raio-X em foco (`part:o2Front`). */
export function focusedPart(focus: string | undefined): PartId | null {
  const id = focus?.startsWith('part:') ? focus.slice(5) : null;
  return isPartId(id) ? id : null;
}

/** Contexto explícito e limitado. Não inclui endereço Bluetooth, raw, placa, VIN ou ids locais. */
export function buildVehicleContext(
  car: Car,
  result: DiagnosticResult | null,
  connected: boolean,
  focus?: string,
): VehicleContext {
  const valid =
    result?.origin === 'REAL' &&
    result.context?.vehicleId === car.id &&
    result.context.purchaseRequestAt === null
      ? result
      : null;
  const evidence: Evidence[] = [];
  const a = copy.ai.intelligence;
  const part = focusedPart(focus);
  if (part) {
    const x = copy.xray;
    evidence.push({
      id: `part:${part}`,
      label: x.parts[part].name,
      status: 'REFERENCE',
      at: null,
      source: 'CATALOG',
      value: [
        x.parts[part].role,
        `${x.systems[systemOf(part)].name}.`,
        a.partCoverage[coverageOf(part)],
      ].join(' '),
      unit: null,
      kind: null,
    });
    // O que o carro não respondeu ou ninguém pediu também vai: a IA precisa saber o que falta.
    for (const request of readingsForPart(part)) {
      const reading = valid?.readings[request];
      evidence.push(
        reading
          ? readingEvidence(
              `sensor:${request}`,
              copy.result.readings[request] ?? request,
              reading,
              'ECU',
            )
          : {
              id: `sensor:${request}`,
              label: copy.result.readings[request] ?? copy.xray.readings[request],
              status: 'NOT_REQUESTED',
              at: null,
              source: 'ECU',
              value: null,
              unit: null,
              kind: null,
            },
      );
    }
  }
  if (
    car.catalog &&
    car.year !== null &&
    (!focus || focus === 'analysis' || focus === 'maintenance')
  ) {
    const pack = getCatalog();
    const selected =
      car.catalog.packId === pack.id
        ? resolveSelection(pack, { ...car.catalog, year: car.year })
        : null;
    if (selected) {
      const details = [
        selected.version.name,
        selected.version.engine,
        selected.version.transmission,
        selected.version.fuel,
        selected.version.gearbox,
      ].filter(Boolean);
      const sources = pack.sources
        .slice(0, 2)
        .map((source) => `${source.name} (${source.url}, ${source.retrievedAt})`);
      evidence.push({
        id: 'catalog:vehicle',
        label: a.catalogReference,
        status: 'REFERENCE',
        at: null,
        source: 'CATALOG',
        value: [...details, `Versão ${pack.version}`, ...sources].join(' · ').slice(0, 500),
        unit: null,
        kind: null,
      });
    }
  }
  if (focus?.startsWith('sensor:') && (!valid || !(focus.slice(7) in valid.readings))) {
    evidence.push({
      id: focus,
      label: focus.slice(7),
      status: 'NOT_REQUESTED',
      at: null,
      source: 'ECU',
      value: null,
      unit: null,
      kind: null,
    });
  }
  if (
    valid &&
    (!focus ||
      focus === 'analysis' ||
      focus === 'codes' ||
      part !== null ||
      focus.startsWith('sensor:') ||
      focus.startsWith('dtc:'))
  ) {
    for (const [request, reading] of Object.entries(valid.readings) as [
      EcuRequestId,
      Reading<number> | undefined,
    ][]) {
      if (
        !reading ||
        focus === 'codes' ||
        part !== null ||
        focus?.startsWith('dtc:') ||
        (focus?.startsWith('sensor:') && focus !== `sensor:${request}`)
      )
        continue;
      evidence.push(
        readingEvidence(
          `sensor:${request}`,
          copy.result.readings[request] ?? request,
          reading,
          'ECU',
        ),
      );
    }
    if (!focus?.startsWith('sensor:')) {
      if (!focus || focus === 'analysis')
        evidence.push(
          readingEvidence(
            'scanner:voltage',
            copy.result.batteryVoltage,
            valid.batteryVoltage,
            'SCANNER',
          ),
        );
      evidence.push({
        id: 'mil',
        label: a.mil,
        source: 'ECU',
        status: valid.mil.status,
        at: valid.mil.status === 'STALE' ? valid.mil.lastAt : valid.mil.at,
        value: valid.mil.status === 'OK' && valid.mil.origin === 'REAL' ? valid.mil.value.on : null,
        unit: null,
        kind: 'MEASURED',
      });
      for (const dtc of valid.dtcs.slice(0, 24)) {
        if (focus?.startsWith('dtc:') && focus !== `dtc:${dtc.code}`) continue;
        if (part && !partsForDtc(dtc.code).includes(part)) continue;
        evidence.push({
          id: `dtc:${dtc.code}:${dtc.ecu ?? 'unknown'}`,
          label: dtc.code,
          status: 'OK',
          at: valid.finishedAt,
          source: 'ECU',
          value: dtc.states.join(', '),
          unit: null,
          kind: 'MEASURED',
        });
        const explanation = copy.fault.explain(dtc.code);
        if (explanation && !evidence.some((e) => e.id === `catalog:${dtc.code}`)) {
          evidence.push({
            id: `catalog:${dtc.code}`,
            label: dtc.code,
            status: 'REFERENCE',
            at: null,
            source: 'CATALOG',
            value: `${explanation.title}. ${explanation.explanation}`.slice(0, 500),
            unit: null,
            kind: null,
          });
        }
      }
      for (const item of valid.assessment.incomplete) {
        evidence.push({
          id: `query:${item.request}`,
          label: copy.faultQueries[item.request] ?? item.request,
          status: item.status,
          at: valid.finishedAt,
          source: 'ECU',
          value: null,
          unit: null,
          kind: null,
        });
      }
    }
  }
  const requestedCode = focus?.startsWith('dtc:') ? focus.slice(4) : null;
  if (
    requestedCode &&
    /^[PCBU][0-9A-F]{4}$/.test(requestedCode) &&
    !evidence.some((item) => item.id === `catalog:${requestedCode}`)
  ) {
    const explanation = copy.fault.explain(requestedCode);
    if (explanation) {
      evidence.push({
        id: `catalog:${requestedCode}`,
        label: requestedCode,
        status: 'REFERENCE',
        at: null,
        source: 'CATALOG',
        value: `${a.catalogOnly}. ${explanation.title}. ${explanation.explanation}`.slice(0, 500),
        unit: null,
        kind: null,
      });
    }
  }
  return {
    version: CONTEXT_VERSION,
    vehicle: {
      make: car.make,
      model: car.model,
      year: car.year,
      engine: car.engine,
      fuel: car.fuel,
    },
    checkedAt: valid?.finishedAt ?? null,
    connected,
    completeness: valid?.assessment.completeness ?? null,
    execution: valid?.assessment.execution ?? null,
    severity: valid?.assessment.severity ?? null,
    evidence: evidence.slice(0, 60),
    limitations: [a.scope, a.historyOnly, a.catalogLimit, ...(valid ? [] : [a.noReading])],
  };
}

export interface LocalAnalysis {
  summary: string;
  findings: string[];
  available: number;
  missing: Evidence[];
}

/** Reaproveita os resumos existentes, limitados ao veículo escolhido e ao propósito da consulta. */
export function enrichContext(
  context: VehicleContext,
  carId: string,
  alerts: readonly Alert[],
  maintenance: readonly ItemStatus[],
  trips: readonly TripRecord[],
  focus?: string,
): VehicleContext {
  const a = copy.ai.intelligence;
  const evidence = [...context.evidence];
  if (!focus || focus === 'analysis' || focus.startsWith('alert:')) {
    for (const [index, alert] of alerts
      .filter(
        (item) =>
          item.carId === carId &&
          item.origin === 'REAL' &&
          item.status === 'active' &&
          item.archivedAt === undefined &&
          (item.severity === 'warning' || item.severity === 'critical'),
      )
      .entries()) {
      // O id vem da lista inteira: o mesmo alerta tem o mesmo id com ou sem foco.
      if (focus?.startsWith('alert:') ? focus !== `alert:${alert.id}` : index >= 5) continue;
      evidence.push({
        id: `alert:${index}`,
        label: alert.title,
        status: 'OK',
        at: alert.observedAt,
        source: 'RULE',
        value: [alert.body, alert.note].filter(Boolean).join(' ').slice(0, 500),
        unit: null,
        kind: 'CALCULATED',
      });
    }
  }
  if (!focus || focus === 'analysis' || focus === 'maintenance') {
    for (const item of maintenance
      .filter((s) => s.last && (s.status === 'SOON' || s.status === 'OVERDUE'))
      .slice(0, 5)) {
      evidence.push({
        id: `maintenance:${item.item}`,
        label: copy.maintenance.items[item.item].name,
        status: 'OK',
        at: item.last?.at ?? null,
        source: 'USER',
        value: `${item.status === 'OVERDUE' ? a.maintenanceOverdue : a.maintenanceSoon}${item.custom ? '' : ` · ${a.genericInterval}`}`,
        unit: null,
        kind: 'CALCULATED',
      });
    }
  }
  if (!focus || focus === 'analysis' || focus === 'trip') {
    const trip = trips
      .filter(
        (item) =>
          item.carId === carId &&
          item.origin === 'REAL' &&
          item.measuredMs > 0 &&
          item.kmPerL !== null &&
          Number.isFinite(item.kmPerL),
      )
      .sort((x, y) => y.endedAt - x.endedAt)[0];
    if (trip)
      evidence.push({
        id: 'trip:latest',
        label: a.tripEstimate,
        status: 'OK',
        at: trip.endedAt,
        source: 'TRIP',
        value: trip.kmPerL,
        unit: 'km/l',
        kind: 'ESTIMATED',
      });
  }
  return { ...context, evidence: evidence.slice(0, 60) };
}

export function analyzeLocally(context: VehicleContext): LocalAnalysis {
  const a = copy.ai.intelligence;
  const findings: string[] = [];
  const codes = context.evidence.filter((e) => e.id.startsWith('dtc:'));
  if (codes.length) findings.push(a.codesFound([...new Set(codes.map((e) => e.label))].join(', ')));
  if (context.evidence.some((e) => e.id === 'mil' && e.value === true)) findings.push(a.milOn);
  if (context.completeness && context.completeness !== 'COMPLETE') findings.push(a.incomplete);
  if (context.execution && context.execution !== 'COMPLETED') findings.push(a.interrupted);
  findings.push(
    ...context.evidence
      .filter((item) => item.source === 'RULE' || item.id.startsWith('maintenance:'))
      .map((item) => `${item.label}: ${item.value}`),
    ...context.evidence.filter((item) => item.id.startsWith('light:')).map((item) => item.label),
  );
  const available = context.evidence.filter((e) => e.status === 'OK').length;
  return {
    summary: findings.length
      ? a.attention
      : context.checkedAt === null
        ? a.noReading
        : a.observationsOnly,
    findings,
    available,
    missing: context.evidence.filter((e) => e.status !== 'OK' && e.status !== 'REFERENCE'),
  };
}

/** Leitura ao vivo mais velha que isto não é mais "agora" e fica fora do contexto. */
export const LIVE_CONTEXT_MS = 10 * 60_000;

/**
 * Troca as leituras da peça em foco pelas do Ao vivo desta conexão, quando são mais novas.
 * Só de um scanner real e do mesmo carro; a simulação do Raio-X nunca passa por aqui.
 */
export function withLiveReadings(
  context: VehicleContext,
  carId: string,
  log: SensorLog,
  origin: DiagnosticResult['origin'],
  now: number,
): VehicleContext {
  if (origin !== 'REAL' || log.carId !== carId) return context;
  return {
    ...context,
    evidence: context.evidence.map((e) => {
      if (!e.id.startsWith('sensor:')) return e;
      const request = e.id.slice(7) as LiveRequest;
      const last = log.samples[request]?.findLast((s) => s.value !== null);
      if (!last || last.value === null || now - last.at > LIVE_CONTEXT_MS) return e;
      if (e.status === 'OK' && e.at !== null && e.at >= last.at) return e;
      return {
        ...e,
        status: 'OK',
        at: last.at,
        value: last.value,
        unit: LIVE_UNITS[request],
        kind: 'MEASURED',
      };
    }),
  };
}
