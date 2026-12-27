import { fireEvent, render, screen } from '@testing-library/react-native';

import type { NativeOutcome, PermissionState } from '@/alerts/nativeNotifications';
import { updateAlertSettings } from '@/alerts/settings';
import { copy } from '@/copy/pt-BR';
import { ThemeProvider } from '@/design-system/theme';
import { AlertSettingsScreen } from '@/features/alerts/AlertSettingsScreen';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

let mockPermission: PermissionState = 'GRANTED';
let mockOutcome: NativeOutcome = 'ENABLED';
const mockOpen = jest.fn();
jest.mock('@/alerts/nativeNotifications', () => ({
  loadNotifications: () => null,
  notificationPermission: () => Promise.resolve(mockPermission),
  enableNativeAlerts: () => {
    if (mockOutcome === 'ENABLED') mockPermission = 'GRANTED';
    return Promise.resolve(mockOutcome);
  },
  openNotificationSettings: () => mockOpen(),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
}));

const t = copy.alerts.settingsScreen;
const show = () =>
  render(
    <ThemeProvider>
      <AlertSettingsScreen />
    </ThemeProvider>,
  );

beforeEach(() => {
  setPreferencesForTests(new MemoryPreferences());
  mockOpen.mockClear();
});

it('ligado no app e bloqueado no Android: diz e leva às configurações', async () => {
  mockPermission = 'DENIED';
  mockOutcome = 'DENIED';
  updateAlertSettings({ native: true });
  await show();
  expect(await screen.findByText(t.nativeBlocked)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('alert-settings-allow'));
  expect(mockOpen).toHaveBeenCalledTimes(1);
});

it('dá para liberar na hora quando o Android ainda pergunta', async () => {
  mockPermission = 'UNDETERMINED';
  mockOutcome = 'ENABLED';
  updateAlertSettings({ native: true });
  await show();
  await fireEvent.press(await screen.findByTestId('alert-settings-allow'));
  expect(await screen.findByText(t.nativeHint)).toBeTruthy();
  expect(mockOpen).not.toHaveBeenCalled();
});

it('desligado no app: não acusa bloqueio', async () => {
  mockPermission = 'DENIED';
  await show();
  expect(screen.queryByTestId('alert-settings-allow')).toBeNull();
});
