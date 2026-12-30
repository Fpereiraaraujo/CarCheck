import type { LiveSnapshot } from '@carcheck/obd-core';
import { render, screen } from '@testing-library/react-native';

import { Sparkline } from '@/design-system/components';
import { appendLiveSample, EMPTY_LIVE_HISTORY } from '@/features/live/liveHistory';

const ok = (value: number) =>
  ({
    status: 'OK',
    value,
    unit: 'rpm',
    kind: 'MEASURED',
    at: 0,
    origin: 'SIMULATED',
    ecu: '7E8',
    raw: '',
  }) as const;
const snap = (at: number, rpm: number | null): LiveSnapshot => ({
  at,
  readings: {
    ENGINE_RPM: rpm === null ? { status: 'TIMEOUT', at, origin: 'SIMULATED' } : ok(rpm),
  },
});

describe('histórico dos dados ao vivo', () => {
  it('acumula, limita o tamanho e não repete a mesma leitura', () => {
    let h = EMPTY_LIVE_HISTORY;
    for (let i = 1; i <= 5; i++) h = appendLiveSample(h, snap(i * 500, 800 + i), ['ENGINE_RPM'], 3);
    expect(h.series.ENGINE_RPM).toEqual([803, 804, 805]);
    expect(appendLiveSample(h, snap(2500, 999), ['ENGINE_RPM'], 3)).toBe(h);
  });

  it('leituras do mesmo meio segundo viram um ponto só, com a mais nova', () => {
    let h = appendLiveSample(EMPTY_LIVE_HISTORY, snap(1000, 850), ['ENGINE_RPM']);
    h = appendLiveSample(h, snap(1300, 900), ['ENGINE_RPM']);
    expect(h.series.ENGINE_RPM).toEqual([900]);
    h = appendLiveSample(h, snap(1500, 950), ['ENGINE_RPM']);
    expect(h.series.ENGINE_RPM).toEqual([900, 950]);
  });

  it('ciclo sem resposta vira lacuna, nunca zero; consulta ausente também', () => {
    let h = appendLiveSample(EMPTY_LIVE_HISTORY, snap(500, 850), ['ENGINE_RPM', 'COOLANT_TEMP']);
    h = appendLiveSample(h, snap(1000, null), ['ENGINE_RPM', 'COOLANT_TEMP']);
    expect(h.series.ENGINE_RPM).toEqual([850, null]);
    expect(h.series.COOLANT_TEMP).toEqual([null, null]);
  });

  it('gráfico só aparece com pelo menos dois valores', async () => {
    await render(<Sparkline values={[null, 850]} testID="s" />);
    expect(screen.queryByTestId('s')).toBeNull();
    await render(<Sparkline values={[850, null, 900]} testID="s2" />);
    expect(screen.getByTestId('s2', { includeHiddenElements: true })).toBeTruthy();
  });
});
