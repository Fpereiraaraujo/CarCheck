import type { LiveSnapshot, Reading } from '@carcheck/obd-core';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { AlertRuleCard } from '@/features/live/AlertRuleCard';
import {
  ALERT_RULES_VERSION,
  forgetCarAlertRules,
  getAlertRules,
  normalizeRule,
  parseAlertRules,
  parseLimit,
  setAlertRule,
} from '@/obd/alertRules';
import { liveAlerts } from '@/obd/liveAlerts';
import { MemoryPreferences, preferences, setPreferencesForTests } from '@/preferences/preferences';

const okR = (value: number): Reading<number> => ({
  status: 'OK',
  value,
  unit: 'percent',
  kind: 'MEASURED',
  at: 1,
  origin: 'SIMULATED',
  ecu: '7E8',
  raw: '',
});
const snap = (readings: LiveSnapshot['readings']): LiveSnapshot => ({ at: 1, readings });

describe('limites de aviso por sensor', () => {
  beforeEach(() => setPreferencesForTests(new MemoryPreferences()));

  it('lê número com vírgula, vazio é sem limite e texto é inválido', () => {
    expect(parseLimit('13,5')).toBe(13.5);
    expect(parseLimit(' 100 ')).toBe(100);
    expect(parseLimit('-5')).toBe(-5);
    expect(parseLimit('')).toBeNull();
    expect(parseLimit('abc')).toBeUndefined();
    expect(parseLimit('1,2,3')).toBeUndefined();
  });

  it('regra precisa de um limite, e "acima" maior que "abaixo"', () => {
    expect(normalizeRule({})).toBeNull();
    expect(normalizeRule({ above: 10, below: 20 })).toBeNull();
    expect(normalizeRule({ above: 100, below: 70 })).toEqual({ above: 100, below: 70 });
    expect(normalizeRule({ above: Number.NaN, below: 3 })).toEqual({ below: 3 });
  });

  it('salva por carro, remove e esquece o carro apagado', () => {
    setAlertRule('car-a', 'COOLANT_TEMP', { above: 100 });
    setAlertRule('car-b', 'ENGINE_RPM', { above: 4000 });
    expect(getAlertRules('car-a')).toEqual({ COOLANT_TEMP: { above: 100 } });
    setAlertRule('car-a', 'COOLANT_TEMP', null);
    expect(getAlertRules('car-a')).toEqual({});
    forgetCarAlertRules('car-b');
    expect(getAlertRules('car-b')).toEqual({});
  });

  it('JSON estranho, versão antiga ou sensor desconhecido são ignorados', () => {
    expect(parseAlertRules('{x')).toEqual({});
    expect(parseAlertRules(JSON.stringify({ v: 0, cars: { a: {} } }))).toEqual({});
    expect(
      parseAlertRules(
        JSON.stringify({
          v: ALERT_RULES_VERSION,
          cars: {
            a: { NOPE: { above: 1 }, ENGINE_RPM: { above: 'x' }, COOLANT_TEMP: { below: 60 } },
          },
        }),
      ),
    ).toEqual({ a: { COOLANT_TEMP: { below: 60 } } });
  });

  it('dispara só com leitura OK passando do limite', () => {
    const rules = { THROTTLE_POS: { above: 80 }, ENGINE_LOAD: { below: 10 } };
    expect(liveAlerts(snap({ THROTTLE_POS: okR(85), ENGINE_LOAD: okR(30) }), rules)).toEqual([
      {
        kind: 'ABOVE',
        id: 'THROTTLE_POS:ABOVE',
        sensor: 'THROTTLE_POS',
        limit: 80,
        tone: 'attention',
        value: 85,
      },
    ]);
    expect(liveAlerts(snap({ ENGINE_LOAD: okR(5) }), rules)[0]?.id).toBe('ENGINE_LOAD:BELOW');
    expect(liveAlerts(snap({ THROTTLE_POS: okR(80) }), rules)).toEqual([]);
    expect(
      liveAlerts(
        snap({ THROTTLE_POS: { status: 'NO_DATA', at: 1, origin: 'SIMULATED' } as never }),
        rules,
      ),
    ).toEqual([]);
  });

  it('cartão salva, recusa limite invertido e tira o aviso', async () => {
    await render(<AlertRuleCard sensor="COOLANT_TEMP" />);
    await fireEvent.changeText(screen.getByTestId('sensor-alert-above'), '60');
    await fireEvent.changeText(screen.getByTestId('sensor-alert-below'), '70');
    await fireEvent.press(screen.getByTestId('sensor-alert-save'));
    expect(screen.getByTestId('sensor-alert-message')).toHaveTextContent(/maior/);
    expect(preferences().get('live.alerts')).toBeNull();

    await fireEvent.changeText(screen.getByTestId('sensor-alert-above'), '102,5');
    await fireEvent.changeText(screen.getByTestId('sensor-alert-below'), '');
    await fireEvent.press(screen.getByTestId('sensor-alert-save'));
    expect(getAlertRules('default')).toEqual({ COOLANT_TEMP: { above: 102.5 } });
    expect(await screen.findByTestId('sensor-alert-active')).toHaveTextContent(/acima de 103/);

    await fireEvent.press(screen.getByTestId('sensor-alert-remove'));
    expect(getAlertRules('default')).toEqual({});
  });
});
