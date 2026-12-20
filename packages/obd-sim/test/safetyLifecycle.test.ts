import { describe, expect, it } from 'vitest';
import { CancelToken, ObdSession } from '@carcheck/obd-core';
import { OFFLINE_IDLE_TIMEOUT_MS } from '../../obd-core/src/session/ObdSession';
import { findScenario, MockTransport, VirtualClock } from '../src';

describe('ciclo de vida Safety Engine P1', () => {
  it('encerramento durante conexão cancela operação e permite nova busca deliberada', async () => {
    const clock = new VirtualClock();
    const transport = new MockTransport(findScenario('sem-falhas'), clock);
    const session = new ObdSession(transport, clock);
    await clock.drive(session.scan());
    const connecting = session.connect('sim-obdii', new CancelToken());
    await clock.advance(1);
    await clock.drive(session.disconnect());
    expect(await clock.drive(connecting)).toMatchObject({ step: 'IDLE' });
    expect(transport.writtenLines).toEqual([]);
    expect(await clock.drive(session.scan())).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'sim-obdii' })]),
    );
    expect(session.state().step).toBe('DEVICE_FOUND');
  });

  it('sessão offline ociosa desconecta e não transmite nem reconecta', async () => {
    const clock = new VirtualClock();
    const transport = new MockTransport(findScenario('sem-falhas'), clock);
    const session = new ObdSession(transport, clock);
    await clock.drive(session.scan());
    await clock.drive(session.connect('sim-obdii', new CancelToken()));
    expect(session.safetyStatus().phase).toBe('ACTIVE_READ_ONLY');
    const before = transport.writtenLines.length;
    await clock.advance(OFFLINE_IDLE_TIMEOUT_MS);
    expect(session.safetyStatus().phase).toBe('DISCONNECTED');
    await clock.advance(OFFLINE_IDLE_TIMEOUT_MS);
    expect(transport.writtenLines).toHaveLength(before);
  });
  it('resultado tardio de busca não repõe estado após desconexão', async () => {
    const clock = new VirtualClock();
    const transport = new MockTransport(findScenario('sem-falhas'), clock);
    const session = new ObdSession(transport, clock);
    let release: () => void = () => undefined;
    transport.scan = () =>
      new Promise((resolve) => {
        release = () => resolve([{ id: 'sim-obdii', name: 'sim' }]);
      });
    const pending = session.scan();
    await clock.advance(1);
    await clock.drive(session.disconnect());
    release();
    expect(await clock.drive(pending)).toEqual([]);
    expect(session.safetyStatus().phase).toBe('DISCONNECTED');
    expect(transport.writtenLines).toEqual([]);
  });
});
