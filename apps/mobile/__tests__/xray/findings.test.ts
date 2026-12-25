import type { DiagnosticResult, Reading } from '@carcheck/obd-core';

import type { Alert } from '@/alerts/types';
import { evaluateBattery, type BatteryRecord } from '@/battery/batteryTest';
import { copy } from '@/copy/pt-BR';
import { localAnswer } from '@/features/xray/answers';
import {
  batteryFact,
  cardsWithFindings,
  findingsFrom,
  litParts,
  type CurrentCar,
} from '@/features/xray/findings';
import { OLD_AFTER_MS } from '@/features/xray/model';
import { systemCards } from '@/features/result/DiagnosticOverview';
import type { ItemStatus } from '@/maintenance/maintenance';

const NOW = 1_800_000_000_000;
const HOUR = 3_600_000;
const ok = (value: number, unit = 'volt') =>
  ({ status: 'OK', value, unit, kind: 'MEASURED', at: NOW, origin: 'REAL', ecu: null, raw: '' }) as Reading<number>; // prettier-ignore
const check = (over: Partial<DiagnosticResult> = {}) =>
  ({
    id: 'r1',
    origin: 'REAL',
    finishedAt: NOW - HOUR,
    readings: {},
    mil: { status: 'NOT_REQUESTED' },
    readiness: { status: 'NOT_REQUESTED' },
    assessment: { completeness: 'COMPLETE', milOnWithoutCodes: false },
    dtcs: [],
    ...over,
  }) as unknown as DiagnosticResult;
const good = [12.6, 10.6, 14.1] as const;
const test = (
  [resting, crank, charging]: readonly [number, number, number],
  at = NOW - HOUR,
  over: Partial<BatteryRecord> = {},
): BatteryRecord => ({
  ...evaluateBattery([resting], [crank, charging, charging, charging]),
  at,
  origin: 'REAL',
  carId: 'car',
  ...over,
});
const current = (over: Partial<CurrentCar> = {}): CurrentCar => ({
  carId: 'car',
  alertCar: 'car',
  origin: 'REAL',
  alerts: [],
  tests: [],
  maintenance: [],
  ...over,
});
const find = (over: Partial<CurrentCar> = {}, result: DiagnosticResult | null = null) =>
  findingsFrom({ result, lights: null, current: current(over), now: NOW });
const topics = (list: ReturnType<typeof find>) => list.map((f) => f.topic);
const item = (over: Partial<ItemStatus>) =>
  ({ item: 'OIL', status: 'OVERDUE', custom: false, last: { at: 5, km: 1 }, ...over }) as ItemStatus; // prettier-ignore

describe('teste de bateria no Raio-X', () => {
  it('bateria fraca na partida aponta a bateria e o motor de partida, mesmo sem verificação', () => {
    const list = find({ tests: [test([12.6, 9.1, 14.1])] });
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ topic: 'battery.crank', level: 'problem' });
    expect(list[0]?.evidence).toContain('9,1 V');
    expect(litParts(list)).toEqual({ problem: ['battery', 'starter'], warning: [] });
  });

  it('carga baixa aponta o alternador; teste bom não aponta nada', () => {
    expect(find({ tests: [test([12.4, 10.6, 12.9])] })[0]?.parts).toContain('alternator');
    expect(find({ tests: [test(good)] })).toEqual([]);
  });

  it('teste bom mais novo apaga o antigo; "não medido" não apaga', () => {
    const weak = test([12.6, 9.1, 14.1], NOW - 2 * HOUR);
    expect(find({ tests: [test(good), weak] })).toEqual([]);
    const unseen = { ...evaluateBattery([12.6], []), at: NOW, origin: 'REAL', carId: 'car' } as const; // prettier-ignore
    expect(topics(find({ tests: [unseen, weak] }))).toEqual(['battery.crank']);
  });

  it('não vale teste de outro carro, simulado, de mais de 30 dias ou da bateria trocada', () => {
    const weak = [11.8, 9.1, 14.1] as const;
    expect(find({ tests: [test(weak, NOW, { carId: 'b' })] })).toEqual([]);
    expect(find({ tests: [test(weak, NOW, { origin: 'SIMULATED' })] })).toEqual([]);
    expect(find({ tests: [test(weak, NOW - OLD_AFTER_MS - 1)] })).toEqual([]);
    const replaced = item({ item: 'BATTERY', status: 'OK', last: { at: NOW, km: null } });
    expect(find({ tests: [test(weak)], maintenance: [replaced] })).toEqual([]);
  });

  it('o resumo do teste aparece também quando está tudo certo', () => {
    expect(batteryFact(current({ tests: [test(good)] }), NOW)?.values).toMatch(/12,6 V.*10,6 V.*14,1 V/); // prettier-ignore
    expect(batteryFact(current(), NOW)).toBeNull();
  });
});

describe('leituras, luzes, alertas e trocas', () => {
  it('leitura fora do limite na verificação aponta a região', () => {
    const hot = check({ readings: { COOLANT_TEMP: ok(115, 'celsius') } });
    expect(find({}, hot)[0]).toMatchObject({ topic: 'temperature', level: 'problem' });
    const low = check({ batteryVoltage: ok(12.4) as never, readings: { ENGINE_RPM: ok(800) } });
    expect(topics(find({}, low))).toEqual(['charging.low']);
    // Com o motor desligado, 12,4 V é repouso normal.
    expect(find({}, check({ batteryVoltage: ok(12.4) as never }))).toEqual([]);
    // Um teste mais novo com a carga boa vale mais.
    expect(find({ tests: [test(good, NOW)] }, low)).toEqual([]);
  });

  it('leitura ausente não vira achado', () => {
    expect(find({}, check())).toEqual([]);
  });

  it('luz marcada pela pessoa diz que foi ela quem informou', () => {
    const list = findingsFrom({
      result: check(),
      lights: { lights: ['OIL', 'TIRES'], at: NOW },
      current: current(),
      now: NOW,
    });
    expect(topics(list)).toEqual(['light.OIL', 'light.TIRES']);
    expect(list[0]?.evidence).toBe(copy.dashboard.informedByYou);
    expect(litParts(list)).toEqual({ problem: ['oilPan'], warning: ['wheels'] });
  });

  it('alerta do carro entra; o de outro carro, o resolvido e o tanque baixo não', () => {
    const alert = (over: Partial<Alert>) =>
      ({
        id: 'a1',
        key: 'electrical.charging:car:ecu',
        carId: 'car',
        ruleId: 'electrical.charging',
        severity: 'warning',
        status: 'active',
        title: 'Tensão baixa',
        body: '12,3 V',
        observedAt: NOW,
        ...over,
      }) as Alert;
    expect(topics(find({ alerts: [alert({})] }))).toEqual(['charging.low']);
    for (const over of [
      { carId: 'b' },
      { status: 'resolved' },
      { ruleId: 'fuel.low' },
      { observedAt: NOW - OLD_AFTER_MS - 1 },
    ] as Partial<Alert>[])
      expect(find({ alerts: [alert(over)] })).toEqual([]);
    // Alerta e teste falando da mesma carga: um achado só.
    expect(find({ alerts: [alert({})], tests: [test([12.4, 10.6, 12.9])] })).toHaveLength(1);
  });

  it('troca vencida aponta a peça e avisa quando o intervalo é genérico', () => {
    const list = find({ maintenance: [item({}), item({ item: 'CABIN_FILTER' })] });
    expect(topics(list)).toEqual(['maintenance.OIL']);
    expect(list[0]?.evidence).toBe(copy.xray.findings.serviceGeneric);
  });

  it('verificação antiga ou de compra fala só dela mesma', () => {
    const old = check({ finishedAt: 1, readings: { COOLANT_TEMP: ok(115, 'celsius') } });
    expect(find({}, old)).toEqual([]);
    expect(topics(findingsFrom({ result: old, lights: null, current: null, now: NOW }))).toEqual([
      'temperature',
    ]);
  });
});

describe('o mesmo achado em todo lugar', () => {
  const list = find({ tests: [test([12.6, 9.1, 14.1])] });

  it('o bloco da bateria não diz "Normal" com o teste reprovado', () => {
    const cards = systemCards(check({ batteryVoltage: ok(12.6) as never }));
    const battery = cardsWithFindings(cards, list).find((c) => c.key === 'battery');
    expect(battery).toMatchObject({ tone: 'serious', chip: copy.result.overview.chips.attention });
    expect(battery?.short).toBe('12,6');
    expect(cardsWithFindings(cards, [])).toEqual(cards);
  });

  it('as perguntas rápidas respondem com o dado do teste', () => {
    const input = { part: 'battery', state: 'problem', codes: [], findings: list, checkedAt: null, readings: {} } as const; // prettier-ignore
    expect(localAnswer('cause', input).join()).toMatch(/Polos/);
    expect(localAnswer('urgent', input)).toEqual([list[0]?.urgent]);
    expect(localAnswer('mechanic', input)[0]).toContain('9,1 V');
    expect(localAnswer('data', input)[0]).toContain('9,1 V');
  });
});
