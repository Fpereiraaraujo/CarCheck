import type { LiveSnapshot, Reading } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import { liveAlerts } from '@/obd/liveAlerts';

const okR = (value: number): Reading<number> => ({
  status: 'OK',
  value,
  unit: 'celsius',
  kind: 'MEASURED',
  at: 1,
  origin: 'SIMULATED',
  ecu: '7E8',
  raw: '',
});

const snap = (readings: LiveSnapshot['readings']): LiveSnapshot => ({ at: 1, readings });

describe('alertas do Ao vivo', () => {
  it('acima de 112 °C é grave; 105 °C só com limite do usuário (decisão de 19/12)', () => {
    expect(liveAlerts(snap({ COOLANT_TEMP: okR(115) }))).toEqual([
      { kind: 'OVERHEAT', id: 'OVERHEAT', tone: 'serious', value: 115 },
    ]);
    expect(liveAlerts(snap({ COOLANT_TEMP: okR(107) }))).toEqual([]);
    expect(liveAlerts(snap({ COOLANT_TEMP: okR(92) }))).toEqual([]);
  });

  it('sem carga só com o motor funcionando', () => {
    const low = { CONTROL_MODULE_VOLTAGE: okR(12.2) };
    expect(liveAlerts(snap({ ...low, ENGINE_RPM: okR(800) }))[0]?.id).toBe('NOT_CHARGING');
    expect(liveAlerts(snap({ ...low, ENGINE_RPM: okR(0) }))).toEqual([]);
  });

  it('leitura velha ou ausente nunca dispara alerta', () => {
    expect(
      liveAlerts(
        snap({
          COOLANT_TEMP: {
            status: 'STALE',
            lastValue: 120,
            unit: 'celsius',
            lastAt: 0,
            origin: 'REAL',
          },
        }),
      ),
    ).toEqual([]);
    expect(liveAlerts(null)).toEqual([]);
  });

  it('textos com o valor', () => {
    expect(copy.liveAlerts.OVERHEAT.title(115)).toMatch(/115 °C/);
    expect(copy.liveAlerts.NOT_CHARGING.title(12.2)).toMatch(/12,2 V/);
  });
});
