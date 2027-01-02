import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView } from 'react-native';

import { AppText } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, touch, type IconName } from '@/design-system/tokens';

/** Filtros em linha rolável (cabem em tela pequena com fonte ampliada). */
export function FilterChips<T extends string>({
  label,
  options,
  value,
  onChange,
  testID,
}: {
  label: string;
  options: readonly { value: T; label: string; count?: number; icon?: IconName }[];
  value: T;
  onChange: (v: T) => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            testID={testID ? `${testID}-${o.value}` : undefined}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={o.count === undefined ? o.label : `${o.label}, ${o.count}`}
            onPress={() => onChange(o.value)}
            style={[styles.chip, selected && styles.selected]}
          >
            {o.icon ? (
              <Ionicons
                name={o.icon}
                size={16}
                color={selected ? colors.background : colors.textSecondary}
                importantForAccessibility="no"
              />
            ) : null}
            <AppText variant="label" color={selected ? colors.background : colors.text}>
              {o.label}
            </AppText>
            {o.count !== undefined ? (
              <AppText variant="label" color={selected ? colors.background : colors.textSecondary}>
                {String(o.count)}
              </AppText>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: { gap: spacing.sm, paddingVertical: 2 },
  chip: {
    minHeight: touch.minSize - 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  /** Claro sobre escuro (e o contrário): o coral fica para o que precisa de atenção. */
  selected: { backgroundColor: colors.text },
}));
