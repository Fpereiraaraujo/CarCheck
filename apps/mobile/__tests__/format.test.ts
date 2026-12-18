import type { Reading } from '@carcheck/obd-core';

import { formatDateTime, formatNumber, formatReading } from '@/design-system/format';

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
