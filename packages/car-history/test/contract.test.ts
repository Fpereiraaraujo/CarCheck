import { describe, expect, it } from 'vitest';

import { ENGINE_TEMPS, METRICS, REGIMES, TRIP_PROFILE_VERSION } from '../src/index';

// O que já foi gravado no celular depende destes nomes: trocar um exige formato novo.
describe('contrato do histórico', () => {
  it('nomes gravados não mudam sem trocar a versão', () => {
    expect(TRIP_PROFILE_VERSION).toBe(1);
    expect([...REGIMES, ...ENGINE_TEMPS, ...METRICS]).toEqual([
      'IDLE',
      'CRUISE_40_59',
      'CRUISE_60_79',
      'CRUISE_80_99',
      'CRUISE_100_UP',
      'OTHER',
      'COLD',
      'WARM',
      'UNKNOWN',
      'ENGINE_RPM',
      'COOLANT_TEMP',
      'CONTROL_MODULE_VOLTAGE',
      'SHORT_FUEL_TRIM_1',
      'LONG_FUEL_TRIM_1',
      'INTAKE_PRESSURE',
      'MAF_FLOW',
      'INTAKE_AIR_TEMP',
      'ENGINE_LOAD',
      'THROTTLE_POS',
    ]);
  });
});
