import type { DataOrigin } from '@carcheck/obd-core';
import { StyleSheet, View } from 'react-native';

import { copy } from '@/copy/pt-BR';

import { spacing, statusPalette } from '../tokens';
import { AppText } from './AppText';

/**
 * Faixa obrigatória quando os dados não vêm de um carro ao vivo (ADR 0005).
 * Para origem REAL não mostra nada.
 */
export function SimulatedDataBanner({ origin }: { origin: DataOrigin }) {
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
      <AppText variant="bodyStrong" color={palette.foreground}>
        {palette.icon}
      </AppText>
      <AppText variant="caption" color={palette.foreground} style={styles.text}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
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
});
