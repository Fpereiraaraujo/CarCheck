import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { useTheme } from '@/design-system/theme';
import { typography } from '@/design-system/tokens';

type IconName = keyof typeof Ionicons.glyphMap;

function tabIcon(active: IconName, idle: IconName) {
  function TabIcon({
    color,
    focused,
    size,
  }: {
    color: ColorValue;
    focused: boolean;
    size: number;
  }) {
    return (
      <Ionicons
        name={focused ? active : idle}
        color={typeof color === 'string' ? color : undefined}
        size={size}
      />
    );
  }
  return TabIcon;
}

/** Abas principais. Conexão, verificação e resultado abrem por cima, sem as abas. */
export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        // lineHeight e respiro embaixo: sem isso a perna do "j" de "Ajuda" era cortada.
        tabBarLabelStyle: {
          fontSize: typography.caption.fontSize - 2,
          lineHeight: 20,
          fontWeight: '600',
          paddingBottom: 2,
        },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: copy.tabs.home,
          tabBarButtonTestID: `tab-${copy.tabs.home}`,
          tabBarIcon: tabIcon('home', 'home-outline'),
        }}
      />
      <Tabs.Screen
        name="meu-carro"
        options={{
          title: copy.tabs.vehicle,
          tabBarButtonTestID: `tab-${copy.tabs.vehicle}`,
          tabBarIcon: tabIcon('car', 'car-outline'),
        }}
      />
      <Tabs.Screen
        name="historico"
        options={{
          title: copy.tabs.history,
          tabBarButtonTestID: `tab-${copy.tabs.history}`,
          tabBarIcon: tabIcon('time', 'time-outline'),
        }}
      />
      <Tabs.Screen
        name="ajuda"
        options={{
          title: copy.tabs.help,
          tabBarButtonTestID: `tab-${copy.tabs.help}`,
          tabBarIcon: tabIcon('help-circle', 'help-circle-outline'),
        }}
      />
    </Tabs>
  );
}
