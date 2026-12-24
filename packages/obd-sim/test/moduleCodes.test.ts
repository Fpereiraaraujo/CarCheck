import { CancelToken, ObdSession } from '@carcheck/obd-core';
import { describe, expect, it } from 'vitest';

import { findScenario, MockTransport, VirtualClock, type SimScenario } from '../src';
import { assertAllWritesAllowed } from './helpers';

type Modules = NonNullable<(SimScenario['vehicle'] & { reachable: true })['modules']>;

function kia(opts: { rpm?: number; modules?: Modules } = {}): SimScenario {
  const base = findScenario('modulos-kia');
  if (!base.vehicle.reachable) throw new Error('cenário sem central');
  const [ecu] = base.vehicle.ecus;
  if (!ecu) throw new Error('sem central');
  return {
    ...base,
    vehicle: {
      ...base.vehicle,
      ecus: [{ ...ecu, values: { ...ecu.values, 0x0c: opts.rpm ?? 0, 0x0d: 0 } }],
      ...(opts.modules ? { modules: opts.modules } : {}),
    },
  };
}

async function ready(scenario: SimScenario) {
  const clock = new VirtualClock();
  const transport = new MockTransport(scenario, clock);
  const session = new ObdSession(transport, clock);
  await clock.drive(session.scan());
  await clock.drive(session.connect('sim-obdii', new CancelToken()));
  return { clock, transport, session };
}

/** Escritas fora da leitura esperadas aqui: cabeçalho do módulo e o apagar do módulo. */
const moduleWrites = (lines: readonly string[]) =>
  lines.filter((l) => !/^(ATSH|ATCRA|1902FF|1800FF00|14FFFFFF|14FF00)/.test(l));

describe('airbag, ABS e câmbio (ADR 0018)', () => {
  it('lê o código do airbag em KWP e volta o cabeçalho ao padrão', async () => {
    const { clock, transport, session } = await ready(kia());
    const out = await clock.drive(session.readModuleCodes(new CancelToken(), 'SRS'));
    expect(out).toMatchObject({
      status: 'DONE',
      module: 'SRS',
      protocol: 'KWP',
      codes: [{ code: 'B0001' }],
      restored: true,
    });
    expect(transport.writtenLines.slice(-2)).toEqual(['ATCRA', 'ATSH7DF']);
    assertAllWritesAllowed(moduleWrites(transport.writtenLines));
  });

  it('apaga o airbag com motor desligado: confere, envia 14FF00 e lê de novo', async () => {
    const { clock, transport, session } = await ready(kia());
    const before = transport.writtenLines.length;
    const out = await clock.drive(session.clearModuleCodes(new CancelToken(), 'SRS', 'KWP'));
    expect(out).toMatchObject({ status: 'CLEARED', remaining: [], restored: true });
    expect(transport.writtenLines.slice(before)).toEqual([
      '010C',
      '010D',
      'ATRV',
      'ATSH7D2',
      'ATCRA7DA',
      '14FF00',
      '1800FF00',
      'ATCRA',
      'ATSH7DF',
    ]);
    expect(session.state().step).toBe('READY');
  });

  it('defeito presente: o código volta na hora e o app avisa', async () => {
    const { clock, session } = await ready(
      kia({
        modules: [
          { request: '7D2', response: '7DA', protocol: 'KWP', dtcs: ['B1620'], faultPresent: true },
        ],
      }),
    );
    const out = await clock.drive(session.clearModuleCodes(new CancelToken(), 'SRS', 'KWP'));
    expect(out).toMatchObject({ status: 'CLEARED', remaining: [{ code: 'B1620' }] });
  });

  it('motor ligado: recusa sem trocar o cabeçalho nem apagar', async () => {
    const { clock, transport, session } = await ready(kia({ rpm: 800 }));
    const out = await clock.drive(session.clearModuleCodes(new CancelToken(), 'SRS', 'KWP'));
    expect(out).toEqual({ status: 'ENGINE_RUNNING', rpm: 800 });
    expect(transport.writtenLines.some((l) => l.startsWith('14') || l.startsWith('ATSH'))).toBe(
      false,
    );
  });

  it('negativa do módulo vira recusa, com o cabeçalho de volta', async () => {
    const { clock, transport, session } = await ready(
      kia({
        modules: [
          {
            request: '7D2',
            response: '7DA',
            protocol: 'KWP',
            dtcs: ['B0001'],
            clearReply: 'NEGATIVE_22',
          },
        ],
      }),
    );
    const out = await clock.drive(session.clearModuleCodes(new CancelToken(), 'SRS', 'KWP'));
    expect(out).toMatchObject({ status: 'REFUSED', detail: '7F 14 22', restored: true });
    expect(transport.writtenLines.slice(-2)).toEqual(['ATCRA', 'ATSH7DF']);
  });

  it('ABS em UDS sem códigos', async () => {
    const { clock, session } = await ready(kia());
    const out = await clock.drive(session.readModuleCodes(new CancelToken(), 'ABS'));
    expect(out).toMatchObject({ status: 'DONE', protocol: 'UDS', codes: [] });
  });
});

describe('linha K (ADR 0012, segunda etapa)', () => {
  it('acha o airbag na linha K, lê o código e volta ao CAN com a central respondendo', async () => {
    const { clock, transport, session } = await ready(findScenario('modulos-kia-linha-k'));
    const before = transport.writtenLines.length;
    const out = await clock.drive(session.probeKLine(new CancelToken()));
    expect(out).toMatchObject({
      status: 'DONE',
      restored: true,
      modules: [
        { module: 'SRS', init: 'OK', reads: [{ kind: 'DATA' }, { kind: 'DATA' }] },
        { module: 'ABS', init: 'ERROR', reads: [] },
      ],
    });
    expect(transport.writtenLines.slice(before)).toEqual([
      '010C',
      '010D',
      'ATRV',
      'ATSP5',
      'ATSH8158F1',
      'ATFI',
      '1800FF00',
      '1802FF00',
      'ATSH8128F1',
      'ATFI',
      'ATSP0',
      'ATCRA',
      'ATSH7DF',
      '0100',
    ]);
    expect(session.state().step).toBe('READY');
    // Depois de voltar, a verificação normal funciona.
    const diag = await clock.drive(session.runDiagnostic(new CancelToken(), () => undefined));
    expect(diag?.result.assessment.completeness).toBe('COMPLETE');
  });
});
