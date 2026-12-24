import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { AlertsProvider } from '@/alerts/AlertsProvider';
import { AutoConnectProvider } from '@/autoConnect/AutoConnectProvider';
import { DriveProvider } from '@/drives/DriveProvider';
import { ConfirmProvider } from '@/design-system/confirm';
import { ThemeProvider, useTheme } from '@/design-system/theme';
import { AlertBanner } from '@/features/alerts/AlertBanner';
import { CrashScreen } from '@/features/shared/CrashScreen';
import { HistoryProvider } from '@/history/HistoryProvider';
import { ReminderSync } from '@/maintenance/ReminderSync';
import { AutoMonitor } from '@/monitor/AutoMonitor';
import { ObdProvider } from '@/obd/ObdProvider';
import { useAppearance } from '@/preferences/appearance';
import { SafetyWatcher } from '@/safety/SafetyWatcher';
import { WidgetSync } from '@/widget/WidgetSync';

/** Usada pelo expo-router quando uma tela quebra. */
export const ErrorBoundary = CrashScreen;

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
      <AlertBanner />
      <SafetyWatcher />
      <AutoMonitor />
      <WidgetSync />
      <ReminderSync />
    </>
  );
}

export default function RootLayout() {
  const appearance = useAppearance();
  return (
    <ThemeProvider {...(appearance === 'system' ? {} : { scheme: appearance })}>
      <ObdProvider>
        <HistoryProvider>
          <AlertsProvider>
            <AutoConnectProvider>
              <DriveProvider>
                <ConfirmProvider>
                  <ThemedStack />
                </ConfirmProvider>
              </DriveProvider>
            </AutoConnectProvider>
          </AlertsProvider>
        </HistoryProvider>
      </ObdProvider>
    </ThemeProvider>
  );
}
