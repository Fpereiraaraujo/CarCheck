import { Switch, View } from 'react-native';

import { makeStyles, useTheme } from '../theme';
import { spacing, touch } from '../tokens';
import { AppText } from './AppText';

/** Linha com texto e chave liga/desliga (com dica opcional embaixo). */
export function SwitchRow({
  label,
  hint,
  value,
  onChange,
  testID,
  disabled = false,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  testID?: string;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <AppText style={styles.label}>{label}</AppText>
        <Switch
          value={value}
          onValueChange={onChange}
          disabled={disabled}
          accessibilityLabel={label}
          testID={testID}
          trackColor={{ false: colors.border, true: colors.primary }}
          thumbColor={colors.text}
        />
      </View>
      {hint ? (
        <AppText variant="caption" color={colors.textSecondary}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  wrap: { gap: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: touch.minSize,
  },
  label: { flex: 1 },
}));
