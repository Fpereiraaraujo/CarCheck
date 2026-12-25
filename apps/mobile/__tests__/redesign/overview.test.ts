import { CancelToken, ObdSession, type DiagnosticResult } from '@carcheck/obd-core';
import { findScenario, MockTransport, VirtualClock } from '@carcheck/obd-sim';

import { copy } from '@/copy/pt-BR';
import { homeCards } from '@/features/home/HomeScreen';
import { systemCards } from '@/features/result/DiagnosticOverview';
import { coolantTrend } from '@/features/result/ResultScreen';
import { HOME_TOOLS } from '@/features/home/homeFeatures';
import { matchesResource, RESOURCE_GROUPS } from '@/features/resources/resources';

async function resultOf(id: string) {
  const clock = new VirtualClock();
  const session = new ObdSession(new MockTransport(findScenario(id), clock), clock);
  await clock.drive(session.scan());
  await clock.drive(session.connect('sim-obdii', new CancelToken()));
  const out = await clock.drive(session.runDiagnostic(new CancelToken(), () => undefined));
  if (!out) throw new Error('sem resultado');
  return out.result;
}

const o = copy.result.overview;
const silent = { status: 'TIMEOUT', at: 1, origin: 'SIMULATED' } as const;

describe('topo do Diagnóstico (estilo de 21/12)', () => {
  it('sem falhas: motor, arrefecimento, bateria e emissões normais', async () => {
    const cards = systemCards(await resultOf('sem-falhas'));
    expect(cards.map((c) => c.key)).toEqual(['engine', 'cooling', 'battery', 'emissions']);
    expect(cards[0]).toMatchObject({ detail: o.noCodes, chip: o.chips.normal, tone: 'ok' });
    expect(cards[2]).toMatchObject({ detail: '14,1 V', tone: 'ok' });
    expect(cards[3]).toMatchObject({ detail: o.readinessDetail(8, 8), chip: o.chips.ok });
  });

  it('com código: o motor pede atenção e mostra o código', async () => {
    const cards = systemCards(await resultOf('falha-combustao'));
    expect(cards[0]?.tone).toBe('attention');
    expect(cards[0]?.detail).toContain('P0301');
  });

  it('sem resposta vira "Não lido", nunca "Normal"', async () => {
    const base = await resultOf('sem-falhas');
    const cards = systemCards({
      ...base,
      mil: silent,
      readiness: silent,
      batteryVoltage: silent,
      readings: { ...base.readings, COOLANT_TEMP: silent, CONTROL_MODULE_VOLTAGE: silent },
      assessment: { ...base.assessment, severity: 'UNKNOWN', completeness: 'INCONCLUSIVE' },
    });
    expect(cards.every((c) => c.chip === o.chips.unread && c.tone === 'neutral')).toBe(true);
  });

  it('blocos do Início: sem verificação ou sem conclusão é "—", nunca "Sem códigos"', async () => {
    const ok = await resultOf('sem-falhas');
    expect(homeCards(null).map((c) => c.key)).toEqual([
      'engine',
      'cooling',
      'battery',
      'emissions',
    ]);
    expect(homeCards(null).every((c) => c.short === '—' && c.chip === o.chips.unread)).toBe(true);
    expect(homeCards(ok)[0]?.short).toBe(o.short.noCodes);
    expect(homeCards(ok)[1]).toMatchObject({ short: '92', unit: '°C' });
    expect(homeCards(await resultOf('falha-combustao'))[0]?.short).toBe('1 código');
    expect(
      homeCards({
        ...ok,
        mil: silent,
        assessment: { ...ok.assessment, severity: 'UNKNOWN', completeness: 'INCONCLUSIVE' },
      })[0]?.short,
    ).toBe('—');
  });

  it('tendência da temperatura: mais antiga primeiro, só leituras válidas', async () => {
    const base = await resultOf('sem-falhas');
    const at = (id: string, finishedAt: number, v: number | null) => ({
      result: {
        ...base,
        id,
        finishedAt,
        readings: {
          ...base.readings,
          COOLANT_TEMP:
            v === null
              ? silent
              : ({ status: 'OK', value: v, unit: 'celsius', at: 1, origin: 'SIMULATED' } as const),
        },
      } as DiagnosticResult,
    });
    const entries = [at('c', 3, 92), at('b', 2, null), at('a', 1, 85)];
    expect(coolantTrend(entries, entries[0]!.result)).toEqual([85, 92]);
    expect(coolantTrend(entries, entries[2]!.result)).toEqual([85]);
  });
});

describe('recursos', () => {
  it('não duplica as abas no Início e mantém os 25 recursos acessíveis', () => {
    const main = HOME_TOOLS.flatMap((g) => g.items);
    expect(main.every((r) => !r.tab)).toBe(true);
    expect(new Set(main.map((r) => r.key)).size).toBe(main.length);
    // Fileiras de 4 completas; compra, FIPE, IA e Raio-X têm cartão próprio e não se repetem.
    expect(HOME_TOOLS.every((g) => g.items.length % 4 === 0)).toBe(true);
    expect(main.some((r) => ['purchase', 'fipe', 'ai', 'xray'].includes(r.key))).toBe(false);
    expect(RESOURCE_GROUPS.slice(0, 4).map((g) => g.items.length)).toEqual([3, 4, 3, 3]);
    const all = RESOURCE_GROUPS.flatMap((g) => g.items);
    expect(new Set(all.map((r) => r.key)).size).toBe(25);
    expect(all.find((r) => r.key === 'fuelup')?.href).toBe('/abastecimentos/novo');
    expect(all.filter((r) => matchesResource(r, 'diagnostico')).map((r) => r.key)).toContain(
      'diagnostic',
    );
  });

  it('busca ignora acento e maiúsculas', () => {
    const all = RESOURCE_GROUPS.flatMap((g) => g.items);
    expect(all.filter((r) => matchesResource(r, 'manutencao')).map((r) => r.key)).toEqual([
      'maintenance',
    ]);
    expect(all.filter((r) => matchesResource(r, '')).length).toBe(all.length);
  });
});

describe('atalho do diagnóstico expandido', () => {
  const expanded = RESOURCE_GROUPS.flatMap((g) => g.items).find((r) => r.key === 'expanded');

  it('fica em "Scanner e testes" e abre a tela', () => {
    expect(RESOURCE_GROUPS.find((g) => g.group === 'scanner')?.items[0]).toBe(expanded);
    expect(expanded?.href).toBe('/diagnostico-expandido');
  });

  it('também aparece para quem busca "avançado"', () => {
    expect(matchesResource(expanded!, 'avancado')).toBe(true);
    expect(matchesResource(expanded!, 'expandido')).toBe(true);
    expect(matchesResource(expanded!, 'fipe')).toBe(false);
  });
});
