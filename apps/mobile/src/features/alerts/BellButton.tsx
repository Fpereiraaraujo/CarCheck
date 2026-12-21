import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { unreadCount, useAlertsState } from '@/alerts/store';
import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { touch } from '@/design-system/tokens';

/** Sino do cabeçalho com o número de notificações não lidas. */
export function BellButton() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const n = unreadCount(useAlertsState());
  return (
    <Pressable
      onPress={() => router.push('/alertas')}
      accessibilityRole="button"
      accessibilityLabel={copy.alerts.bellLabel(n)}
      testID="home-bell"
      style={({ pressed }) => [styles.bell, pressed && styles.pressed]}
    >
      <Ionicons
        name={n ? 'notifications' : 'notifications-outline'}
        size={24}
        color={n ? colors.text : colors.textSecondary}
      />
      {n > 0 ? (
        <View style={styles.badge} testID="home-bell-count">
          <AppText variant="label" color={colors.textOnPrimary} style={styles.badgeText}>
            {n > 99 ? '99+' : String(n)}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  bell: {
    width: 40,
    height: touch.minSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  badge: {
    position: 'absolute',
    top: 6,
    right: 0,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    boxShadow: `0 0 8px ${colors.glow}`,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  badgeText: { fontSize: 10, lineHeight: 13 },
}));
