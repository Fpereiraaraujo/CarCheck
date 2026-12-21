import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';

import { makeStyles, useTheme } from '../theme';
import { radius, spacing, type IconName } from '../tokens';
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
  onPress,
  testID,
}: {
  icon: IconName;
  label: string;
  value: string;
  unit?: string;
  /** Leitura antiga ou ausente: número apagado. */
  dim?: boolean;
  onPress?: () => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const a11y = `${label}: ${value}${unit ? ` ${unit}` : ''}`;
  const body = (
    <>
      <View style={styles.head}>
        <Ionicons name={icon} size={15} color={colors.accent} importantForAccessibility="no" />
        <AppText variant="label" color={colors.accent} numberOfLines={1} style={styles.shrink}>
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
    </>
  );
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={a11y}
        onPress={onPress}
        style={styles.tile}
        testID={testID}
      >
        {body}
      </Pressable>
    );
  }
  return (
    <View style={styles.tile} accessible accessibilityLabel={a11y} testID={testID}>
      {body}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  tile: {
    flex: 1,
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
