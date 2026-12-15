import { View } from 'react-native';

import { makeStyles, useTheme } from '../theme';
import { spacing } from '../tokens';
import { AppText } from './AppText';

/** Lista com marcador colorido (decorativo); cada item é lido como texto normal. */
export function BulletList({ items, dotColor }: { items: readonly string[]; dotColor?: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.list}>
      {items.map((item) => (
        <View key={item} style={styles.row}>
          <View
            importantForAccessibility="no"
            style={[styles.dot, { backgroundColor: dotColor ?? colors.accent }]}
          />
          <AppText style={styles.text}>{item}</AppText>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 9 },
  text: { flex: 1 },
}));
