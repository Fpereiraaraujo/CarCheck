import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { useTheme } from '../theme';
import type { IconName } from '../tokens';

/** Ícone decorativo num círculo tingido (o texto ao lado é que informa). */
export function IconBadge({
  name,
  size = 48,
  color,
  background,
}: {
  name: IconName;
  size?: number;
  color?: string;
  background?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: background ?? colors.primarySoft,
      }}
    >
      <Ionicons name={name} size={Math.round(size * 0.5)} color={color ?? colors.accent} />
    </View>
  );
}
