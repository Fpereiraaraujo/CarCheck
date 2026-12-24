import type {
  DtcState,
  ReadinessMonitor,
  ReadinessMonitorId,
  ReadinessReport,
  TroubleCode,
  Unit,
  ValueKind,
} from '../model/types';
import type { EcuMessage } from './frames';

/**
 * Decodificação dos modos 01, 03, 07 e 0A. Fórmulas da SAE J1979 / ISO 15031-5
 * (fontes em docs/hardware/elm327-comandos.md). Nenhuma função inventa valor: resposta que
 * não confere vira INVALID.
 */

export const NEGATIVE_RESPONSE = 0x7f;

export interface PidSpec {
  pid: number;
  length: number;
  unit: Unit;
  kind: ValueKind;
  decode: (bytes: number[]) => number;
  /**
   * Faixa possível na vida real, bem larga. Fora dela é byte estragado ou sensor desligado
   * (00 e FF), não medida: vira INVALID em vez de número na tela (ADR 0026).
   */
  range?: readonly [min: number, max: number];
}

export function isPlausible(spec: PidSpec, value: number): boolean {
  return !spec.range || (value >= spec.range[0] && value <= spec.range[1]);
}

const a = (b: number[]) => b[0] ?? 0;
const ab = (b: number[]) => 256 * (b[0] ?? 0) + (b[1] ?? 0);

/** PIDs do modo 01 na allowlist (ADR 0004). */
export const PID_SPECS = {
  /** 0x04 Carga calculada do motor: A × 100 / 255 (%). */
  ENGINE_LOAD: {
    pid: 0x04,
    length: 1,
    unit: 'percent',
    kind: 'CALCULATED',
    decode: (b) => (a(b) * 100) / 255,
  },
  /** 0x05 Temperatura do líquido de arrefecimento: A − 40 (°C). */
  COOLANT_TEMP: {
    pid: 0x05,
    length: 1,
    unit: 'celsius',
    kind: 'MEASURED',
    decode: (b) => a(b) - 40,
    range: [-39, 200],
  },
  /** 0x0C Rotação do motor: (256A + B) / 4 (rpm). */
  ENGINE_RPM: {
    pid: 0x0c,
    length: 2,
    unit: 'rpm',
    kind: 'MEASURED',
    decode: (b) => ab(b) / 4,
    range: [0, 12_000],
  },
  /** 0x0D Velocidade do veículo: A (km/h). */
  VEHICLE_SPEED: {
    pid: 0x0d,
    length: 1,
    unit: 'km/h',
    kind: 'MEASURED',
    decode: a,
    range: [0, 254],
  },
  /** 0x11 Posição absoluta da borboleta: A × 100 / 255 (%). */
  THROTTLE_POS: {
    pid: 0x11,
    length: 1,
    unit: 'percent',
    kind: 'MEASURED',
    decode: (b) => (a(b) * 100) / 255,
  },
  /** 0x42 Tensão do módulo de controle: (256A + B) / 1000 (V). */
  CONTROL_MODULE_VOLTAGE: {
    pid: 0x42,
    length: 2,
    unit: 'volt',
    kind: 'MEASURED',
    decode: (b) => ab(b) / 1000,
    range: [4, 36],
  },
  /** 0x21 Distância percorrida com a luz da injeção acesa: 256A + B (km). ADR 0009. */
  DISTANCE_WITH_MIL: { pid: 0x21, length: 2, unit: 'km', kind: 'MEASURED', decode: ab },
  /** 0x31 Distância desde que os códigos foram apagados: 256A + B (km). ADR 0009. */
  DISTANCE_SINCE_CLEAR: { pid: 0x31, length: 2, unit: 'km', kind: 'MEASURED', decode: ab },
  /** 0x4E Tempo de motor ligado desde que os códigos foram apagados: 256A + B (min). ADR 0009. */
  TIME_SINCE_CLEAR: { pid: 0x4e, length: 2, unit: 'minutes', kind: 'MEASURED', decode: ab },
  // ADR 0010 (aprovada pelo Fernando em 17/12/2026): só leitura, só no Ao vivo.
  /** 0x0B Pressão absoluta no coletor de admissão: A (kPa). */
  INTAKE_PRESSURE: { pid: 0x0b, length: 1, unit: 'kpa', kind: 'MEASURED', decode: a },
  /** 0x0F Temperatura do ar de admissão: A − 40 (°C). */
  INTAKE_AIR_TEMP: {
    pid: 0x0f,
    length: 1,
    unit: 'celsius',
    kind: 'MEASURED',
    decode: (b) => a(b) - 40,
    range: [-39, 200],
  },
  /** 0x10 Fluxo de ar (MAF): (256A + B) / 100 (g/s). */
  MAF_FLOW: {
    pid: 0x10,
    length: 2,
    unit: 'g/s',
    kind: 'MEASURED',
    decode: (b) => ab(b) / 100,
    range: [0, 650],
  },
  /** 0x0E Avanço da ignição, cilindro 1: A / 2 − 64 (graus antes do PMS). */
  TIMING_ADVANCE: {
    pid: 0x0e,
    length: 1,
    unit: 'degree',
    kind: 'MEASURED',
    decode: (b) => a(b) / 2 - 64,
  },
  /** 0x06 Correção de combustível de curto prazo, banco 1: (A − 128) × 100 / 128 (%). */
  SHORT_FUEL_TRIM_1: {
    pid: 0x06,
    length: 1,
    unit: 'percent',
    kind: 'CALCULATED',
    decode: (b) => ((a(b) - 128) * 100) / 128,
  },
  /** 0x07 Correção de combustível de longo prazo, banco 1: (A − 128) × 100 / 128 (%). */
  LONG_FUEL_TRIM_1: {
    pid: 0x07,
    length: 1,
    unit: 'percent',
    kind: 'CALCULATED',
    decode: (b) => ((a(b) - 128) * 100) / 128,
  },
  /** 0x33 Pressão barométrica: A (kPa). */
  BARO_PRESSURE: {
    pid: 0x33,
    length: 1,
    unit: 'kpa',
    kind: 'MEASURED',
    decode: a,
    range: [40, 120],
  },
  /** 0x2F Nível do tanque (ADR 0014): A × 100 / 255 (%). Como o carro informa, sem calibrar. */
  FUEL_LEVEL: {
    pid: 0x2f,
    length: 1,
    unit: 'percent',
    kind: 'MEASURED',
    decode: (b) => (a(b) * 100) / 255,
  },
} as const satisfies Record<string, PidSpec>;

export type PidReading =
  | { status: 'OK'; value: number; ecu: string | null; raw: string }
  | { status: 'UNSUPPORTED' | 'REFUSED' | 'INVALID'; ecu: string | null; detail: string };

const hex = (bytes: number[]) =>
  bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');

function isNegative(message: EcuMessage, service: number): boolean {
  return message.data[0] === NEGATIVE_RESPONSE && message.data[1] === service;
}

/**
 * Negativas que dizem "isto não existe nesta central" (SAE J1979, tabela 5):
 * 11 serviço não suportado e 12 subfunção/PID não suportado. As demais (21 ocupada,
 * 22 condições não atendidas, 78 aguarde...) e a negativa truncada são recusas passageiras.
 */
const NOT_SUPPORTED_CODES: ReadonlySet<number> = new Set([0x11, 0x12]);

export type NegativeKind = 'NOT_SUPPORTED' | 'REFUSED';

export function negativeKind(message: EcuMessage, service: number): NegativeKind | null {
  if (!isNegative(message, service)) return null;
  const code = message.data[2];
  return code !== undefined && NOT_SUPPORTED_CODES.has(code) ? 'NOT_SUPPORTED' : 'REFUSED';
}

/**
 * Situação de uma resposta com várias centrais. `failed`: alguma central recusou de forma
 * passageira ou mandou algo que não é do serviço; `refusedAll`: todas recusaram.
 */
function negativesOf(
  messages: EcuMessage[],
  service: number,
  positive: (m: EcuMessage) => boolean,
) {
  // Negativa de uma central que depois respondeu (ex.: 78 "aguarde" seguido da resposta) não conta.
  const answered = new Set(
    messages
      .filter(positive)
      .map((m) => m.ecu)
      .filter((ecu) => ecu !== null),
  );
  const others = messages.filter((m) => !positive(m) && (m.ecu === null || !answered.has(m.ecu)));
  const kinds = others.map((m) => negativeKind(m, service));
  return {
    others,
    anyFailure: kinds.some((k) => k !== 'NOT_SUPPORTED'),
    allNotSupported: others.length > 0 && kinds.every((k) => k === 'NOT_SUPPORTED'),
  };
}

/** Endereço da central do motor em cada família de rede. */
export const ENGINE_ECUS: readonly string[] = ['7E8', '18DAF110', '10'];

/**
 * Escolhe a resposta da central do motor quando várias respondem: 7E8 (CAN 11 bits),
 * 18DAF110 (CAN 29 bits) ou 10 (legado). Senão, a primeira.
 */
function preferEngine<T extends { ecu: string | null }>(items: T[]): T | undefined {
  return items.find((i) => i.ecu !== null && ENGINE_ECUS.includes(i.ecu)) ?? items[0];
}

export function decodePid(messages: EcuMessage[], spec: PidSpec): PidReading {
  const positives = messages.filter((m) => m.data[0] === 0x41 && m.data[1] === spec.pid);
  const chosen = preferEngine(positives);
  if (chosen) {
    // Sem cabeçalho não há PCI nem checksum: o tamanho exato é a única conferência possível.
    const expected = 2 + spec.length;
    if (chosen.data.length < expected || (chosen.ecu === null && chosen.data.length !== expected)) {
      return {
        status: 'INVALID',
        ecu: chosen.ecu,
        detail: `tamanho não confere: ${hex(chosen.data)}`,
      };
    }
    const value = spec.decode(chosen.data.slice(2, 2 + spec.length));
    if (!isPlausible(spec, value))
      return { status: 'INVALID', ecu: chosen.ecu, detail: `fora da faixa: ${hex(chosen.data)}` };
    return { status: 'OK', value, ecu: chosen.ecu, raw: hex(chosen.data) };
  }
  const negative = messages.find((m) => isNegative(m, 0x01));
  if (negative) {
    const kind = negativeKind(negative, 0x01);
    return {
      status: kind === 'NOT_SUPPORTED' ? 'UNSUPPORTED' : 'REFUSED',
      ecu: negative.ecu,
      detail: `negativa ${hex(negative.data)}`,
    };
  }
  return { status: 'INVALID', ecu: messages[0]?.ecu ?? null, detail: 'PID não confere' };
}

/** Tabela de PIDs suportados (0100/0120/0140): cada bit liga um PID, do mais alto para o mais baixo. */
export function decodeSupportedPids(messages: EcuMessage[], basePid: number): Set<number> | null {
  const positives = messages.filter(
    (m) => m.data[0] === 0x41 && m.data[1] === basePid && m.data.length >= 6,
  );
  if (positives.length === 0) return null;
  const supported = new Set<number>();
  for (const m of positives) {
    for (let byteIndex = 0; byteIndex < 4; byteIndex++) {
      const byte = m.data[2 + byteIndex] ?? 0;
      for (let bit = 0; bit < 8; bit++) {
        if (byte & (0x80 >> bit)) supported.add(basePid + byteIndex * 8 + bit + 1);
      }
    }
  }
  return supported;
}

export interface MonitorStatus {
  partial?: true;
  milOn: boolean;
  dtcCount: number;
  /** Monitores de prontidão da central escolhida (preferência: motor). */
  readiness: ReadinessReport;
  ecu: string | null;
  raw: string;
}

/** PID 0x01: bit 7 de A = luz de injeção (MIL); bits 0–6 = quantidade de códigos confirmados. */
export function decodeMonitorStatus(
  messages: EcuMessage[],
): MonitorStatus | 'UNSUPPORTED' | 'REFUSED' | 'INVALID' {
  const positives = messages.filter((m) => m.data[0] === 0x41 && m.data[1] === 0x01);
  if (positives.length === 0) {
    const kinds = messages.map((m) => negativeKind(m, 0x01));
    if (kinds.length > 0 && kinds.every((k) => k === 'NOT_SUPPORTED')) return 'UNSUPPORTED';
    return kinds.some((k) => k !== null) ? 'REFUSED' : 'INVALID';
  }
  if (positives.some((m) => m.data.length < 6 || (m.ecu === null && m.data.length !== 6)))
    return 'INVALID';
  // MIL acesa se qualquer central disser que está acesa; códigos somados.
  const milOn = positives.some((m) => ((m.data[2] ?? 0) & 0x80) !== 0);
  const dtcCount = positives.reduce((n, m) => n + ((m.data[2] ?? 0) & 0x7f), 0);
  const chosen = preferEngine(positives);
  const partial = negativesOf(
    messages,
    0x01,
    (m) => m.data[0] === 0x41 && m.data[1] === 0x01,
  ).anyFailure;
  return {
    ...(partial ? { partial: true as const } : {}),
    milOn,
    dtcCount,
    readiness: decodeReadiness(chosen?.data ?? []),
    ecu: chosen?.ecu ?? null,
    raw: hex(chosen?.data ?? []),
  };
}

const CONTINUOUS: ReadinessMonitorId[] = ['MISFIRE', 'FUEL_SYSTEM', 'COMPONENTS'];
/** Bits 0–7 dos bytes C (suportado) e D (incompleto), SAE J1979. `null` = reservado. */
const SPARK_MONITORS: (ReadinessMonitorId | null)[] = [
  'CATALYST',
  'HEATED_CATALYST',
  'EVAP_SYSTEM',
  'SECONDARY_AIR',
  'AC_REFRIGERANT',
  'OXYGEN_SENSOR',
  'OXYGEN_SENSOR_HEATER',
  'EGR_SYSTEM',
];
const COMPRESSION_MONITORS: (ReadinessMonitorId | null)[] = [
  'NMHC_CATALYST',
  'NOX_SCR',
  null,
  'BOOST_PRESSURE',
  null,
  'EXHAUST_GAS_SENSOR',
  'PM_FILTER',
  'EGR_VVT',
];

/**
 * Bytes B–D do PID 01 (`data` inclui 41 01 A B C D). B: bits 0–2 suportado, bit 3 ignição
 * (1 = compressão), bits 4–6 incompleto. C: suportado; D: incompleto (1 = não concluído).
 */
export function decodeReadiness(data: number[]): ReadinessReport {
  const b = data[3] ?? 0;
  const c = data[4] ?? 0;
  const d = data[5] ?? 0;
  const ignition = b & 0x08 ? 'COMPRESSION' : 'SPARK';
  const monitors: ReadinessMonitor[] = [];
  CONTINUOUS.forEach((id, bit) => {
    if (b & (1 << bit))
      monitors.push({ id, continuous: true, complete: (b & (0x10 << bit)) === 0 });
  });
  const table = ignition === 'SPARK' ? SPARK_MONITORS : COMPRESSION_MONITORS;
  table.forEach((id, bit) => {
    if (id !== null && c & (1 << bit))
      monitors.push({ id, continuous: false, complete: (d & (1 << bit)) === 0 });
  });
  return { ignition, monitors };
}

const SYSTEMS = ['P', 'C', 'B', 'U'] as const;

/** Dois bytes → código: 2 bits de sistema, 2 bits do 1º dígito, 3 dígitos hexadecimais. */
export function decodeDtcBytes(high: number, low: number): string {
  const system = SYSTEMS[(high >> 6) & 0x03] ?? 'P';
  const first = (high >> 4) & 0x03;
  const rest = ((high & 0x0f) << 8) | low;
  return `${system}${first}${rest.toString(16).toUpperCase().padStart(3, '0')}`;
}

export type DtcDecode =
  | {
      status: 'OK' | 'PARTIAL';
      codes: { code: string; ecu: string | null }[];
      /** Em PARTIAL: por que a consulta não fecha (ex.: negativa 22 de outra central). */
      detail?: string;
    }
  | { status: 'UNSUPPORTED' | 'REFUSED' | 'INVALID'; detail: string };

const DTC_SERVICES: Record<DtcState, number> = { STORED: 0x03, PENDING: 0x07, PERMANENT: 0x0a };

/**
 * Modos 03/07/0A. CAN: [0x43, quantidade, pares...]. Legado: [0x43, pares...] com 3 pares por
 * linha e preenchimento 0000. Cada central é decodificada separadamente.
 */
export function decodeDtcs(
  messages: EcuMessage[],
  state: DtcState,
  family: 'CAN' | 'LEGACY',
): DtcDecode {
  const service = DTC_SERVICES[state];
  const isPositive = (m: EcuMessage) => m.data[0] === service + 0x40;
  const positives = messages.filter(isPositive);
  const { others, anyFailure, allNotSupported } = negativesOf(messages, service, isPositive);
  if (positives.length === 0) {
    if (allNotSupported) return { status: 'UNSUPPORTED', detail: 'recusa: não suportado' };
    if (others.some((m) => isNegative(m, service))) {
      return {
        status: 'REFUSED',
        detail: `negativa ${others.map((m) => hex(m.data)).join(' | ')}`,
      };
    }
    return { status: 'INVALID', detail: 'serviço não confere' };
  }
  const codes: { code: string; ecu: string | null }[] = [];
  for (const m of positives) {
    let pairs: number[];
    if (family === 'CAN') {
      const count = m.data[1];
      if (count === undefined || m.data.length < 2 + count * 2) {
        return { status: 'INVALID', detail: `quantidade não confere: ${hex(m.data)}` };
      }
      // Sobra que não é preenchimento: a quantidade está errada e há código escondido.
      if (m.data.slice(2 + count * 2).some((b) => b !== 0 && b !== 0x55 && b !== 0xaa)) {
        return { status: 'INVALID', detail: `sobram bytes: ${hex(m.data)}` };
      }
      pairs = m.data.slice(2, 2 + count * 2);
    } else {
      pairs = m.data.slice(1);
      if (pairs.length % 2 !== 0)
        return { status: 'INVALID', detail: `pares ímpares: ${hex(m.data)}` };
      // Sem cabeçalho não há checksum: a SAE J1979 fixa 3 pares por mensagem fora do CAN.
      if (m.ecu === null && pairs.length !== 6)
        return { status: 'INVALID', detail: `faltam pares: ${hex(m.data)}` };
    }
    for (let i = 0; i + 1 < pairs.length; i += 2) {
      const high = pairs[i] ?? 0;
      const low = pairs[i + 1] ?? 0;
      if (high === 0 && low === 0) continue; // preenchimento
      codes.push({ code: decodeDtcBytes(high, low), ecu: m.ecu });
    }
  }
  // Outra central recusou por motivo passageiro: mantém os códigos lidos, mas não fecha.
  if (anyFailure) {
    return {
      status: 'PARTIAL',
      codes,
      detail: `outra central: ${others.map((m) => hex(m.data)).join(' | ')}`,
    };
  }
  return { status: 'OK', codes };
}

/** Junta os códigos dos três modos, um item por código + central, com todos os estados. */
/**
 * Formato dos códigos quando a família do protocolo é desconhecida (sem ATDP e sem
 * cabeçalhos), deduzido só quando não há ambiguidade (SAE J1979):
 * - fora do CAN, a resposta dos modos 03/07/0A tem sempre 6 bytes de dados (3 pares):
 *   serviço + 6 = 7 bytes, comprimento ímpar;
 * - no CAN, serviço + quantidade + 2 bytes por código: comprimento par e igual a 2 + 2n.
 * Qualquer outra forma, ou mistura das duas, devolve null (consulta não concluída).
 */
export function dtcFamilyFromShape(
  messages: EcuMessage[],
  state: DtcState,
): 'CAN' | 'LEGACY' | null {
  const service = DTC_SERVICES[state] + 0x40;
  const positives = messages.filter((m) => m.data[0] === service);
  if (positives.length === 0) return null;
  const legacy = positives.every((m) => m.data.length === 7);
  const can = positives.every(
    (m) => m.data.length % 2 === 0 && m.data.length === 2 + 2 * (m.data[1] ?? -1),
  );
  if (legacy === can) return null;
  return legacy ? 'LEGACY' : 'CAN';
}

export function mergeDtcs(
  byState: Partial<Record<DtcState, { code: string; ecu: string | null }[]>>,
): TroubleCode[] {
  const merged = new Map<string, TroubleCode>();
  for (const state of ['STORED', 'PENDING', 'PERMANENT'] as const) {
    for (const { code, ecu } of byState[state] ?? []) {
      const key = `${ecu ?? '-'}:${code}`;
      const existing = merged.get(key);
      if (existing) {
        if (!existing.states.includes(state)) existing.states.push(state);
      } else {
        merged.set(key, { code, system: code[0] as TroubleCode['system'], states: [state], ecu });
      }
    }
  }
  return [...merged.values()];
}

/** ATRV: "12.6V" → 12.6. Qualquer outra coisa → null. */
export function parseAdapterVoltage(lines: string[]): number | null {
  const match = /^(\d{1,2}(?:\.\d{1,2})?)\s*V$/i.exec(lines[0] ?? '');
  return match ? Number(match[1]) : null;
}
