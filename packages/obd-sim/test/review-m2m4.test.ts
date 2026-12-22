import { CancelToken, ObdSession } from '@carcheck/obd-core';
import { describe, expect, it } from 'vitest';

import { findScenario } from '../scenarios';
import { MockTransport, VirtualClock, type SimEcu, type SimFault, type SimScenario } from '../src';
import { runScenario } from './helpers';

/** Regressões dos P1-01 e P1-02 do parecer independente do M2–M4 (15/12/2026). */

function withAdapter(id: string, adapter: Partial<SimScenario['adapter']>): SimScenario {
  const base = findScenario(id);
  return { ...base, adapter: { ...base.adapter, ...adapter } };
}

function withRaw(id: string, command: string, lines: string[]): SimScenario {
  const base = findScenario(id);
  const fault: SimFault = { kind: 'RAW', lines };
  return { ...base, faults: [...(base.faults ?? []), { command, fault }] };
}

const codes = (r: Awaited<ReturnType<typeof runScenario>>) =>
  (r.result?.dtcs ?? []).map((d) => d.code).sort();
const query = (r: Awaited<ReturnType<typeof runScenario>>, request: string) =>
  r.result?.queries.find((q) => q.request === request)?.status;

describe('P1-01: formato dos códigos sem ATDP', () => {
  it('ISO 9141 com cabeçalhos dá os mesmos códigos com e sem ATDP', async () => {
    const control = await runScenario(findScenario('legado-iso9141'));
    const noDp = await runScenario(withAdapter('legado-iso9141', { understandsDp: false }));
    expect(codes(control)).toEqual(['P0171', 'P0420']);
    expect(codes(noDp)).toEqual(['P0171', 'P0420']);
    expect(query(noDp, 'STORED_DTCS')).toBe('ANSWERED');
  });

  it('ISO 9141 sem ATDP e sem cabeçalhos: deduz pela forma (7 bytes) e acerta', async () => {
    const run = await runScenario(
      withAdapter('legado-iso9141', { understandsDp: false, understandsHeaders: false }),
    );
    expect(codes(run)).toEqual(['P0171', 'P0420']);
  });

  it('CAN sem ATDP e sem cabeçalhos continua lendo (regressão)', async () => {
    const run = await runScenario(findScenario('clone-limitado'));
    expect(codes(run)).toEqual(['P0301']);
  });

  it('forma ambígua sem família: não inventa código, consulta não concluída', async () => {
    // Quantidade 5 com só um par: não é CAN; 4 bytes: não é o legado (sempre 7).
    const run = await runScenario(withRaw('clone-limitado', '03', ['43 05 01 33']));
    expect(query(run, 'STORED_DTCS')).toBe('INVALID');
    expect(codes(run)).toEqual([]);
    expect(run.result?.assessment.completeness).not.toBe('COMPLETE');
  });
});

describe('P1-02: respostas negativas', () => {
  it('sem cabeçalhos, não supõe que resposta vazia e recusa sejam da mesma ECU', async () => {
    const scenario = withRaw('sem-falhas', '03', ['43 00', '7F 03 22']);
    const run = await runScenario({
      ...scenario,
      adapter: { ...scenario.adapter, understandsHeaders: false },
    });
    expect(query(run, 'STORED_DTCS')).toBe('PARTIAL');
    expect(run.result?.assessment.completeness).toBe('PARTIAL');
  });

  it('PID 01 positivo e recusa de outra ECU não fecha a consulta', async () => {
    const run = await runScenario(
      withRaw('sem-falhas', '0101', ['7E8 06 41 01 00 07 E5 00 00', '7E9 03 7F 01 22 00 00 00 00']),
    );
    expect(query(run, 'MONITOR_STATUS')).toBe('PARTIAL');
    expect(run.result?.assessment.completeness).toBe('PARTIAL');
    expect(run.result?.mil.status).toBe('INVALID');
  });

  it('PID 01 parcial preserva a luz acesa observada', async () => {
    const run = await runScenario(
      withRaw('sem-falhas', '0101', ['7E8 06 41 01 80 07 E5 00 00', '7E9 03 7F 01 22 00 00 00 00']),
    );
    expect(query(run, 'MONITOR_STATUS')).toBe('PARTIAL');
    expect(run.result?.mil).toMatchObject({ status: 'OK', value: { on: true } });
    expect(run.result?.assessment.severity).toBe('ATTENTION');
  });
  it('modo 0A com 7F 0A 22 (condições não atendidas): recusa passageira, não fecha', async () => {
    const run = await runScenario(withRaw('sem-falhas', '0A', ['7E8 03 7F 0A 22 00 00 00 00']));
    expect(query(run, 'PERMANENT_DTCS')).toBe('REFUSED');
    expect(run.result?.assessment.completeness).toBe('PARTIAL');
  });

  it('modo 0A com 7F 0A 78 sem resposta final: não fecha', async () => {
    const run = await runScenario(withRaw('sem-falhas', '0A', ['7E8 03 7F 0A 78 00 00 00 00']));
    expect(query(run, 'PERMANENT_DTCS')).toBe('REFUSED');
    expect(run.result?.assessment.completeness).toBe('PARTIAL');
  });

  it('modo 0A com 7F 0A 11 (não suportado): recusa conclusiva (ADR 0006)', async () => {
    const run = await runScenario(withRaw('sem-falhas', '0A', ['7E8 03 7F 0A 11 00 00 00 00']));
    expect(query(run, 'PERMANENT_DTCS')).toBe('UNSUPPORTED');
    expect(run.result?.assessment.completeness).toBe('COMPLETE');
  });

  it('modo 0A com 7F 0A 12: também não suportado', async () => {
    const run = await runScenario(withRaw('sem-falhas', '0A', ['7E8 03 7F 0A 12 00 00 00 00']));
    expect(query(run, 'PERMANENT_DTCS')).toBe('UNSUPPORTED');
  });

  it('negativa truncada (sem o motivo) é recusa passageira', async () => {
    const run = await runScenario(withRaw('sem-falhas', '0A', ['7E8 02 7F 0A 00 00 00 00 00']));
    expect(query(run, 'PERMANENT_DTCS')).toBe('REFUSED');
  });

  it('modo 03 com 7F 03 22 sozinho: recusa passageira, não "não suportado"', async () => {
    const run = await runScenario(withRaw('sem-falhas', '03', ['7E8 03 7F 03 22 00 00 00 00']));
    expect(query(run, 'STORED_DTCS')).toBe('REFUSED');
    expect(run.result?.assessment.severity).toBe('UNKNOWN');
  });

  it('modo 03 vazio na 7E8 e 7F 03 22 na 7E9: parcial, nunca leitura completa', async () => {
    const run = await runScenario(
      withRaw('sem-falhas', '03', ['7E8 02 43 00 00 00 00 00 00', '7E9 03 7F 03 22 00 00 00 00']),
    );
    expect(query(run, 'STORED_DTCS')).toBe('PARTIAL');
    expect(run.result?.assessment.completeness).toBe('PARTIAL');
    expect(run.result?.assessment.severity).not.toBe('NO_CODES_DETECTED');
  });

  it('P0171 na 7E8 e 7F 03 22 na 7E9: mantém o código e marca parcial', async () => {
    const run = await runScenario(
      withRaw('sem-falhas', '03', ['7E8 04 43 01 01 71 00 00 00', '7E9 03 7F 03 22 00 00 00 00']),
    );
    expect(codes(run)).toEqual(['P0171']);
    expect(query(run, 'STORED_DTCS')).toBe('PARTIAL');
    expect(run.result?.assessment.severity).toBe('ATTENTION');
    expect(run.result?.assessment.completeness).toBe('PARTIAL');
  });

  it('7F 03 78 seguido da resposta da mesma central: respondida e completa', async () => {
    const run = await runScenario(
      withRaw('sem-falhas', '03', ['7E8 03 7F 03 78 00 00 00 00', '7E8 04 43 01 01 71 00 00 00']),
    );
    expect(codes(run)).toEqual(['P0171']);
    expect(query(run, 'STORED_DTCS')).toBe('ANSWERED');
    expect(run.result?.assessment.completeness).toBe('COMPLETE');
  });

  it('outra central recusando com 11 não impede a leitura completa', async () => {
    const run = await runScenario(
      withRaw('sem-falhas', '03', ['7E8 02 43 00 00 00 00 00 00', '7E9 03 7F 03 11 00 00 00 00']),
    );
    expect(query(run, 'STORED_DTCS')).toBe('ANSWERED');
  });

  it('PID com 7F 01 22: leitura indisponível, não "não suportado"', async () => {
    const run = await runScenario(withRaw('sem-falhas', '0105', ['7E8 03 7F 01 22 00 00 00 00']));
    expect(query(run, 'COOLANT_TEMP')).toBe('REFUSED');
    expect(run.result?.readings.COOLANT_TEMP?.status).toBe('INVALID');
  });

  it('PID 01 com 7F 01 22: luz de injeção e autotestes não concluídos', async () => {
    const run = await runScenario(withRaw('sem-falhas', '0101', ['7E8 03 7F 01 22 00 00 00 00']));
    expect(query(run, 'MONITOR_STATUS')).toBe('REFUSED');
    expect(run.result?.mil.status).toBe('INVALID');
    expect(run.result?.assessment.completeness).toBe('PARTIAL');
  });
});

/** P1-03: o ao vivo só segue com velocidade válida, recente e de carro parado. */
describe('P1-03: ao vivo depende da velocidade', () => {
  async function liveOf(scenario: SimScenario) {
    const clock = new VirtualClock();
    const transport = new MockTransport(scenario, clock);
    const session = new ObdSession(transport, clock);
    await clock.drive(session.scan());
    await clock.drive(session.connect('sim-obdii', new CancelToken()));
    const before = transport.writtenLines.length;
    const out = await clock.drive(session.readLive(new CancelToken()));
    return { out, sent: transport.writtenLines.slice(before), session, clock, transport };
  }

  function withSpeed(speed: SimEcu['values'][number] | 'UNSUPPORTED'): SimScenario {
    const base = findScenario('sem-falhas');
    if (!base.vehicle.reachable) throw new Error('cenário sem carro');
    const ecu = base.vehicle.ecus[0];
    if (!ecu) throw new Error('sem central');
    const next: SimEcu =
      speed === 'UNSUPPORTED'
        ? { ...ecu, supportedPids: ecu.supportedPids.filter((p) => p !== 0x0d) }
        : { ...ecu, values: { ...ecu.values, 0x0d: speed } };
    return { ...base, vehicle: { ...base.vehicle, ecus: [next] } };
  }

  it('carro sem PID 0D: para antes de qualquer outra leitura', async () => {
    const { out, sent } = await liveOf(withSpeed('UNSUPPORTED'));
    expect(out?.stop).toBe('SPEED_UNAVAILABLE');
    expect(sent).toEqual([]);
    expect(out?.snapshot.readings.ENGINE_RPM).toBeUndefined();
  });

  it('velocidade sem resposta duas vezes: para, sem ler rotação', async () => {
    const scenario = {
      ...findScenario('sem-falhas'),
      faults: [{ command: '010D', fault: { kind: 'NO_DATA' } as SimFault }],
    };
    const { out, sent } = await liveOf(scenario);
    expect(out?.stop).toBe('SPEED_UNAVAILABLE');
    expect(sent).toEqual(['010D', '010D']);
  });

  it('uma falha isolada da velocidade: nova tentativa só dela e segue', async () => {
    const scenario = {
      ...findScenario('sem-falhas'),
      faults: [{ command: '010D', fault: { kind: 'NO_DATA' } as SimFault, times: 1 }],
    };
    const { out, sent } = await liveOf(scenario);
    expect(out?.stop).toBeNull();
    expect(sent.slice(0, 3)).toEqual(['010D', '010D', '010C']);
    expect(out?.snapshot.readings.ENGINE_RPM?.status).toBe('OK');
  });

  it('velocidade some depois de uma leitura válida: para na conferência seguinte', async () => {
    const scenario = {
      ...findScenario('sem-falhas'),
      faults: [
        {
          command: '010D',
          fault: { kind: 'RAW', lines: ['7E8 03 41 0D 00 00 00 00 00'] } as SimFault,
          times: 1,
        },
        { command: '010D', fault: { kind: 'NO_DATA' } as SimFault },
      ],
    };
    const { out, sent } = await liveOf(scenario);
    expect(out?.stop).toBe('SPEED_UNAVAILABLE');
    // 0D, duas leituras, 0D + nova tentativa; nada depois.
    expect(sent).toEqual(['010D', '010C', '0105', '010D', '010D']);
  });

  it('carro começa a andar no meio da rodada: para e não lê o resto', async () => {
    const scenario = {
      ...findScenario('sem-falhas'),
      faults: [
        {
          command: '010D',
          fault: { kind: 'RAW', lines: ['7E8 03 41 0D 00 00 00 00 00'] } as SimFault,
          times: 1,
        },
        {
          command: '010D',
          fault: { kind: 'RAW', lines: ['7E8 03 41 0D 14 00 00 00 00'] } as SimFault,
        },
      ],
    };
    const { out, sent } = await liveOf(scenario);
    expect(out?.stop).toBe('MOVING');
    expect(out?.snapshot.readings.VEHICLE_SPEED).toMatchObject({ status: 'OK', value: 20 });
    expect(sent).toEqual(['010D', '010C', '0105', '010D']);
  });

  it('todos os estados de erro da velocidade param a rodada', async () => {
    for (const fault of [
      { kind: 'NO_DATA' },
      { kind: 'RAW', lines: ['7E8 03 7F 01 22 00 00 00 00'] },
      { kind: 'RAW', lines: ['7E8 02 41 0D'] },
    ] as SimFault[]) {
      const { out, sent } = await liveOf({
        ...findScenario('sem-falhas'),
        faults: [{ command: '010D', fault }],
      });
      expect(out?.stop).toBe('SPEED_UNAVAILABLE');
      expect(sent.every((l) => l === '010D')).toBe(true);
    }
  });
});

describe('ADR 0024: erro na rede do carro', () => {
  it('dois CAN ERROR seguidos: para de perguntar, fecha o Bluetooth e diz o motivo', async () => {
    const clock = new VirtualClock();
    const transport = new MockTransport(
      {
        ...findScenario('sem-falhas'),
        faults: [{ command: '010D', fault: { kind: 'CAN_ERROR' } }],
      },
      clock,
    );
    const session = new ObdSession(transport, clock);
    await clock.drive(session.scan());
    await clock.drive(session.connect('sim-obdii', new CancelToken()));
    const before = transport.writtenLines.length;
    const out = await clock.drive(session.readLive(new CancelToken()));
    expect(out?.stop).toBe('CONNECTION_LOST');
    expect(transport.writtenLines.slice(before)).toEqual(['010D', '010D']);
    expect(session.state()).toMatchObject({ step: 'ERROR', code: 'BUS_FAULT' });
    expect(await clock.drive(session.readLive(new CancelToken()))).toBeNull();
    expect(transport.writtenLines.length).toBe(before + 2);
  });
});

describe('P1-04: resposta que chega depois da carência', () => {
  function lateBeyondGrace(command: string): SimScenario {
    const base = findScenario('timeout-e-atraso');
    // Prazo 1500 ms + carência 1500 ms: 4000 ms chega tarde demais para ser descartada.
    return { ...base, faults: [{ command, fault: { kind: 'LATE', delayMs: 4000 } }] };
  }

  it('encerra a sessão com CONNECTION_LOST e não escreve mais nada depois do comando mudo', async () => {
    const run = await runScenario(lateBeyondGrace('0105'));
    const lines = run.transport.writtenLines;
    expect(lines[lines.length - 1]).toBe('0105');
    expect(run.finalState).toMatchObject({ step: 'ERROR', code: 'CONNECTION_LOST' });
    expect(run.result?.readings.COOLANT_TEMP?.status).toBe('TIMEOUT');
    expect(run.result?.readings.ENGINE_RPM?.status).not.toBe('OK');
    expect(run.result?.assessment.execution).not.toBe('COMPLETED');
  });

  it('dentro da carência continua descartando e seguindo (regressão)', async () => {
    const run = await runScenario(findScenario('timeout-e-atraso'));
    expect(run.finalState.step).toBe('READY');
    expect(run.result?.assessment.execution).toBe('COMPLETED');
  });
});

describe('ADR 0009: distância e tempo desde a limpeza dos códigos', () => {
  it('lê 0121, 0131 e 014E quando a tabela de suportados anuncia', async () => {
    const run = await runScenario(findScenario('codigos-apagados'));
    expect(run.result?.readings.DISTANCE_SINCE_CLEAR).toMatchObject({
      status: 'OK',
      value: 18,
      unit: 'km',
    });
    expect(run.result?.readings.TIME_SINCE_CLEAR).toMatchObject({
      status: 'OK',
      value: 34,
      unit: 'minutes',
    });
    expect(run.result?.readings.DISTANCE_WITH_MIL).toMatchObject({ status: 'OK', value: 0 });
    for (const line of ['0121', '0131', '014E']) expect(run.transport.writtenLines).toContain(line);
  });

  it('carro sem esses PIDs: não envia e marca como não suportado (nunca zero)', async () => {
    const run = await runScenario(findScenario('sem-velocidade'));
    for (const line of ['0121', '0131', '014E'])
      expect(run.transport.writtenLines).not.toContain(line);
    expect(run.result?.readings.DISTANCE_SINCE_CLEAR?.status).toBe('UNSUPPORTED');
    expect(run.result?.assessment.completeness).toBe('COMPLETE');
  });

  it('as leituras novas não mudam a gravidade', async () => {
    const run = await runScenario(findScenario('codigos-apagados'));
    expect(run.result?.assessment.severity).toBe('NO_CODES_DETECTED');
  });
});
