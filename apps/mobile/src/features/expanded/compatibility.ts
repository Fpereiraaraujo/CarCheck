import type { DataOrigin, PidSupportEvidence } from '@carcheck/obd-core';
import { preferences, type Preferences } from '@/preferences/preferences';
import type { Car } from '@/vehicle/vehicle';

/** Observação local, não certificação do fabricante nem autorização de comandos. */
export interface CompatibilityProfile {
  carId: string;
  make: string;
  model: string;
  year: number;
  engine: string;
  protocol: string;
  at: number;
  evidence: PidSupportEvidence;
}

const key = 'expanded.profiles';
const limit = 30;
const bases = [0, 32, 64];
function validEvidence(e: unknown): e is PidSupportEvidence {
  if (!e || typeof e !== 'object') return false;
  const p = e as PidSupportEvidence;
  return (
    Array.isArray(p.advertised) &&
    p.advertised.length <= 96 &&
    p.advertised.every((n) => Number.isInteger(n) && n > 0 && n <= 96) &&
    Array.isArray(p.queriedBases) &&
    p.queriedBases.length <= 3 &&
    p.queriedBases.includes(0) &&
    p.queriedBases.every((n) => bases.includes(n)) &&
    new Set(p.queriedBases).size === p.queriedBases.length &&
    new Set(p.advertised).size === p.advertised.length &&
    p.advertised.every((n) => p.queriedBases.includes(Math.floor((n - 1) / 32) * 32))
  );
}
function validProfile(value: unknown): value is CompatibilityProfile {
  if (!value || typeof value !== 'object') return false;
  const p = value as CompatibilityProfile;
  return (
    [p.carId, p.make, p.model, p.engine, p.protocol].every(
      (s) => typeof s === 'string' && s.trim().length > 0 && s.length <= 160,
    ) &&
    Number.isInteger(p.year) &&
    p.year >= 1996 &&
    Number.isFinite(p.at) &&
    p.at > 0 &&
    validEvidence(p.evidence)
  );
}

export function loadProfiles(store: Preferences = preferences()): CompatibilityProfile[] {
  try {
    const values: unknown = JSON.parse(store.get(key) ?? '[]');
    return Array.isArray(values) ? values.filter(validProfile).slice(0, limit) : [];
  } catch {
    return [];
  }
}

export function forCar(
  car: Car | null,
  profiles: readonly CompatibilityProfile[],
): CompatibilityProfile[] {
  if (!car) return [];
  return profiles
    .filter(
      (p) =>
        p.carId === car.id &&
        p.make === car.make &&
        p.model === car.model &&
        p.year === car.year &&
        p.engine === car.engine,
    )
    .sort((a, b) => b.at - a.at);
}

/** Persistência só por confirmação explícita da origem REAL e do carro ativo. */
export function saveProfile(
  car: Car,
  protocol: string | null,
  evidence: PidSupportEvidence | undefined,
  origin: DataOrigin,
  at: number,
  store: Preferences = preferences(),
): boolean {
  if (origin !== 'REAL' || !protocol || !evidence || car.year === null) return false;
  const p: CompatibilityProfile = {
    carId: car.id,
    make: car.make,
    model: car.model,
    year: car.year,
    engine: car.engine,
    protocol,
    at,
    evidence,
  };
  if (!validProfile(p)) return false;
  const old = loadProfiles(store);
  const next = old.filter((item) => !(forCar(car, [item]).length && item.protocol === protocol));
  const encoded = JSON.stringify([p, ...next].slice(0, limit));
  // O armazenamento nativo pode falhar silenciosamente; não anuncie um perfil salvo
  // antes de confirmar que a observação foi persistida.
  try {
    store.set(key, encoded);
    return store.get(key) === encoded;
  } catch {
    return false;
  }
}
