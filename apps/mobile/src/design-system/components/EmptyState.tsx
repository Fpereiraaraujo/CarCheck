import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { makeStyles, useTheme } from '../theme';
import { spacing, type IconName } from '../tokens';
import { AppText } from './AppText';

/** Tela ainda sem dados: um ícone, uma frase e, se houver, o próximo passo. */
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
      <Ionicons name={icon} size={52} color={colors.accent} importantForAccessibility="no" />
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

const useStyles = makeStyles(() => ({
  wrap: {
    alignItems: 'center',
    gap: spacing.lg,
    paddingTop: spacing.xxl + spacing.md,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.sm,
  },
  text: { gap: spacing.sm, maxWidth: 360 },
  center: { textAlign: 'center' },
  action: { alignSelf: 'stretch', gap: spacing.sm },
}));
