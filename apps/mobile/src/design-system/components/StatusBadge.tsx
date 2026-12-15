import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import { radius, spacing, statusPalette, type StatusTone } from '../tokens';
import { AppText } from './AppText';

/**
 * Estado sempre com ícone + texto + cor: nunca só cor (acessibilidade para daltonismo).
 */
export function StatusBadge({ tone, label }: { tone: StatusTone; label: string }) {
  const palette = statusPalette[tone];
  return (
    <View
      accessible
      accessibilityLabel={label}
      testID={`status-badge-${tone}`}
      style={[styles.badge, { backgroundColor: palette.background }]}
    >
      <Ionicons
        name={palette.icon}
        testID={`status-icon-${palette.icon}`}
        size={18}
        color={palette.foreground}
        importantForAccessibility="no"
        accessibilityElementsHidden
      />
      <AppText variant="bodyStrong" color={palette.foreground} style={styles.label}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    maxWidth: '100%',
  },
  label: {
    flexShrink: 1,
  },
});
