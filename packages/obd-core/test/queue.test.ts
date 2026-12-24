import { describe, expect, it } from 'vitest';

import { CancelToken, CommandPolicy, CommandQueue } from '../src';
import { BREATHE_MS, TIMEOUT_SETTLE_MS } from '../src/elm327/queue';
import {
  mintModuleServiceCommand,
  mintProbeCommand,
  mintServiceCommand,
} from '../src/policy/commands';
import { ScriptedTransport, TestClock } from './support';

const ATZ = CommandPolicy.adapter('RESET');
const RPM = CommandPolicy.ecu('ENGINE_RPM');
const TEMP = CommandPolicy.ecu('COOLANT_TEMP');

async function settle<T>(clock: TestClock, promise: Promise<T>, ms: number): Promise<T> {
  await clock.advance(ms);
  return promise;
}

describe('CommandQueue', () => {
  it('respira antes do próximo comando depois de um tropeço', async () => {
    const clock = new TestClock();
    const transport = new ScriptedTransport(clock, () => '41 0C 00 00\r\r>');
    const queue = new CommandQueue(transport, clock);
    queue.breathe();
    const reply = queue.send(RPM, { timeoutMs: 100 });
    await clock.advance(BREATHE_MS - 1);
    expect(transport.written).toHaveLength(0);
    expect((await settle(clock, reply, 60)).status).toBe('FRAME');
    expect(transport.written).toHaveLength(1);
  });

  it('sem módulos: recusa a descoberta e o apagar de módulos, aceita leitura e modo 04', async () => {
    const clock = new TestClock();
    const transport = new ScriptedTransport(clock, () => '44\r\r>');
    const queue = new CommandQueue(transport, clock);
    queue.blockModules();
    for (const command of [
      mintProbeCommand('HEADER_ABS'),
      mintProbeCommand('PROTOCOL_KWP_FAST'),
      mintModuleServiceCommand('CLEAR_DTC_UDS'),
    ])
      await expect(queue.send(command, { timeoutMs: 100 })).rejects.toThrow('allowlist');
    const clear = queue.send(mintServiceCommand('CLEAR_DTCS'), { timeoutMs: 100 });
    expect((await settle(clock, clear, 50)).status).toBe('FRAME');
  });

  it('bloqueia comandos de serviço já enfileirados quando a inspeção passa a somente leitura', async () => {
    const clock = new TestClock();
    const transport = new ScriptedTransport(clock, () => '41 0C 00 00\r\r>');
    const queue = new CommandQueue(transport, clock);
    const clear = queue.send(mintServiceCommand('CLEAR_DTCS'), { timeoutMs: 100 });
    const probe = queue.send(mintProbeCommand('READ_DTC_UDS'), { timeoutMs: 100 });
    const module = queue.send(mintModuleServiceCommand('CLEAR_DTC_KWP'), { timeoutMs: 100 });
    queue.restrictToReadOnly();
    const rejected = Promise.all([
      expect(clear).rejects.toThrow(),
      expect(probe).rejects.toThrow(),
      expect(module).rejects.toThrow(),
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
