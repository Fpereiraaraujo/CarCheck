import { useRouter } from 'expo-router';
import { useWindowDimensions, View } from 'react-native';

import { ActionTile } from '@/design-system/components';
import { makeStyles } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';

import { resourceLabel, type Resource } from './resources';

/** Grade de recursos: 3 colunas; 4 na versão compacta. Com letra grande, menos. */
export function ResourceGrid({
  items,
  testIDPrefix,
  compact = false,
}: {
  items: readonly Resource[];
  testIDPrefix: string;
  compact?: boolean;
}) {
  const styles = useStyles();
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  const four = compact && fontScale <= 1.2;
  const two = fontScale > 1.4;
  const columns = four ? 4 : two ? 2 : 3;
  return (
    <View style={styles.grid}>
      {items.map((r) => (
        <ActionTile
          key={r.key}
          icon={r.icon}
          label={resourceLabel(r)}
          onPress={() => (r.tab ? router.navigate(r.href) : router.push(r.href))}
          compact={four}
          wide={two}
          testID={`${testIDPrefix}-${r.key}`}
        />
      ))}
      {/* Completa a última fileira para os blocos não esticarem. */}
      {Array.from({ length: (columns - (items.length % columns)) % columns }, (_, k) => (
        <View key={`pad${k}`} style={four ? styles.pad4 : two ? styles.pad2 : styles.pad} />
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm + 2 },
  pad4: { flexGrow: 1, flexBasis: '21%' },
  pad2: { flexGrow: 1, flexBasis: '45%' },
  pad: { flexGrow: 1, flexBasis: '30%' },
}));
