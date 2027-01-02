import { TextInput, View, type TextInputProps } from 'react-native';

import { typeDate } from '../format';
import { makeStyles, useTheme } from '../theme';
import { radius, spacing, touch, typography } from '../tokens';
import { AppText } from './AppText';

export interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  hint?: string;
  testID?: string;
  /** Data dd/mm/aaaa: teclado de números, e as barras entram sozinhas. */
  date?: boolean;
}

/** Campo de texto com rótulo visível (o rótulo também é o nome acessível). */
export function TextField({ label, hint, testID, date = false, ...rest }: TextFieldProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.field}>
      <AppText variant="bodyStrong">{label}</AppText>
      {hint ? (
        <AppText variant="caption" color={colors.textSecondary}>
          {hint}
        </AppText>
      ) : null}
      <TextInput
        {...rest}
        {...(date
          ? {
              keyboardType: 'number-pad' as const,
              maxLength: 10,
              onChangeText: (text: string) => rest.onChangeText?.(typeDate(rest.value ?? '', text)),
            }
          : {})}
        testID={testID}
        accessibilityLabel={label}
        accessibilityHint={hint}
        placeholderTextColor={colors.textSecondary}
        selectionColor={colors.accent}
        style={styles.input}
      />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  field: { gap: spacing.xs },
  input: {
    minHeight: touch.buttonHeight,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    color: colors.text,
    paddingHorizontal: spacing.md,
    fontSize: typography.body.fontSize,
  },
}));
