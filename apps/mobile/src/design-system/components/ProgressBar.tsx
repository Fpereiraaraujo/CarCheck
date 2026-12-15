import { View } from 'react-native';

import { radius } from '../tokens';
import { makeStyles, useTheme } from '../theme';
import { AppText } from './AppText';

/** Progresso real (operações concluídas), nunca uma animação fingida. */
export function ProgressBar({
  done,
  total,
  label,
}: {
  done: number;
  total: number;
  label: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const ratio = total > 0 ? Math.min(Math.max(done / total, 0), 1) : 0;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: total, now: done, text: label }}
      style={styles.wrapper}
    >
      <View style={styles.track}>
        <View testID="progress-fill" style={[styles.fill, { width: `${ratio * 100}%` }]} />
      </View>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  wrapper: { gap: 8 },
  track: {
    height: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
  },
}));
