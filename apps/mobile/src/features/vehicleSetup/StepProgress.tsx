import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing } from '@/design-system/tokens';

/** "Passo 2 de 5" com uma barra que desliza até o passo atual. */
export function StepProgress({ step, total }: { step: number; total: number }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const reduced = useReducedMotion();
  const ratio = total > 0 ? Math.min(Math.max(step / total, 0), 1) : 0;
  const t = useSharedValue(ratio);
  useEffect(() => {
    t.set(reduced ? ratio : withTiming(ratio, { duration: 320, easing: Easing.out(Easing.cubic) }));
  }, [t, ratio, reduced]);
  const fill = useAnimatedStyle(() => ({ width: `${t.get() * 100}%` }));
  const label = copy.vehicleSetup.step(step, total);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: total, now: step, text: label }}
      style={styles.wrapper}
      testID="setup-progress"
    >
      <AppText variant="caption" color={colors.accent}>
        {label}
      </AppText>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, fill]} />
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  wrapper: { gap: spacing.xs },
  track: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  fill: { height: '100%', backgroundColor: colors.primary, borderRadius: radius.pill },
}));
