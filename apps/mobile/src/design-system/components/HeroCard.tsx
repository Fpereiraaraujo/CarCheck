import type { ReactNode } from 'react';
import { View } from 'react-native';

import { makeStyles } from '../theme';
import { radius, spacing } from '../tokens';

/** Cartão de destaque com o degradê roxo da marca (estilo nativo, sem dependência). */
export function HeroCard({ children, testID }: { children: ReactNode; testID?: string }) {
  const styles = useStyles();
  return (
    <View style={styles.hero} testID={testID}>
      {children}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  hero: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.heroEnd,
    overflow: 'hidden',
  },
}));
