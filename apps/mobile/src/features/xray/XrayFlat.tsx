import type { SystemId } from '@carcheck/car-xray';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';

import { copy } from '@/copy/pt-BR';
import { AppText, CarSide } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, touch } from '@/design-system/tokens';

import { STATE_TONE, type PartState } from './model';

const x = copy.xray;

/** Onde cada sistema fica no desenho de lado (0 a 1) e em que fileira vai a etiqueta. */
const SPOTS: Record<SystemId, { x: number; y: number; row: 'top' | 'bottom'; slot: number }> = {
  fuel: { x: 0.33, y: 0.74, row: 'top', slot: 0 },
  air: { x: 0.82, y: 0.55, row: 'top', slot: 2 },
  electrical: { x: 0.75, y: 0.53, row: 'top', slot: 1 },
  cooling: { x: 0.92, y: 0.66, row: 'top', slot: 3 },
  exhaust: { x: 0.16, y: 0.78, row: 'bottom', slot: 0 },
  chassis: { x: 0.26, y: 0.77, row: 'bottom', slot: 1 },
  transmission: { x: 0.76, y: 0.72, row: 'bottom', slot: 2 },
  engine: { x: 0.81, y: 0.65, row: 'bottom', slot: 3 },
};

/**
 * Desenho simples, em 2D: o carro de lado e um botão por sistema. Entra quando o 3D não abre,
 * quando o aparelho é lento ou quando a pessoa prefere.
 */
export function XrayFlat({
  system,
  states,
  onSystem,
}: {
  system: SystemId | null;
  states: Partial<Record<SystemId, PartState>> | null;
  onSystem: (system: SystemId | null) => void;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const car = Math.min(width - spacing.lg * 2, 420);
  const left = (width - car) / 2;
  const tall = (car * 96) / 240;
  const gap = 30;
  const color = (id: SystemId) => {
    const state = states?.[id];
    return state ? statusPalette[STATE_TONE[state]].foreground : colors.telemetry;
  };
  const ids = Object.keys(SPOTS) as SystemId[];
  const row = (which: 'top' | 'bottom') => (
    <View style={styles.row}>
      {ids
        .filter((id) => SPOTS[id].row === which)
        .sort((a, b) => SPOTS[a].slot - SPOTS[b].slot)
        .map((id) => {
          const state = states?.[id];
          const on = system === id;
          return (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={
                state ? `${x.systems[id].name}: ${x.states[state]}` : x.systems[id].name
              }
              onPress={() => onSystem(on ? null : id)}
              style={[styles.button, { borderColor: color(id) }, on && styles.on]}
              testID={`xray-flat-${id}`}
            >
              {state ? (
                <Ionicons
                  name={statusPalette[STATE_TONE[state]].icon}
                  size={16}
                  color={color(id)}
                />
              ) : null}
              <AppText variant="caption" numberOfLines={1} adjustsFontSizeToFit>
                {x.systems[id].short}
              </AppText>
            </Pressable>
          );
        })}
    </View>
  );
  return (
    <View
      style={styles.root}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      testID="xray-flat"
    >
      <AppText variant="caption" color="#CBD0F5" style={styles.center}>
        {x.flatHint}
      </AppText>
      {row('top')}
      {width > 0 ? (
        <View style={{ height: tall + gap * 2 }}>
          <View style={{ position: 'absolute', left, top: gap }}>
            <CarSide width={car} />
          </View>
          <Svg width={width} height={tall + gap * 2} style={StyleSheet.absoluteFill}>
            {ids.map((id) => {
              const s = SPOTS[id];
              const px = left + s.x * car;
              const py = gap + s.y * tall;
              const slot = (width - spacing.md * 2) / 4;
              return (
                <Line
                  key={id}
                  x1={px}
                  y1={py}
                  x2={spacing.md + slot * (s.slot + 0.5)}
                  y2={s.row === 'top' ? 0 : tall + gap * 2}
                  stroke={color(id)}
                  strokeWidth={system === id ? 2.5 : 1.2}
                  opacity={system === null || system === id ? 0.9 : 0.3}
                />
              );
            })}
            {ids.map((id) => (
              <Circle
                key={id}
                cx={left + SPOTS[id].x * car}
                cy={gap + SPOTS[id].y * tall}
                r={system === id ? 7 : 4.5}
                fill={color(id)}
              />
            ))}
          </Svg>
        </View>
      ) : null}
      {row('bottom')}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  root: { flex: 1, justifyContent: 'center', paddingVertical: spacing.sm },
  center: { textAlign: 'center', paddingBottom: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.xs, paddingHorizontal: spacing.md },
  button: {
    flex: 1,
    minHeight: touch.minSize,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
    borderRadius: radius.md,
    borderWidth: 1.5,
    backgroundColor: colors.surface,
  },
  on: { backgroundColor: colors.primarySoft },
}));
