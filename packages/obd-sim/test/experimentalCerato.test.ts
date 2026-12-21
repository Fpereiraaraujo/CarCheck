import { describe, expect, it } from 'vitest';
import { CancelToken, CommandPolicy, ExperimentalReadAccess, ObdSession } from '@carcheck/obd-core';
import { findScenario, MockTransport, VirtualClock } from '../src';

describe('piloto Cerato experimental', () => {
  it('não libera sessão de leitura quando velocidade zero não pode ser confirmada', async () => {
    const clock = new VirtualClock();
    const transport = new MockTransport(findScenario('sem-velocidade'), clock);
    const access = new ExperimentalReadAccess(() => true);
    Object.defineProperty(transport, 'origin', { value: 'REAL' });
    Object.defineProperty(transport, 'physicalReadAccess', { value: access });
    const session = new ObdSession(transport, clock);
    expect(session.authorizeExperimentalRead()).toBe(true);
    await clock.drive(session.scan());
    const result = await clock.drive(session.connect('sim-obdii', new CancelToken()));
    expect(result).toMatchObject({ step: 'ERROR', code: 'VEHICLE_NOT_STATIONARY' });
    expect(access.allowed).toBe(false);
    const before = transport.writtenLines.length;
    expect(await session.runDiagnostic(new CancelToken(), () => undefined)).toBeNull();
    expect(transport.writtenLines).toHaveLength(before);
  });

  it('exige autorização local, confirma velocidade zero e mantém operações de alteração bloqueadas', async () => {
    const clock = new VirtualClock();
    const transport = new MockTransport(findScenario('sem-falhas'), clock);
    const access = new ExperimentalReadAccess(() => true);
    Object.defineProperty(transport, 'origin', { value: 'REAL' });
    Object.defineProperty(transport, 'physicalReadAccess', { value: access });
    const session = new ObdSession(transport, clock);
    expect(await session.scan()).toEqual([]);
    expect(session.authorizeExperimentalRead()).toBe(true);
    await clock.drive(session.scan());
    expect(await clock.drive(session.connect('sim-obdii', new CancelToken()))).toMatchObject({
      step: 'READY',
    });
    expect(transport.writtenLines).toContain('010D');
    const result = await clock.drive(session.runDiagnostic(new CancelToken(), () => undefined));
    expect(result?.result.origin).toBe('REAL');
    expect(await session.clearTroubleCodes(new CancelToken())).toBeNull();
    expect(await session.probeModules(new CancelToken())).toBeNull();
    expect(await session.readTripSample(new CancelToken())).toBeNull();
    expect(transport.writtenLines.every((line) => CommandPolicy.isAllowedLine(line))).toBe(true);
    expect(transport.writtenLines).not.toContain('04');
    await clock.drive(session.disconnect());
    expect(access.allowed).toBe(false);
  });
});
