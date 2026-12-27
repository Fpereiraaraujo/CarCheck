import { View } from 'react-native';

import { makeStyles } from '../theme';
import { radius } from '../tokens';

/** Barra fina decorativa: o texto ao lado diz o mesmo. `fraction` de 0 a 1. */
export function Meter({ fraction, color }: { fraction: number; color: string }) {
  const styles = useStyles();
  const width = `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%` as const;
  return (
    <View
      style={styles.track}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <View style={[styles.fill, { width, backgroundColor: color }]} />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  track: {
    height: 4,
    marginTop: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: radius.pill },
}));
