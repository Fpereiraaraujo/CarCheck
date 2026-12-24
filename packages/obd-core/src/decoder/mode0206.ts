import type { EcuMessage } from './frames';
import { decodeDtcBytes, isPlausible, PID_SPECS, type PidSpec } from './obd';

/**
 * Decodificação dos modos 02 (quadro 00) e 06 (formato CAN), ADR 0013. Fontes: SAE J1979 /
 * ISO 15031-5 (anexo de Unit and Scaling IDs). Nada é adivinhado: resposta que não confere fica
 * de fora e unidade desconhecida fica sem número (o veredito vem dos próprios limites da central).
 */

const engineFirst = (messages: EcuMessage[]) =>
  messages.find((m) => m.ecu === '7E8' || m.ecu === '18DAF110' || m.ecu === '10') ?? messages[0];

/** Código que gerou a foto (0202 00 → 42 02 00 HH LL). "P0000" = sem foto guardada. */
export function decodeFreezeFrameDtc(messages: EcuMessage[]): string | null | 'INVALID' {
  const positives = messages.filter(
    (m) => m.data[0] === 0x42 && m.data[1] === 0x02 && m.data[2] === 0x00 && m.data.length >= 5,
  );
  const m = engineFirst(positives);
  if (!m) return 'INVALID';
  const high = m.data[3] ?? 0;
  const low = m.data[4] ?? 0;
  return high === 0 && low === 0 ? null : decodeDtcBytes(high, low);
}

/** Mapa de PIDs da foto (020000 → 42 00 00 + 4 bytes). */
export function decodeFreezeFrameSupport(messages: EcuMessage[]): Set<number> | null {
  const m = engineFirst(
    messages.filter(
      (x) => x.data[0] === 0x42 && x.data[1] === 0x00 && x.data[2] === 0x00 && x.data.length >= 7,
    ),
  );
  if (!m) return null;
  const out = new Set<number>();
  for (let i = 0; i < 4; i++) {
    const byte = m.data[3 + i] ?? 0;
    for (let bit = 0; bit < 8; bit++) if (byte & (0x80 >> bit)) out.add(i * 8 + bit + 1);
  }
  return out;
}

/** Valor de um PID da foto (42 PID 00 dados), com a mesma fórmula do modo 01. */
export function decodeFreezeFramePid(messages: EcuMessage[], spec: PidSpec): number | null {
  const m = engineFirst(
    messages.filter((x) => x.data[0] === 0x42 && x.data[1] === spec.pid && x.data[2] === 0x00),
  );
  if (!m || m.data.length < 3 + spec.length) return null;
  const value = spec.decode(m.data.slice(3, 3 + spec.length));
  return isPlausible(spec, value) ? value : null;
}

export const FREEZE_FRAME_PIDS = [
  'ENGINE_LOAD',
  'COOLANT_TEMP',
  'SHORT_FUEL_TRIM_1',
  'LONG_FUEL_TRIM_1',
  'INTAKE_PRESSURE',
  'ENGINE_RPM',
  'VEHICLE_SPEED',
  'INTAKE_AIR_TEMP',
  'THROTTLE_POS',
] as const satisfies readonly (keyof typeof PID_SPECS)[];

export type FreezeFramePid = (typeof FREEZE_FRAME_PIDS)[number];

// ---------- Modo 06 ----------

/** Mapa de MIDs suportados (06 base → 46 base + 4 bytes). */
export function decodeSupportedMids(messages: EcuMessage[], base: number): Set<number> | null {
  const m = engineFirst(
    messages.filter((x) => x.data[0] === 0x46 && x.data[1] === base && x.data.length >= 6),
  );
  if (!m) return null;
  const out = new Set<number>();
  for (let i = 0; i < 4; i++) {
    const byte = m.data[2 + i] ?? 0;
    for (let bit = 0; bit < 8; bit++) if (byte & (0x80 >> bit)) out.add(base + i * 8 + bit + 1);
  }
  return out;
}

export type TestUnit =
  | 'none'
  | 'rpm'
  | 'km/h'
  | 'mV'
  | 'V'
  | 'ms'
  | 's'
  | 'ohm'
  | 'celsius'
  | 'degree'
  | 'count'
  | 'km'
  | 'g/s'
  | 'percent';

/** Só os Unit and Scaling IDs conferidos na tabela; o resto fica sem número na tela. */
const UASID: Record<number, { unit: TestUnit; scale: number; offset?: number }> = {
  0x01: { unit: 'none', scale: 1 },
  0x02: { unit: 'none', scale: 0.1 },
  0x03: { unit: 'none', scale: 0.01 },
  0x04: { unit: 'none', scale: 0.001 },
  0x07: { unit: 'rpm', scale: 0.25 },
  0x09: { unit: 'km/h', scale: 1 },
  0x0a: { unit: 'mV', scale: 0.122 },
  0x0b: { unit: 'V', scale: 0.001 },
  0x0c: { unit: 'V', scale: 0.01 },
  0x10: { unit: 'ms', scale: 1 },
  0x12: { unit: 's', scale: 1 },
  0x14: { unit: 'ohm', scale: 1 },
  0x16: { unit: 'celsius', scale: 0.1, offset: -40 },
  0x1c: { unit: 'degree', scale: 0.01 },
  0x24: { unit: 'count', scale: 1 },
  0x25: { unit: 'km', scale: 1 },
  0x27: { unit: 'g/s', scale: 0.01 },
  0x2f: { unit: 'percent', scale: 0.01 },
  0x81: { unit: 'none', scale: 1 },
  0x82: { unit: 'none', scale: 0.1 },
  0x83: { unit: 'none', scale: 0.01 },
  0x84: { unit: 'none', scale: 0.001 },
  0x8a: { unit: 'mV', scale: 0.122 },
  0x8b: { unit: 'V', scale: 0.001 },
  0x96: { unit: 'celsius', scale: 0.1 },
  0x9c: { unit: 'degree', scale: 0.01 },
  0xaf: { unit: 'percent', scale: 0.01 },
};

export interface MonitorTestResult {
  mid: number;
  tid: number;
  uasid: number;
  /** Dentro dos limites da própria central (comparado no valor bruto, sem escala). */
  passed: boolean;
  /** Valores em unidade de engenharia; null quando a unidade não é conhecida. */
  value: number | null;
  min: number | null;
  max: number | null;
  unit: TestUnit | null;
  raw: string;
}

const hex = (bytes: number[]) =>
  bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');

/**
 * Resultados de um MID no formato CAN: 46 seguido de registros de 9 bytes
 * (MID, TID, UASID, valor, mínimo, máximo; 2 bytes cada número). IDs 0x80+ são com sinal.
 * Retorna null se a resposta não tiver o formato (ex.: protocolo antigo).
 */
export function decodeMonitorTests(
  messages: EcuMessage[],
  mid: number,
): MonitorTestResult[] | null {
  const m = engineFirst(messages.filter((x) => x.data[0] === 0x46 && x.data[1] === mid));
  if (!m) return null;
  const body = m.data.slice(1);
  if (body.length === 0 || body.length % 9 !== 0) return null;
  const out: MonitorTestResult[] = [];
  for (let i = 0; i < body.length; i += 9) {
    const r = body.slice(i, i + 9);
    if (r[0] !== mid) return null;
    const tid = r[1] ?? 0;
    const uasid = r[2] ?? 0;
    const signed = uasid >= 0x80;
    const word = (hi: number | undefined, lo: number | undefined) => {
      const n = ((hi ?? 0) << 8) | (lo ?? 0);
      return signed && n >= 0x8000 ? n - 0x10000 : n;
    };
    const v = word(r[3], r[4]);
    const min = word(r[5], r[6]);
    const max = word(r[7], r[8]);
    const scaling = UASID[uasid];
    const eng = (n: number) =>
      scaling ? Math.round((n * scaling.scale + (scaling.offset ?? 0)) * 1000) / 1000 : null;
    out.push({
      mid,
      tid,
      uasid,
      passed: v >= min && v <= max,
      value: eng(v),
      min: eng(min),
      max: eng(max),
      unit: scaling?.unit ?? null,
      raw: hex(r),
    });
  }
  return out;
}
