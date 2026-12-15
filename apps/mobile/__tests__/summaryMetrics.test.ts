import { CancelToken, ObdSession } from '@carcheck/obd-core';
import { findScenario, MockTransport, VirtualClock } from '@carcheck/obd-sim';

import { copy } from '@/copy/pt-BR';
import { summaryMetrics, systemRows } from '@/features/result/summaryMetrics';

async function resultOf(id: string) {
  const clock = new VirtualClock();
  const session = new ObdSession(new MockTransport(findScenario(id), clock), clock);
  await clock.drive(session.scan());
  await clock.drive(session.connect('sim-obdii', new CancelToken()));
  const out = await clock.drive(session.runDiagnostic(new CancelToken(), () => undefined));
  if (!out) throw new Error('sem resultado');
  return out.result;
}

const byKey = (m: ReturnType<typeof summaryMetrics>) =>
  Object.fromEntries(m.map((x) => [x.key, x])) as Record<string, (typeof m)[number]>;

describe('resumo e status dos sistemas', () => {
  it('sem falhas: nenhum código, luz apagada, autotestes 8 de 8, bateria lida', async () => {
    const m = byKey(summaryMetrics(await resultOf('sem-falhas')));
    expect(m.codes).toMatchObject({ value: copy.summary.codesNone, tone: 'ok' });
    expect(m.mil).toMatchObject({ value: copy.result.milOff, tone: 'ok' });
    expect(m.readiness).toMatchObject({ value: '8 de 8', tone: 'ok' });
    expect(m.battery?.value).toBe('14,1 V');
  });

  it('P0301: conta o código e a luz acesa', async () => {
    const m = byKey(summaryMetrics(await resultOf('falha-combustao')));
    expect(m.codes).toMatchObject({ value: '1', tone: 'attention' });
    expect(m.mil).toMatchObject({ value: copy.result.milOn, tone: 'attention' });
  });

  it('sem resposta nunca vira "nenhum" nem zero', async () => {
    const base = await resultOf('sem-falhas');
    const silent = { status: 'TIMEOUT', at: 1, origin: 'SIMULATED' } as const;
    const m = byKey(
      summaryMetrics({
        ...base,
        mil: silent,
        readiness: silent,
        batteryVoltage: silent,
        assessment: { ...base.assessment, severity: 'UNKNOWN', completeness: 'INCONCLUSIVE' },
      }),
    );
    expect(m.battery?.value).toBe(copy.summary.unknown);
    expect(m.codes?.value).toBe(copy.summary.codesUnread);
    expect(m.mil?.value).toBe(copy.summary.unknown);
    expect(m.readiness?.value).toBe(copy.summary.unknown);
  });

  it('status dos sistemas lista um por um o que não foi consultado', async () => {
    const rows = systemRows(await resultOf('sem-falhas'));
    expect(rows[0]).toMatchObject({ title: copy.summary.engine, status: copy.summary.engineNone });
    const notQueried = rows.filter((r) => r.status === copy.summary.notQueried).map((r) => r.title);
    expect(notQueried).toEqual([
      copy.systems.ABS,
      copy.systems.AIRBAG,
      copy.systems.TRANSMISSION,
      copy.systems.BODY,
    ]);
    expect(rows.every((r) => !/sem falhas|tudo certo/i.test(r.status))).toBe(true);
  });
});
