import Ionicons from '@expo/vector-icons/Ionicons';

import { ScalePressable } from '../motion';
import { makeStyles, useTheme } from '../theme';
import type { IconName } from '../tokens';

/** Botão redondo do canto da tela (engrenagem, compartilhar, buscar), com degradê índigo. */
export function RoundIconButton({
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
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      testID={testID}
      style={styles.button}
    >
      <Ionicons name={icon} size={21} color={colors.text} importantForAccessibility="no" />
    </ScalePressable>
  );
}

const useStyles = makeStyles(({ scheme, colors }) => ({
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: scheme === 'dark' ? 'rgba(255,255,255,0.15)' : colors.border,
    backgroundColor: colors.surfaceMuted,
    ...(scheme === 'dark'
      ? { backgroundImage: 'linear-gradient(135deg, #2C3490 0%, #4A3FD0 100%)' }
      : {}),
  },
}));
