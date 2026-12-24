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
  it('acha airbag (KWP) e ABS (UDS), câmbio sem resposta, e volta ao padrão', async () => {
    const { clock, transport, session } = await ready('modulos-kia');
    const before = transport.writtenLines.length + 3; // depois de 010C, 010D e ATRV
    const out = await clock.drive(session.probeModules(new CancelToken()));
    expect(out?.status).toBe('DONE');
    if (out?.status !== 'DONE') return;
    expect(out.restored).toBe(true);
    const by = Object.fromEntries(out.modules.map((m) => [m.module, m]));
    expect(by.ABS?.uds.kind).toBe('DATA');
    expect(by.ABS?.kwp.kind).toBe('NEGATIVE');
    expect(by.SRS?.uds.kind).toBe('NEGATIVE');
    expect(by.SRS?.kwp.kind).toBe('DATA');
    expect(by.TCM?.uds.kind).toBe('NO_DATA');

    const sent = transport.writtenLines.slice(before);
    // Só leitura: nenhum 14 (apagar), 10 (sessão), 27 (segurança) ou 2E (escrita).
    expect(sent.every((l) => PROBE_TEXTS.has(l))).toBe(true);
    expect(sent.slice(-2)).toEqual(['ATCRA', 'ATSH7DF']);

    // Depois da descoberta, a leitura normal do motor segue funcionando.
    const live = await clock.drive(session.readLive(new CancelToken()));
    expect(live?.snapshot.readings.ENGINE_RPM?.status).toBe('OK');
    assertAllWritesAllowed(transport.writtenLines.filter((l) => !PROBE_TEXTS.has(l)));
  });

  it('carro sem esses módulos: tudo sem resposta, sem erro', async () => {
    const { clock, session } = await ready('apagar-codigos');
    const out = await clock.drive(session.probeModules(new CancelToken()));
    expect(out?.status).toBe('DONE');
    if (out?.status === 'DONE')
      expect(out.modules.every((m) => m.uds.kind === 'NO_DATA' && m.kwp.kind === 'NO_DATA')).toBe(
        true,
      );
  });

  it('motor ligado: recusa sem trocar cabeçalho nem protocolo (ADR 0026)', async () => {
    const { clock, transport, session } = await ready('sem-falhas');
    const before = transport.writtenLines.length;
    const refused = { status: 'ENGINE_RUNNING', rpm: 850 };
    expect(await clock.drive(session.probeModules(new CancelToken()))).toEqual(refused);
    expect(await clock.drive(session.probeKLine(new CancelToken()))).toEqual(refused);
    expect(await clock.drive(session.readModuleCodes(new CancelToken(), 'SRS'))).toEqual(refused);
    expect(transport.writtenLines.slice(before)).toEqual(['010C', '010C', '010C']);
    expect(session.state().step).toBe('READY');
  });
});
