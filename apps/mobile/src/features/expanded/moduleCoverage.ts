import type { DataOrigin, KLineProbeOutcome, ProbeOutcome, ProbeReply } from '@carcheck/obd-core';
import { preferences, type Preferences } from '@/preferences/preferences';
import type { Car } from '@/vehicle/vehicle';

const key = 'expanded.modules';
const limit = 30;
const modules = ['ABS', 'SRS', 'TCM'] as const;
const methods = ['CAN', 'KLINE'] as const;
const statuses = ['DATA', 'NEGATIVE', 'NO_DATA', 'ERROR'] as const;
export type CoverageMethod = (typeof methods)[number];
export type CoverageStatus = (typeof statuses)[number];
export type CoverageModule = (typeof modules)[number];
export interface ModuleObservation {
  module: CoverageModule;
  readings: CoverageStatus[];
}
interface VehicleIdentity {
  carId: string;
  make: string;
  model: string;
  year: number;
  engine: string;
  transmission: Car['transmission'];
  fuel: Car['fuel'];
  version: string;
}
export interface ModuleCoverage extends VehicleIdentity {
  protocol: string;
  method: CoverageMethod;
  at: number;
  observations: ModuleObservation[];
}

/** Escopo da sondagem existente (ADR 0012), não uma lista de veículos homologados. */
export function hasProbeFamily(car: Car | null): boolean {
  return Boolean(car && ['kia', 'hyundai'].includes(car.make.trim().toLowerCase()));
}
function identity(car: Car): VehicleIdentity | null {
  if (!hasProbeFamily(car) || car.year === null) return null;
  return {
    carId: car.id,
    make: car.make,
    model: car.model,
    year: car.year,
    engine: car.engine,
    transmission: car.transmission,
    fuel: car.fuel,
    version: car.version ?? '',
  };
}

function validString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= 160;
}
function validCoverage(v: unknown): v is ModuleCoverage {
  if (!v || typeof v !== 'object') return false;
  const p = v as ModuleCoverage;
  const expected = p.method === 'CAN' ? modules : ['SRS', 'ABS'];
  return (
    [p.carId, p.make, p.model, p.engine, p.protocol].every(validString) &&
    ['kia', 'hyundai'].includes(p.make.trim().toLowerCase()) &&
    Number.isInteger(p.year) &&
    p.year >= 1996 &&
    p.year <= new Date().getFullYear() + 1 &&
    [null, 'MANUAL', 'AUTOMATIC', 'CVT'].includes(p.transmission) &&
    [null, 'FLEX', 'GASOLINE', 'ETHANOL', 'DIESEL'].includes(p.fuel) &&
    typeof p.version === 'string' &&
    p.version.length <= 60 &&
    methods.includes(p.method) &&
    Number.isFinite(p.at) &&
    p.at > 0 &&
    Array.isArray(p.observations) &&
    p.observations.length === expected.length &&
    expected.every((id) => p.observations.filter((m) => m?.module === id).length === 1) &&
    p.observations.every(
      (m) =>
        Array.isArray(m.readings) &&
        m.readings.length === 2 &&
        m.readings.every((status) => statuses.includes(status)),
    )
  );
}

/** Guarda somente a natureza da resposta, nunca quadro bruto, DTC, endereço ou valor de sensor. */
function replyStatus(reply: ProbeReply | undefined): CoverageStatus {
  return reply?.kind ?? 'NO_DATA';
}
export function summarizeProbe(
  method: CoverageMethod,
  outcome: ProbeOutcome | KLineProbeOutcome | null,
): ModuleObservation[] | null {
  if (outcome?.status !== 'DONE' || !outcome.restored) return null;
  if (method === 'CAN') {
    if (!outcome.modules.every((m) => 'uds' in m && 'kwp' in m)) return null;
    return outcome.modules.map((m) => {
      const entry = m as Extract<ProbeOutcome, { status: 'DONE' }>['modules'][number];
      return { module: entry.module, readings: [replyStatus(entry.uds), replyStatus(entry.kwp)] };
    });
  }
  if (!outcome.modules.every((m) => 'init' in m && 'reads' in m)) return null;
  return outcome.modules.map((m) => {
    const entry = m as Extract<KLineProbeOutcome, { status: 'DONE' }>['modules'][number];
    const absent = entry.init === 'ERROR' ? 'ERROR' : 'NO_DATA';
    return {
      module: entry.module,
      readings:
        entry.init === 'OK'
          ? [replyStatus(entry.reads[0]), replyStatus(entry.reads[1])]
          : [absent, absent],
    };
  });
}

export function loadModuleCoverage(store: Preferences = preferences()): ModuleCoverage[] {
  try {
    const value: unknown = JSON.parse(store.get(key) ?? '[]');
    return Array.isArray(value) ? value.filter(validCoverage).slice(0, limit) : [];
  } catch {
    return [];
  }
}

export function moduleCoverageForCar(
  car: Car | null,
  records: readonly ModuleCoverage[],
): ModuleCoverage[] {
  const id = car && identity(car);
  if (!id) return [];
  return records
    .filter(
      (p) =>
        p.carId === id.carId &&
        p.make === id.make &&
        p.model === id.model &&
        p.year === id.year &&
        p.engine === id.engine &&
        p.transmission === id.transmission &&
        p.fuel === id.fuel &&
        p.version === id.version,
    )
    .sort((a, b) => b.at - a.at);
}

/** A tela deve confirmar a sessão e o carro atual antes de chamar. Nenhuma leitura é habilitada por isto. */
export function saveModuleCoverage(
  car: Car,
  protocol: string | null,
  method: CoverageMethod,
  outcome: ProbeOutcome | KLineProbeOutcome | null,
  origin: DataOrigin,
  at: number,
  store: Preferences = preferences(),
): boolean {
  if (origin !== 'REAL' || !protocol) return false;
  const id = identity(car);
  const observations = summarizeProbe(method, outcome);
  if (!id || !observations) return false;
  const record: ModuleCoverage = { ...id, protocol, method, at, observations };
  if (!validCoverage(record)) return false;
  const records = loadModuleCoverage(store);
  const previous = new Set(
    moduleCoverageForCar(car, records).filter(
      (p) => p.protocol === protocol && p.method === method,
    ),
  );
  const encoded = JSON.stringify(
    [record, ...records.filter((p) => !previous.has(p))].slice(0, limit),
  );
  try {
    store.set(key, encoded);
    return store.get(key) === encoded;
  } catch {
    return false;
  }
}
