import { Pressable, View } from 'react-native';

import { makeStyles, useTheme } from '../theme';
import { radius, spacing, touch } from '../tokens';
import { AppText } from './AppText';

export interface ChoiceChipsProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  /** Tocar de novo na opção escolhida limpa a escolha. */
  onChange: (value: T | null) => void;
  testID?: string;
}

/** Escolha única com botões grandes; cada opção anuncia se está selecionada. */
export function ChoiceChips<T extends string>({
  label,
  options,
  value,
  onChange,
  testID,
}: ChoiceChipsProps<T>) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <AppText variant="bodyStrong">{label}</AppText>
      <View style={styles.row}>
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Pressable
              key={o.value}
              testID={testID ? `${testID}-${o.value}` : undefined}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={o.label}
              onPress={() => onChange(selected ? null : o.value)}
              style={[styles.chip, selected && styles.selected]}
            >
              <AppText variant="bodyStrong" color={selected ? colors.textOnPrimary : colors.text}>
                {o.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  group: { gap: spacing.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: touch.minSize,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    justifyContent: 'center',
  },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
}));
