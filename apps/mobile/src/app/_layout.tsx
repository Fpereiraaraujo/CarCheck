import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { ObdProvider } from '@/obd/ObdProvider';

export default function RootLayout() {
  return (
    <ObdProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={__DEV__}>
          <Stack.Screen name="dev-cenarios" />
          <Stack.Screen name="dev-erro" />
        </Stack.Protected>
      </Stack>
    </ObdProvider>
  );
}
