import { ScalePressable } from '../motion';

import { makeStyles, useTheme } from '../theme';
import { radius, spacing, type IconName } from '../tokens';
import { AppText } from './AppText';
import { IconBadge } from './IconBadge';

/** Atalho grande do Início (grade 2×2): ícone + rótulo, área de toque generosa. */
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
      <IconBadge name={icon} size={44} />
      <AppText variant="bodyStrong" style={styles.label} numberOfLines={2}>
        {label}
      </AppText>
    </ScalePressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  cell: { flexGrow: 1, flexBasis: '45%' },
  tile: {
    flexGrow: 1,
    minHeight: 96,
    alignItems: 'center',
    // Pelo topo: ícones alinhados na fileira mesmo se um rótulo quebrar em duas linhas.
    justifyContent: 'flex-start',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  label: { textAlign: 'center', fontSize: 16, lineHeight: 22 },
}));
