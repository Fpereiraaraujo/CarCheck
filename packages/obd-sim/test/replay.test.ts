import { CancelToken, ObdSession } from '@carcheck/obd-core';
import { describe, expect, it } from 'vitest';

import { findScenario, MockTransport, ReplayTransport, TraceRecorder, VirtualClock } from '../src';
import { assertAllWritesAllowed } from './helpers';

describe('ReplayTransport e formato de trace', () => {
  it('grava uma sessão simulada e reproduz com origem REPLAY e o mesmo resultado', async () => {
    const clock = new VirtualClock();
    const recorder = new TraceRecorder(
      new MockTransport(findScenario('falha-combustao'), clock),
      clock,
    );
    const session = new ObdSession(recorder, clock);
    await clock.drive(session.scan());
    await clock.drive(session.connect('sim-obdii', new CancelToken()));
    const original = await clock.drive(session.runDiagnostic(new CancelToken(), () => undefined));
    const trace = recorder.toTrace(
      { id: 'sim-obdii', name: 'OBDII (simulado)' },
      'trace sintético M2',
    );

    expect(trace.format).toBe('carcheck-trace');
    assertAllWritesAllowed(trace.steps.map((s) => s.tx));

    const clock2 = new VirtualClock();
    const replay = new ReplayTransport(JSON.parse(JSON.stringify(trace)), clock2);
    const session2 = new ObdSession(replay, clock2);
    await clock2.drive(session2.scan());
    expect(trace.device).toEqual({ id: 'scanner', name: 'scanner' });
    await clock2.drive(session2.connect(trace.device.id, new CancelToken()));
    const replayed = await clock2.drive(session2.runDiagnostic(new CancelToken(), () => undefined));

    expect(replay.mismatches).toEqual([]);
    expect(replayed?.result.origin).toBe('REPLAY');
    expect(replayed?.result.assessment).toEqual(original?.result.assessment);
    expect(replayed?.result.dtcs).toEqual(original?.result.dtcs);
  });

  it('linha diferente da gravada é registrada como divergência', async () => {
    const clock = new VirtualClock();
    const replay = new ReplayTransport(
      {
        format: 'carcheck-trace',
        version: 1,
        device: { id: 'x', name: 'x' },
        note: '',
        steps: [{ tx: 'ATZ', rx: [] }],
      },
      clock,
    );
    await replay.connect('x');
    await replay.write(Uint8Array.from('ATI\r', (c) => c.charCodeAt(0)));
    expect(replay.mismatches).toHaveLength(1);
  });

  it('aparelho diferente do gravado é recusado', async () => {
    const replay = new ReplayTransport(
      { format: 'carcheck-trace', version: 1, device: { id: 'x', name: 'x' }, note: '', steps: [] },
      new VirtualClock(),
    );
    await expect(replay.connect('y')).rejects.toMatchObject({ code: 'ADAPTER_INCOMPATIBLE' });
  });
});
