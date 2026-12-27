import { describe, expect, it } from 'vitest';

import {
  decodeDtcBytes,
  decodeDtcs,
  decodeMonitorStatus,
  decodePid,
  decodeReadiness,
  decodeSupportedPids,
  familyFromDescription,
  mergeDtcs,
  parseAdapterVoltage,
  parseFrames,
  PID_SPECS,
  type EcuMessage,
} from '../src';

const msgs = (
  lines: string[],
  headers = false,
  family: 'CAN11' | 'CAN29' | 'LEGACY' | null = null,
) => {
  const r = parseFrames(lines, { headers, family });
  if (!r.ok) throw new Error(r.reason);
  return r.messages;
};

describe('valores de referência (SAE J1979)', () => {
  it('41 0C 1A F8 → 1726 rpm', () => {
    expect(decodePid(msgs(['41 0C 1A F8']), PID_SPECS.ENGINE_RPM)).toMatchObject({
      status: 'OK',
      value: 1726,
    });
  });
  it('41 05 84 → 92 °C', () => {
    expect(decodePid(msgs(['41 05 84']), PID_SPECS.COOLANT_TEMP)).toMatchObject({
      status: 'OK',
      value: 92,
    });
  });
  it('41 0D 00 → 0 km/h, OK e medido', () => {
    const r = decodePid(msgs(['41 0D 00']), PID_SPECS.VEHICLE_SPEED);
    expect(r).toMatchObject({ status: 'OK', value: 0 });
    expect(PID_SPECS.VEHICLE_SPEED.kind).toBe('MEASURED');
  });
  it('41 04 FF → 100 % (carga calculada)', () => {
    expect(decodePid(msgs(['41 04 FF']), PID_SPECS.ENGINE_LOAD)).toMatchObject({ value: 100 });
    expect(PID_SPECS.ENGINE_LOAD.kind).toBe('CALCULATED');
  });
  it('41 11 80 → 50,2 % (borboleta)', () => {
    const r = decodePid(msgs(['41 11 80']), PID_SPECS.THROTTLE_POS);
    expect(r.status === 'OK' && r.value).toBeCloseTo(50.196, 2);
  });
  it('41 42 37 14 → 14,1 V', () => {
    expect(decodePid(msgs(['41 42 37 14']), PID_SPECS.CONTROL_MODULE_VOLTAGE)).toMatchObject({
      value: 14.1,
    });
  });
  it.each([
    ['41 0B 23', 'INTAKE_PRESSURE', 35, 'kpa'],
    ['41 0F 46', 'INTAKE_AIR_TEMP', 30, 'celsius'],
    ['41 10 01 F4', 'MAF_FLOW', 5, 'g/s'],
    ['41 0E 94', 'TIMING_ADVANCE', 10, 'degree'],
    ['41 0E 00', 'TIMING_ADVANCE', -64, 'degree'],
    ['41 06 80', 'SHORT_FUEL_TRIM_1', 0, 'percent'],
    ['41 07 70', 'LONG_FUEL_TRIM_1', -12.5, 'percent'],
    ['41 33 5E', 'BARO_PRESSURE', 94, 'kpa'],
  ] as const)('ADR 0010: %s → %s = %s %s', (line, request, value, unit) => {
    expect(decodePid(msgs([line]), PID_SPECS[request])).toMatchObject({ status: 'OK', value });
    expect(PID_SPECS[request].unit).toBe(unit);
  });
  it('ADR 0010: resposta incompleta não vira zero', () => {
    expect(decodePid(msgs(['41 10 01']), PID_SPECS.MAF_FLOW).status).toBe('INVALID');
  });
  it('ADR 0009: 41 21 00 2A → 42 km com a luz acesa', () => {
    expect(decodePid(msgs(['41 21 00 2A']), PID_SPECS.DISTANCE_WITH_MIL)).toMatchObject({
      status: 'OK',
      value: 42,
    });
    expect(PID_SPECS.DISTANCE_WITH_MIL.unit).toBe('km');
  });
  it('ADR 0009: 41 31 01 2C → 300 km desde a limpeza', () => {
    expect(decodePid(msgs(['41 31 01 2C']), PID_SPECS.DISTANCE_SINCE_CLEAR)).toMatchObject({
      value: 300,
    });
  });
  it('ADR 0009: 41 4E FF FF → 65.535 min (o contador para no máximo)', () => {
    expect(decodePid(msgs(['41 4E FF FF']), PID_SPECS.TIME_SINCE_CLEAR)).toMatchObject({
      value: 65535,
    });
    expect(PID_SPECS.TIME_SINCE_CLEAR.unit).toBe('minutes');
  });
  it('ADR 0009: resposta com um byte a menos é inválida, nunca zero', () => {
    expect(decodePid(msgs(['41 31 01']), PID_SPECS.DISTANCE_SINCE_CLEAR).status).toBe('INVALID');
  });
});

describe('decodePid: nunca inventa valor', () => {
  it('bytes faltando → INVALID', () => {
    expect(decodePid(msgs(['41 0C 1A']), PID_SPECS.ENGINE_RPM).status).toBe('INVALID');
  });
  it('PID trocado → INVALID', () => {
    expect(decodePid(msgs(['41 0D 00']), PID_SPECS.COOLANT_TEMP).status).toBe('INVALID');
  });
  it('negativa 7F 01 12 → UNSUPPORTED', () => {
    expect(decodePid(msgs(['7F 01 12']), PID_SPECS.VEHICLE_SPEED).status).toBe('UNSUPPORTED');
  });
  it('várias centrais: prefere o motor (7E8)', () => {
    const m = msgs(['7E9 03 41 05 78 AA AA AA AA', '7E8 03 41 05 84 00 00 00 00'], true, 'CAN11');
    expect(decodePid(m, PID_SPECS.COOLANT_TEMP)).toMatchObject({ value: 92, ecu: '7E8' });
  });
});

describe('tabela de PIDs suportados', () => {
  it('0100 BE 3F A8 13', () => {
    const s = decodeSupportedPids(msgs(['41 00 BE 3F A8 13']), 0x00)!;
    expect([...s].sort((a, b) => a - b)).toEqual([
      1, 3, 4, 5, 6, 7, 11, 12, 13, 14, 15, 16, 17, 19, 21, 28, 31, 32,
    ]);
  });
  it('resposta errada → null', () => {
    expect(decodeSupportedPids(msgs(['41 20 00']), 0x00)).toBeNull();
  });
  it('união de várias centrais', () => {
    const m: EcuMessage[] = [
      { ecu: '7E8', data: [0x41, 0x00, 0x80, 0, 0, 0] },
      { ecu: '7E9', data: [0x41, 0x00, 0x08, 0, 0, 0] },
    ];
    expect([...decodeSupportedPids(m, 0x00)!]).toEqual([1, 5]);
  });
});

describe('status dos monitores (PID 01)', () => {
  it('MIL acesa e 3 códigos', () => {
    expect(decodeMonitorStatus(msgs(['41 01 83 07 E5 00']))).toMatchObject({
      milOn: true,
      dtcCount: 3,
    });
  });
  it('MIL apagada', () => {
    expect(decodeMonitorStatus(msgs(['41 01 00 07 E5 00']))).toMatchObject({
      milOn: false,
      dtcCount: 0,
    });
  });
  it('curto → INVALID; negativa → UNSUPPORTED; outra coisa → INVALID', () => {
    expect(decodeMonitorStatus(msgs(['41 01 83']))).toBe('INVALID');
    expect(decodeMonitorStatus(msgs(['7F 01 12']))).toBe('UNSUPPORTED');
    expect(decodeMonitorStatus(msgs(['41 05 84']))).toBe('INVALID');
  });
});

describe('monitores de prontidão (PID 01, bytes B–D)', () => {
  const bytes = (line: string) => line.split(' ').map((h) => parseInt(h, 16));
  it('gasolina com tudo concluído', () => {
    const r = decodeReadiness(bytes('41 01 00 07 E5 00'));
    expect(r.ignition).toBe('SPARK');
    expect(r.monitors.map((m) => m.id)).toEqual([
      'MISFIRE',
      'FUEL_SYSTEM',
      'COMPONENTS',
      'CATALYST',
      'EVAP_SYSTEM',
      'OXYGEN_SENSOR',
      'OXYGEN_SENSOR_HEATER',
      'EGR_SYSTEM',
    ]);
    expect(r.monitors.every((m) => m.complete)).toBe(true);
    expect(r.monitors.filter((m) => m.continuous)).toHaveLength(3);
  });
  it('bits de incompleto em B e D', () => {
    const r = decodeReadiness(bytes('41 01 00 17 E5 21'));
    const incomplete = r.monitors.filter((m) => !m.complete).map((m) => m.id);
    expect(incomplete).toEqual(['MISFIRE', 'CATALYST', 'OXYGEN_SENSOR']);
  });
  it('diesel usa a outra tabela e ignora bits reservados', () => {
    const r = decodeReadiness(bytes('41 01 00 0F FF 40'));
    expect(r.ignition).toBe('COMPRESSION');
    expect(r.monitors.filter((m) => !m.continuous).map((m) => m.id)).toEqual([
      'NMHC_CATALYST',
      'NOX_SCR',
      'BOOST_PRESSURE',
      'EXHAUST_GAS_SENSOR',
      'PM_FILTER',
      'EGR_VVT',
    ]);
    expect(r.monitors.find((m) => m.id === 'PM_FILTER')?.complete).toBe(false);
  });
  it('central sem monitores declarados → lista vazia', () => {
    expect(decodeReadiness(bytes('41 01 00 00 00 00')).monitors).toEqual([]);
  });
  it('vem junto do status da MIL, da central do motor', () => {
    const out = decodeMonitorStatus(msgs(['41 01 00 07 E5 E5']));
    expect(
      typeof out === 'object' && out.readiness.monitors.filter((m) => !m.complete),
    ).toHaveLength(5);
  });
});

describe('códigos de falha', () => {
  it.each([
    [0x01, 0x33, 'P0133'],
    [0x03, 0x01, 'P0301'],
    [0x44, 0x20, 'C0420'],
    [0x91, 0x00, 'B1100'],
    [0xc1, 0x00, 'U0100'],
    [0x34, 0x20, 'P3420'],
  ])('%i %i → %s', (h, l, code) => {
    expect(decodeDtcBytes(h, l)).toBe(code);
  });

  it('CAN com byte de quantidade', () => {
    expect(decodeDtcs(msgs(['43 02 03 01 04 20']), 'STORED', 'CAN')).toEqual({
      status: 'OK',
      codes: [
        { code: 'P0301', ecu: null },
        { code: 'P0420', ecu: null },
      ],
    });
  });

  it('CAN sem códigos', () => {
    expect(decodeDtcs(msgs(['43 00']), 'STORED', 'CAN')).toEqual({ status: 'OK', codes: [] });
  });

  it('CAN com quantidade que não confere → INVALID', () => {
    expect(decodeDtcs(msgs(['47 02 01 33']), 'PENDING', 'CAN').status).toBe('INVALID');
  });

  it('não CAN com preenchimento 0000, várias linhas', () => {
    const m = msgs(
      ['48 6B 10 43 01 71 04 20 00 00 9C', '48 6B 10 43 C1 00 00 00 00 00 C7'],
      true,
      'LEGACY',
    );
    expect(decodeDtcs(m, 'STORED', 'LEGACY')).toEqual({
      status: 'OK',
      codes: [
        { code: 'P0171', ecu: '10' },
        { code: 'P0420', ecu: '10' },
        { code: 'U0100', ecu: '10' },
      ],
    });
  });

  it('negativa 7F 0A 11 → UNSUPPORTED; serviço errado → INVALID', () => {
    expect(decodeDtcs(msgs(['7F 0A 11']), 'PERMANENT', 'CAN').status).toBe('UNSUPPORTED');
    expect(decodeDtcs(msgs(['47 00']), 'STORED', 'CAN').status).toBe('INVALID');
  });

  it('legado com pares ímpares → INVALID', () => {
    expect(decodeDtcs(msgs(['43 01 71 04 20 00 00']), 'STORED', 'LEGACY').status).toBe('OK');
    expect(decodeDtcs(msgs(['43 01 71 04']), 'STORED', 'LEGACY').status).toBe('INVALID');
  });

  it('mergeDtcs junta estados do mesmo código e separa centrais', () => {
    expect(
      mergeDtcs({
        STORED: [{ code: 'P0420', ecu: '7E8' }],
        PERMANENT: [
          { code: 'P0420', ecu: '7E8' },
          { code: 'P0420', ecu: '7E9' },
        ],
      }),
    ).toEqual([
      { code: 'P0420', system: 'P', states: ['STORED', 'PERMANENT'], ecu: '7E8' },
      { code: 'P0420', system: 'P', states: ['PERMANENT'], ecu: '7E9' },
    ]);
  });
});

describe('parseFrames', () => {
  it('preserva CAN29 com cabeçalho espaçado e CAN11 compacto', () => {
    expect(msgs(['18 DA F1 10 03 41 05 84'], true, null)[0]?.ecu).toBe('18DAF110');
    expect(msgs(['7E803410584'], true, null)[0]?.data).toEqual([0x41, 5, 0x84]);
  });

  it('CAN 11 bits com cabeçalhos, quadro único com preenchimento', () => {
    expect(msgs(['7E8 06 41 00 BE 3F A8 13 00'], true, 'CAN11')).toEqual([
      { ecu: '7E8', data: [0x41, 0x00, 0xbe, 0x3f, 0xa8, 0x13] },
    ]);
  });

  it('CAN multi-quadro (ISO-TP) com duas centrais intercaladas', () => {
    const m = msgs(
      ['7E8 10 08 43 03 03 00 01 71', '7E9 03 43 01 07 00 AA AA AA', '7E8 21 04 20 00 00 00 00 00'],
      true,
      'CAN11',
    );
    expect(m).toEqual([
      { ecu: '7E8', data: [0x43, 0x03, 0x03, 0x00, 0x01, 0x71, 0x04, 0x20] },
      { ecu: '7E9', data: [0x43, 0x01, 0x07] },
    ]);
  });

  it('CAN 29 bits', () => {
    expect(msgs(['18DAF110 03 41 05 84 00 00 00 00'], true, 'CAN29')).toEqual([
      { ecu: '18DAF110', data: [0x41, 0x05, 0x84] },
    ]);
  });

  it('sem cabeçalhos, formato 0:/1: do ELM327', () => {
    expect(msgs(['008', '0: 43 03 03 00 01 71', '1: 04 20 00 00 00 00 00'])).toEqual([
      { ecu: null, data: [0x43, 0x03, 0x03, 0x00, 0x01, 0x71, 0x04, 0x20] },
    ]);
  });

  it('sem cabeçalhos: resposta longa de uma central junto da curta de outra', () => {
    const lines = ['00A', '0:430401330134', '1:030104200000', '4300'];
    const messages = msgs(['00A', '0:430401330134', '1:03010420000000', '4300'], false, 'CAN11');
    expect(messages.map((m) => m.data.length)).toEqual([10, 2]);
    // Linha 1 com um byte a menos e duas respostas longas misturadas não são adivinhadas.
    expect(parseFrames(lines, { headers: false, family: 'CAN11' }).ok).toBe(false);
    expect(
      parseFrames(['00A', '0:430401330134', '00A', '0:430401330134'], {
        headers: false,
        family: 'CAN11',
      }).ok,
    ).toBe(false);
  });

  it('adivinha a família sem ATDP', () => {
    expect(msgs(['7E8 03 41 05 84'], true, null)[0]?.ecu).toBe('7E8');
    expect(msgs(['18DAF110 03 41 05 84 00 00 00 00'], true, null)[0]?.ecu).toBe('18DAF110');
  });

  it.each([
    [['7E8 04 41 0C 1A F'], true, 'CAN11'],
    [['7E8'], true, 'CAN11'],
    [['7E8 07 41'], true, 'CAN11'],
    [['7E8 21 00 00'], true, 'CAN11'],
    [['7E8 10 0A 43 03 03 00 01 71'], true, 'CAN11'],
    [['7E8 30 00 00'], true, 'CAN11'],
    [['48 6B 10 41 0C 1A F8 00'], true, 'LEGACY'],
    [['48 6B'], true, 'LEGACY'],
    [['ZZ'], false, null],
    [['41 05 8 4'], false, null],
    [['41 0C 1A\rF8'], false, null],
    [['7E8 03 41 05 8 4'], true, 'CAN11'],
    [['18 DA F1 10 03 41 05 8 4'], true, 'CAN29'],
    [['003', '0: 41 05 8 4'], false, null],
    [['00A', '0: 43 03'], false, null],
    [['00A', '0: 4G'], false, null],
    [[], false, null],
  ] as const)('rejeita %j', (lines, headers, family) => {
    expect(parseFrames([...lines], { headers, family }).ok).toBe(false);
  });

  it('família pela descrição do ATDP', () => {
    expect(familyFromDescription('ISO 15765-4 (CAN 11/500)')).toBe('CAN11');
    expect(familyFromDescription('ISO 15765-4 (CAN 29/500)')).toBe('CAN29');
    expect(familyFromDescription('ISO 9141-2')).toBe('LEGACY');
    expect(familyFromDescription('SAE J1850 PWM')).toBe('LEGACY');
    expect(familyFromDescription('???')).toBeNull();
    expect(familyFromDescription(null)).toBeNull();
  });
});

describe('ATRV', () => {
  it('lê a tensão', () => {
    expect(parseAdapterVoltage(['12.6V'])).toBe(12.6);
    expect(parseAdapterVoltage(['14V'])).toBe(14);
    expect(parseAdapterVoltage(['?'])).toBeNull();
  });
});
