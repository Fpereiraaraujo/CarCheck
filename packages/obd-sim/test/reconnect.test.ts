import { CancelToken, LINK_TIMEOUT_MS, ObdSession } from '@carcheck/obd-core';
import { describe, expect, it } from 'vitest';

import { findScenario, flushMicrotasks, MockTransport, VirtualClock } from '../src';

/** Transporte em que cada abertura do link demora o tempo dado (Infinity: nunca responde). */
class SlowLink extends MockTransport {
  readonly opened: number[] = [];
  disconnects = 0;
  constructor(
    private readonly vclock: VirtualClock,
    private readonly delays: number[],
  ) {
    super(findScenario('sem-falhas'), vclock);
  }
  override async connect(id: string): Promise<void> {
    const n = this.opened.length;
    this.opened.push(this.vclock.now());
    const ms = this.delays[n] ?? 0;
    if (ms === Infinity) return new Promise(() => undefined);
    await new Promise<void>((r) => this.vclock.schedule(ms, r));
    return super.connect(id);
  }
  override disconnect(): Promise<void> {
    this.disconnects++;
    return super.disconnect();
  }
}

async function setup(delays: number[]) {
  const clock = new VirtualClock();
  const transport = new SlowLink(clock, delays);
  const session = new ObdSession(transport, clock);
  await clock.drive(session.scan());
  return { clock, transport, session };
}

describe('conexão com o Bluetooth lento', () => {
  it('cancelar e tentar de novo: a tentativa velha não fecha o link da nova', async () => {
    const { clock, transport, session } = await setup([8_000, 1_000]);
    const old = new CancelToken();
    const first = session.connect('sim-obdii', old);
    await clock.advance(2_000);
    old.cancel();
    const second = session.connect('sim-obdii', new CancelToken());
    const state = await clock.drive(second);
    await first;
    expect(state.step).toBe('READY');
    expect(session.state().step).toBe('READY');
    // A segunda só abriu depois de a primeira terminar.
    expect(transport.opened[1]).toBeGreaterThanOrEqual(8_000);
  });

  it('Android que nunca responde: desiste no prazo, fecha e deixa tentar de novo', async () => {
    const { clock, transport, session } = await setup([Infinity, 0]);
    const state = await clock.drive(session.connect('sim-obdii', new CancelToken()));
    expect(state).toMatchObject({ step: 'ERROR', code: 'ADAPTER_NOT_RESPONDING' });
    expect(clock.now()).toBeGreaterThanOrEqual(LINK_TIMEOUT_MS);
    expect(transport.disconnects).toBeGreaterThan(0);
    const again = await clock.drive(session.connect('sim-obdii', new CancelToken()));
    expect(again.step).toBe('READY');
  });

  it('link que abre depois do prazo é fechado, sem nada ser enviado', async () => {
    const { clock, transport, session } = await setup([LINK_TIMEOUT_MS + 5_000]);
    await clock.drive(session.connect('sim-obdii', new CancelToken()));
    const before = transport.disconnects;
    await clock.advance(10_000);
    await flushMicrotasks();
    expect(transport.disconnects).toBeGreaterThan(before);
    expect(transport.writtenLines).toEqual([]);
  });
});
