import {
  EMPTY_XRAY_STATE,
  misfireCylinders,
  partsForDtc,
  type PartId,
  type XrayExample,
  type XrayState,
} from '@carcheck/car-xray';
import type { DiagnosticResult, LiveRequest, Reading, Unit } from '@carcheck/obd-core';

import type { LiveState } from '@/obd/ObdService';

export type XrayReadings = Partial<Record<LiveRequest, Reading<number>>>;

/** Só leitura atual: com o carro andando, parado de ler ou desconectado, nada de valor antigo. */
export function xrayReadings(live: LiveState): XrayReadings {
  return live.status === 'RUNNING' ? (live.snapshot?.readings ?? {}) : {};
}

const current = (r: Reading<number> | undefined) => (r?.status === 'OK' ? r.value : null);

export function readingsState(readings: XrayReadings) {
  return {
    rpm: current(readings.ENGINE_RPM),
    coolantC: current(readings.COOLANT_TEMP),
    volts: current(readings.CONTROL_MODULE_VOLTAGE),
    fuelPct: current(readings.FUEL_LEVEL),
  } satisfies Partial<XrayState>;
}

/** Leituras de um exemplo, com origem SIMULATED (ADR 0005). */
export function exampleReadings(example: XrayExample, rpm: number): XrayReadings {
  const fake = (value: number, unit: Unit): Reading<number> => ({
    status: 'OK',
    value,
    unit,
    kind: 'ESTIMATED',
    at: 0,
    origin: 'SIMULATED',
    ecu: null,
    raw: '',
  });
  return {
    ENGINE_RPM: fake(Math.round(rpm / 10) * 10, 'rpm'),
    COOLANT_TEMP: fake(example.coolantC, 'celsius'),
    CONTROL_MODULE_VOLTAGE: fake(example.volts, 'volt'),
    FUEL_LEVEL: fake(example.fuelPct, 'percent'),
  };
}

export interface XrayFaults {
  codes: readonly { code: string; parts: readonly PartId[] }[];
  /** Peças a acender, sem repetir, na ordem dos códigos. */
  parts: PartId[];
  /** Códigos que não apontam para nenhuma peça do desenho. */
  unmapped: string[];
}

export function xrayFaults(result: DiagnosticResult | null): XrayFaults {
  return faultsFromCodes((result?.dtcs ?? []).map((d) => d.code));
}

export function faultsFromCodes(list: readonly string[]): XrayFaults {
  const codes = list.map((code) => ({ code, parts: partsForDtc(code) }));
  return {
    codes,
    parts: [...new Set(codes.flatMap((c) => c.parts))],
    unmapped: codes.filter((c) => c.parts.length === 0).map((c) => c.code),
  };
}

export function buildXrayState(
  faults: XrayFaults,
  readings: XrayReadings,
  ui: Pick<XrayState, 'focus' | 'view' | 'exploded' | 'sound' | 'paused'>,
): XrayState {
  return {
    ...EMPTY_XRAY_STATE,
    ...readingsState(readings),
    ...ui,
    faults: faults.parts,
    misfire: misfireCylinders(faults.codes.map((c) => c.code)),
  };
}
