import { describe, expect, it } from 'vitest';

import { classifyReply, cleanFrame, ResponseFramer } from '../src';

const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

describe('ResponseFramer', () => {
  it('junta pedaços até o prompt e devolve cada resposta', () => {
    const f = new ResponseFramer();
    expect(f.push(bytes('41 0C'))).toEqual([]);
    expect(f.push(bytes(' 1A F8\r\r>41'))).toEqual(['41 0C 1A F8\r\r']);
    expect(f.pending).toBe('41');
    expect(f.push(bytes(' 05 84\r>'))).toEqual(['41 05 84\r']);
  });

  it('resposta sem fim passa do limite e é descartada', () => {
    const f = new ResponseFramer();
    f.push(bytes('A'.repeat(4096)));
    expect(f.overflowed).toBe(false);
    f.push(bytes('A'));
    expect(f.overflowed).toBe(true);
    expect(f.pending).toBe('');
  });

  it('ignora bytes nulos e descarta resto com reset', () => {
    const f = new ResponseFramer();
    expect(f.push(Uint8Array.from([0x4f, 0x00, 0x4b, 0x3e]))).toEqual(['OK']);
    f.push(bytes('lixo'));
    f.reset();
    expect(f.pending).toBe('');
  });

  it('duas respostas no mesmo pedaço', () => {
    expect(new ResponseFramer().push(bytes('OK\r>OK\r>'))).toEqual(['OK\r', 'OK\r']);
  });
});

describe('cleanFrame', () => {
  it('remove eco, SEARCHING..., BUS INIT ok, linhas vazias e espaços nas pontas', () => {
    expect(
      cleanFrame('0100\r\nSEARCHING...\r\n BUS INIT: ...OK\r\n41 00 BE 3F A8 13 \r\n\r\n', '0100'),
    ).toEqual(['41 00 BE 3F A8 13']);
  });

  it('eco com espaços também é reconhecido', () => {
    expect(cleanFrame('AT Z\r\rELM327 v1.5\r', 'ATZ')).toEqual(['ELM327 v1.5']);
  });

  it('sem comando enviado, nada é tratado como eco', () => {
    expect(cleanFrame('03\r43 00\r', null)).toEqual(['03', '43 00']);
  });
});

describe('classifyReply', () => {
  it.each([
    [['OK'], 'OK'],
    [['NO DATA'], 'NO_DATA'],
    [[], 'NO_DATA'],
    [['?'], 'UNKNOWN_COMMAND'],
    [['UNABLE TO CONNECT'], 'UNABLE_TO_CONNECT'],
    [['STOPPED'], 'STOPPED'],
    [['CAN ERROR'], 'BUS_ERROR'],
    [['BUS INIT: ...ERROR'], 'BUS_ERROR'],
    [['<DATA ERROR'], 'BUS_ERROR'],
    [['BUFFER FULL'], 'BUS_ERROR'],
    [['7E8 06 41 00 BE 3F A8 13 00'], 'DATA'],
    [['00A', '0: 43 04 01 33 01', '1: 71 04 20'], 'DATA'],
    [['ELM327 v1.5'], 'TEXT'],
    [['14.1V'], 'TEXT'],
  ])('%j → %s', (lines, kind) => {
    expect(classifyReply(lines).kind).toBe(kind);
  });
});
