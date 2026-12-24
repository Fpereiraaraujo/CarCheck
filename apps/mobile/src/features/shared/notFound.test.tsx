import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { NotFoundScreen } from './NotFoundScreen';

jest.setTimeout(20_000);

it('um atalho que não existe leva ao Início', async () => {
  const { Text } = jest.requireActual('react-native');
  renderRouter(
    { index: () => <Text>casa</Text>, '+not-found': NotFoundScreen },
    { initialUrl: '/tela-antiga' },
  );
  fireEvent.press(await screen.findByTestId('not-found-home'));
  await waitFor(() => expect(screen.getByText('casa')).toBeTruthy());
});
