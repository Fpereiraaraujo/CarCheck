import type { DiagnosticResult, Reading } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import type { DashboardLight } from '@/dashboard/dashboardLights';
import { driveAdvice } from '@/features/result/driveAdvice';
import { workshopText } from '@/features/result/workshopText';

const ok = (value: number, unit: 'celsius' | 'volt'): Reading<number> => ({
  status: 'OK',
  value,
  unit,
  kind: 'MEASURED',
  at: 1,
  origin: 'REAL',
  ecu: '7E8',
  raw: '',
});
const NO_DATA: Reading<number> = { status: 'NO_DATA', at: 1, origin: 'REAL' };

const check = ({
  codes = [],
  coolant = 90,
  volts = 14.1,
  complete = true,
  milOn = codes.length > 0,
  origin = 'REAL',
}: {
  codes?: string[];
  coolant?: number;
  volts?: number;
  complete?: boolean;
  milOn?: boolean;
  origin?: string;
} = {}) =>
  ({
    id: 'r',
    origin,
    startedAt: 1,
    finishedAt: 1_700_000_000_000,
    readings: { COOLANT_TEMP: ok(coolant, 'celsius') },
    batteryVoltage: ok(volts, 'volt'),
    mil: { status: 'OK', value: { on: milOn } },
    readiness: NO_DATA,
    assessment: {
      completeness: complete ? 'COMPLETE' : 'PARTIAL',
      execution: 'COMPLETED',
      severity: codes.length ? 'ATTENTION' : complete ? 'NO_CODES_DETECTED' : 'UNKNOWN',
    },
    dtcs: codes.map((code) => ({ code, system: 'P', states: ['STORED'], ecu: null })),
  }) as unknown as DiagnosticResult;
const lit = (...lights: DashboardLight[]) => ({ lights, at: 1 });

describe('"Posso rodar?"', () => {
  it('motor quente ou luz de óleo, temperatura ou freio: não', () => {
    expect(driveAdvice(check({ coolant: 115 }), null).answer).toBe('STOP');
    for (const l of ['OIL', 'TEMPERATURE', 'BRAKE'] as const)
      expect(driveAdvice(check(), lit(l)).answer).toBe('STOP');
    expect(driveAdvice(check({ coolant: 115 }), lit('OIL')).reasons).toHaveLength(2);
  });

  it('código, luz da injeção, outra luz ou tensão fora: só o necessário, com quando parar', () => {
    for (const a of [
      driveAdvice(check({ codes: ['P0301'] }), null),
      driveAdvice(check({ milOn: true }), null),
      driveAdvice(check(), lit('AIRBAG')),
      driveAdvice(check({ volts: 11.6 }), null),
    ]) {
      expect(a.answer).toBe('CAUTION');
      expect(a.reasons[0]).toBe(copy.result.drive.caution);
    }
  });

  it('leitura incompleta não vira "nada encontrado"', () => {
    expect(driveAdvice(check({ complete: false }), null).answer).toBe('UNKNOWN');
  });

  it('sem nada na leitura: nunca responde que pode, e lembra o que o scanner não vê', () => {
    // Bateria reprovada no teste: não dá para dizer "nada encontrado".
    const weak = [{ level: 'problem', urgent: 'Pode não dar a próxima partida.' }] as const;
    expect(driveAdvice(check(), null, weak)).toMatchObject({
      answer: 'CAUTION',
      reasons: [weak[0].urgent],
    });
    // Com código junto, o motivo da bateria continua à vista.
    expect(driveAdvice(check({ codes: ['P0301'] }), null, weak).reasons).toContain(weak[0].urgent);
    // Alerta crítico manda parar, sozinho ou com código.
    const hot = [{ level: 'critical', urgent: 'Pare em um lugar seguro.' }] as const;
    for (const result of [check(), check({ codes: ['P0301'] }), check({ milOn: true })])
      expect(driveAdvice(result, null, [...hot, ...weak])).toEqual({
        answer: 'STOP',
        tone: 'serious',
        reasons: [hot[0].urgent],
      });
    const a = driveAdvice(check(), null);
    expect(a.answer).toBe('CLEAR');
    expect(a.tone).toBe('info');
    expect(a.reasons).toEqual([copy.result.drive.clear]);
    expect(Object.values(copy.result.drive.answers).join(' ')).not.toMatch(/seguro|pode rodar/i);
  });
});

describe('o que dizer na oficina', () => {
  it('traz código e o teste a pedir; sem código não inventa', () => {
    expect(workshopText(check())).toBeNull();
    const text = workshopText(check({ codes: ['P0301'] }));
    expect(text).toContain('P0301');
    expect(text).toContain(copy.xray.checks.engine);
    expect(workshopText(check({ codes: ['P1234'] }))).toMatch(/resultado\?”$/);
  });

  it('dado simulado sai marcado', () => {
    expect(workshopText(check({ codes: ['P0301'], origin: 'SIMULATED' }))).toContain(
      copy.share.simulated,
    );
  });
});
