import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { ConfirmProvider } from '@/design-system/confirm';
import { ThemeProvider, useTheme } from '@/design-system/theme';
import { HistoryProvider } from '@/history/HistoryProvider';
import { ObdProvider } from '@/obd/ObdProvider';
import { useAppearance } from '@/preferences/appearance';

function ThemedStack() {
  const { scheme, colors } = useTheme();
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Protected guard={__DEV__}>
          <Stack.Screen name="dev-cenarios" />
          <Stack.Screen name="dev-erro" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const appearance = useAppearance();
  return (
    <ThemeProvider {...(appearance === 'system' ? {} : { scheme: appearance })}>
      <ObdProvider>
        <HistoryProvider>
          <ConfirmProvider>
            <ThemedStack />
          </ConfirmProvider>
        </HistoryProvider>
      </ObdProvider>
    </ThemeProvider>
  );
}
