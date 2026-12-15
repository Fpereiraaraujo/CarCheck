import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { makeStyles, useTheme } from '../theme';
import { radius, spacing, type IconName, type StatusTone } from '../tokens';
import { AppText } from './AppText';

/** Bloco de dado: ícone, rótulo pequeno e valor grande. Lido como "rótulo: valor". */
export function MetricTile({
  icon,
  label,
  value,
  tone = 'neutral',
  testID,
}: {
  icon: IconName;
  label: string;
  value: string;
  tone?: StatusTone;
  testID?: string;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const accent = tone === 'neutral' ? colors.accent : statusPalette[tone].foreground;
  return (
    <View style={styles.tile} accessible accessibilityLabel={`${label}: ${value}`} testID={testID}>
      <View style={styles.head}>
        <Ionicons name={icon} size={18} color={accent} importantForAccessibility="no" />
        <AppText variant="label" color={colors.textSecondary} style={styles.flex} numberOfLines={1}>
          {label}
        </AppText>
      </View>
      <AppText
        variant="metric"
        color={tone === 'neutral' ? colors.text : accent}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  flex: { flex: 1 },
}));
