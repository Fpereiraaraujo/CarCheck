import type { Alert } from '@/alerts/types';
import {
  addChatMessage,
  forgetCarChat,
  MAX_PER_CAR,
  recentTurns,
  SENT_TURNS,
  type ChatMessage,
} from '@/intelligence/chat';
import {
  buildChatContext,
  chatIntent,
  fitContext,
  MAX_CONTEXT_BYTES,
  utf8Bytes,
  type ChatSources,
} from '@/intelligence/chatContext';
import type { Evidence, VehicleContext } from '@/intelligence/context';
import { copy } from '@/copy/pt-BR';
import { evaluateBattery } from '@/battery/batteryTest';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

const message = (n: number, vehicleId = 'car-a'): ChatMessage => ({
  vehicleId,
  id: `r${n}`,
  at: n,
  question: `Pergunta ${n}`,
  summary: `Resposta ${n}`,
  findings: [],
  possibleCauses: [],
  missingData: [],
  recommendedChecks: [],
  limitations: [],
  followUps: [],
  sources: [],
  model: 'teste',
  promptVersion: 'teste',
  helpful: null,
});

const evidence = (over: Partial<Evidence>): Evidence => ({
  id: 'x',
  label: 'x',
  status: 'OK',
  at: null,
  source: 'ECU',
  value: 1,
  unit: null,
  kind: null,
  ...over,
});

const context = (items: Evidence[]): VehicleContext => ({
  version: 1,
  vehicle: { make: 'Kia', model: 'Cerato', year: 2011, engine: '1.6', fuel: 'GASOLINE' },
  checkedAt: 1,
  connected: false,
  completeness: null,
  execution: null,
  severity: null,
  evidence: items,
  limitations: [],
});

const sources = (over: Partial<ChatSources> = {}): ChatSources => ({
  car: {
    id: 'car-a',
    make: 'Kia',
    model: 'Cerato',
    engine: '1.6',
    year: 2011,
    fuel: 'GASOLINE',
    transmission: 'AUTOMATIC',
    odometerKm: 152_000,
    odometerAt: 5,
  },
  result: null,
  connected: false,
  focus: undefined,
  alerts: [],
  maintenance: [],
  trips: [],
  expenses: [],
  log: { carId: null, samples: {} } as unknown as ChatSources['log'],
  origin: 'REAL',
  now: 1000,
  ...over,
});

describe('conversa guardada no celular', () => {
  let storage: MemoryPreferences;
  beforeEach(() => {
    storage = new MemoryPreferences();
    setPreferencesForTests(storage);
  });
  const stored = () => JSON.parse(storage.get('ai.chat') ?? '[]') as ChatMessage[];

  it('separa por carro, limita e apaga só a do carro removido', () => {
    addChatMessage(message(0, 'car-b'));
    for (let n = 1; n <= MAX_PER_CAR + 5; n++) addChatMessage(message(n));
    const mine = stored().filter((m) => m.vehicleId === 'car-a');
    expect(mine).toHaveLength(MAX_PER_CAR);
    expect(mine[0]?.id).toBe('r6');
    forgetCarChat('car-a');
    expect(stored().map((m) => m.vehicleId)).toEqual(['car-b']);
  });

  it('ignora conversa corrompida', () => {
    storage.set('ai.chat', JSON.stringify([{ vehicleId: 'car-a' }, message(1)]));
    addChatMessage(message(2));
    expect(stored().map((m) => m.id)).toEqual(['r1', 'r2']);
  });

  it('manda só os últimos turnos', () => {
    const turns = recentTurns(Array.from({ length: 10 }, (_, n) => message(n)));
    expect(turns).toHaveLength(SENT_TURNS);
    expect(turns.at(-1)).toEqual({ question: 'Pergunta 9', answer: 'Resposta 9' });
  });
});

describe('contexto da conversa', () => {
  it('leva o teste de bateria e as luzes marcadas, com o reprovado como achado', () => {
    const tests = [
      {
        ...evaluateBattery([12.6], [9.1, 14.1, 14.1, 14.1]),
        at: 9,
        origin: 'REAL',
        carId: 'car-a',
      },
    ] as const;
    const built = buildChatContext(sources({ tests, focus: 'part:battery' }));
    const crank = built.evidence.find((e) => e.id === 'battery:crank');
    expect(crank).toMatchObject({ source: 'RULE', status: 'OK', at: 9 });
    expect(crank?.value).toMatch(/9,1 V/);
    expect(built.evidence.find((e) => e.id === 'battery:charging')?.source).toBe('SCANNER');
    expect(new Set(built.evidence.map((e) => e.id)).size).toBe(built.evidence.length);
    // Teste simulado ou de outro carro não vai para a IA.
    const other = [
      { ...tests[0], origin: 'SIMULATED' as const },
      { ...tests[0], carId: 'b' },
    ];
    expect(buildChatContext(sources({ tests: other })).evidence.some((e) => e.id.startsWith('battery:'))).toBe(false); // prettier-ignore
  });

  it('leva o que a pessoa registrou mesmo sem leitura do scanner', () => {
    const built = buildChatContext(sources());
    expect(built.checkedAt).toBeNull();
    expect(built.evidence.find((e) => e.id === 'user:odometer')).toMatchObject({
      value: 152_000,
      source: 'USER',
    });
    // Sem dois tanques cheios não há consumo: fica ausente, nunca zero.
    expect(built.evidence.some((e) => e.id === 'user:consumption')).toBe(false);
  });

  it('põe o assunto tocado na frente sem repetir nem perder outro alerta', () => {
    const alert = (id: string) =>
      ({
        id,
        carId: 'car-a',
        origin: 'REAL',
        status: 'active',
        severity: 'warning',
        title: `Alerta ${id}`,
        body: 'texto',
        observedAt: 1,
      }) as unknown as Alert;
    const built = buildChatContext(sources({ alerts: [alert('a'), alert('b')], focus: 'alert:b' }));
    const labels = built.evidence.filter((e) => e.source === 'RULE').map((e) => e.label);
    expect(labels).toEqual(['Alerta b', 'Alerta a']);
    expect(new Set(built.evidence.map((e) => e.id)).size).toBe(built.evidence.length);
  });

  it('corta pelo tamanho começando pelo que falta e avisa', () => {
    const many = Array.from({ length: 90 }, (_, n) =>
      evidence({
        id: `sensor:${n}`,
        label: `Leitura ção ${n}`,
        ...(n % 2 ? { status: 'TIMEOUT', value: null } : {}),
      }),
    );
    const fitted = fitContext(context([...many, evidence({ id: 'dtc:P0301:7E8' })]));
    expect(utf8Bytes(JSON.stringify(fitted))).toBeLessThanOrEqual(MAX_CONTEXT_BYTES);
    expect(fitted.evidence[0]?.id).toBe('dtc:P0301:7E8');
    expect(fitted.evidence.length).toBeLessThanOrEqual(60);
    expect(fitted.evidence.filter((e) => e.status === 'OK')).toHaveLength(46);
    expect(fitted.limitations).toContain(copy.ai.intelligence.trimmed);
    expect(fitContext(context([evidence({})])).limitations).toEqual([]);
  });

  it('conta bytes como o servidor', () => {
    expect(['abc', 'ação', '92 °C → ok', '🚗'].map(utf8Bytes)).toEqual([3, 6, 13, 4]);
  });

  it('peça e compra mantêm as instruções próprias', () => {
    expect(chatIntent('part:o2Front')).toBe('component');
    expect(chatIntent('purchase')).toBe('purchase');
    expect(chatIntent('dtc:P0301')).toBe('question');
    expect(chatIntent(undefined)).toBe('question');
  });
});
