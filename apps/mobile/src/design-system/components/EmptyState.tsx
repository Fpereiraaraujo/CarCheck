import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { makeStyles, useTheme } from '../theme';
import { radius, spacing, type IconName } from '../tokens';
import { AppText } from './AppText';

/**
 * Tela ainda sem dados: um cartão com o ícone num círculo, a frase e, se houver, o próximo
 * passo. Cartão de verdade (como o resto do app), não um ícone solto no meio da tela.
 */
export function EmptyState({
  icon,
  title,
  body,
  children,
  testID,
}: {
  icon: IconName;
  title: string;
  body?: string | undefined;
  /** Botão com o próximo passo. */
  children?: ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.wrap} testID={testID}>
      <View style={styles.badge}>
        <Ionicons name={icon} size={34} color={colors.accent} importantForAccessibility="no" />
      </View>
      <View style={styles.text}>
        <AppText variant="subtitle" style={styles.center}>
          {title}
        </AppText>
        {body ? (
          <AppText color={colors.textSecondary} style={styles.center}>
            {body}
          </AppText>
        ) : null}
      </View>
      {children ? <View style={styles.action}>{children}</View> : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  wrap: {
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.sm,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  badge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  text: { gap: spacing.sm, maxWidth: 360 },
  center: { textAlign: 'center' },
  action: { alignSelf: 'stretch', gap: spacing.sm },
}));
