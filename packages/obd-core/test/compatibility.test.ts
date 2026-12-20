import { describe, expect, it } from 'vitest';
import {
  assertPhysicalObdAllowed,
  COMPATIBILITY_REGISTRY,
  resolveCompatibility,
  safetySessionStatus,
  type CompatibilityRecord,
  type HardwareIdentity,
  type VehicleScope,
} from '../src';

const hardware: HardwareIdentity = {
  manufacturer: 'teste',
  model: 'adaptador',
  revision: 'A',
  lot: 'L1',
  firmwareFingerprint: 'digest-local',
};
const vehicle: VehicleScope = {
  make: 'Kia',
  model: 'Cerato',
  year: 2011,
  engine: '1.6',
  transmission: 'AT',
  protocol: 'CAN11',
};
const record: CompatibilityRecord = {
  hardware,
  vehicle,
  status: 'VALIDATED_IN_SCOPE',
  evidenceReference: 'ensaio fictício',
};

describe('registro de compatibilidade Safety Engine', () => {
  it('não contém perfil aprovado e identidade incompleta não é presumida', () => {
    expect(COMPATIBILITY_REGISTRY).toHaveLength(0);
    expect(resolveCompatibility(hardware, vehicle)).toEqual({
      status: 'NOT_VALIDATED',
      evidence: 'OBSERVED',
    });
    expect(resolveCompatibility({ ...hardware, lot: '' }, vehicle, [record]).status).toBe(
      'NOT_VALIDATED',
    );
  });
  it('exige escopo exato e registro não ambíguo, mas não libera transmissão', () => {
    expect(resolveCompatibility(hardware, vehicle, [record]).status).toBe('VALIDATED_IN_SCOPE');
    expect(resolveCompatibility({ ...hardware, revision: 'B' }, vehicle, [record]).status).toBe(
      'NOT_VALIDATED',
    );
    expect(
      resolveCompatibility({ ...hardware, firmwareFingerprint: 'outro' }, vehicle, [record]).status,
    ).toBe('NOT_VALIDATED');
    expect(
      resolveCompatibility(hardware, { ...vehicle, transmission: 'MT' }, [record]).status,
    ).toBe('NOT_VALIDATED');
    expect(resolveCompatibility(hardware, vehicle, [record, record]).status).toBe('NOT_VALIDATED');
    expect(() => assertPhysicalObdAllowed()).toThrow();
  });
  it('estado físico bloqueado mantém causa explícita e offline é limitado', () => {
    expect(
      safetySessionStatus(
        { step: 'ERROR', code: 'ADAPTER_NOT_VALIDATED', recoverable: false },
        'REAL',
      ),
    ).toMatchObject({
      phase: 'FAULT_BLOCKED',
      compatibility: { status: 'NOT_VALIDATED' },
      physicalBlocked: true,
    });
    expect(safetySessionStatus({ step: 'IDLE' }, 'SIMULATED', true)).toMatchObject({
      phase: 'STOPPING',
      compatibility: { status: 'LIMITED' },
    });
  });
});
