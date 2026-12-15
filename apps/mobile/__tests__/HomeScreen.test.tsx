import { render, screen } from '@testing-library/react-native';

import { HomeScreen } from '@/features/home/HomeScreen';

describe('HomeScreen', () => {
  it('mostra o nome do produto como título acessível', async () => {
    await render(<HomeScreen />);

    expect(screen.getByRole('header', { name: 'CarCheck' })).toBeOnTheScreen();
  });

  it('avisa que as telas reais chegam no M1', async () => {
    await render(<HomeScreen />);

    expect(
      screen.getByText('As telas do aplicativo chegam no próximo marco (M1).'),
    ).toBeOnTheScreen();
  });
});
