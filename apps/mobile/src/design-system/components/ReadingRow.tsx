import type { Reading } from '@carcheck/obd-core';
import { useWindowDimensions, View } from 'react-native';

import { spacing } from '../tokens';
import { makeStyles, useTheme } from '../theme';
import { AppText } from './AppText';
import { formatReading } from '../format';

/** Uma leitura com rótulo. Valor ausente aparece como texto ("Sem resposta"), nunca como zero. */
export function ReadingRow({ label, reading }: { label: string; reading: Reading<number> }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { text, available } = formatReading(reading);
  // Com fonte grande, rótulo e valor ficam sempre um embaixo do outro (layout consistente).
  const stacked = useWindowDimensions().fontScale >= 1.5;
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${text}`}
      style={[styles.row, stacked && styles.stacked]}
    >
      <AppText style={styles.label}>{label}</AppText>
      <AppText
        variant={available ? 'bodyStrong' : 'body'}
        color={available ? colors.text : colors.textSecondary}
        style={stacked ? undefined : styles.value}
      >
        {text}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  stacked: { flexDirection: 'column', gap: 0 },
  label: { flexShrink: 1 },
  value: { textAlign: 'right' },
}));
