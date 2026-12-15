import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, spacing } from '../tokens';
import { makeStyles } from '../theme';

/** `glow`: borda roxa com brilho, para o cartão principal de cada tela. */
export function Card({
  children,
  style,
  testID,
  glow = false,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  glow?: boolean;
}) {
  const styles = useStyles();
  return (
    <View testID={testID} style={[styles.card, glow && styles.glow, style]}>
      {children}
    </View>
  );
}

const useStyles = makeStyles(({ colors, shadows }) => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  glow: {
    borderColor: `${colors.glow}99`,
    boxShadow: `0 0 20px ${colors.glow}40`,
  },
}));
