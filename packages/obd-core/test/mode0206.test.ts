import { describe, expect, it } from 'vitest';

import type { EcuMessage } from '../src/decoder/frames';
import {
  decodeFreezeFrameDtc,
  decodeFreezeFramePid,
  decodeFreezeFrameSupport,
  decodeMonitorTests,
  decodeSupportedMids,
} from '../src/decoder/mode0206';
import { PID_SPECS } from '../src/decoder/obd';

const msg = (...data: number[]): EcuMessage[] => [{ ecu: '7E8', data }];

describe('ADR 0013: foto da falha (modo 02)', () => {
  it('código da foto; 0000 é "sem foto"', () => {
    expect(decodeFreezeFrameDtc(msg(0x42, 0x02, 0x00, 0x03, 0x01))).toBe('P0301');
    expect(decodeFreezeFrameDtc(msg(0x42, 0x02, 0x00, 0x00, 0x00))).toBeNull();
    expect(decodeFreezeFrameDtc(msg(0x42, 0x02, 0x00))).toBe('INVALID');
  });

  it('mapa e valores com a fórmula do modo 01, com o byte do quadro', () => {
    expect([...(decodeFreezeFrameSupport(msg(0x42, 0, 0, 0x18, 0x18, 0, 0)) ?? [])]).toEqual([
      4, 5, 12, 13,
    ]);
    expect(decodeFreezeFramePid(msg(0x42, 0x0c, 0x00, 0x0c, 0x80), PID_SPECS.ENGINE_RPM)).toBe(800);
    expect(decodeFreezeFramePid(msg(0x42, 0x05, 0x00, 0x82), PID_SPECS.COOLANT_TEMP)).toBe(90);
    // Faltou byte: fica de fora, nunca zero.
    expect(decodeFreezeFramePid(msg(0x42, 0x0c, 0x00, 0x0c), PID_SPECS.ENGINE_RPM)).toBeNull();
  });
});

describe('ADR 0013: testes da central (modo 06, CAN)', () => {
  it('mapa de MIDs', () => {
    expect([...(decodeSupportedMids(msg(0x46, 0x00, 0xc0, 0x00, 0x00, 0x01), 0) ?? [])]).toEqual([
      1, 2, 32,
    ]);
  });

  it('registros de 9 bytes, veredito pelos limites brutos e escala conhecida', () => {
    const r = decodeMonitorTests(
      msg(
        0x46,
        // catalisador: TID 0x80, UASID 0x01, valor 0x0050, mín 0, máx 0x0064 → dentro
        0x21,
        0x80,
        0x01,
        0x00,
        0x50,
        0x00,
        0x00,
        0x00,
        0x64,
        // TID 0x81, UASID 0x0B (V), valor 0.9 V acima do máx 0.8 V → fora
        0x21,
        0x81,
        0x0b,
        0x03,
        0x84,
        0x00,
        0x00,
        0x03,
        0x20,
      ),
      0x21,
    );
    expect(r).toHaveLength(2);
    expect(r?.[0]).toMatchObject({ passed: true, value: 80, max: 100, unit: 'none' });
    expect(r?.[1]).toMatchObject({ passed: false, value: 0.9, max: 0.8, unit: 'V' });
  });

  it('com sinal (0x80+) e unidade desconhecida sem número', () => {
    const r = decodeMonitorTests(
      msg(0x46, 0x01, 0x01, 0x81, 0xff, 0xf6, 0xff, 0xec, 0x00, 0x0a),
      0x01,
    );
    expect(r?.[0]).toMatchObject({ passed: true, value: -10, min: -20, max: 10 });
    const unknown = decodeMonitorTests(
      msg(0x46, 0x01, 0x01, 0x7e, 0x00, 0x05, 0x00, 0x00, 0x00, 0x04),
      0x01,
    );
    expect(unknown?.[0]).toMatchObject({ passed: false, value: null, unit: null });
  });

  it('formato que não confere (protocolo antigo, MID trocado) vira null', () => {
    expect(decodeMonitorTests(msg(0x46, 0x01, 0x11, 0x00, 0x22), 0x01)).toBeNull();
    expect(decodeMonitorTests(msg(0x46, 0x02, 0x01, 0x01, 0, 0, 0, 0, 0, 0), 0x01)).toBeNull();
  });
});
