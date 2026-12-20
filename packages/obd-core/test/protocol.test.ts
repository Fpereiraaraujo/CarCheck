import { describe, expect, it } from 'vitest';

import { CancelToken, CommandPolicy, CommandQueue, Elm327Protocol } from '../src';
import { flush, ScriptedTransport, TestClock } from './support';

function setup(script: Record<string, string | null>) {
  const clock = new TestClock();
  const t = new ScriptedTransport(clock, (l) => (l in script ? (script[l] ?? null) : '?\r\r>'));
  const p = new Elm327Protocol(new CommandQueue(t, clock), {
    resetMs: 300,
    commandMs: 100,
    searchMs: 1000,
  });
  return { clock, t, p };
}

async function run<T>(clock: TestClock, promise: Promise<T>): Promise<T> {
  let done = false;
  let value: T | undefined;
  void promise.then((v) => {
    done = true;
    value = v;
  });
  for (let i = 0; i < 200 && !done; i++) await clock.advance(50);
  await flush();
  return value as T;
}

const GOOD = {
  ATZ: 'ATZ\r\r\rELM327 v1.5\r\r>',
  ATE0: 'ATE0\rOK\r\r>',
  ATL0: 'OK\r\r>',
  ATS0: 'OK\r\r>',
  ATH1: 'OK\r\r>',
  ATSP0: 'OK\r\r>',
  ATRV: '12.6V\r\r>',
  ATDP: 'AUTO, ISO 15765-4 (CAN 11/500)\r\r>',
};

describe('Elm327Protocol', () => {
  it('P1: falhas consecutivas iniciam espera limitada e depois bloqueiam a sessão', async () => {
    const clock = new TestClock();
    const transport = new ScriptedTransport(clock, () => 'CAN ERROR\r>');
    const queue = new CommandQueue(transport, clock);
    const p = new Elm327Protocol(queue);
    const token = new CancelToken();
    const request = CommandPolicy.ecu('ENGINE_RPM');
    expect(await run(clock, p.request(request, token))).toMatchObject({
      kind: 'REPLY',
      reply: { kind: 'BUS_ERROR' },
    });
    const second = p.request(request, token);
    await clock.advance(20);
    expect(transport.written).toEqual(['010C']);
    await run(clock, second);
    expect(await run(clock, p.request(request, token))).toEqual({ kind: 'DISCONNECTED' });
    expect(queue.lostReason).toBe('COMMUNICATION_FAULT');
    expect(await p.request(request, token)).toEqual({ kind: 'DISCONNECTED' });
    expect(transport.written).toEqual(['010C', '010C', '010C']);
  });
  it('P1: confirma serviço e PID antes de entregar resposta de outra consulta', async () => {
    const { clock, p } = setup({ '010C': '41 05 20\r>' });
    p.setResponseContext(false, 'CAN11');
    expect(await run(clock, p.request(CommandPolicy.ecu('ENGINE_RPM'), new CancelToken()))).toEqual(
      {
        kind: 'REPLY',
        reply: { kind: 'TEXT', lines: [] },
      },
    );
  });

  it('inicialização completa monta o perfil', async () => {
    const { clock, t, p } = setup(GOOD);
    const r = await run(clock, p.initialize(new CancelToken()));
    expect(r).toEqual({
      ok: true,
      profile: {
        reportedId: 'ELM327 v1.5',
        supportsVoltage: true,
        voltage: 12.6,
        headersEnabled: true,
        supportsProtocolDescription: true,
      },
    });
    expect(t.written).toEqual(['ATZ', 'ATE0', 'ATL0', 'ATS0', 'ATH1', 'ATSP0', 'ATRV']);
    expect(await run(clock, p.describeProtocol(new CancelToken()))).toEqual({
      kind: 'DESCRIPTION',
      text: 'ISO 15765-4 (CAN 11/500)',
    });
  });

  it('ATZ mudo de vez: a fila perde a sincronia e nada mais é escrito → ADAPTER_NOT_RESPONDING', async () => {
    const { clock, t, p } = setup({ ATZ: null, ATI: 'ELM327 v2.1\r\r>' });
    expect(await run(clock, p.initialize(new CancelToken()))).toEqual({
      ok: false,
      code: 'ADAPTER_NOT_RESPONDING',
    });
    expect(t.written).toEqual(['ATZ']);
  });

  it('ATZ atrasado (chega na carência): descarta a resposta antiga, pergunta ATI e segue', async () => {
    const { clock, t, p } = setup({ ...GOOD, ATZ: null, ATI: 'ELM327 v2.1\r\r>' });
    const init = p.initialize(new CancelToken());
    await clock.advance(600); // prazo do ATZ (300) + folga já passaram
    t.emit('ATZ\r\r\rELM327 v1.5\r\r>');
    const r = await run(clock, init);
    expect(r.ok && r.profile.reportedId).toBe('ELM327 v2.1');
    expect(t.written.slice(0, 2)).toEqual(['ATZ', 'ATI']);
  });

  it('clone que não entende ATH1/ATRV/ATDP: perfil registra', async () => {
    const { clock, p } = setup({ ...GOOD, ATH1: '?\r\r>', ATRV: '?\r\r>', ATDP: '?\r\r>' });
    const r = await run(clock, p.initialize(new CancelToken()));
    expect(r).toMatchObject({
      ok: true,
      profile: { headersEnabled: false, supportsVoltage: false, voltage: null },
    });
    expect(await run(clock, p.describeProtocol(new CancelToken()))).toEqual({
      kind: 'DESCRIPTION',
      text: null,
    });
  });

  it('ATZ sem identificação: pergunta ATI', async () => {
    const { clock, t, p } = setup({ ...GOOD, ATZ: 'OK\r\r>', ATI: 'ELM327 v1.4\r\r>' });
    const r = await run(clock, p.initialize(new CancelToken()));
    expect(r.ok && r.profile.reportedId).toBe('ELM327 v1.4');
    expect(t.written).toContain('ATI');
  });

  it('comando de formato sem resposta → ADAPTER_NOT_RESPONDING', async () => {
    const { clock, p } = setup({ ...GOOD, ATS0: null });
    expect(await run(clock, p.initialize(new CancelToken()))).toEqual({
      ok: false,
      code: 'ADAPTER_NOT_RESPONDING',
    });
  });

  it('cancelado → CANCELLED; queda → CONNECTION_LOST', async () => {
    const a = setup(GOOD);
    const token = new CancelToken();
    token.cancel();
    expect(await run(a.clock, a.p.initialize(token))).toEqual({ ok: false, code: 'CANCELLED' });

    const b = setup({ ...GOOD, ATE0: null });
    const pending = b.p.initialize(new CancelToken());
    await b.clock.advance(20);
    b.t.drop();
    expect(await run(b.clock, pending)).toEqual({ ok: false, code: 'CONNECTION_LOST' });
  });
});
