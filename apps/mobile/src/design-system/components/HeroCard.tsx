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
    // A cor sólida fica por baixo do degradê: se o degradê não for desenhado, o contraste vale.
    backgroundColor: colors.heroEnd,
    backgroundImage: `linear-gradient(135deg, ${colors.heroStart}, ${colors.heroEnd})`,
    boxShadow: `0 8px 24px ${colors.glow}55`,
    overflow: 'hidden',
  },
}));
