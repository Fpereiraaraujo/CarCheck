import { View } from 'react-native';

import { makeStyles, useTheme } from '../theme';
import { spacing } from '../tokens';
import { AppText } from './AppText';

export interface StatItem {
  label: string;
  value: string;
  testID?: string;
}

/** Números soltos lado a lado, sem caixa: valor em cima, rótulo embaixo. */
export function StatRow({ items, testID }: { items: readonly StatItem[]; testID?: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.row} testID={testID}>
      {items.map((s) => (
        <View
          key={s.label}
          style={styles.item}
          accessible
          accessibilityLabel={`${s.label}: ${s.value}`}
        >
          <AppText style={styles.value} testID={s.testID}>
            {s.value}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {s.label}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.md },
  item: { flexGrow: 1, flexBasis: '40%', gap: 2 },
  value: { fontSize: 22, lineHeight: 28, fontWeight: '600', fontVariant: ['tabular-nums'] },
}));
