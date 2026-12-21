import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { ThemeProvider, useTheme } from '@/design-system/theme';
import { SettingsScreen } from '@/features/settings/SettingsScreen';
import { ObdProvider } from '@/obd/ObdProvider';
import { setAppearance, useAppearance } from '@/preferences/appearance';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

function Probe() {
  const appearance = useAppearance();
  return (
    <ThemeProvider {...(appearance === 'system' ? {} : { scheme: appearance })}>
      <Scheme />
    </ThemeProvider>
  );
}

function Scheme() {
  return <Text testID="scheme">{useTheme().scheme}</Text>;
}

describe('aparência', () => {
  beforeEach(() => setPreferencesForTests(new MemoryPreferences()));

  it('começa no escuro (a cara da marca) e troca na hora', async () => {
    await render(<Probe />);
    expect(screen.getByTestId('scheme').props.children).toBe('dark');
    await setAppearanceAsync('light');
    expect(screen.getByTestId('scheme').props.children).toBe('light');
  });

  it('os Ajustes têm a escolha de aparência', async () => {
    await render(
      <ObdProvider isDev={false}>
        <SettingsScreen />
      </ObdProvider>,
    );
    await fireEvent.press(screen.getByRole('radio', { name: copy.help.appearances.light }));
    expect(
      screen.getByRole('radio', { name: copy.help.appearances.light }).props.accessibilityState,
    ).toMatchObject({ checked: true });
  });
});

async function setAppearanceAsync(a: 'dark' | 'light' | 'system') {
  await act(async () => setAppearance(a));
}
