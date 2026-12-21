import Ionicons from '@expo/vector-icons/Ionicons';

import { ScalePressable } from '../motion';

import { makeStyles, useTheme } from '../theme';
import { radius, spacing, type IconName } from '../tokens';
import { AppText } from './AppText';

/** Atalho da grade de recursos (3 por linha): ícone coral + rótulo, área de toque generosa. */
export function ActionTile({
  icon,
  label,
  onPress,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <ScalePressable
      containerStyle={styles.cell}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && { backgroundColor: colors.primarySoft }]}
    >
      <Ionicons name={icon} size={28} color={colors.accent} importantForAccessibility="no" />
      <AppText variant="bodyStrong" style={styles.label} numberOfLines={2}>
        {label}
      </AppText>
    </ScalePressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  cell: { flexGrow: 1, flexBasis: '30%', maxWidth: '33.3%' },
  tile: {
    flexGrow: 1,
    minHeight: 92,
    alignItems: 'center',
    // Pelo topo: ícones alinhados na fileira mesmo se um rótulo quebrar em duas linhas.
    justifyContent: 'flex-start',
    gap: spacing.sm,
    paddingTop: spacing.md - 2,
    paddingBottom: spacing.sm,
    paddingHorizontal: 6,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  label: { textAlign: 'center', fontSize: 14, lineHeight: 17 },
}));
