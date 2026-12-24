import { describe, expect, it } from 'vitest';

import { decodePid, PID_SPECS } from '../src/decoder/obd';

const read = (request: keyof typeof PID_SPECS, ...data: number[]) =>
  decodePid([{ ecu: '7E8', data: [0x41, PID_SPECS[request].pid, ...data] }], PID_SPECS[request]);

describe('faixa possível de cada leitura (ADR 0026)', () => {
  it('motor muito quente ou muito frio continua sendo medida', () => {
    expect(read('COOLANT_TEMP', 40 + 135)).toMatchObject({ status: 'OK', value: 135 });
    expect(read('COOLANT_TEMP', 40 - 15)).toMatchObject({ status: 'OK', value: -15 });
    expect(read('ENGINE_RPM', 0, 0)).toMatchObject({ status: 'OK', value: 0 });
    expect(read('CONTROL_MODULE_VOLTAGE', 0x5d, 0xc0)).toMatchObject({ status: 'OK', value: 24 });
  });

  it.each([
    ['COOLANT_TEMP', [0x00]],
    ['COOLANT_TEMP', [0xff]],
    ['INTAKE_AIR_TEMP', [0x00]],
    ['ENGINE_RPM', [0xff, 0xff]],
    ['VEHICLE_SPEED', [0xff]],
    ['CONTROL_MODULE_VOLTAGE', [0x00, 0x00]],
    ['CONTROL_MODULE_VOLTAGE', [0xff, 0xff]],
    ['BARO_PRESSURE', [0x00]],
  ] as const)('%s %j não vira número', (request, data) => {
    expect(read(request, ...data)).toMatchObject({ status: 'INVALID' });
  });
});
