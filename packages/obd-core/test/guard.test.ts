import { describe, expect, it } from 'vitest';

import {
  MAX_NETWORK_FAULTS,
  SessionGuard,
  VEHICLE_OFF_MS,
  VEHICLE_OFF_REQUESTS,
} from '../src/elm327/guard';
import type { RequestOutcome } from '../src/elm327/protocol';
import { classifyReply, showsAdapterReset } from '../src/elm327/response';

const reply = (...lines: string[]): RequestOutcome => ({
  kind: 'REPLY',
  reply: classifyReply(lines),
});

function make(headers = true) {
  let now = 0;
  const clock = { now: () => now, schedule: () => () => undefined };
  const guard = new SessionGuard(clock, { headers, family: 'CAN11' });
  return { guard, tick: (ms: number) => (now += ms) };
}

describe('SessionGuard (ADR 0024)', () => {
  it('quadro que perdeu um byte no meio não passa, mesmo com o tamanho parecendo certo', () => {
    const { guard } = make();
    guard.learn(['7E80641000000000000']);
    // 41 01 81 07 E5 00 (6 bytes) + 1 de preenchimento; sem o 07, sobram 7 bytes = 1 + 6.
    expect(guard.inspect('0101', reply('7E806410181E50000'))).toBe('DAMAGED');
    expect(guard.inspect('0101', reply('7E80641018107E50000'))).toBe('OK');
  });

  it('a mesma resposta curta duas vezes é o jeito da central, não perda', () => {
    const { guard } = make();
    guard.learn(['7E80641000000000000']);
    const short = reply('7E803410D00');
    expect(guard.inspect('010D', short)).toBe('DAMAGED');
    expect(guard.acceptRepeated(short, short)).toBe(true);
    expect(guard.inspect('010D', short)).toBe('OK');
    expect(guard.acceptRepeated(reply('7E80341'), reply('7E80341'))).toBe(false);
  });

  it('um erro de rede passa; dois seguidos param; uma resposta boa zera a conta', () => {
    const { guard } = make();
    expect(MAX_NETWORK_FAULTS).toBe(2);
    expect(guard.inspect('010C', reply('CAN ERROR'))).toBe('OK');
    expect(guard.inspect('010D', reply('7E803410D0000000000'))).toBe('OK');
    expect(guard.inspect('010C', reply('BUS ERROR'))).toBe('OK');
    expect(guard.inspect('010C', reply('CAN ERROR'))).toBe('BUS_FAULT');
  });

  it('carro desligado exige quantidade e tempo de silêncio', () => {
    const { guard, tick } = make();
    for (let i = 0; i < VEHICLE_OFF_REQUESTS * 3; i++) {
      expect(guard.inspect('010D', reply('NO DATA'))).toBe('OK');
      tick(100);
    }
    tick(VEHICLE_OFF_MS);
    expect(guard.inspect('010D', reply('NO DATA'))).toBe('VEHICLE_OFF');
  });

  it('silêncio em consultas que o carro pode não ter não conta como desligado', () => {
    const { guard, tick } = make();
    for (const text of ['0A', '07', '0601', '020200', '1902FF', 'ATRV']) {
      for (let i = 0; i < 10; i++) {
        expect(guard.inspect(text, reply('NO DATA'))).toBe('OK');
        tick(5000);
      }
    }
  });

  it('reconhece o reinício do adaptador', () => {
    expect(showsAdapterReset('\r\rLV RESET\r\r')).toBe(true);
    expect(showsAdapterReset('\r\rELM327 v1.5\r\r')).toBe(true);
    expect(showsAdapterReset('7E804410C0D48000000\r\r')).toBe(false);
  });
});
