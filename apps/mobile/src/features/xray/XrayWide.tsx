import { SYSTEM_IDS, type SystemId } from '@carcheck/car-xray';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Image, Platform, Pressable, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, touch, type IconName } from '@/design-system/tokens';

import { STATE_TONE, type PartState } from './model';

const x = copy.xray;
const CAR = require('../../../assets/images/car-xray.webp');
const RATIO = 720 / 460;
const DOT = 40;

type States = Partial<Record<SystemId, PartState>> | null;

/** Tela deitada com largura para duas colunas (multimídia, tablet). */
export const isWide = ({ width, height }: { width: number; height: number }): boolean =>
  width > height && width >= 640;

/** Até o Android 9, o navegador interno costuma ser antigo demais para o 3D. */
export const oldWebView = (): boolean => Platform.OS === 'android' && Number(Platform.Version) < 29;

const ICONS: Record<SystemId, IconName> = {
  engine: 'cog',
  fuel: 'flame',
  air: 'leaf',
  electrical: 'flash',
  cooling: 'water',
  exhaust: 'cloud',
  transmission: 'git-compare',
  chassis: 'disc',
};

/** Onde fica cada sistema na imagem (0 a 1). */
const SPOTS: Record<SystemId, { x: number; y: number }> = {
  engine: { x: 0.67, y: 0.61 },
  fuel: { x: 0.33, y: 0.54 },
  air: { x: 0.82, y: 0.54 },
  electrical: { x: 0.75, y: 0.42 },
  cooling: { x: 0.81, y: 0.74 },
  exhaust: { x: 0.2, y: 0.38 },
  transmission: { x: 0.51, y: 0.58 },
  chassis: { x: 0.476, y: 0.815 },
};

/** Carro grande com um ponto por sistema; os mesmos ícones aparecem na lista ao lado. */
export function WideCar({
  system,
  states,
  onSystem,
}: {
  system: SystemId | null;
  states: States;
  onSystem: (system: SystemId | null) => void;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const width = Math.min(box.width, box.height * RATIO);
  const height = width / RATIO;
  return (
    <View style={styles.root} testID="xray-wide-car">
      <View
        style={styles.box}
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          setBox({ width: w, height: h });
        }}
      >
        <View style={{ width, height }}>
          <Image source={CAR} style={{ width, height }} resizeMode="contain" accessible={false} />
          {SYSTEM_IDS.map((id) => {
            const state = states?.[id];
            const on = system === id;
            const tone = state ? statusPalette[STATE_TONE[state]].foreground : '#62D6FF';
            return (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={
                  state ? `${x.systems[id].name}: ${x.states[state]}` : x.systems[id].name
                }
                onPress={() => onSystem(on ? null : id)}
                hitSlop={4}
                style={[
                  styles.dot,
                  {
                    left: SPOTS[id].x * width - DOT / 2,
                    top: SPOTS[id].y * height - DOT / 2,
                    borderColor: on ? '#FFFFFF' : tone,
                  },
                  on && { backgroundColor: colors.primary },
                  system !== null && !on && styles.dim,
                ]}
                testID={`xray-dot-${id}`}
              >
                <Ionicons name={ICONS[id]} size={20} color={on ? '#FFFFFF' : tone} />
              </Pressable>
            );
          })}
        </View>
      </View>
      <AppText variant="caption" color="#CBD0F5" style={styles.note}>
        {x.genericNote}
      </AppText>
    </View>
  );
}

/** Os oito sistemas em botões grandes, em duas colunas, com o estado em texto. */
export function SystemGrid({
  states,
  onSystem,
}: {
  states: States;
  onSystem: (system: SystemId) => void;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.grid} accessibilityLabel={x.systemsLabel}>
      {SYSTEM_IDS.map((id) => {
        const state = states?.[id];
        const tone = state ? statusPalette[STATE_TONE[state]] : null;
        return (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={
              state ? `${x.systems[id].name}: ${x.states[state]}` : x.systems[id].name
            }
            onPress={() => onSystem(id)}
            style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
            testID={`xray-wide-${id}`}
          >
            <Ionicons name={ICONS[id]} size={24} color={tone?.foreground ?? colors.telemetry} />
            <View style={styles.cellText}>
              <AppText variant="bodyStrong" numberOfLines={2}>
                {x.systems[id].short}
              </AppText>
              {state && tone ? (
                <AppText variant="caption" color={tone.foreground} numberOfLines={2}>
                  {x.states[state]}
                </AppText>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  root: { flex: 1, padding: spacing.sm, gap: spacing.xs },
  box: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dot: {
    position: 'absolute',
    width: DOT,
    height: DOT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 2,
    backgroundColor: 'rgba(14, 18, 53, 0.85)',
  },
  dim: { opacity: 0.4 },
  note: { textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cell: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: touch.buttonHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.primarySoft },
  cellText: { flex: 1 },
}));
