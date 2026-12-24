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

function withEngine(id: string, patch: Partial<SimScenario['vehicle'] & { reachable: true }>) {
  const base = findScenario(id);
  if (!base.vehicle.reachable) throw new Error('cenário sem central');
  return { ...base, vehicle: { ...base.vehicle, ...patch } } as SimScenario;
}

/** Escritas sem o único modo 04 esperado: o resto continua só leitura. */
function withoutClear(lines: readonly string[]): string[] {
  return lines.filter((l) => l !== '04');
}

describe('apagar códigos (ADR 0011)', () => {
  it('pré-compra bloqueia 04 e descoberta OEM até a desconexão explícita', async () => {
    const { clock, transport, session } = await ready(findScenario('apagar-codigos'));
    const inProgress = session.runDiagnostic(new CancelToken(), () => undefined);
    expect(session.restrictToPurchaseReadOnly()).toBe(false);
    await clock.drive(inProgress);
    expect(session.restrictToPurchaseReadOnly()).toBe(true);
    const before = transport.writtenLines.length;
    expect(await session.clearTroubleCodes(new CancelToken())).toBeNull();
    expect(await session.probeModules(new CancelToken())).toBeNull();
    expect(await session.probeKLine(new CancelToken())).toBeNull();
    expect(await session.readModuleCodes(new CancelToken(), 'SRS')).toBeNull();
    expect(await session.clearModuleCodes(new CancelToken(), 'SRS', 'KWP')).toBeNull();
    expect(transport.writtenLines).toHaveLength(before);
    expect(
      await clock.drive(session.runDiagnostic(new CancelToken(), () => undefined)),
    ).not.toBeNull();
    assertAllWritesAllowed(transport.writtenLines);
    await clock.drive(session.disconnect());
    await clock.drive(session.scan());
    await clock.drive(session.connect('sim-obdii', new CancelToken()));
    expect(await clock.drive(session.clearTroubleCodes(new CancelToken()))).toMatchObject({
      status: 'CLEARED',
    });
  });
  it('versão da loja: nada de airbag, ABS ou câmbio, nem depois de reconectar (ADR 0026)', async () => {
    const { clock, transport, session } = await ready(findScenario('apagar-codigos'));
    session.blockModules();
    for (let round = 0; round < 2; round++) {
      const before = transport.writtenLines.length;
      expect(await session.probeModules(new CancelToken())).toBeNull();
      expect(await session.probeKLine(new CancelToken())).toBeNull();
      expect(await session.readModuleCodes(new CancelToken(), 'SRS')).toBeNull();
      expect(await session.clearModuleCodes(new CancelToken(), 'SRS', 'KWP')).toBeNull();
      expect(transport.writtenLines).toHaveLength(before);
      await clock.drive(session.disconnect());
      await clock.drive(session.scan());
      await clock.drive(session.connect('sim-obdii', new CancelToken()));
    }
    // O motor continua funcionando igual.
    expect(await clock.drive(session.clearTroubleCodes(new CancelToken()))).toMatchObject({
      status: 'CLEARED',
    });
  });
  it('motor desligado e parado: confere rotação e velocidade, envia 04 uma vez e a central apaga', async () => {
    const { clock, transport, session } = await ready(findScenario('apagar-codigos'));
    const before = transport.writtenLines.length;
    const out = await clock.drive(session.clearTroubleCodes(new CancelToken()));
    expect(out).toMatchObject({ status: 'CLEARED', origin: 'SIMULATED', ecus: ['7E8'] });
    expect(transport.writtenLines.slice(before)).toEqual(['010C', '010D', 'ATRV', '04']);
    assertAllWritesAllowed(withoutClear(transport.writtenLines));

    // A verificação seguinte não acha mais os códigos e mostra os autotestes zerados.
    const after = await clock.drive(session.runDiagnostic(new CancelToken(), () => undefined));
    expect(after?.result.dtcs).toEqual([]);
    expect(after?.result.readings.DISTANCE_SINCE_CLEAR).toMatchObject({ status: 'OK', value: 0 });
    expect(transport.writtenLines.filter((l) => l === '04')).toHaveLength(1);
  });

  it('motor ligado: recusa sem enviar 04', async () => {
    const { clock, transport, session } = await ready(findScenario('falha-combustao'));
    const out = await clock.drive(session.clearTroubleCodes(new CancelToken()));
    expect(out).toEqual({ status: 'ENGINE_RUNNING', rpm: 850 });
    expect(transport.writtenLines).not.toContain('04');
    assertAllWritesAllowed(transport.writtenLines);
  });

  it('carro andando: recusa sem enviar 04', async () => {
    const base = findScenario('apagar-codigos');
    if (!base.vehicle.reachable) throw new Error('cenário sem central');
    const ecu = base.vehicle.ecus[0]!;
    const moving = withEngine('apagar-codigos', {
      ecus: [{ ...ecu, values: { ...ecu.values, 0x0d: 20 } }],
    });
    const { clock, transport, session } = await ready(moving);
    const out = await clock.drive(session.clearTroubleCodes(new CancelToken()));
    expect(out).toEqual({ status: 'MOVING', speedKmh: 20 });
    expect(transport.writtenLines).not.toContain('04');
  });

  it('rotação sem resposta conta como "não sei", nunca como zero', async () => {
    const scenario: SimScenario = {
      ...findScenario('apagar-codigos'),
      faults: [{ command: '010C', fault: { kind: 'NO_DATA' } }],
    };
    const { clock, transport, session } = await ready(scenario);
    const out = await clock.drive(session.clearTroubleCodes(new CancelToken()));
    expect(out).toEqual({ status: 'ENGINE_STATE_UNKNOWN' });
    expect(transport.writtenLines).not.toContain('04');
  });

  it('velocidade que o carro não informa conta como "não sei"', async () => {
    const base = findScenario('apagar-codigos');
    if (!base.vehicle.reachable) throw new Error('cenário sem central');
    const ecu = base.vehicle.ecus[0]!;
    const { clock, transport, session } = await ready(
      withEngine('apagar-codigos', {
        ecus: [{ ...ecu, supportedPids: ecu.supportedPids.filter((p) => p !== 0x0d) }],
      }),
    );
    const out = await clock.drive(session.clearTroubleCodes(new CancelToken()));
    expect(out).toEqual({ status: 'ENGINE_STATE_UNKNOWN' });
    expect(transport.writtenLines).not.toContain('04');
  });

  it('rotação 0 com a bateria carregando (híbrido, Start-Stop): recusa sem enviar 04', async () => {
    const base = findScenario('apagar-codigos');
    const { clock, transport, session } = await ready({
      ...base,
      adapter: { ...base.adapter, voltage: 14.2 },
    });
    const out = await clock.drive(session.clearTroubleCodes(new CancelToken()));
    expect(out).toEqual({ status: 'CHARGING', volts: 14.2 });
    expect(transport.writtenLines).not.toContain('04');
  });

  it('adaptador sem ATRV: segue com rotação e velocidade confirmadas', async () => {
    const base = findScenario('apagar-codigos');
    const { clock, session } = await ready({
      ...base,
      adapter: { ...base.adapter, understandsRv: false },
    });
    const out = await clock.drive(session.clearTroubleCodes(new CancelToken()));
    expect(out?.status).toBe('CLEARED');
  });

  it('negativa da central (22) vira REFUSED', async () => {
    const base = findScenario('apagar-codigos');
    if (!base.vehicle.reachable) throw new Error('cenário sem central');
    const refusing = withEngine('apagar-codigos', {
      ecus: [{ ...base.vehicle.ecus[0]!, clearReply: 'NEGATIVE_22' }],
    });
    const { clock, session } = await ready(refusing);
    const out = await clock.drive(session.clearTroubleCodes(new CancelToken()));
    expect(out).toMatchObject({ status: 'REFUSED', detail: '7F 04 22' });
  });

  it('sem resposta ao 04: NO_REPLY (não dá para saber se apagou)', async () => {
    const base = findScenario('apagar-codigos');
    if (!base.vehicle.reachable) throw new Error('cenário sem central');
    const silent = withEngine('apagar-codigos', {
      ecus: [{ ...base.vehicle.ecus[0]!, clearReply: 'NO_DATA' }],
    });
    const { clock, session } = await ready(silent);
    const out = await clock.drive(session.clearTroubleCodes(new CancelToken()));
    expect(out?.status).toBe('NO_REPLY');
  });

  it('não roda sem conexão pronta', async () => {
    const clock = new VirtualClock();
    const transport = new MockTransport(findScenario('apagar-codigos'), clock);
    const session = new ObdSession(transport, clock);
    expect(await session.clearTroubleCodes(new CancelToken())).toBeNull();
    expect(transport.writtenLines).toEqual([]);
  });
});

describe('tensão para o teste de bateria', () => {
  it('lê o ATRV na sequência do cenário, só com comando da allowlist', async () => {
    const { clock, transport, session } = await ready(findScenario('bateria-partida'));
    const before = transport.writtenLines.length;
    const volts: number[] = [];
    for (let i = 0; i < 4; i++) {
      const r = await clock.drive(session.readBatteryVoltage(new CancelToken()));
      if (r?.status === 'OK') volts.push(r.volts);
    }
    expect(volts).toHaveLength(4);
    expect(volts.every((v) => v >= 9 && v <= 15)).toBe(true);
    expect(transport.writtenLines.slice(before)).toEqual(['ATRV', 'ATRV', 'ATRV', 'ATRV']);
    assertAllWritesAllowed(transport.writtenLines);
  });

  it('adaptador sem ATRV: UNAVAILABLE, nunca zero', async () => {
    const base = findScenario('sem-falhas');
    const { clock, session } = await ready({
      ...base,
      adapter: { ...base.adapter, understandsRv: false },
    });
    const r = await clock.drive(session.readBatteryVoltage(new CancelToken()));
    expect(r?.status).toBe('UNAVAILABLE');
  });
});
