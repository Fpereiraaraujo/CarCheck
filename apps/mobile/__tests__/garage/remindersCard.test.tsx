import { fireEvent, render, screen } from '@testing-library/react-native';

import type { PermissionState } from '@/alerts/nativeNotifications';
import { copy } from '@/copy/pt-BR';
import { ThemeProvider } from '@/design-system/theme';
import { RemindersCard } from '@/features/maintenance/RemindersCard';
import type { EnableOutcome } from '@/maintenance/reminders';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

let mockPermission: PermissionState = 'GRANTED';
let mockOutcome: EnableOutcome = 'ENABLED';
const mockOpen = jest.fn();
jest.mock('@/alerts/nativeNotifications', () => ({
  notificationPermission: () => Promise.resolve(mockPermission),
  openNotificationSettings: () => mockOpen(),
}));
jest.mock('@/maintenance/reminders', () => ({
  remindersEnabled: () => true,
  enableReminders: () => {
    // Concedeu: o Android passa a responder que a permissão existe.
    if (mockOutcome === 'ENABLED') mockPermission = 'GRANTED';
    return Promise.resolve(mockOutcome);
  },
  disableReminders: () => Promise.resolve(),
}));

const show = () =>
  render(
    <ThemeProvider>
      <RemindersCard body="corpo" />
    </ThemeProvider>,
  );

beforeEach(() => {
  setPreferencesForTests(new MemoryPreferences());
  mockOpen.mockClear();
});

it('com permissão, diz que os avisos estão ligados', async () => {
  mockPermission = 'GRANTED';
  await show();
  expect(await screen.findByText(copy.maintenance.remindersOn)).toBeTruthy();
  expect(screen.queryByTestId('maintenance-reminders-blocked')).toBeNull();
});

it('Android bloqueando: não diz "ligados" e leva às configurações', async () => {
  mockPermission = 'DENIED';
  mockOutcome = 'DENIED';
  await show();
  expect(await screen.findByTestId('maintenance-reminders-blocked')).toBeTruthy();
  expect(screen.queryByText(copy.maintenance.remindersOn)).toBeNull();
  await fireEvent.press(screen.getByTestId('maintenance-reminders-allow'));
  expect(mockOpen).toHaveBeenCalledTimes(1);
});

it('permissão ainda não pedida: concede e volta ao normal', async () => {
  mockPermission = 'UNDETERMINED';
  mockOutcome = 'ENABLED';
  await show();
  await fireEvent.press(await screen.findByTestId('maintenance-reminders-allow'));
  expect(await screen.findByText(copy.maintenance.remindersOn)).toBeTruthy();
  expect(mockOpen).not.toHaveBeenCalled();
});
