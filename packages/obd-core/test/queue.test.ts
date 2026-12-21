import { describe, expect, it } from 'vitest';

import { CancelToken, CommandPolicy, CommandQueue, ExperimentalReadAccess } from '../src';
import { MAX_PENDING_REQUESTS, MAX_QUEUE_WAIT_MS, TIMEOUT_SETTLE_MS } from '../src/elm327/queue';
import { mintProbeCommand, mintServiceCommand } from '../src/policy/commands';
import { ScriptedTransport, TestClock } from './support';

const ATZ = CommandPolicy.adapter('RESET');
const RPM = CommandPolicy.ecu('ENGINE_RPM');
const TEMP = CommandPolicy.ecu('COOLANT_TEMP');

async function settle<T>(clock: TestClock, promise: Promise<T>, ms: number): Promise<T> {
  await clock.advance(ms);
  return promise;
}

describe('CommandQueue', () => {
  it('piloto Cerato: só transmite leitura autorizada e bloqueia após revogação', async () => {
    const clock = new TestClock();
    const transport = new ScriptedTransport(clock, () => 'OK\r>');
    const access = new ExperimentalReadAccess(() => true);
    Object.defineProperty(transport, 'origin', { value: 'REAL' });
    Object.defineProperty(transport, 'physicalReadAccess', { value: access });
    const queue = new CommandQueue(transport, clock);
    expect(await queue.send(RPM, { timeoutMs: 100 })).toEqual({ status: 'DISCONNECTED' });
    access.authorize();
    await expect(
      queue.send(mintServiceCommand('CLEAR_DTCS'), { timeoutMs: 100 }),
    ).rejects.toThrow();
    await expect(
      queue.send(mintProbeCommand('READ_DTC_UDS'), { timeoutMs: 100 }),
    ).rejects.toThrow();
    const read = queue.send(RPM, { timeoutMs: 100 });
    await clock.advance(50);
    expect(await read).toMatchObject({ status: 'FRAME' });
    access.revoke();
    expect(await queue.send(TEMP, { timeoutMs: 100 })).toEqual({ status: 'DISCONNECTED' });
    expect(transport.written).toEqual(['010C']);
    queue.close();
  });

  it('P1: expira pendência por backpressure antes de qualquer transmissão', async () => {
    const clock = new TestClock();
    const transport = new ScriptedTransport(clock, () => null);
    const queue = new CommandQueue(transport, clock);
    void queue.send(ATZ, { timeoutMs: 60_000 });
    const next = queue.send(RPM, { timeoutMs: 100 });
    await clock.advance(MAX_QUEUE_WAIT_MS);
    expect(await next).toEqual({ status: 'BACKPRESSURE' });
    expect(transport.written).toEqual(['ATZ']);
    queue.close();
  });

  it('P1: resposta anterior não libera a próxima escrita antes do término do write', async () => {
    const clock = new TestClock();
    const transport = new ScriptedTransport(clock, () => 'OK\r>');
    const original = transport.write.bind(transport);
    let release = () => {};
    const delayed = new Promise<void>((resolve) => {
      release = resolve;
    });
    transport.write = (bytes) =>
      transport.written.length === 0 ? original(bytes).then(() => delayed) : original(bytes);
    const queue = new CommandQueue(transport, clock);
    const first = queue.send(ATZ, { timeoutMs: 100 });
    const second = queue.send(RPM, { timeoutMs: 100 });
    await clock.advance(25);
    expect(transport.written).toEqual(['ATZ']);
    release();
    await clock.advance(25);
    expect(await first).toMatchObject({ status: 'FRAME' });
    expect(await second).toMatchObject({ status: 'FRAME' });
    expect(transport.written).toEqual(['ATZ', '010C']);
    queue.close();
  });

  it('P1: deduplica espera da mesma operação e prioriza ação interativa', async () => {
    const clock = new TestClock();
    const transport = new ScriptedTransport(clock, () => 'OK\r>');
    const queue = new CommandQueue(transport, clock);
    const first = queue.send(ATZ, { timeoutMs: 100 });
    const shared = new CancelToken();
    const poll = queue.send(RPM, { timeoutMs: 100, signal: shared, priority: 'POLL' });
    expect(queue.send(RPM, { timeoutMs: 100, signal: shared, priority: 'POLL' })).toBe(poll);
    const high = queue.send(TEMP, { timeoutMs: 100, priority: 'INTERACTIVE' });
    await clock.advance(50);
    expect((await first).status).toBe('FRAME');
    expect((await high).status).toBe('FRAME');
    expect((await poll).status).toBe('FRAME');
    expect(transport.written).toEqual(['ATZ', '0105', '010C']);
    queue.close();
  });

  it('P1: limita fila e cancela pendências imediatamente sem nova escrita', async () => {
    const clock = new TestClock();
    const transport = new ScriptedTransport(clock, () => null);
    const queue = new CommandQueue(transport, clock);
    const first = queue.send(ATZ, { timeoutMs: 1000 });
    const tokens = Array.from({ length: MAX_PENDING_REQUESTS }, () => new CancelToken());
    const pending = tokens.map((signal) => queue.send(RPM, { timeoutMs: 1000, signal }));
    expect(await queue.send(TEMP, { timeoutMs: 1000 })).toEqual({ status: 'BACKPRESSURE' });
    tokens[0]!.cancel();
    expect(await pending[0]).toEqual({ status: 'CANCELLED' });
    await clock.advance(5);
    expect(transport.written).toEqual(['ATZ']);
    queue.close();
    expect(await first).toEqual({ status: 'DISCONNECTED' });
    expect((await Promise.all(pending.slice(1))).every((r) => r.status === 'DISCONNECTED')).toBe(
      true,
    );
    expect(transport.written).toEqual(['ATZ']);
  });

  it('P1: resposta sem prompt acima do teto bloqueia e descarta a fila', async () => {
    const clock = new TestClock();
    const transport = new ScriptedTransport(clock, () => null);
    const queue = new CommandQueue(transport, clock);
    const first = queue.send(RPM, { timeoutMs: 1000 });
    const next = queue.send(TEMP, { timeoutMs: 1000 });
    await clock.advance(5);
    transport.emit('A'.repeat(17_000));
    expect(await first).toEqual({ status: 'DISCONNECTED' });
    expect(await next).toEqual({ status: 'DISCONNECTED' });
    expect(queue.lostReason).toBe('BUFFER_OVERFLOW');
    expect(transport.written).toEqual(['010C']);
  });

  it('P1: perda de sincronia bloqueia mesmo sem nova solicitação', async () => {
    const clock = new TestClock();
    const transport = new ScriptedTransport(clock, () => null);
    const queue = new CommandQueue(transport, clock, 200);
    const first = queue.send(RPM, { timeoutMs: 100 });
    await clock.advance(100 + TIMEOUT_SETTLE_MS);
    expect(await first).toEqual({ status: 'TIMEOUT' });
    await clock.advance(200);
    expect(queue.lostReason).toBe('LOST_SYNC');
    expect(await queue.send(TEMP, { timeoutMs: 100 })).toEqual({ status: 'DISCONNECTED' });
    expect(transport.written).toEqual(['010C']);
  });

  it('P0: valida e transmite a mesma linha, mesmo com objeto mutável', async () => {
    const clock = new TestClock();
    const transport = new ScriptedTransport(clock, () => '41 0C 00 00\r>');
    const queue = new CommandQueue(transport, clock);
    let reads = 0;
    const command = {
      get text() {
        return ++reads === 1 ? '010C' : '04';
      },
    } as typeof RPM;
    const result = queue.send(command, { timeoutMs: 100 });
    await clock.advance(50);
    expect(await result).toMatchObject({ status: 'FRAME' });
    expect(transport.written).toEqual(['010C']);
    queue.close();
  });
  it('P0: rejeita toda transmissão REAL ou de origem desconhecida', async () => {
    for (const origin of ['REAL', 'UNKNOWN']) {
      const clock = new TestClock();
      const transport = new ScriptedTransport(clock, () => 'OK\r>');
      Object.defineProperty(transport, 'origin', { value: origin });
      const queue = new CommandQueue(transport, clock);
      expect(await queue.send(ATZ, { timeoutMs: 100 })).toEqual({ status: 'DISCONNECTED' });
      expect(await queue.send(RPM, { timeoutMs: 100 })).toEqual({ status: 'DISCONNECTED' });
      expect(transport.written).toEqual([]);
      queue.close();
    }
  });
  it('bloqueia comandos de serviço já enfileirados quando a inspeção passa a somente leitura', async () => {
    const clock = new TestClock();
    const transport = new ScriptedTransport(clock, () => '41 0C 00 00\r\r>');
    const queue = new CommandQueue(transport, clock);
    const clear = queue.send(mintServiceCommand('CLEAR_DTCS'), { timeoutMs: 100 });
    const probe = queue.send(mintProbeCommand('READ_DTC_UDS'), { timeoutMs: 100 });
    queue.restrictToReadOnly();
    const rejected = Promise.all([
      expect(clear).rejects.toThrow(),
      expect(probe).rejects.toThrow(),
    ]);
    await clock.advance(1);
    await rejected;
    expect(transport.written).toEqual([]);
    const read = queue.send(RPM, { timeoutMs: 100 });
    await clock.advance(50);
    expect(await read).toMatchObject({ status: 'FRAME' });
    expect(transport.written).toEqual(['010C']);
  });
  it('um comando por vez, na ordem', async () => {
    const clock = new TestClock();
    const t = new ScriptedTransport(
      clock,
      (l) => `${l}\r${l === 'ATZ' ? 'ELM327 v1.5' : '41 0C 1A F8'}\r\r>`,
    );
    const q = new CommandQueue(t, clock);
    const a = q.send(ATZ, { timeoutMs: 100 });
    const b = q.send(RPM, { timeoutMs: 100 });
    await clock.advance(5);
    expect(t.written).toEqual(['ATZ']); // o segundo espera o primeiro
    await clock.advance(50);
    expect(await a).toEqual({ status: 'FRAME', lines: ['ELM327 v1.5'] });
    expect(await b).toEqual({ status: 'FRAME', lines: ['41 0C 1A F8'] });
    expect(t.written).toEqual(['ATZ', '010C']);
  });

  it('sem > dentro do prazo vira TIMEOUT e a resposta atrasada não vai para o próximo comando', async () => {
    const clock = new TestClock();
    let n = 0;
    const t = new ScriptedTransport(clock, () => null);
    const q = new CommandQueue(t, clock, 500);
    const first = q.send(TEMP, { timeoutMs: 100 });
    await clock.advance(100 + TIMEOUT_SETTLE_MS);
    expect(await first).toEqual({ status: 'TIMEOUT' });

    const second = q.send(RPM, { timeoutMs: 100 });
    await clock.advance(50);
    expect(t.written).toEqual(['0105']); // espera o dreno antes de escrever
    t.emit('41 05 84\r\r>'); // resposta atrasada do 0105
    n++;
    await clock.advance(1);
    expect(t.written).toEqual(['0105', '010C']);
    t.emit('41 0C 1A F8\r\r>');
    await clock.advance(1);
    expect(await second).toEqual({ status: 'FRAME', lines: ['41 0C 1A F8'] });
    expect(n).toBe(1);
  });

  it('resposta que chega logo depois do prazo (celular travado) ainda vale', async () => {
    const clock = new TestClock();
    const t = new ScriptedTransport(clock, () => null);
    const q = new CommandQueue(t, clock, 500);
    const first = q.send(TEMP, { timeoutMs: 100 });
    await clock.advance(100);
    t.emit('41 05 84\r\r>');
    await clock.advance(1);
    expect(await first).toEqual({ status: 'FRAME', lines: ['41 05 84'] });
  });

  it('resposta atrasada que não vem nem na carência: fila perde a sincronia e se encerra', async () => {
    const clock = new TestClock();
    const t = new ScriptedTransport(clock, () => null);
    const q = new CommandQueue(t, clock, 300);
    expect(await settle(clock, q.send(TEMP, { timeoutMs: 100 }), 100 + TIMEOUT_SETTLE_MS)).toEqual({
      status: 'TIMEOUT',
    });
    t.emit('41 05'); // pedaço incompleto da resposta atrasada
    const second = q.send(RPM, { timeoutMs: 100 });
    await clock.advance(300);
    expect(await second).toEqual({ status: 'DISCONNECTED' });
    expect(q.lostReason).toBe('LOST_SYNC');
    expect(t.written).toEqual(['0105']); // o pedido seguinte nunca foi escrito
  });

  it('P1-04, comandos diferentes: resposta após a carência nunca conclui o pedido seguinte', async () => {
    const clock = new TestClock();
    const t = new ScriptedTransport(clock, () => null);
    const q = new CommandQueue(t, clock, 300);
    void q.send(TEMP, { timeoutMs: 100 });
    await clock.advance(100 + TIMEOUT_SETTLE_MS);
    const second = q.send(RPM, { timeoutMs: 1000 });
    let secondResult: unknown = null;
    void second.then((r) => (secondResult = r));
    await clock.advance(299);
    expect(secondResult).toBeNull(); // ainda na carência
    await clock.advance(2);
    t.emit('41 05 7B\r>'); // a resposta antiga chega tarde demais
    await clock.advance(1);
    expect(await second).toEqual({ status: 'DISCONNECTED' });
    expect(await q.send(RPM, { timeoutMs: 100 })).toEqual({ status: 'DISCONNECTED' });
    expect(t.written).toEqual(['0105']);
  });

  it('P1-04, mesmo comando: resposta após a carência não é entregue ao novo pedido', async () => {
    const clock = new TestClock();
    const t = new ScriptedTransport(clock, () => null);
    const q = new CommandQueue(t, clock, 300);
    void q.send(TEMP, { timeoutMs: 100 });
    await clock.advance(100 + TIMEOUT_SETTLE_MS);
    const again = q.send(TEMP, { timeoutMs: 1000 });
    await clock.advance(301);
    t.emit('41 05 7B\r>');
    await clock.advance(1);
    expect(await again).toEqual({ status: 'DISCONNECTED' });
    expect(q.lostReason).toBe('LOST_SYNC');
    expect(t.written).toEqual(['0105']);
  });

  it('P1-04, cancelamento sem resposta posterior: o pedido seguinte não é enviado', async () => {
    const clock = new TestClock();
    const t = new ScriptedTransport(clock, () => null);
    const q = new CommandQueue(t, clock, 300);
    const token = new CancelToken();
    const first = q.send(TEMP, { timeoutMs: 1000, signal: token });
    await clock.advance(10);
    token.cancel();
    expect(await first).toEqual({ status: 'CANCELLED' });
    const next = q.send(RPM, { timeoutMs: 100, signal: new CancelToken() });
    await clock.advance(400);
    t.emit('41 05 7B\r>');
    await clock.advance(1);
    expect(await next).toEqual({ status: 'DISCONNECTED' });
    expect(q.lostReason).toBe('LOST_SYNC');
    expect(t.written).toEqual(['0105']);
  });

  it('cancelamento com resposta dentro da carência: descarta e segue sincronizado', async () => {
    const clock = new TestClock();
    const t = new ScriptedTransport(clock, (l) => (l === '010C' ? '41 0C 1A F8\r>' : null));
    const q = new CommandQueue(t, clock, 300);
    const token = new CancelToken();
    void q.send(TEMP, { timeoutMs: 1000, signal: token });
    await clock.advance(10);
    token.cancel();
    const next = q.send(RPM, { timeoutMs: 100 });
    await clock.advance(50);
    t.emit('41 05 7B\r>'); // resposta do pedido cancelado: descartada
    await clock.advance(20);
    expect(await next).toEqual({ status: 'FRAME', lines: ['41 0C 1A F8'] });
    expect(q.lostReason).toBeNull();
  });

  it('P1-04, falha de escrita: encerra a fila e não escreve mais nada', async () => {
    const clock = new TestClock();
    const t = new ScriptedTransport(clock, () => '41 0C 1A F8\r>');
    let fail = true;
    const write = t.write.bind(t);
    t.write = (bytes) => (fail ? Promise.reject(new Error('gatt')) : write(bytes));
    const q = new CommandQueue(t, clock, 300);
    expect(await settle(clock, q.send(RPM, { timeoutMs: 100 }), 10)).toEqual({
      status: 'DISCONNECTED',
    });
    expect(q.lostReason).toBe('WRITE_FAILED');
    fail = false;
    expect(await q.send(RPM, { timeoutMs: 100 })).toEqual({ status: 'DISCONNECTED' });
    expect(t.written).toEqual([]);
  });

  it('cancelamento: devolve CANCELLED na hora e não escreve mais nada', async () => {
    const clock = new TestClock();
    const t = new ScriptedTransport(clock, () => null);
    const q = new CommandQueue(t, clock);
    const token = new CancelToken();
    const inFlight = q.send(TEMP, { timeoutMs: 1000, signal: token });
    const queued = q.send(RPM, { timeoutMs: 1000, signal: token });
    await clock.advance(10);
    token.cancel();
    expect(await inFlight).toEqual({ status: 'CANCELLED' });
    await clock.advance(5000);
    expect(await queued).toEqual({ status: 'CANCELLED' });
    expect(await q.send(RPM, { timeoutMs: 10, signal: token })).toEqual({ status: 'CANCELLED' });
    expect(t.written).toEqual(['0105']);
  });

  it('queda do link: comando em andamento e seguintes viram DISCONNECTED', async () => {
    const clock = new TestClock();
    const t = new ScriptedTransport(clock, () => null);
    const q = new CommandQueue(t, clock);
    const pending = q.send(TEMP, { timeoutMs: 1000 });
    await clock.advance(10);
    t.drop();
    expect(await pending).toEqual({ status: 'DISCONNECTED' });
    expect(await q.send(RPM, { timeoutMs: 10 })).toEqual({ status: 'DISCONNECTED' });
  });

  it('falha de escrita vira DISCONNECTED', async () => {
    const clock = new TestClock();
    const t = new ScriptedTransport(clock, () => null);
    t.write = () => Promise.reject(new Error('link'));
    const q = new CommandQueue(t, clock);
    const r = q.send(TEMP, { timeoutMs: 1000 });
    await clock.advance(1);
    expect(await r).toEqual({ status: 'DISCONNECTED' });
  });

  it('resposta sem pedido é descartada', async () => {
    const clock = new TestClock();
    const t = new ScriptedTransport(clock, () => '41 0C 1A F8\r>');
    const q = new CommandQueue(t, clock);
    t.emit('LIXO\r>');
    const r = q.send(RPM, { timeoutMs: 100 });
    await clock.advance(20);
    expect(await r).toEqual({ status: 'FRAME', lines: ['41 0C 1A F8'] });
    q.close();
  });
});
