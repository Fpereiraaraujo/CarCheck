import type { Reading } from '@carcheck/obd-core';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { dialSize, SpeedCluster } from '@/features/live/SpeedCluster';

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
const opacity = (request: 'ENGINE_RPM' | 'VEHICLE_SPEED') =>
  StyleSheet.flatten(screen.getByTestId(`live-${request}`).props.style)?.opacity ?? 1;

describe('painel com velocidade e rotação', () => {
  it('velocidade antiga com rotação atual: só a velocidade apaga, com aviso por escrito', async () => {
    await show(stale(62, 'km/h'), ok(2100, 'rpm'));
    expect(screen.getByText(old)).toBeTruthy();
    expect(screen.getByTestId('live-speed-open').props.accessibilityLabel).toMatch(old);
    expect(screen.getByTestId('live-gauges-open').props.accessibilityLabel).not.toMatch(old);
    expect(opacity('VEHICLE_SPEED')).toBeLessThan(1);
    expect(opacity('ENGINE_RPM')).toBe(1);
  });

  it('as duas atuais: sem aviso', async () => {
    await show(ok(62, 'km/h'), ok(2100, 'rpm'));
    expect(screen.queryByText(old)).toBeNull();
    expect(opacity('VEHICLE_SPEED')).toBe(1);
  });

  it('sem leitura: traço nos dois, nunca zero no valor', async () => {
    await render(
      <SpeedCluster
        speed={undefined}
        rpm={undefined}
        size={160}
        running={false}
        onOpen={() => undefined}
      />,
    );
    expect(screen.getAllByText('—')).toHaveLength(2);
    expect(screen.queryByTestId('tach-fill', { includeHiddenElements: true })).toBeNull();
  });

  it('dois mostradores cabem na largura do celular estreito', () => {
    expect(2 * dialSize(320, 280) + 4 * 8 + 4 + 8).toBeLessThanOrEqual(320);
  });
});
