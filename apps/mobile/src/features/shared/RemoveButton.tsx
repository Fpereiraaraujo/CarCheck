import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';

import { useTheme } from '@/design-system/theme';
import { touch } from '@/design-system/tokens';

/** Lixeira pequena no fim da linha. Quem usa pede a confirmação antes de apagar. */
export function RemoveButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={{
        width: touch.minSize - 8,
        height: touch.minSize,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons
        name="trash-outline"
        size={20}
        color={colors.textSecondary}
        importantForAccessibility="no"
      />
    </Pressable>
  );
}
