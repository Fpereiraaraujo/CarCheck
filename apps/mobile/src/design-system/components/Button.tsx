import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { ScalePressable } from '../motion';

import { radius, spacing, touch } from '../tokens';
import { makeStyles, useTheme } from '../theme';
import { AppText } from './AppText';

/** onPrimary: botão claro para usar sobre o degradê roxo. danger: confirmar algo que apaga dados. */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'onPrimary' | 'danger';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  accessibilityHint?: string;
  testID?: string;
  /** Ícone decorativo antes do rótulo (o rótulo continua sendo o texto acessível). */
  icon?: keyof typeof Ionicons.glyphMap;
}

/** Botão com área de toque mínima de 56 dp e rótulo sempre visível. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  accessibilityHint,
  testID,
  icon,
}: ButtonProps) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const textColor =
    variant === 'danger'
      ? statusPalette.serious.foreground
      : variant === 'primary'
        ? colors.textOnPrimary
        : variant === 'onPrimary'
          ? colors.heroEnd
          : disabled
            ? colors.textSecondary
            : colors.accent;
  return (
    <ScalePressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' && [
          styles.primary,
          { backgroundColor: pressed ? colors.primaryPressed : colors.primary },
        ],
        variant === 'secondary' && [
          styles.secondary,
          pressed && { backgroundColor: colors.primarySoft },
        ],
        variant === 'ghost' && pressed && { backgroundColor: colors.surfaceMuted },
        variant === 'danger' && {
          borderWidth: 1.5,
          borderColor: statusPalette.serious.foreground,
          backgroundColor: pressed ? statusPalette.serious.background : 'transparent',
        },
        variant === 'onPrimary' && {
          // Branco nos dois temas: o botão fica sobre o degradê roxo.
          backgroundColor: pressed ? '#EAE5FF' : '#FFFFFF',
        },
        disabled && styles.disabled,
      ]}
    >
      <View style={styles.content}>
        {icon ? (
          <Ionicons name={icon} size={22} color={textColor} importantForAccessibility="no" />
        ) : null}
        <AppText variant="bodyStrong" color={textColor} style={styles.label}>
          {label}
        </AppText>
      </View>
    </ScalePressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  base: {
    minHeight: touch.buttonHeight,
    minWidth: touch.minSize,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: {
    boxShadow: `0 6px 18px ${colors.glow}55`,
  },
  secondary: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: colors.accent,
  },
  disabled: {
    opacity: 0.5,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  label: {
    textAlign: 'center',
    flexShrink: 1,
  },
}));
