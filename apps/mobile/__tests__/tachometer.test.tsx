import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { measuredRate } from '@/features/live/LiveScreen';
import {
  needleAngle,
  Tachometer,
  tachGeometry,
  TACH_START,
  TACH_SWEEP,
} from '@/features/live/Tachometer';

describe('conta-giros', () => {
  it('ângulo: mínimo, meio, máximo e fora da escala (só o desenho é limitado)', () => {
    expect(needleAngle(0, 0, 7000)).toBe(TACH_START);
    expect(needleAngle(3500, 0, 7000)).toBe(TACH_START + TACH_SWEEP / 2);
    expect(needleAngle(7000, 0, 7000)).toBe(TACH_START + TACH_SWEEP);
    expect(needleAngle(9000, 0, 7000)).toBe(TACH_START + TACH_SWEEP);
    expect(needleAngle(-50, 0, 7000)).toBe(TACH_START);
  });

  it('sem valor: escala sem arco de valor e texto acessível com o motivo', async () => {
    await render(
      <Tachometer
        value={null}
        valueText="—"
        caption="Rotação do motor"
        accessibilityLabel="Rotação do motor: Sem resposta"
        testID="t"
      />,
    );
    expect(screen.getByLabelText('Rotação do motor: Sem resposta')).toBeTruthy();
    expect(screen.queryByTestId('tach-fill', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId('tach-needle', { includeHiddenElements: true })).toBeNull();
  });

  it('bolinha e arco seguem o valor real (o deslize só anima o desenho)', async () => {
    await render(
      <Tachometer
        value={3500}
        valueText="3.500"
        size={240}
        caption="Rotação do motor"
        accessibilityLabel="Rotação do motor: 3.500 rpm"
      />,
    );
    const needle = screen.getByTestId('tach-needle', { includeHiddenElements: true });
    expect(StyleSheet.flatten(needle.props.style).transform).toEqual([
      { rotate: `${TACH_START + TACH_SWEEP / 2}deg` },
    ]);
    const fill = screen.getByTestId('tach-fill', { includeHiddenElements: true });
    const arcLength = (tachGeometry(240).rArc * Math.PI * TACH_SWEEP) / 180;
    expect(fill.props.strokeDashoffset).toBeCloseTo(arcLength / 2, 5);
    expect(screen.getByText('3.500')).toBeTruthy();
  });

  it('com valor: desenha o arco até o valor', async () => {
    await render(
      <Tachometer
        value={850}
        valueText="850"
        unitText="rpm"
        caption="Rotação do motor"
        accessibilityLabel="Rotação do motor: 850 rpm"
      />,
    );
    expect(screen.getByTestId('tach-fill', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('850')).toBeTruthy();
  });

  it('taxa medida: leituras por segundo pelos horários reais', () => {
    expect(measuredRate([1000, 2000])).toBeNull();
    expect(measuredRate([0, 1000, 2000, 3000])).toBeCloseTo(1, 5);
    expect(measuredRate([0, 400, 800])).toBeCloseTo(2.5, 5);
    expect(measuredRate([5, 5, 5])).toBeNull();
  });
});
