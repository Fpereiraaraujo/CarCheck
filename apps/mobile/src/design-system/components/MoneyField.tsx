import { TextInput, View } from 'react-native';

import { makeStyles, useTheme } from '../theme';
import { brandFont, radius, spacing } from '../tokens';
import { AppText } from './AppText';

/** Valor em reais grande, com o "R$" ao lado. Para o número que importa na tela. */
export function MoneyField({
  label,
  value,
  onChange,
  onBlur,
  boxed = false,
  maxLength = 20,
  testID,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  /** Com cartão próprio (sozinho na tela). */
  boxed?: boolean;
  maxLength?: number;
  testID: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.money, boxed && styles.boxed]}>
      <AppText variant="label" color={colors.textSecondary}>
        {label}
      </AppText>
      <View style={styles.row}>
        <AppText variant="subtitle" color={colors.textSecondary}>
          R$
        </AppText>
        <TextInput
          testID={testID}
          accessibilityLabel={label}
          value={value}
          onChangeText={onChange}
          onBlur={onBlur}
          keyboardType="decimal-pad"
          maxLength={maxLength}
          placeholder="0"
          placeholderTextColor={colors.textSecondary}
          selectionColor={colors.accent}
          style={[styles.input, !value && styles.empty]}
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  money: { paddingHorizontal: spacing.md + 4, paddingTop: spacing.md, paddingBottom: spacing.sm },
  boxed: { borderRadius: radius.lg, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    flex: 1,
    minHeight: 52,
    paddingVertical: 0,
    color: colors.text,
    fontFamily: brandFont,
    fontSize: 30,
    fontWeight: '600',
  },
  empty: { color: colors.textSecondary, fontWeight: '400' },
}));
