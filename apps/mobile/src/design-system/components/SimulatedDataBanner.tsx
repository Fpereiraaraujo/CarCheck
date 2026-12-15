import type { DataOrigin } from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';

import { spacing } from '../tokens';
import { makeStyles, useTheme } from '../theme';
import { AppText } from './AppText';

/**
 * Faixa obrigatória quando os dados não vêm de um carro ao vivo (ADR 0005).
 * Para origem REAL não mostra nada.
 */
export function SimulatedDataBanner({ origin }: { origin: DataOrigin }) {
  const { statusPalette } = useTheme();
  const styles = useStyles();
  if (origin === 'REAL') return null;
  const palette = statusPalette.simulated;
  const text = origin === 'SIMULATED' ? copy.common.simulatedBanner : copy.common.replayBanner;
  return (
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLabel={text}
      testID="simulated-banner"
      style={[styles.banner, { backgroundColor: palette.background }]}
    >
      <Ionicons name={palette.icon} size={20} color={palette.foreground} />
      <AppText variant="caption" color={palette.foreground} style={styles.text}>
        {text}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  text: {
    flex: 1,
    fontWeight: '600',
  },
}));
