import { CancelToken, ObdSession } from '@carcheck/obd-core';
import { describe, expect, it } from 'vitest';

import { findScenario, MockTransport, VirtualClock, type SimScenario } from '../src';
import { assertAllWritesAllowed } from './helpers';

function moving(kmh: number): SimScenario {
  const base = findScenario('sem-falhas');
  if (!base.vehicle.reachable) throw new Error('cenário sem central');
  const [ecu] = base.vehicle.ecus;
  if (!ecu) throw new Error('sem central');
  return {
    ...base,
    vehicle: {
      ...base.vehicle,
      ecus: [{ ...ecu, values: { ...ecu.values, 0x0d: kmh, 0x0c: 2200, 0x0b: 45, 0x0f: 30 } }],
    },
  };
}

describe('consumo com o carro andando (ADR 0014)', () => {
  it('lê com o carro andando, só da allowlist, sem parar pela velocidade', async () => {
    const clock = new VirtualClock();
    const transport = new MockTransport(moving(60), clock);
    const session = new ObdSession(transport, clock);
    await clock.drive(session.scan());
    await clock.drive(session.connect('sim-obdii', new CancelToken()));
    const before = transport.writtenLines.length;
    const out = await clock.drive(session.readTripSample(new CancelToken()));
    expect(out?.status).toBe('OK');
    if (out?.status !== 'OK') throw new Error('sem amostra');
    expect(out.sample.values).toMatchObject({
      VEHICLE_SPEED: 60,
      ENGINE_RPM: 2200,
      INTAKE_PRESSURE: 45,
      INTAKE_AIR_TEMP: 30,
    });
    expect(out.sample.values.MAF_FLOW).toBeUndefined();
    expect(transport.writtenLines.slice(before)).not.toContain('0110');
    assertAllWritesAllowed(transport.writtenLines);
  });
});
