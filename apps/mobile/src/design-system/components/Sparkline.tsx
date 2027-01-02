import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { useTheme } from '../theme';

const HEIGHT = 36;
/** Margem para a linha e o ponto final (raio 3,5) não serem cortados na borda. */
const PAD = 6;

interface Point {
  x: number;
  y: number;
}

/** Trechos contínuos: um ciclo sem valor quebra a linha (ausência nunca vira zero). */
function segments(
  values: readonly (number | null)[],
  width: number,
  chartHeight: number,
  minSpan: number,
): Point[][] {
  const present = values.filter((v): v is number => v !== null);
  const low = Math.min(...present);
  const high = Math.max(...present);
  // Faixa mínima: a variação de 1 °C de um motor estável não vira uma montanha no desenho.
  const span = Math.max(high - low, minSpan);
  const min = (low + high - span) / 2;
  const step = values.length > 1 ? (width - 2 * PAD) / (values.length - 1) : 0;
  const out: Point[][] = [];
  let current: Point[] = [];
  values.forEach((v, i) => {
    if (v === null) {
      if (current.length) out.push(current);
      current = [];
      return;
    }
    // Valor constante: linha no meio da faixa, não colada no fundo nem no topo.
    const t = span === 0 ? 0.5 : (v - min) / span;
    current.push({ x: PAD + i * step, y: PAD + (1 - t) * (chartHeight - 2 * PAD) });
  });
  if (current.length) out.push(current);
  return out;
}

const line = (pts: Point[]) =>
  pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

/**
 * Mini-gráfico de linha com área em degradê. Ciclo sem valor fica em branco.
 * Decorativo para leitores de tela (o valor atual está no texto do cartão).
 */
export function Sparkline({
  values,
  testID,
  color,
  height = HEIGHT,
  minSpan = 0,
}: {
  values: readonly (number | null)[];
  testID?: string;
  /** Cor da linha (padrão: roxo claro). */
  color?: string;
  height?: number;
  /** Menor faixa do eixo, na unidade do sensor (padrão: a dos próprios valores). */
  minSpan?: number;
}) {
  const { colors } = useTheme();
  const stroke = color ?? colors.accent;
  const gradientId = `spark-fill-${stroke.replace(/[^a-zA-Z0-9]/g, '')}`;
  const [width, setWidth] = useState(0);
  const present = values.filter((v): v is number => v !== null);
  if (present.length < 2) return null;
  const parts = width > 0 ? segments(values, width, height, minSpan) : [];
  const last = parts.at(-1)?.at(-1);
  return (
    <View
      style={{ height }}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      testID={testID}
    >
      {width > 0 ? (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={stroke} stopOpacity={0.35} />
              <Stop offset="1" stopColor={stroke} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {parts.map((pts, i) => {
            const first = pts[0];
            const end = pts.at(-1);
            if (!first || !end) return null;
            const area = `${line(pts)} L${end.x.toFixed(1)} ${height} L${first.x.toFixed(1)} ${height} Z`;
            return <Path key={`a${i}`} d={area} fill={`url(#${gradientId})`} stroke="none" />;
          })}
          {parts.map((pts, i) => (
            <Path
              key={`l${i}`}
              d={line(pts)}
              fill="none"
              stroke={stroke}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          {last ? <Circle cx={last.x} cy={last.y} r={3.5} fill={stroke} /> : null}
        </Svg>
      ) : null}
    </View>
  );
}
