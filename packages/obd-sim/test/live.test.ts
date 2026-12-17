import { CancelToken, ObdSession } from '@carcheck/obd-core';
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

describe('dados ao vivo', () => {
  it('lê as leituras suportadas, só com comandos permitidos', async () => {
    const { clock, transport, session } = await ready('sem-falhas');
    const before = transport.writtenLines.length;
    const out = await clock.drive(session.readLive(new CancelToken()));
    expect(out?.stop).toBeNull();
    expect(out?.snapshot.readings.ENGINE_RPM?.status).toBe('OK');
    expect(out?.snapshot.readings.COOLANT_TEMP).toMatchObject({ status: 'OK', value: 92 });
    expect(out?.snapshot.readings.ENGINE_RPM?.origin).toBe('SIMULATED');
    const sent = transport.writtenLines.slice(before);
    expect(sent.every((l) => l.startsWith('01'))).toBe(true);
    assertAllWritesAllowed(transport.writtenLines);
  });

  it('rodada SPEED_ONLY lê só a velocidade', async () => {
    const { clock, transport, session } = await ready('sem-falhas');
    const before = transport.writtenLines.length;
    const out = await clock.drive(session.readLive(new CancelToken(), 'SPEED_ONLY'));
    expect(out?.stop).toBeNull();
    expect(transport.writtenLines.slice(before)).toEqual(['010D']);
    expect(Object.keys(out?.snapshot.readings ?? {})).toEqual(['VEHICLE_SPEED']);
  });

  it('rodada curta: velocidade, rotação e uma leitura lenta em rodízio', async () => {
    const { clock, transport, session } = await ready('sem-falhas');
    const seen: string[][] = [];
    for (let slow = 0; slow < 5; slow++) {
      const before = transport.writtenLines.length;
      const out = await clock.drive(session.readLive(new CancelToken(), { slow }));
      expect(out?.stop).toBeNull();
      const sent = transport.writtenLines.slice(before);
      expect(sent.slice(0, 2)).toEqual(['010D', '010C']);
      expect(sent).toHaveLength(3);
      seen.push(sent);
    }
    // Volta ao começo depois da última leitura lenta suportada.
    expect(seen[4]).toEqual(seen[0]);
    expect(new Set(seen.map((s) => s[2])).size).toBeGreaterThan(1);
    assertAllWritesAllowed(transport.writtenLines);
  });

  it('ADR 0010: extras entram no rodízio só quando pedidos e só se o carro tem', async () => {
    const { clock, transport, session } = await ready('sem-falhas');
    const rotation = ['COOLANT_TEMP', 'INTAKE_AIR_TEMP', 'MAF_FLOW', 'INTAKE_PRESSURE'] as const;
    const sent: string[] = [];
    const values: Record<string, unknown> = {};
    for (let slow = 0; slow < 3; slow++) {
      const before = transport.writtenLines.length;
      const out = await clock.drive(session.readLive(new CancelToken(), { slow, rotation }));
      expect(out?.stop).toBeNull();
      sent.push(...transport.writtenLines.slice(before));
      Object.assign(values, out?.snapshot.readings);
    }
    // MAF (0110) não está na tabela de suportados deste carro: nunca é pedido.
    expect(sent).not.toContain('0110');
    expect(sent).toEqual(expect.arrayContaining(['0105', '010F', '010B']));
    expect(values.INTAKE_AIR_TEMP).toMatchObject({ status: 'OK', value: 30, unit: 'celsius' });
    expect(values.INTAKE_PRESSURE).toMatchObject({ status: 'OK', value: 35, unit: 'kpa' });
    // Sem pedido, a rodada FULL continua só com os 6 sensores de antes.
    const before = transport.writtenLines.length;
    await clock.drive(session.readLive(new CancelToken()));
    expect(transport.writtenLines.slice(before).some((l) => ['010F', '010B'].includes(l))).toBe(
      false,
    );
    assertAllWritesAllowed(transport.writtenLines);
  });

  it('cenário sem-velocidade: para antes de ler qualquer outro PID', async () => {
    const { clock, transport, session } = await ready('sem-velocidade');
    const before = transport.writtenLines.length;
    const out = await clock.drive(session.readLive(new CancelToken()));
    expect(out?.stop).toBe('SPEED_UNAVAILABLE');
    expect(transport.writtenLines.slice(before)).toEqual([]); // 0D não suportado: nem pergunta
    expect(session.state().step).toBe('READY');
  });

  it('sensor que não responde vira status, nunca zero', async () => {
    const { clock, session } = await ready('sensores-indisponiveis');
    const out = await clock.drive(session.readLive(new CancelToken()));
    const statuses = Object.values(out?.snapshot.readings ?? {}).map((r) => r.status);
    expect(statuses.some((s) => s !== 'OK')).toBe(true);
    for (const r of Object.values(out?.snapshot.readings ?? {})) {
      if (r.status !== 'OK') expect('value' in r).toBe(false);
    }
  });

  it('cancelar para no meio e não escreve mais nada', async () => {
    const { clock, transport, session } = await ready('sem-falhas');
    const token = new CancelToken();
    const p = session.readLive(token);
    await clock.advance(30);
    token.cancel();
    const out = await clock.drive(p);
    expect(out?.stop).toBe('CANCELLED');
    const writes = transport.writtenLines.length;
    await clock.advance(5000);
    expect(transport.writtenLines.length).toBe(writes);
  });

  it('não roda junto com outra leitura nem antes de conectar', async () => {
    const { clock, session } = await ready('sem-falhas');
    const first = session.readLive(new CancelToken());
    expect(await session.readLive(new CancelToken())).toBeNull();
    expect(await session.runDiagnostic(new CancelToken(), () => undefined)).toBeNull();
    await clock.drive(first);
    const fresh = new ObdSession(
      new MockTransport(findScenario('sem-falhas'), new VirtualClock()),
      new VirtualClock(),
    );
    expect(await fresh.readLive(new CancelToken())).toBeNull();
  });
});
