import type { Reading } from '@carcheck/obd-core';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { SpeedCluster } from '@/features/live/SpeedCluster';

const ok = (value: number, unit: 'km/h' | 'rpm'): Reading<number> => ({
  status: 'OK',
  value,
  unit,
  kind: 'MEASURED',
  at: 9_000,
  origin: 'REAL',
  ecu: null,
  raw: '',
});
const stale = (lastValue: number, unit: 'km/h' | 'rpm'): Reading<number> => ({
  status: 'STALE',
  lastValue,
  unit,
  lastAt: 1,
  origin: 'REAL',
});
const show = (speed: Reading<number>, rpm: Reading<number>) =>
  render(<SpeedCluster speed={speed} rpm={rpm} size={280} running onOpen={() => undefined} />);
const old = new RegExp(copy.common.stale);
const opacity = () =>
  StyleSheet.flatten(screen.getByTestId('live-ENGINE_RPM').props.style)?.opacity ?? 1;

describe('painel com velocidade e rotação', () => {
  it('velocidade antiga com rotação atual: apaga e avisa por escrito', async () => {
    await show(stale(62, 'km/h'), ok(2100, 'rpm'));
    expect(screen.getByText(old)).toBeTruthy();
    expect(screen.getByTestId('live-gauges-open').props.accessibilityLabel).toMatch(old);
    expect(screen.getByTestId('live-ENGINE_RPM').props.accessibilityLabel).toMatch(old);
    expect(opacity()).toBeLessThan(1);
  });

  it('as duas atuais: sem aviso', async () => {
    await show(ok(62, 'km/h'), ok(2100, 'rpm'));
    expect(screen.queryByText(old)).toBeNull();
    expect(opacity()).toBe(1);
  });
});
