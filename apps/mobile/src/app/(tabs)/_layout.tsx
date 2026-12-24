import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { StyleSheet, Text, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { copy } from '@/copy/pt-BR';
import { useTheme } from '@/design-system/theme';
import { brandFont, tabBarColor } from '@/design-system/tokens';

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
    // Aba ativa: ícone cheio e coral (forma, cor e rótulo, nunca só cor).
    return (
      <View testID={focused ? 'tab-active-pill' : undefined}>
        <Ionicons
          name={focused ? active : idle}
          color={typeof color === 'string' ? color : undefined}
          size={size}
        />
      </View>
    );
  }
  return TabIcon;
}

/** Rótulo numa linha só: com letra grande no Android ele encolhe em vez de virar "Diagnós…". */
function TabLabel({ color, children }: { color: ColorValue; children: string }) {
  return (
    <Text
      style={[styles.label, { color }]}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.7}
      maxFontSizeMultiplier={1.15}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  // lineHeight: sem isso a perna do "g" era cortada.
  label: { fontSize: 11, lineHeight: 18, fontFamily: brandFont, fontWeight: '600' },
});

/**
 * Abas do estilo de 21/12: Início, Diagnóstico, Ao vivo, IA e Meu carro (a Garagem).
 * Conexão e verificação abrem por cima.
 */
export default function TabsLayout() {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: scheme === 'dark' ? '#FF5A5F' : colors.accent,
        tabBarInactiveTintColor: colors.textSecondary,
        // Altura explícita: com navegação por 3 botões a barra padrão cortava os rótulos.
        tabBarStyle: {
          backgroundColor: scheme === 'dark' ? tabBarColor : colors.surface,
          borderTopColor: colors.border,
          height: 68 + insets.bottom,
          paddingTop: 8,
          paddingBottom: insets.bottom + 6,
        },
        tabBarLabel: TabLabel,
        tabBarItemStyle: { paddingHorizontal: 0 },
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
        name="resultado"
        options={{
          title: copy.tabs.diagnostic,
          tabBarButtonTestID: `tab-${copy.tabs.diagnostic}`,
          tabBarIcon: tabIcon('scan', 'scan-outline'),
        }}
      />
      <Tabs.Screen
        name="ao-vivo"
        options={{
          title: copy.tabs.live,
          tabBarButtonTestID: `tab-${copy.tabs.live}`,
          tabBarIcon: tabIcon('speedometer', 'speedometer-outline'),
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
