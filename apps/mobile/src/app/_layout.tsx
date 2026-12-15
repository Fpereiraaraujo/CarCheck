import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { HistoryProvider } from '@/history/HistoryProvider';
import { ObdProvider } from '@/obd/ObdProvider';

export default function RootLayout() {
  return (
    <ObdProvider>
      <HistoryProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Protected guard={__DEV__}>
            <Stack.Screen name="dev-cenarios" />
            <Stack.Screen name="dev-erro" />
          </Stack.Protected>
        </Stack>
      </HistoryProvider>
    </ObdProvider>
  );
}
