import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { makeStyles, useTheme } from '../theme';
import { radius, spacing, type StatusTone } from '../tokens';
import { AppText } from './AppText';

/** Linha "sistema — estado" com o ícone do estado (o estado nunca depende só da cor). */
export function StatusRow({
  title,
  status,
  tone,
  testID,
}: {
  title: string;
  status: string;
  tone: StatusTone;
  testID?: string;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const p = statusPalette[tone];
  return (
    <View style={styles.row} accessible accessibilityLabel={`${title}: ${status}`} testID={testID}>
      <View style={[styles.icon, { backgroundColor: p.background }]}>
        <Ionicons name={p.icon} size={22} color={p.foreground} importantForAccessibility="no" />
      </View>
      <View style={styles.flex}>
        <AppText variant="bodyStrong">{title}</AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {status}
        </AppText>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
}));
