import { View } from 'react-native';

import { makeStyles, useTheme } from '../theme';
import { radius, spacing, type StatusTone } from '../tokens';
import { AppText } from './AppText';

/** Estado compacto (ponto + texto), para cabeçalhos e cartões. O texto sempre diz o estado. */
export function StatusPill({
  tone,
  label,
  testID,
}: {
  tone: StatusTone;
  label: string;
  testID?: string;
}) {
  const { statusPalette } = useTheme();
  const styles = useStyles();
  const p = statusPalette[tone];
  return (
    <View
      accessible
      accessibilityLabel={label}
      testID={testID}
      style={[styles.pill, { backgroundColor: p.background }]}
    >
      <View style={[styles.dot, { backgroundColor: p.foreground }]} />
      <AppText variant="label" color={p.foreground} numberOfLines={1} style={styles.text}>
        {label}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
    maxWidth: '100%',
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  text: { flexShrink: 1 },
}));
