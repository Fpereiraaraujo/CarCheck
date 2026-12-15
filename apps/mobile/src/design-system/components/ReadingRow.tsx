import type { Reading } from '@carcheck/obd-core';
import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '../tokens';
import { AppText } from './AppText';
import { formatReading } from '../format';

/** Uma leitura com rótulo. Valor ausente aparece como texto ("Sem resposta"), nunca como zero. */
export function ReadingRow({ label, reading }: { label: string; reading: Reading<number> }) {
  const { text, available } = formatReading(reading);
  return (
    <View accessible accessibilityLabel={`${label}: ${text}`} style={styles.row}>
      <AppText style={styles.label}>{label}</AppText>
      <AppText
        variant={available ? 'bodyStrong' : 'body'}
        color={available ? colors.text : colors.textSecondary}
        style={styles.value}
      >
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  label: { flexShrink: 1 },
  value: { textAlign: 'right' },
});
