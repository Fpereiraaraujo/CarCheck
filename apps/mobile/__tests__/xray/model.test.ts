import { DEFAULT_SHAPE, PART_IDS, SIMULATIONS, startSimulation } from '@carcheck/car-xray';
import type { DiagnosticResult, DtcState, LiveSnapshot, Reading } from '@carcheck/obd-core';

import type { Alert } from '@/alerts/types';
import { copy } from '@/copy/pt-BR';
import { localAnswer, QUESTIONS } from '@/features/xray/answers';
import {
  buildScene,
  diagnosticSource,
  faultsFrom,
  liveReadings,
  neighbour,
  OLD_AFTER_MS,
  partsForAlert,
  partState,
  sceneReadings,
  seriousParts,
  simulatedFaults,
  simulatedReadings,
  systemState,
  systemStates,
  type StateInput,
} from '@/features/xray/model';
import { DEFAULT_SETTINGS, parseSettings } from '@/features/xray/settings';
import { parseXrayEvent } from '@/features/xray/XrayStage';
import type { HistoryEntry } from '@/history/HistoryStore';

const ok = (value: number): Reading<number> => ({
  status: 'OK',
  value,
  unit: 'rpm',
  kind: 'MEASURED',
  at: 1,
  origin: 'REAL',
  ecu: '7E8',
  raw: '',
});
const NOW = 1_800_000_000_000;
const codes = (...list: [string, DtcState?][]) =>
  faultsFrom(
    list.map(([code, s = 'STORED']) => ({ code, states: [s] })),
    DEFAULT_SHAPE,
  );
const check = (over: Partial<DiagnosticResult['assessment']> = {}, finishedAt = NOW) => ({
  finishedAt,
  assessment: { completeness: 'COMPLETE', milOnWithoutCodes: false, ...over },
});
const input = (over: Partial<StateInput> = {}): StateInput => ({
  faults: codes(),
  serious: [],
  result: check() as StateInput['result'],
  now: NOW,
  ...over,
});
const res = (id: string, vehicleId: string | null, purchase = false) =>
  ({
    id,
    origin: 'REAL',
    finishedAt: NOW,
    dtcs: [],
    context: { vehicleId, purchaseRequestAt: purchase ? 5 : null },
  }) as unknown as DiagnosticResult;

describe('leituras do desenho', () => {
  it('ausente, antiga ou inválida chega como null, nunca zero', () => {
    const stale = { status: 'STALE', lastValue: 90, unit: 'celsius' } as Reading<number>;
    const invalid = { status: 'INVALID', at: null, origin: 'REAL' } as Reading<number>;
    expect(sceneReadings({ COOLANT_TEMP: stale, FUEL_LEVEL: invalid })).toEqual({
      rpm: null,
      coolantC: null,
      volts: null,
      fuelPct: null,
      throttlePct: null,
    });
  });

  it('andando, desligado ou com erro não usa o último valor', () => {
    const snapshot: LiveSnapshot = { at: 1, readings: { ENGINE_RPM: ok(812) } };
    expect(liveReadings({ status: 'PAUSED_MOVING', snapshot, resuming: true })).toEqual({});
    expect(liveReadings({ status: 'IDLE' })).toEqual({});
    expect(liveReadings({ status: 'RUNNING', snapshot })).toBe(snapshot.readings);
  });

  it('a simulação carrega origem fictícia em todos os valores', () => {
    for (const sim of SIMULATIONS)
      for (const r of Object.values(simulatedReadings(sim, startSimulation(sim))))
        expect(r).toMatchObject({ origin: 'SIMULATED' });
  });
});

describe('códigos e regiões', () => {
  it('junta as peças de vários códigos e separa os não mapeados', () => {
    const f = codes(['P0303'], ['P0420'], ['P1326']);
    expect(f.parts).toEqual(['cyl3', 'inj3', 'catalyst', 'o2Rear']);
    expect(f.unmapped).toEqual(['P1326']);
    const scene = buildScene(f, {}, { shape: DEFAULT_SHAPE, quality: 'low' });
    expect(scene.misfire).toEqual([3]);
  });

  it('cilindro que o desenho não tem não acende outro no lugar', () => {
    const shape = { ...DEFAULT_SHAPE, cylinders: 3 as const };
    const f = faultsFrom([{ code: 'P0304', states: ['STORED'] }], shape);
    expect(f.unmapped).toEqual(['P0304']);
    expect(buildScene(f, {}, { shape, quality: 'low' }).misfire).toEqual([]);
  });
});

describe('estados', () => {
  it('verde só com verificação completa, recente e que cobre a peça', () => {
    expect(partState('catalyst', input())).toBe('clear');
    expect(partState('catalyst', input({ result: null }))).toBe('notChecked');
    const partial = check({ completeness: 'PARTIAL' }) as StateInput['result'];
    expect(partState('catalyst', input({ result: partial }))).toBe('partial');
    const mil = check({ milOnWithoutCodes: true }) as StateInput['result'];
    expect(partState('catalyst', input({ result: mil }))).toBe('partial');
    const old = check({}, NOW - OLD_AFTER_MS - 1) as StateInput['result'];
    expect(partState('catalyst', input({ result: old }))).toBe('old');
    expect(partState('airbag', input())).toBe('otherModule');
    expect(partState('brakes', input())).not.toBe('clear');
  });

  it('código é amarelo; vermelho só com aviso crítico', () => {
    const faults = codes(['P0420'], ['P0118', 'PENDING']);
    expect(partState('catalyst', input({ faults }))).toBe('attention');
    expect(partState('coolantSensor', input({ faults }))).toBe('pending');
    expect(partState('catalyst', input({ faults, serious: ['catalyst'] }))).toBe('serious');
    expect(systemState('exhaust', input({ faults }))).toBe('attention');
  });

  it('câmbio e rodagem nunca ficam verdes pela verificação do motor', () => {
    const map = Object.fromEntries(systemStates(input()).map((s) => [s.id, s.state]));
    expect(map).toMatchObject({ transmission: 'otherModule', chassis: 'otherModule' });
  });
});

describe('alertas', () => {
  const alert = (over: Partial<Alert>) =>
    ({
      carId: 'a',
      status: 'active',
      severity: 'critical',
      ruleId: 'temperature.high',
      ...over,
    }) as Alert;

  it('só o crítico, ativo e do mesmo carro deixa a região vermelha', () => {
    expect(seriousParts([alert({})], 'a')).toContain('radiator');
    for (const over of [
      { carId: 'b' },
      { severity: 'attention' },
      { status: 'resolved' },
      { archivedAt: 1 },
    ] as Partial<Alert>[])
      expect(seriousParts([alert(over)], 'a')).toEqual([]);
  });

  it('cada aviso abre a região dele, ou nenhuma', () => {
    expect(partsForAlert(alert({ code: 'P0303' }))[0]).toBe('cyl3');
    expect(partsForAlert(alert({ ruleId: 'electrical.charging' }))[0]).toBe('alternator');
    expect(partsForAlert(alert({ ruleId: 'fuel.low' }))).toEqual(['fuelTank']);
    expect(partsForAlert(alert({ ruleId: 'maintenance.due' as Alert['ruleId'] }))).toEqual([]);
  });
});

describe('de qual carro é a verificação', () => {
  it('carro em avaliação de compra nunca entra como o carro da pessoa', () => {
    const entries = [{ id: 'mine', result: res('mine', 'a') }] as HistoryEntry[];
    const state = { lastResult: res('sale', null, true) };
    expect(diagnosticSource(state, entries, 'a', null)?.id).toBe('mine');
    expect(diagnosticSource(state, [], 'a', null)).toBeNull();
    const extra = [res('sale', null, true)];
    expect(diagnosticSource(state, entries, 'a', { id: 'sale', extra })?.id).toBe('sale');
    expect(diagnosticSource(state, entries, 'a', { id: 'sumiu', extra: [] })).toBeNull();
  });

  it('a última verificação de outro carro da garagem não aparece neste', () => {
    expect(diagnosticSource({ lastResult: res('x', 'b') }, [], 'a', null)).toBeNull();
  });
});

describe('respostas prontas', () => {
  const answers = (part: 'cyl3' | 'brakes', code?: string) =>
    QUESTIONS.map((q) => {
      const faults = code ? codes([code]) : codes();
      return localAnswer(q, {
        part,
        state: partState(part, input({ faults })),
        codes: faults.codes,
        checkedAt: NOW,
        readings: {},
      }).join(' ');
    });

  it('respondem com e sem código, sem preço, sem certeza e sem dizer que pode rodar', () => {
    for (const list of [answers('cyl3', 'P0303'), answers('cyl3'), answers('brakes')])
      for (const text of list) {
        expect(text.length).toBeGreaterThan(20);
        expect(text).not.toMatch(/R\$|undefined|null|pode dirigir|100%/i);
      }
    expect(answers('cyl3', 'P0303')[3]).toContain('P0303');
    expect(answers('cyl3')[5]).toBe(copy.xray.ask.dataNone);
  });
});

describe('mensagens, ajustes e textos', () => {
  it('só aceita mensagens conhecidas do desenho', () => {
    expect(parseXrayEvent('{"type":"part","part":"cyl3"}')).toEqual({ type: 'part', part: 'cyl3' });
    expect(parseXrayEvent('{"type":"stats","fps":60,"loadMs":900,"pixelRatio":2}')).toMatchObject({
      fps: 60,
    });
    for (const bad of ['{"type":"part","part":"xyz"}', '{"type":"stats"}', '{"type":"x"}', 'oi'])
      expect(parseXrayEvent(bad)).toBeNull();
  });

  it('ajuste guardado estragado volta ao padrão', () => {
    expect(parseSettings('{{')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('null')).toEqual(DEFAULT_SETTINGS);
    expect(
      parseSettings('{"quality":"ultra","shapes":{"a":{"body":"suv","cylinders":3}}}'),
    ).toEqual({
      ...DEFAULT_SETTINGS,
      shapes: { a: { body: 'suv', cylinders: 3, turbo: false } },
    });
  });

  it('toda peça e toda simulação têm texto', () => {
    for (const id of PART_IDS)
      for (const t of Object.values(copy.xray.parts[id])) expect(t.length).toBeGreaterThan(2);
    for (const s of SIMULATIONS) {
      expect(copy.xray.simulations[s.id].name).toBeTruthy();
      if (s.code) expect(simulatedFaults(s, DEFAULT_SHAPE).parts.length).toBeGreaterThan(0);
    }
  });

  it('o passeio dá a volta no sistema e pula o que o desenho não tem', () => {
    expect(neighbour('inj3', 1, { ...DEFAULT_SHAPE, cylinders: 3 })).toBe('evap');
    expect(neighbour('muffler', 1, DEFAULT_SHAPE)).toBe('exhaust');
  });
});
