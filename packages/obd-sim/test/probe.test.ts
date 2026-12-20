import { CancelToken, ObdSession, PROBE_COMMANDS } from '@carcheck/obd-core';
import { describe, expect, it } from 'vitest';

import { findScenario, MockTransport, VirtualClock } from '../src';
import { assertAllWritesAllowed } from './helpers';

async function ready(id: string) {
  const clock = new VirtualClock();
  const transport = new MockTransport(findScenario(id), clock);
  const session = new ObdSession(transport, clock);
  await clock.drive(session.scan());
  await clock.drive(session.connect('sim-obdii', new CancelToken()));
  return { clock, transport, session };
}

const PROBE_TEXTS = new Set<string>(Object.values(PROBE_COMMANDS));

describe('descoberta de módulos (ADR 0012)', () => {
  it('bloqueia descoberta de ABS, SRS e câmbio e mantém leitura do motor', async () => {
    const { clock, transport, session } = await ready('modulos-kia');
    const before = transport.writtenLines.length;
    const out = await clock.drive(session.probeModules(new CancelToken()));
    expect(out).toBeNull();
    expect(transport.writtenLines.slice(before)).toEqual([]);
    // Depois da descoberta, a leitura normal do motor segue funcionando.
    const live = await clock.drive(session.readLive(new CancelToken()));
    expect(live?.snapshot.readings.ENGINE_RPM?.status).toBe('OK');
    assertAllWritesAllowed(transport.writtenLines.filter((l) => !PROBE_TEXTS.has(l)));
  });

  it('bloqueia descoberta também em carro sem módulos', async () => {
    const { clock, session } = await ready('sem-falhas');
    const out = await clock.drive(session.probeModules(new CancelToken()));
    expect(out).toBeNull();
  });
});
