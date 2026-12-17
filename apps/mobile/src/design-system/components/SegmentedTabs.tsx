import { Pressable, View } from 'react-native';

import { makeStyles, useTheme } from '../theme';
import { radius, spacing } from '../tokens';
import { AppText } from './AppText';

/** Seletor de abas dentro da tela (ex.: Essencial / Esportivo / Avançado). */
export function SegmentedTabs<T extends string>({
  label,
  options,
  value,
  onChange,
  testID,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.bar} accessibilityRole="tablist" accessibilityLabel={label} testID={testID}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={o.label}
            onPress={() => onChange(o.value)}
            style={[styles.tab, selected && styles.selected]}
            testID={testID ? `${testID}-${o.value}` : undefined}
          >
            <AppText
              variant="label"
              color={selected ? colors.text : colors.textSecondary}
              numberOfLines={1}
            >
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  bar: {
    flexDirection: 'row',
    gap: spacing.xs,
    padding: spacing.xs,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tab: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
  selected: { backgroundColor: colors.primarySoft },
}));
