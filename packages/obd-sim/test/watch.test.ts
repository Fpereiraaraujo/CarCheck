import { CancelToken, ObdSession, WATCH_ROTATION } from '@carcheck/obd-core';
import { describe, expect, it } from 'vitest';

import { findScenario, MockTransport, VirtualClock, type SimScenario } from '../src';
import { assertAllWritesAllowed } from './helpers';

function moving(kmh: number, coolant: number): SimScenario {
  const base = findScenario('sem-falhas');
  if (!base.vehicle.reachable) throw new Error('cenário sem central');
  const [ecu] = base.vehicle.ecus;
  if (!ecu) throw new Error('sem central');
  return {
    ...base,
    vehicle: {
      ...base.vehicle,
      ecus: [{ ...ecu, values: { ...ecu.values, 0x0d: kmh, 0x0c: 2200, 0x05: coolant } }],
    },
  };
}

async function connected(scenario: SimScenario) {
  const clock = new VirtualClock();
  const transport = new MockTransport(scenario, clock);
  const session = new ObdSession(transport, clock);
  await clock.drive(session.scan());
  await clock.drive(session.connect('sim-obdii', new CancelToken()));
  return { clock, transport, session };
}

describe('monitoramento em segundo plano (ADR 0019)', () => {
  it('segue lendo com o carro andando, só modo 01 da allowlist', async () => {
    const { clock, transport, session } = await connected(moving(80, 96));
    const before = transport.writtenLines.length;
    const out = await clock.drive(session.readWatch(new CancelToken(), 0));
    expect(out?.stop).toBeNull();
    const r = out!.snapshot.readings;
    expect(r.VEHICLE_SPEED).toMatchObject({ status: 'OK', value: 80 });
    expect(r.ENGINE_RPM).toMatchObject({ status: 'OK', value: 2200 });
    expect(r.COOLANT_TEMP).toMatchObject({ status: 'OK', value: 96 });
    const sent = transport.writtenLines.slice(before);
    expect(sent.every((l) => l.startsWith('01'))).toBe(true);
    assertAllWritesAllowed(transport.writtenLines);
  });

  it('lê a luz de injeção no rodízio', async () => {
    const { clock, session } = await connected(findScenario('sem-falhas'));
    const slot = WATCH_ROTATION.indexOf('MIL');
    const out = await clock.drive(session.readWatch(new CancelToken(), slot));
    expect(out?.mil).toMatchObject({ on: false, dtcCount: 0 });
    expect(out?.snapshot.readings.COOLANT_TEMP).toBeUndefined();
  });

  it('não lê sem scanner pronto', async () => {
    const clock = new VirtualClock();
    const session = new ObdSession(new MockTransport(findScenario('sem-falhas'), clock), clock);
    expect(await session.readWatch(new CancelToken(), 0)).toBeNull();
  });
});
