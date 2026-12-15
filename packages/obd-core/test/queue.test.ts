import { describe, expect, it } from 'vitest';

import { CancelToken, CommandPolicy, CommandQueue } from '../src';
import { TIMEOUT_SETTLE_MS } from '../src/elm327/queue';
import { ScriptedTransport, TestClock } from './support';

const ATZ = CommandPolicy.adapter('RESET');
const RPM = CommandPolicy.ecu('ENGINE_RPM');
const TEMP = CommandPolicy.ecu('COOLANT_TEMP');

describe('CommandQueue', () => {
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

  it('se a resposta atrasada nunca vem, segue após a carência e descarta bytes soltos', async () => {
    const clock = new TestClock();
    const t = new ScriptedTransport(clock, () => null);
    const q = new CommandQueue(t, clock, 300);
    void q.send(TEMP, { timeoutMs: 100 });
    await clock.advance(100 + TIMEOUT_SETTLE_MS);
    t.emit('41 05'); // pedaço incompleto da resposta atrasada
    const second = q.send(RPM, { timeoutMs: 100 });
    await clock.advance(300);
    expect(t.written).toEqual(['0105', '010C']);
    t.emit('41 0C 1A F8\r>');
    await clock.advance(1);
    expect(await second).toEqual({ status: 'FRAME', lines: ['41 0C 1A F8'] });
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
