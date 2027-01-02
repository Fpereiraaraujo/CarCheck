import { CancelToken, EXPANDED_PID_IDS, ObdSession, expandedSupport } from '@carcheck/obd-core';
import { describe, expect, it } from 'vitest';
import { findScenario, MockTransport, VirtualClock, type SimScenario } from '../src';

async function ready(id: string, speed?: number, mutate?: (scenario: SimScenario) => void) {
  const clock = new VirtualClock();
  const scenario = structuredClone(findScenario(id));
  if (scenario.vehicle.reachable && speed !== undefined) {
    for (const ecu of scenario.vehicle.ecus) ecu.values[0x0d] = speed;
  }
  mutate?.(scenario);
  const transport = new MockTransport(scenario, clock);
  const session = new ObdSession(transport, clock);
  await clock.drive(session.scan());
  const connection = await clock.drive(session.connect('sim-obdii', new CancelToken()));
  expect(connection.step).toBe('READY');
  return { clock, transport, session, connection };
}

describe('diagnóstico expandido no carro virtual', () => {
  it('anuncia todos os parâmetros e lê um de cada vez após confirmar zero km/h', async () => {
    const { clock, session, transport, connection } = await ready('diagnostico-expandido');
    expect(connection.step).toBe('READY');
    if (connection.step !== 'READY') throw new Error('conexão');
    for (const id of EXPANDED_PID_IDS) {
      expect(expandedSupport(id, connection.capabilities.pidSupport)).toBe('ADVERTISED');
      expect(connection.capabilities.expandedPilot?.candidateIds).toContain(id);
      const before = transport.writtenLines.length;
      const out = await clock.drive(session.readExpanded(new CancelToken(), id));
      expect(out).toMatchObject({
        status: 'DONE',
        id,
        reading: { status: 'OK', origin: 'SIMULATED' },
      });
      const sent = transport.writtenLines.slice(before);
      expect(sent).toHaveLength(3);
      expect(sent[2]).toBe('010D');
      expect(sent[0]).toBe('010D');
    }
  });
  it('não consulta PID não anunciado, nem faz leitura expandida com velocidade positiva', async () => {
    const normal = await ready('sem-falhas');
    const before = normal.transport.writtenLines.length;
    expect(
      await normal.clock.drive(normal.session.readExpanded(new CancelToken(), 'ENGINE_OIL_TEMP')),
    ).toMatchObject({ status: 'DONE', reading: { status: 'UNSUPPORTED' } });
    expect(normal.transport.writtenLines.slice(before)).toEqual([]);
    const moving = await ready('diagnostico-expandido', 1);
    const start = moving.transport.writtenLines.length;
    expect(
      await moving.clock.drive(moving.session.readExpanded(new CancelToken(), 'ENGINE_OIL_TEMP')),
    ).toEqual({ status: 'MOVING' });
    expect(moving.transport.writtenLines.slice(start)).toEqual(['010D']);
  });
});

describe('bloqueios do piloto conservador (somente simulador)', () => {
  it('não envia consulta expandida sem cabeçalhos', async () => {
    const env = await ready('diagnostico-expandido', 0, (scenario) => {
      scenario.adapter.understandsHeaders = false;
    });
    const start = env.transport.writtenLines.length;
    expect(
      await env.clock.drive(env.session.readExpanded(new CancelToken(), 'ENGINE_OIL_TEMP')),
    ).toEqual({ status: 'PILOT_INELIGIBLE' });
    expect(env.transport.writtenLines.slice(start)).toEqual([]);
  });
  it('ADR 0104: com o câmbio respondendo junto, lê a central do motor; se ele anda, recusa', async () => {
    for (const gearboxSpeed of [0, 5]) {
      const env = await ready('diagnostico-expandido', 0, (scenario) => {
        if (!scenario.vehicle.reachable) return;
        const gearbox = structuredClone(scenario.vehicle.ecus[0]!);
        gearbox.values[0x0d] = gearboxSpeed;
        gearbox.values[0x5c] = 60;
        scenario.vehicle.ecus.push({ ...gearbox, address: '7E9' });
      });
      const start = env.transport.writtenLines.length;
      const out = await env.clock.drive(
        env.session.readExpanded(new CancelToken(), 'ENGINE_OIL_TEMP'),
      );
      if (gearboxSpeed === 0)
        expect(out).toMatchObject({ status: 'DONE', reading: { status: 'OK', value: 88 } });
      else {
        expect(out).toEqual({ status: 'MOVING' });
        expect(env.transport.writtenLines.slice(start)).toEqual(['010D']);
      }
    }
  });
  it('ADR 0104: no scanner real, só depois de liberar, e nunca na loja nem na compra', async () => {
    const run = async (prepare: (s: ObdSession) => void) => {
      const clock = new VirtualClock();
      const transport = new MockTransport(findScenario('diagnostico-expandido'), clock);
      Object.defineProperty(transport, 'origin', { value: 'REAL' });
      const session = new ObdSession(transport, clock);
      prepare(session);
      await clock.drive(session.scan());
      await clock.drive(session.connect('sim-obdii', new CancelToken()));
      const start = transport.writtenLines.length;
      const out = await clock.drive(session.readExpanded(new CancelToken(), 'ENGINE_OIL_TEMP'));
      return { out, sent: transport.writtenLines.slice(start) };
    };
    const allowed = await run((s) => s.allowExpandedReal());
    expect(allowed.out).toMatchObject({
      status: 'DONE',
      reading: { status: 'OK', value: 88, origin: 'REAL' },
    });
    expect(allowed.sent).toEqual(['010D', '015C', '010D']);
    const refused = { out: { status: 'REVIEW_REQUIRED' }, sent: [] };
    expect(await run(() => undefined)).toEqual(refused);
    expect(
      await run((s) => {
        s.allowExpandedReal();
        s.blockModules();
      }),
    ).toEqual(refused);
    expect(
      await run((s) => {
        s.allowExpandedReal();
        s.restrictToPurchaseReadOnly();
      }),
    ).toEqual({ out: null, sent: [] });
  });
  it('descarta a amostra quando o carro virtual começa a andar após a consulta', async () => {
    let reads = 0;
    const env = await ready('diagnostico-expandido', undefined, (scenario) => {
      if (scenario.vehicle.reachable)
        scenario.vehicle.ecus[0]!.values[0x0d] = () => (reads++ === 0 ? 0 : 1);
    });
    const start = env.transport.writtenLines.length;
    expect(
      await env.clock.drive(env.session.readExpanded(new CancelToken(), 'ENGINE_OIL_TEMP')),
    ).toEqual({ status: 'MOVING' });
    expect(env.transport.writtenLines.slice(start)).toEqual(['010D', '015C', '010D']);
  });
  it('bloqueia resposta de velocidade de outro endereço mesmo se indicar zero', async () => {
    const env = await ready('diagnostico-expandido', 0, (scenario) => {
      scenario.faults = [
        { command: '010D', fault: { kind: 'RAW', lines: ['7E9 03 41 0D 00 00 00 00 00'] } },
      ];
    });
    const start = env.transport.writtenLines.length;
    expect(
      await env.clock.drive(env.session.readExpanded(new CancelToken(), 'ENGINE_OIL_TEMP')),
    ).toEqual({ status: 'SPEED_UNKNOWN' });
    expect(env.transport.writtenLines.slice(start)).toEqual(['010D']);
  });
});
