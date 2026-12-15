import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { copy } from '@/copy/pt-BR';

/** Relativo à pasta do app (o Jest roda a partir de apps/mobile). */
const APP_DIR = './src/app';

/** Avança os passos da demonstração (700 ms cada). */
async function advance(steps = 1) {
  for (let i = 0; i < steps; i++) {
    await act(async () => {
      jest.advanceTimersByTime(700);
    });
  }
}

/** Toca no "Voltar" da tela do topo (as telas de baixo continuam montadas na pilha). */
async function pressBack() {
  const buttons = screen.getAllByRole('button', { name: copy.common.back });
  await fireEvent.press(buttons[buttons.length - 1]!);
}

describe('fluxo principal (demonstração)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('início → conexão → verificação → resultado → detalhe da falha, sempre com a faixa de simulação', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    expect(screen.getByText(copy.home.greeting)).toBeTruthy();
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: copy.home.checkCar }));
    expect(router.getPathname()).toBe('/conexao');
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
    expect(screen.getByText(copy.connection.scanning)).toBeTruthy();

    await advance();
    await fireEvent.press(screen.getByRole('button', { name: 'OBDII (simulado)' }));
    await advance(4);
    expect(screen.getByText(copy.connection.readyTitle)).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: copy.connection.startCheck }));
    expect(router.getPathname()).toBe('/diagnostico');
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();
    expect(screen.getByText(copy.diagnostic.keepParked)).toBeTruthy();

    await advance(8);
    expect(router.getPathname()).toBe('/resultado');
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();
    expect(screen.getByText(copy.outcomes.NO_FAULTS_FOUND.title)).toBeTruthy();
    expect(screen.getByText('92 °C')).toBeTruthy();
  });

  it('cenário com falha leva ao detalhe com seção técnica recolhível', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    await fireEvent.press(screen.getByRole('button', { name: copy.home.help }));
    await fireEvent.press(screen.getByRole('button', { name: copy.help.devScenarios }));
    await fireEvent.press(
      screen.getByLabelText(copy.devScenarios.choose('Falha de combustão (P0301)')),
    );
    await pressBack();
    await pressBack();
    expect(router.getPathname()).toBe('/');
    await fireEvent.press(screen.getByRole('button', { name: copy.home.checkCar }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
    await advance();
    await fireEvent.press(screen.getByRole('button', { name: 'OBDII (simulado)' }));
    await advance(4);
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.startCheck }));
    await advance(8);

    expect(screen.getByText(copy.outcomes.ATTENTION.title)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.result.seeDetails }));
    expect(router.getPathname()).toBe('/falha/P0301');
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();
    expect(screen.queryByTestId('technical-details')).toBeNull();
    await fireEvent.press(screen.getByTestId('toggle-technical'));
    expect(screen.getByTestId('technical-details')).toBeTruthy();
  });

  it('erro de conexão mostra mensagem com ação', async () => {
    await renderRouter(APP_DIR, { initialUrl: '/dev-cenarios' });
    await fireEvent.press(
      screen.getByLabelText(copy.devScenarios.choose('Scanner não encontrado')),
    );
    await pressBack();
    await fireEvent.press(screen.getByRole('button', { name: copy.home.checkCar }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
    await advance();
    expect(screen.getByText(copy.problems.NO_DEVICE_FOUND.title)).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.problems.NO_DEVICE_FOUND.action })).toBeTruthy();
  });
});
