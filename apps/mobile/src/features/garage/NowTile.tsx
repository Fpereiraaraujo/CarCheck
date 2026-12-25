import Ionicons from '@expo/vector-icons/Ionicons';

import { AppText } from '@/design-system/components';
import { ScalePressable } from '@/design-system/motion';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, type IconName } from '@/design-system/tokens';

import type { NowText } from './carNowText';

/** Bloco do Meu carro que já mostra o dado (ou o próximo passo), em vez de só o nome da tela. */
export function NowTile({
  icon,
  label,
  now,
  full = false,
  onPress,
  testID,
}: {
  icon: IconName;
  label: string;
  now: NowText;
  /** Uma por linha (letra grande). */
  full?: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const tint = now.tone === 'neutral' ? colors.textSecondary : statusPalette[now.tone].foreground;
  return (
    <ScalePressable
      containerStyle={full ? styles.full : styles.half}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${now.text}`}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
      testID={testID}
    >
      <Ionicons name={icon} size={24} color={colors.accent} importantForAccessibility="no" />
      <AppText variant="bodyStrong">{label}</AppText>
      <AppText variant="caption" color={tint}>
        {now.text}
      </AppText>
    </ScalePressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  half: { flexGrow: 1, flexBasis: '45%', maxWidth: '50%' },
  full: { flexGrow: 1, flexBasis: '100%' },
  tile: {
    flexGrow: 1,
    minHeight: 104,
    gap: 4,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.surfaceMuted },
}));
