import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import { useTheme } from '../theme';

/** Fração 0–1 de um valor dentro da faixa; fora da faixa encosta no limite. */
export function gaugeFraction(value: number, min: number, max: number): number {
  if (!(max > min)) return 0;
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}

/**
 * Medidor circular. `sweep` 270 = mostrador com abertura embaixo; 360 = anel.
 * `fraction` null desenha só o trilho: valor ausente nunca vira ponteiro em zero.
 * O desenho é decorativo; o texto do centro (children) e o rótulo acessível levam o valor.
 */
export function Gauge({
  fraction,
  size = 148,
  stroke = 12,
  sweep = 270,
  color,
  trackColor,
  dimmed = false,
  children,
  accessibilityLabel,
  testID,
}: {
  fraction: number | null;
  size?: number;
  stroke?: number;
  sweep?: number;
  color?: string;
  /** Cor do trilho vazio (padrão: superfície suave). */
  trackColor?: string;
  /** Valor antigo (leitura atrasada): cor mais apagada. */
  dimmed?: boolean;
  children?: ReactNode;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  const c = size / 2;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const arc = (circumference * Math.min(360, sweep)) / 360;
  // Começa no canto inferior esquerdo (270°) ou no topo (anel) e segue no sentido horário.
  const rotation = sweep >= 360 ? -90 : 90 + (360 - sweep) / 2;
  const fill = color ?? colors.accent;
  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessible={accessibilityLabel !== undefined}
      {...(accessibilityLabel !== undefined ? { accessibilityLabel } : {})}
      testID={testID}
    >
      <Svg
        width={size}
        height={size}
        style={{ position: 'absolute' }}
        importantForAccessibility="no-hide-descendants"
      >
        <G transform={`rotate(${rotation} ${c} ${c})`}>
          <Circle
            cx={c}
            cy={c}
            r={r}
            stroke={trackColor ?? colors.surfaceMuted}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${arc} ${circumference}`}
            fill="none"
          />
          {fraction === null ? null : (
            <Circle
              cx={c}
              cy={c}
              r={r}
              stroke={fill}
              strokeOpacity={dimmed ? 0.45 : 1}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={`${Math.max(0.01, arc * fraction)} ${circumference}`}
              fill="none"
              {...(testID ? { testID: `${testID}-fill` } : {})}
            />
          )}
        </G>
      </Svg>
      {children}
    </View>
  );
}
