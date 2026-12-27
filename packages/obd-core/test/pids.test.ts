import { describe, expect, it } from 'vitest';

import { decodeCoolantTemperature, decodeEngineRpm, parseHexBytes } from '../src';

describe('decodeEngineRpm (PID 0C)', () => {
  it('rejeita fragmentos em linhas diferentes', () => {
    expect(decodeEngineRpm('41 0C 1A\rF8')).toBeNull();
    expect(decodeCoolantTemperature('41 05\n84')).toBeNull();
  });

  it('rejeita byte dividido e preserva zero válido com terminador', () => {
    expect(decodeCoolantTemperature('41 05 8 4')).toBeNull();
    expect(decodeEngineRpm('41 0C 00 00\r')).toBe(0);
  });

  it('converte 41 0C 1A F8 em 1726 rpm', () => {
    expect(decodeEngineRpm('41 0C 1A F8')).toBe(1726);
  });

  it('aceita a resposta sem espaços (ATS0)', () => {
    expect(decodeEngineRpm('410C1AF8')).toBe(1726);
  });

  it('não converte resposta de outro PID', () => {
    expect(decodeEngineRpm('41 0D 1A F8')).toBeNull();
  });

  it('não converte resposta incompleta em zero', () => {
    expect(decodeEngineRpm('41 0C 1A')).toBeNull();
  });
});

describe('decodeCoolantTemperature (PID 05)', () => {
  it('converte 41 05 84 em 92 °C', () => {
    expect(decodeCoolantTemperature('41 05 84')).toBe(92);
  });

  it('não converte NO DATA', () => {
    expect(decodeCoolantTemperature('NO DATA')).toBeNull();
  });
});

describe('parseHexBytes', () => {
  it('rejeita número ímpar de dígitos', () => {
    expect(parseHexBytes('41 0')).toBeNull();
  });

  it('rejeita texto vazio', () => {
    expect(parseHexBytes('   ')).toBeNull();
  });
});
