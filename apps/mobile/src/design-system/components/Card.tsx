import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, spacing } from '../tokens';
import { makeStyles } from '../theme';

/** Bloco liso, sem borda nem sombra. `glow`: fio coral, só para algo acontecendo agora. */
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

const useStyles = makeStyles(({ colors }) => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  glow: {
    borderWidth: 1,
    borderColor: `${colors.glow}99`,
  },
}));
