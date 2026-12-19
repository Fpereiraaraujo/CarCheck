import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';

import type { Alert } from '@/alerts/types';
import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, touch } from '@/design-system/tokens';

import { CATEGORY_ICON, clock, SEVERITY_TONE } from './alertVisual';

const a = copy.alerts;

/** Uma notificação da lista: ícone tingido pela gravidade, título, texto, hora e "não lida". */
export function AlertRow({
  alert,
  carName,
  onPress,
}: {
  alert: Alert;
  carName: string | null;
  onPress: () => void;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const palette = statusPalette[SEVERITY_TONE[alert.severity]];
  const unread = alert.readAt === undefined;
  const closed = alert.status !== 'active';
  const label = [
    unread ? a.unreadDot : null,
    a.severity[alert.severity],
    alert.title,
    alert.body,
    closed ? a.status[alert.status] : null,
    clock(alert.updatedAt),
  ]
    .filter(Boolean)
    .join('. ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={`alert-row-${alert.id}`}
      style={({ pressed }) => [styles.row, unread && styles.unread, pressed && styles.pressed]}
    >
      <View style={[styles.icon, { backgroundColor: palette.background }]}>
        <Ionicons name={CATEGORY_ICON[alert.category]} size={22} color={palette.foreground} />
      </View>
      <View style={styles.text}>
        <View style={styles.head}>
          <AppText variant="bodyStrong" style={styles.title} numberOfLines={2}>
            {alert.title}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {clock(alert.updatedAt)}
          </AppText>
        </View>
        <AppText variant="caption" color={colors.textSecondary} numberOfLines={3}>
          {alert.body}
        </AppText>
        {closed || carName || alert.origin !== 'REAL' ? (
          <AppText variant="label" color={closed ? colors.textSecondary : palette.foreground}>
            {[
              closed ? a.status[alert.status] : null,
              carName,
              alert.origin !== 'REAL' ? a.simulated : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        ) : null}
      </View>
      {unread ? (
        <View style={[styles.dot, { backgroundColor: colors.primary }]} testID="alert-unread-dot" />
      ) : null}
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.md,
    minHeight: touch.minSize,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  unread: { borderColor: colors.primary },
  pressed: { backgroundColor: colors.surfaceMuted },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  title: { flex: 1 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
}));
