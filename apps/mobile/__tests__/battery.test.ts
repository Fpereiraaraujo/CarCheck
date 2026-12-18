import { evaluateBattery, parseBatteryLog } from '@/battery/batteryTest';
import { copy } from '@/copy/pt-BR';

describe('teste de bateria e partida', () => {
  it('bateria boa: repouso 12,6, partida 10,4, carga 14,1', () => {
    const e = evaluateBattery([12.6, 12.6, 12.5], [12.5, 10.4, 10.9, 12.8, 14.0, 14.1, 14.1]);
    expect(e.resting).toEqual({ volts: 12.6, verdict: 'RESTING_OK', tone: 'ok' });
    expect(e.crank).toEqual({ volts: 10.4, verdict: 'CRANK_OK', tone: 'ok' });
    expect(e.charging).toEqual({ volts: 14.1, verdict: 'CHARGING_OK', tone: 'ok' });
  });

  it('bateria fraca na partida e carga baixa', () => {
    const e = evaluateBattery([12.1], [12.0, 9.1, 9.4, 12.9, 13.0, 12.9]);
    expect(e.resting.verdict).toBe('RESTING_LOW');
    expect(e.crank.verdict).toBe('CRANK_WEAK');
    expect(e.charging.verdict).toBe('CHARGING_LOW');
  });

  it('sem queda: não diz que a partida foi boa', () => {
    const e = evaluateBattery([12.5], [12.5, 12.5, 12.4, 12.5]);
    expect(e.crank).toEqual({ volts: null, verdict: 'CRANK_NOT_SEEN', tone: 'neutral' });
    expect(e.charging.verdict).toBe('CHARGING_NOT_SEEN');
  });

  it('repouso com motor ligado avisa para medir de novo', () => {
    expect(evaluateBattery([14.1], []).resting.verdict).toBe('RESTING_ENGINE_ON');
  });

  it('sem amostras nunca vira zero', () => {
    const e = evaluateBattery([], []);
    expect(e.resting.volts).toBeNull();
    expect(e.crank.volts).toBeNull();
    expect(e.charging.volts).toBeNull();
  });

  it('cada veredito tem texto', () => {
    const e = evaluateBattery([12.6], [12.5, 10.4, 14.1, 14.1, 14.1]);
    for (const m of [e.resting, e.crank, e.charging])
      expect(copy.battery.verdicts[m.verdict].length).toBeGreaterThan(10);
  });

  it('lê o salvo sem confiar', () => {
    expect(parseBatteryLog('lixo')).toEqual([]);
    expect(parseBatteryLog('[{"at":"x"}]')).toEqual([]);
  });
});
