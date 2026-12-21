import type { ConnectionState, DataOrigin } from '../model/types';

export type CompatibilityStatus =
  'NOT_VALIDATED' | 'LIMITED' | 'VALIDATED_IN_SCOPE' | 'INCOMPATIBLE' | 'BLOCKED';
export type EvidenceLevel = 'NONE' | 'DECLARED' | 'OBSERVED' | 'VALIDATED';
export type SafetyPhase =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'ADAPTER_CHECK'
  | 'VEHICLE_CAPABILITIES'
  | 'ACTIVE_READ_ONLY'
  | 'STOPPING'
  | 'FAULT_BLOCKED';

/** Identidade local de revisão/lote, verificada em bancada. Nome Bluetooth ou ATI não são identidade efetiva. */
export interface HardwareIdentity {
  manufacturer: string;
  model: string;
  revision: string;
  lot: string;
  firmwareFingerprint: string;
}
export interface VehicleScope {
  make: string;
  model: string;
  year: number;
  engine: string;
  transmission: string;
  protocol: string;
}

export interface CompatibilityRecord {
  hardware: HardwareIdentity;
  vehicle: VehicleScope;
  status: Exclude<CompatibilityStatus, 'NOT_VALIDATED'>;
  evidenceReference: string;
}

export interface CompatibilityResult {
  status: CompatibilityStatus;
  evidence: EvidenceLevel;
  evidenceReference?: string;
}

/** Nenhum perfil físico aprovado. Alteração exige revisão de engenharia e atualização do software. */
export const COMPATIBILITY_REGISTRY: readonly CompatibilityRecord[] = Object.freeze([]);

const hardwareKeys: readonly (keyof HardwareIdentity)[] = [
  'manufacturer',
  'model',
  'revision',
  'lot',
  'firmwareFingerprint',
];
const vehicleKeys: readonly (keyof VehicleScope)[] = [
  'make',
  'model',
  'year',
  'engine',
  'transmission',
  'protocol',
];

/** Avalia o registro exato de evidência. A função é informativa: jamais concede autorização de I/O. */
export function resolveCompatibility(
  hardware: HardwareIdentity | null,
  vehicle: VehicleScope | null,
  registry: readonly CompatibilityRecord[] = COMPATIBILITY_REGISTRY,
): CompatibilityResult {
  if (
    !hardware ||
    !vehicle ||
    !hardwareKeys.every(
      (key) => typeof hardware[key] === 'string' && hardware[key].trim().length > 0,
    ) ||
    !Number.isInteger(vehicle.year) ||
    vehicle.year < 1900 ||
    !vehicleKeys
      .filter((key) => key !== 'year')
      .every((key) => typeof vehicle[key] === 'string' && String(vehicle[key]).trim().length > 0)
  ) {
    return { status: 'NOT_VALIDATED', evidence: 'NONE' };
  }
  const matches = registry.filter(
    (record) =>
      hardwareKeys.every((key) => record.hardware[key] === hardware[key]) &&
      vehicleKeys.every((key) => record.vehicle[key] === vehicle[key]) &&
      record.evidenceReference.trim().length > 0,
  );
  if (matches.length !== 1) return { status: 'NOT_VALIDATED', evidence: 'OBSERVED' };
  const match = matches[0]!;
  return {
    status: match.status,
    evidence: 'VALIDATED',
    evidenceReference: match.evidenceReference,
  };
}

export interface SafetySessionStatus {
  phase: SafetyPhase;
  compatibility: CompatibilityResult;
  physicalBlocked: boolean;
  experimental?: boolean;
}

export function safetySessionStatus(
  connection: ConnectionState,
  origin: DataOrigin,
  stopping = false,
  experimental = false,
): SafetySessionStatus {
  const phases: Record<ConnectionState['step'], SafetyPhase> = {
    IDLE: 'DISCONNECTED',
    SCANNING: 'CONNECTING',
    DEVICE_FOUND: 'CONNECTING',
    LINK_CONNECTED: 'ADAPTER_CHECK',
    ADAPTER_RESPONDING: 'VEHICLE_CAPABILITIES',
    ECU_RESPONDING: 'VEHICLE_CAPABILITIES',
    READY: 'ACTIVE_READ_ONLY',
    ERROR: 'FAULT_BLOCKED',
  };
  const offline = origin === 'SIMULATED' || origin === 'REPLAY';
  return {
    phase: stopping ? 'STOPPING' : phases[connection.step],
    compatibility:
      offline || experimental
        ? {
            status: 'LIMITED',
            evidence:
              connection.step === 'READY' || connection.step === 'ECU_RESPONDING'
                ? 'OBSERVED'
                : connection.step === 'ADAPTER_RESPONDING'
                  ? 'DECLARED'
                  : 'NONE',
          }
        : resolveCompatibility(null, null),
    physicalBlocked: !experimental,
    ...(experimental ? { experimental: true } : {}),
  };
}
