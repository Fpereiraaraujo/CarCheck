import { CancelToken, ObdSession } from '@carcheck/obd-core';
import { describe, expect, it } from 'vitest';

import { findScenario, MockTransport, VirtualClock, type SimScenario } from '../src';
import { assertAllWritesAllowed } from './helpers';

async function ready(scenario: SimScenario) {
  const clock = new VirtualClock();
  const transport = new MockTransport(scenario, clock);
  const session = new ObdSession(transport, clock);
  await clock.drive(session.scan());
  await clock.drive(session.connect('sim-obdii', new CancelToken()));
  return { clock, transport, session };
}

describe('foto da falha (modo 02, ADR 0013)', () => {
  it('lê o código e só os PIDs que a central guardou, tudo da allowlist', async () => {
    const { clock, transport, session } = await ready(findScenario('apagar-codigos'));
    const out = await clock.drive(session.readFreezeFrame(new CancelToken()));
    expect(out).toMatchObject({ status: 'DONE', dtc: 'P0301', origin: 'SIMULATED' });
    if (out?.status !== 'DONE') throw new Error('sem foto');
    expect(out.values.ENGINE_RPM).toBe(2350);
    expect(out.values.COOLANT_TEMP).toBe(88);
    expect(out.values.VEHICLE_SPEED).toBe(64);
    expect(transport.writtenLines.filter((l) => l.startsWith('02'))).toHaveLength(11);
    assertAllWritesAllowed(transport.writtenLines);
  });

  it('bloqueio da limpeza mantém a foto da falha', async () => {
    const { clock, session } = await ready(findScenario('apagar-codigos'));
    await clock.drive(session.clearTroubleCodes(new CancelToken()));
    const out = await clock.drive(session.readFreezeFrame(new CancelToken()));
    expect(out).toMatchObject({ status: 'DONE', dtc: 'P0301' });
  });

  it('central que não responde ao 02', async () => {
    const { clock, session } = await ready(findScenario('sem-falhas'));
    expect(await clock.drive(session.readFreezeFrame(new CancelToken()))).toMatchObject({
      status: 'UNSUPPORTED',
    });
  });
});

describe('testes da central (modo 06, ADR 0013)', () => {
  it('confere que está parado, lê o mapa e só os MIDs suportados da lista', async () => {
    const { clock, transport, session } = await ready(findScenario('apagar-codigos'));
    const before = transport.writtenLines.length;
    const out = await clock.drive(session.readMonitorTests(new CancelToken()));
    expect(out).toMatchObject({ status: 'DONE', unreadable: 0 });
    if (out?.status !== 'DONE') throw new Error('sem testes');
    expect(transport.writtenLines.slice(before)).toEqual([
      '010D',
      '0600',
      '0620',
      '0640',
      '0660',
      '0680',
      '06A0',
      '0601',
      '0621',
      '06A2',
      '06A3',
    ]);
    const misfire1 = out.tests.find((t) => t.mid === 0xa2);
    expect(misfire1).toMatchObject({ passed: false, value: 42, max: 30, unit: 'count' });
    expect(out.tests.find((t) => t.mid === 0x01)).toMatchObject({ passed: true, unit: 'mV' });
    assertAllWritesAllowed(transport.writtenLines);
  });

  it('catalisador fora do limite sem código', async () => {
    const { clock, session } = await ready(findScenario('catalisador-limite'));
    const out = await clock.drive(session.readMonitorTests(new CancelToken()));
    if (out?.status !== 'DONE') throw new Error('sem testes');
    expect(out.tests.filter((t) => !t.passed).map((t) => t.mid)).toEqual([0x21]);
  });

  it('andando: não pede nada do modo 06', async () => {
    const base = findScenario('apagar-codigos');
    if (!base.vehicle.reachable) throw new Error('cenário sem central');
    const [ecu] = base.vehicle.ecus;
    if (!ecu) throw new Error('sem central');
    const moving: SimScenario = {
      ...base,
      vehicle: { ...base.vehicle, ecus: [{ ...ecu, values: { ...ecu.values, 0x0d: 40 } }] },
    };
    const { clock, transport, session } = await ready(moving);
    const out = await clock.drive(session.readMonitorTests(new CancelToken()));
    expect(out).toEqual({ status: 'MOVING', speedKmh: 40 });
    expect(transport.writtenLines.some((l) => l.startsWith('06'))).toBe(false);
  });
});
