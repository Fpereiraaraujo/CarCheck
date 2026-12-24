import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { CrashScreen } from '@/features/shared/CrashScreen';

let mockBroken = true;
function Home() {
  if (mockBroken) throw new Error('defeito de teste');
  return <Text>voltou</Text>;
}

it('tela com defeito mostra o aviso e volta ao tentar de novo', async () => {
  const quiet = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  await renderRouter({ index: { default: Home, ErrorBoundary: CrashScreen } });
  expect(screen.getByText(copy.crash.title)).toBeTruthy();
  mockBroken = false;
  await act(async () => {
    await fireEvent.press(screen.getByTestId('crash-retry'));
  });
  expect(screen.getByText('voltou')).toBeTruthy();
  quiet.mockRestore();
});
