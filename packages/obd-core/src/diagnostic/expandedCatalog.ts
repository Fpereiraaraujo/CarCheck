import type { EcuMessage } from '../decoder/frames';
import { decodePid, decodeSupportedPids, type PidReading, type PidSpec } from '../decoder/obd';

const a = (bytes: number[]) => bytes[0]!;
const ab = (bytes: number[]) => 256 * bytes[0]! + bytes[1]!;
const measured = (
  pid: number,
  length: number,
  unit: PidSpec['unit'],
  decode: PidSpec['decode'],
): PidSpec => ({ pid, length, unit, kind: 'MEASURED', decode });
const catalyst = (pid: number) => measured(pid, 2, 'celsius', (b) => ab(b) / 10 - 40);
const narrow = (pid: number) => measured(pid, 2, 'volt', (b) => a(b) / 200);
const wide = (pid: number) => measured(pid, 4, 'none', (b) => ab(b) / 32768);

/** ADR 0028: catálogo SAE J1979 proposto; não é a allowlist operacional. */
export const EXPANDED_PID_SPECS = {
  ENGINE_OIL_TEMP: measured(0x5c, 1, 'celsius', (b) => a(b) - 40),
  FUEL_PRESSURE_GAUGE: measured(0x0a, 1, 'kpa', (b) => 3 * a(b)),
  FUEL_RAIL_RELATIVE: measured(0x22, 2, 'kpa', (b) => ab(b) * 0.079),
  FUEL_RAIL_GAUGE: measured(0x23, 2, 'kpa', (b) => ab(b) * 10),
  OXYGEN_VOLTAGE_1: narrow(0x14),
  OXYGEN_VOLTAGE_2: narrow(0x15),
  OXYGEN_WIDE_VOLTAGE_RATIO_1: wide(0x24),
  OXYGEN_WIDE_VOLTAGE_RATIO_2: wide(0x25),
  OXYGEN_WIDE_CURRENT_RATIO_1: wide(0x34),
  OXYGEN_WIDE_CURRENT_RATIO_2: wide(0x35),
  CATALYST_B1S1_TEMP: catalyst(0x3c),
  CATALYST_B2S1_TEMP: catalyst(0x3d),
  CATALYST_B1S2_TEMP: catalyst(0x3e),
  CATALYST_B2S2_TEMP: catalyst(0x3f),
  ETHANOL_PERCENT: measured(0x52, 1, 'percent', (b) => (a(b) * 100) / 255),
  HYBRID_REMAINING_LIFE: measured(0x5b, 1, 'percent', (b) => (a(b) * 100) / 255),
  ENGINE_FUEL_RATE: measured(0x5e, 2, 'l/h', (b) => ab(b) * 0.05),
} as const;

export type ExpandedPidId = keyof typeof EXPANDED_PID_SPECS;
export const EXPANDED_PID_IDS = Object.keys(EXPANDED_PID_SPECS) as ExpandedPidId[];

/** Evidência de mapas já consultados. Um mapa ausente nunca significa ausência do PID. */
export interface PidSupportEvidence {
  readonly advertised: readonly number[];
  readonly queriedBases: readonly number[];
}

export type ExpandedSupport = 'ADVERTISED' | 'NOT_ADVERTISED' | 'UNKNOWN';

/** Mapa novo para evidência local, sem flexibilizar a decodificação legada. */
export function validatedPidSupportMap(messages: EcuMessage[], base: number): Set<number> | null {
  const positives = messages.filter((m) => m.data[0] === 0x41 && m.data[1] === base);
  if (
    !positives.length ||
    positives.length !== messages.length ||
    positives.some(
      (m) => m.data.length !== 6 || m.data.some((b) => !Number.isInteger(b) || b < 0 || b > 255),
    )
  )
    return null;
  const observed = new Map<string, string>();
  for (const message of positives) {
    if (message.ecu === null) continue;
    const encoded = message.data.join(',');
    if (observed.has(message.ecu) && observed.get(message.ecu) !== encoded) return null;
    observed.set(message.ecu, encoded);
  }
  return decodeSupportedPids(positives, base);
}

export function expandedSupport(id: ExpandedPidId, evidence?: PidSupportEvidence): ExpandedSupport {
  const pid = EXPANDED_PID_SPECS[id].pid;
  if (!evidence) return 'UNKNOWN';
  const base = Math.floor((pid - 1) / 32) * 32;
  if (!evidence.queriedBases.includes(base)) return 'UNKNOWN';
  return evidence.advertised.includes(pid) ? 'ADVERTISED' : 'NOT_ADVERTISED';
}

/** Exige comprimento exato mesmo com cabeçalho; rejeita respostas de múltiplas centrais divergentes. */
export function decodeExpandedPid(id: ExpandedPidId, messages: EcuMessage[]): PidReading {
  const spec = EXPANDED_PID_SPECS[id];
  const positives = messages.filter((m) => m.data[0] === 0x41 && m.data[1] === spec.pid);
  if (
    (positives.length > 0 && positives.length !== messages.length) ||
    positives.some(
      (m) =>
        m.data.length !== spec.length + 2 ||
        m.data.some((byte) => !Number.isInteger(byte) || byte < 0 || byte > 255),
    )
  ) {
    return { status: 'INVALID', detail: 'tamanho ou byte inválido', ecu: null };
  }
  // Não escolhe arbitrariamente uma central quando a resposta difere.
  if (
    positives.length > 1 &&
    positives.some((m) => m.data.join(',') !== positives[0]!.data.join(','))
  ) {
    return { status: 'INVALID', detail: 'respostas divergentes', ecu: null };
  }
  return decodePid(messages, spec);
}
