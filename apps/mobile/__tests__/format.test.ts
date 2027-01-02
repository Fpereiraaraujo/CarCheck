import type { Reading } from '@carcheck/obd-core';

import {
  formatDateTime,
  formatNumber,
  formatReading,
  parseDate,
  typeDate,
} from '@/design-system/format';
import { keyboardOverlap, scrollToField } from '@/design-system/useKeyboardSpace';

const ok = (value: number, unit: 'celsius' | 'rpm' | 'volt'): Reading<number> => ({
  status: 'OK',
  value,
  unit,
  kind: 'MEASURED',
  at: 0,
  origin: 'SIMULATED',
  ecu: '7E8',
  raw: 'SIMULADO',
});

describe('formatação de leituras', () => {
  it('formata valores com unidade e vírgula decimal', () => {
    expect(formatReading(ok(92, 'celsius')).text).toBe('92 °C');
    expect(formatReading(ok(850, 'rpm')).text).toBe('850 rpm');
    expect(formatReading(ok(14.1, 'volt')).text).toBe('14,1 V');
  });

  it('não mostra "-0" e usa o sinal de menos tipográfico', () => {
    expect(formatNumber(-0.3, 'percent')).toBe('0');
    expect(formatNumber(-0.04, 'volt')).toBe('0,0');
    expect(formatNumber(-5, 'percent')).toBe('\u22125');
    expect(formatNumber(-2.25, 'degree')).toBe('\u22122,3');
  });

  it('mostra zero só quando o carro respondeu zero', () => {
    expect(formatReading(ok(0, 'rpm')).text).toBe('0 rpm');
  });

  it.each([
    ['UNSUPPORTED', 'Indisponível'],
    ['TIMEOUT', 'Sem resposta'],
    ['INVALID', 'Resposta inválida'],
    ['NOT_REQUESTED', 'Não consultado'],
  ] as const)('valor ausente (%s) vira texto, nunca zero', (status, text) => {
    const r = formatReading({ status, at: null, origin: 'SIMULATED' });
    expect(r).toEqual({ text, available: false });
    expect(r.text).not.toMatch(/\d/);
  });

  it('formata data e hora no padrão brasileiro', () => {
    expect(formatDateTime(new Date(2026, 11, 5, 9, 7).getTime())).toBe('05/12/2026 às 09:07');
  });
});

describe('data digitada no teclado de números', () => {
  const typed = (keys: string) => [...keys].reduce((text, k) => typeDate(text, text + k), '');
  it('põe as barras sozinha e aceita quem digita com barra', () => {
    expect(typed('24122026')).toBe('24/12/2026');
    expect(typed('241')).toBe('24/1');
    expect(typeDate('', '1/2/2026')).toBe('01/02/2026');
    expect(typeDate('1/03/2026', '13/03/2026')).toBe('13/03/2026');
    expect(typed('241220269')).toBe('24/12/2026');
  });
  it('oito números sem barra também valem', () => {
    const now = new Date(2026, 11, 24, 15).getTime();
    expect(parseDate('24122026', now)).toBe(parseDate('24/12/2026', now));
    expect(parseDate('24122026', now)).not.toBeNull();
    expect(parseDate('2412', now)).toBeNull();
  });
  it('ao apagar não devolve o que a pessoa tirou', () => {
    expect(typeDate('24/1', '24/')).toBe('24/');
    expect(typeDate('24/', '24')).toBe('24');
  });
});

it('teclado: só reserva o que cobre a tela', () => {
  expect(keyboardOverlap(0, 800, 500)).toBe(300);
  expect(keyboardOverlap(0, 500, 500)).toBe(0);
  expect(keyboardOverlap(NaN, 800, 500)).toBe(0);
});

it('teclado: rola até o campo e o botão de baixo, sem tirar o campo da tela', () => {
  const list = { y: 50, height: 400 };
  expect(scrollToField({ y: 420, height: 56 }, list)).toBe(114);
  expect(scrollToField({ y: 100, height: 56 }, list)).toBe(0);
  // Campo alto (observação) numa área pequena: o começo dele continua visível.
  expect(scrollToField({ y: 90, height: 300 }, { y: 50, height: 300 })).toBe(40);
});
