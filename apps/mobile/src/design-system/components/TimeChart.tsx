import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path } from 'react-native-svg';

import { useTheme } from '../theme';

const PAD = 6;

export interface TimeSeries {
  /** Leituras com horário; `value: null` é lacuna (a linha quebra, nada é inventado). */
  points: readonly { at: number; value: number | null }[];
  color: string;
  testID?: string;
}

/** Faixa de valores de uma série (só válidos). Sem valores: null. */
export function seriesRange(points: TimeSeries['points']): { min: number; max: number } | null {
  const values = points.flatMap((p) => (p.value === null ? [] : [p.value]));
  if (values.length === 0) return null;
  return { min: Math.min(...values), max: Math.max(...values) };
}

/** Trechos contínuos de uma série, já em coordenadas da tela. */
export function seriesPaths(
  points: TimeSeries['points'],
  from: number,
  to: number,
  width: number,
  height: number,
): { x: number; y: number }[][] {
  const range = seriesRange(points);
  if (!range || width <= 2 * PAD) return [];
  const span = range.max - range.min;
  const duration = Math.max(1, to - from);
  const out: { x: number; y: number }[][] = [];
  let current: { x: number; y: number }[] = [];
  for (const p of points) {
    if (p.value === null) {
      if (current.length) out.push(current);
      current = [];
      continue;
    }
    const t = span === 0 ? 0.5 : (p.value - range.min) / span;
    current.push({
      x: PAD + ((p.at - from) / duration) * (width - 2 * PAD),
      y: PAD + (1 - t) * (height - 2 * PAD),
    });
  }
  if (current.length) out.push(current);
  return out;
}

const pathOf = (pts: { x: number; y: number }[]) =>
  pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

/**
 * Gráfico de linhas com eixo X de tempo real (horário de cada leitura). Cada série tem a sua
 * própria escala vertical: quem usa mostra os eixos com unidade ao lado, na cor da série.
 * Decorativo para leitores de tela (os números ficam em texto na tela).
 */
export function TimeChart({
  series,
  from,
  to,
  height = 140,
  testID,
}: {
  series: readonly TimeSeries[];
  from: number;
  to: number;
  height?: number;
  testID?: string;
}) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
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
          {[0.25, 0.5, 0.75].map((f) => (
            <Line
              key={f}
              x1={PAD}
              x2={width - PAD}
              y1={PAD + f * (height - 2 * PAD)}
              y2={PAD + f * (height - 2 * PAD)}
              stroke={colors.border}
              strokeWidth={1}
              strokeDasharray={[3, 4]}
            />
          ))}
          {series.map((s, si) => {
            const parts = seriesPaths(s.points, from, to, width, height);
            const last = parts.at(-1)?.at(-1);
            return (
              <G key={si} testID={s.testID}>
                {parts.map((pts, i) =>
                  pts.length === 1 && pts[0] ? (
                    <Circle key={i} cx={pts[0].x} cy={pts[0].y} r={2} fill={s.color} />
                  ) : (
                    <Path
                      key={i}
                      d={pathOf(pts)}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ),
                )}
                {last ? <Circle cx={last.x} cy={last.y} r={3.5} fill={s.color} /> : null}
              </G>
            );
          })}
        </Svg>
      ) : null}
    </View>
  );
}
