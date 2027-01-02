import Ionicons from '@expo/vector-icons/Ionicons';
import { useWindowDimensions, View } from 'react-native';

import { AppText } from '@/design-system/components';
import { ScalePressable } from '@/design-system/motion';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing } from '@/design-system/tokens';

import type { SystemCard } from './DiagnosticOverview';

/**
 * Os 4 sistemas em blocos de 2 (Início e Diagnóstico): ícone na cor do estado, valor grande e o
 * estado escrito. Com letra grande vira uma coluna só. Só o que foi lido: sem leitura fica "—".
 */
export function SystemTiles({
  cards,
  onPress,
  idOf = (card) => `system-${card.key}`,
  testID,
}: {
  cards: readonly SystemCard[];
  onPress?: (card: SystemCard) => void;
  idOf?: (card: SystemCard) => string;
  testID?: string;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const cell = fontScale > 1.2 ? styles.full : styles.half;
  // Letra aumentada: o nome quebra em duas linhas em vez de ser cortado.
  const lines = fontScale > 1.05 ? 2 : 1;
  return (
    <View style={styles.grid} testID={testID}>
      {cards.map((c) => {
        const p = statusPalette[c.tone];
        const tint = c.tone === 'neutral' ? colors.textSecondary : p.foreground;
        const label = `${c.title}: ${c.detail}. ${c.chip}`;
        const body = (
          <>
            <View style={[styles.icon, { backgroundColor: p.background }]}>
              <Ionicons name={c.icon} size={22} color={tint} importantForAccessibility="no" />
            </View>
            <View style={styles.text}>
              <AppText
                variant="caption"
                color={colors.textSecondary}
                // O Android parte a palavra que não cabe ("Arrefecime/nto"): uma palavra só diminui.
                numberOfLines={c.title.includes(' ') ? lines : 1}
                adjustsFontSizeToFit={!c.title.includes(' ')}
                minimumFontScale={0.7}
              >
                {c.title}
              </AppText>
              <View style={styles.valueRow}>
                <AppText
                  style={styles.value}
                  color={c.short === '—' ? colors.textSecondary : colors.text}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {c.short}
                </AppText>
                {c.unit ? (
                  <AppText variant="caption" color={colors.textSecondary}>
                    {c.unit}
                  </AppText>
                ) : null}
              </View>
              <AppText variant="label" color={tint} numberOfLines={lines}>
                {c.chip}
              </AppText>
            </View>
          </>
        );
        return onPress ? (
          <ScalePressable
            key={c.key}
            containerStyle={cell}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => onPress(c)}
            style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
            testID={idOf(c)}
          >
            {body}
          </ScalePressable>
        ) : (
          <View
            key={c.key}
            style={[cell, styles.tile]}
            accessible
            accessibilityLabel={label}
            testID={idOf(c)}
          >
            {body}
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm + 2 },
  half: { flexGrow: 1, flexBasis: '45%' },
  full: { flexGrow: 1, flexBasis: '100%' },
  tile: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.surfaceMuted },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, minWidth: 0 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  value: {
    flexShrink: 1,
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
}));
