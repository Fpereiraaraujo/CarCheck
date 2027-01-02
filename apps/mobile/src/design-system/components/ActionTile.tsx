import Ionicons from '@expo/vector-icons/Ionicons';

import { ScalePressable } from '../motion';

import { makeStyles, useTheme } from '../theme';
import { radius, spacing, type IconName } from '../tokens';
import { AppText } from './AppText';

/** Atalho da grade de recursos: ícone coral + rótulo. 3 por linha; 4 na versão compacta; 2 na larga (letra grande). */
export function ActionTile({
  icon,
  label,
  onPress,
  compact = false,
  wide = false,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  compact?: boolean;
  wide?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <ScalePressable
      containerStyle={compact ? styles.cell4 : wide ? styles.cell2 : styles.cell}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        compact && styles.tile4,
        pressed && { backgroundColor: colors.primarySoft },
      ]}
    >
      <Ionicons
        name={icon}
        size={compact ? 24 : 28}
        color={colors.accent}
        importantForAccessibility="no"
      />
      <AppText
        variant="bodyStrong"
        style={[styles.label, compact && styles.label4]}
        // Palavra única encolhe em vez de partir ("Abasteciment/os").
        numberOfLines={label.includes(' ') ? 2 : 1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
      >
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
    paddingHorizontal: 4,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  cell2: { flexGrow: 1, flexBasis: '45%' },
  cell4: { flexGrow: 1, flexBasis: '21%', maxWidth: '25%' },
  tile4: { minHeight: 82, gap: 6, borderRadius: radius.md, paddingHorizontal: 3 },
  label4: { fontSize: 12, lineHeight: 15 },
  label: { alignSelf: 'stretch', textAlign: 'center', fontSize: 13, lineHeight: 17 },
}));
