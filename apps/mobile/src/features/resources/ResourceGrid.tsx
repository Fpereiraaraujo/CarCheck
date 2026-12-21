import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { ActionTile } from '@/design-system/components';
import { makeStyles } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';

import { resourceLabel, type Resource } from './resources';

/** Grade de 3 colunas de recursos (Início e Recursos). */
export function ResourceGrid({
  items,
  testIDPrefix,
}: {
  items: readonly Resource[];
  testIDPrefix: string;
}) {
  const styles = useStyles();
  const router = useRouter();
  return (
    <View style={styles.grid}>
      {items.map((r) => (
        <ActionTile
          key={r.key}
          icon={r.icon}
          label={resourceLabel(r)}
          onPress={() => (r.tab ? router.navigate(r.href) : router.push(r.href))}
          testID={`${testIDPrefix}-${r.key}`}
        />
      ))}
      {/* Completa a última fileira para os blocos não esticarem. */}
      {Array.from({ length: (3 - (items.length % 3)) % 3 }, (_, k) => (
        <View key={`pad${k}`} style={styles.pad} />
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm + 2 },
  pad: { flexGrow: 1, flexBasis: '30%' },
}));
