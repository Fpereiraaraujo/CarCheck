import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { useTheme } from '../theme';
import { spacing, type IconName } from '../tokens';
import { AppText } from './AppText';

/** Título de seção com ícone decorativo à esquerda. */
export function SectionTitle({
  icon,
  children,
  color,
}: {
  icon?: IconName;
  children: string;
  color?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      {icon ? (
        <Ionicons
          name={icon}
          size={22}
          color={color ?? colors.accent}
          importantForAccessibility="no"
        />
      ) : null}
      <AppText variant="subtitle" accessibilityRole="header" style={{ flexShrink: 1 }}>
        {children}
      </AppText>
    </View>
  );
}
