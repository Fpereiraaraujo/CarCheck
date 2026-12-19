import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
    const { colors } = useTheme();
    // Aba ativa: ícone numa pílula tingida (cor, forma e rótulo, nunca só cor). A pílula fica
    // atrás, fora do fluxo: a barra dá ao ícone uma largura fixa, e preenchimento ali deixava
    // o ícone com largura zero (só um ponto na tela).
    const iconSize = size - 2;
    return (
      <View style={{ width: iconSize, height: iconSize, overflow: 'visible' }}>
        {focused ? (
          <View
            testID="tab-active-pill"
            style={{
              position: 'absolute',
              top: -3,
              bottom: -3,
              left: -14,
              right: -14,
              borderRadius: 999,
              backgroundColor: colors.primarySoft,
            }}
          />
        ) : null}
        <Ionicons
          name={focused ? active : idle}
          color={typeof color === 'string' ? color : undefined}
          size={iconSize}
        />
      </View>
    );
  }
  return TabIcon;
}

/** Abas do guia visual: Início, Ao vivo, Diagnóstico, Garagem e IA. Conexão e verificação abrem por cima. */
export default function TabsLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSecondary,
        // Altura explícita: com navegação por 3 botões a barra padrão cortava os rótulos.
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 64 + insets.bottom,
          paddingTop: 6,
          paddingBottom: insets.bottom + 6,
        },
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
        name="ao-vivo"
        options={{
          title: copy.tabs.live,
          tabBarButtonTestID: `tab-${copy.tabs.live}`,
          tabBarIcon: tabIcon('pulse', 'pulse-outline'),
        }}
      />
      <Tabs.Screen
        name="ia"
        options={{
          title: copy.tabs.ai,
          tabBarButtonTestID: `tab-${copy.tabs.ai}`,
          tabBarIcon: tabIcon('sparkles', 'sparkles-outline'),
        }}
      />
      <Tabs.Screen
        name="resultado"
        options={{
          title: copy.tabs.diagnostic,
          tabBarButtonTestID: `tab-${copy.tabs.diagnostic}`,
          tabBarIcon: tabIcon('scan', 'scan-outline'),
        }}
      />
      <Tabs.Screen
        name="garagem"
        options={{
          title: copy.tabs.garage,
          tabBarButtonTestID: `tab-${copy.tabs.garage}`,
          tabBarIcon: tabIcon('car', 'car-outline'),
        }}
      />
    </Tabs>
  );
}
