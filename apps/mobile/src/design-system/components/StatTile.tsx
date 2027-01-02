import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { ScalePressable } from '../motion';
import { makeStyles, useTheme } from '../theme';
import { radius, spacing, type IconName, type StatusTone } from '../tokens';
import { AppText } from './AppText';

/**
 * Bloco de dado da fileira de 3 (estilo de 21/12): rótulo coral com ícone, número grande e
 * unidade embaixo. Lido como "rótulo: valor unidade". Valor ausente chega como "—", nunca zero.
 */
export function StatTile({
  icon,
  label,
  value,
  unit,
  dim = false,
  chip,
  onPress,
  testID,
}: {
  icon: IconName;
  label: string;
  value: string;
  unit?: string;
  /** Leitura antiga ou ausente: número apagado. */
  dim?: boolean;
  /** Situação curta embaixo do número (ex.: "Normal"). */
  chip?: { label: string; tone: StatusTone };
  onPress?: () => void;
  testID?: string;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const a11y = `${label}: ${value}${unit ? ` ${unit}` : ''}${chip ? `. ${chip.label}` : ''}`;
  const body = (
    <>
      <View style={styles.head}>
        <Ionicons name={icon} size={15} color={colors.accent} importantForAccessibility="no" />
        <AppText
          variant="label"
          color={colors.accent}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={styles.shrink}
        >
          {label}
        </AppText>
      </View>
      <AppText
        variant="metric"
        color={dim ? colors.textSecondary : colors.text}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </AppText>
      {unit ? (
        <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
          {unit}
        </AppText>
      ) : null}
      {chip ? (
        <View style={[styles.chip, { backgroundColor: statusPalette[chip.tone].background }]}>
          <AppText
            variant="label"
            color={statusPalette[chip.tone].foreground}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {chip.label}
          </AppText>
        </View>
      ) : null}
    </>
  );
  if (onPress) {
    return (
      <ScalePressable
        containerStyle={styles.cell}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        onPress={onPress}
        style={styles.tile}
        testID={testID}
      >
        {body}
      </ScalePressable>
    );
  }
  return (
    <View style={[styles.cell, styles.tile]} accessible accessibilityLabel={a11y} testID={testID}>
      {body}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  cell: { flex: 1 },
  chip: {
    maxWidth: '100%',
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  tile: {
    flexGrow: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: spacing.md - 2,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  shrink: { flexShrink: 1 },
}));
