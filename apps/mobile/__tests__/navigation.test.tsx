import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Stack } from 'expo-router';

import { copy } from '@/copy/pt-BR';
import { ObdProvider } from '@/obd/ObdProvider';

/** Relativo à pasta do app (o Jest roda a partir de apps/mobile). */
const APP_DIR = './src/app';
const DEVICE = 'OBDII (simulado)';

/**
 * Relógio falso do Jest. A sessão do núcleo encadeia promessas e timers (latência do
 * simulador, timeouts dos comandos), então o relógio avança em passos curtos, deixando as
 * promessas resolverem entre um passo e outro, até a tela esperada aparecer.
 */
async function advanceUntil(done: () => boolean, maxMs = 60_000) {
  for (let elapsed = 0; elapsed <= maxMs; elapsed += 25) {
    if (done()) return;
    await act(async () => {
      jest.advanceTimersByTime(25);
    });
  }
  throw new Error(`condição não atingida em ${maxMs} ms simulados`);
}

const visible = (text: string) => () => screen.queryByText(text) !== null;
const button = (name: string) => () => screen.queryByRole('button', { name }) !== null;

/** Toca no "Voltar" da tela do topo (as telas de baixo continuam montadas na pilha). */
async function pressBack() {
  const buttons = screen.getAllByRole('button', { name: copy.common.back });
  await fireEvent.press(buttons[buttons.length - 1]!);
}

async function connectAndRun(router: { getPathname(): string }) {
  await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
  await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
  await advanceUntil(button(DEVICE));
  await fireEvent.press(screen.getByRole('button', { name: DEVICE }));
  await advanceUntil(button(copy.connection.startCheck));
  await fireEvent.press(screen.getByRole('button', { name: copy.connection.startCheck }));
  await advanceUntil(() => router.getPathname() === '/resultado');
}

describe('fluxo principal (demonstração)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('início → conexão → verificação → resultado, sempre com a faixa de demonstração', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    expect(screen.getByText(copy.home.greeting)).toBeTruthy();
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: copy.home.checkCar }));
    expect(router.getPathname()).toBe('/conexao');
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
    expect(screen.getByText(copy.connection.scanning)).toBeTruthy();

    await advanceUntil(button(DEVICE));
    await fireEvent.press(screen.getByRole('button', { name: DEVICE }));
    await advanceUntil(visible(copy.connection.readyTitle));

    await fireEvent.press(screen.getByRole('button', { name: copy.connection.startCheck }));
    expect(router.getPathname()).toBe('/diagnostico');
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();
    expect(screen.getByText(copy.diagnostic.keepParked)).toBeTruthy();

    await advanceUntil(() => router.getPathname() === '/resultado');
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();
    expect(screen.getByText(copy.severity.NO_CODES_DETECTED.title)).toBeTruthy();
    expect(screen.queryByTestId(/^completeness-/)).toBeNull();
    expect(screen.getByText('92 °C')).toBeTruthy();
  });

  it('código encontrado com leitura parcial mostra os dois, e o detalhe tem seção técnica', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    await fireEvent.press(screen.getByRole('button', { name: copy.home.help }));
    await fireEvent.press(screen.getByRole('button', { name: copy.help.devScenarios }));
    await fireEvent.press(
      screen.getByLabelText(copy.devScenarios.choose('Código encontrado + leitura parcial')),
    );
    await pressBack();
    await pressBack();
    expect(router.getPathname()).toBe('/');
    await fireEvent.press(screen.getByRole('button', { name: copy.home.checkCar }));
    await connectAndRun(router);

    expect(screen.getByText(copy.severity.ATTENTION.title)).toBeTruthy();
    expect(screen.getByLabelText(copy.completeness.PARTIAL.label)).toBeTruthy();
    expect(
      screen.getByLabelText(`${copy.faultQueries.PENDING_DTCS}: ${copy.queryStatus.NO_DATA}`),
    ).toBeTruthy();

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
    await advanceUntil(visible(copy.problems.NO_DEVICE_FOUND.title));
    expect(screen.getByRole('button', { name: copy.problems.NO_DEVICE_FOUND.action })).toBeTruthy();
  });
});

/** Mesmo app, mas como num build de produção (sem __DEV__). */
function ProductionLayout() {
  return (
    <ObdProvider isDev={false}>
      <Stack screenOptions={{ headerShown: false }} />
    </ObdProvider>
  );
}

describe('build sem demonstração (produção antes do M3)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('não mostra faixa nem resultado fictício; avisa que não há scanner', async () => {
    await renderRouter(
      { appDir: APP_DIR, overrides: { _layout: ProductionLayout } },
      { initialUrl: '/' },
    );
    expect(screen.queryByTestId('simulated-banner')).toBeNull();
    expect(screen.getByText(copy.home.lastCheckEmpty)).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: copy.home.checkCar }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
    await advanceUntil(visible(copy.problems.TRANSPORT_UNAVAILABLE.title));
    expect(screen.queryByText(DEVICE)).toBeNull();
  });

  it('cenários de demonstração não abrem nem por link direto', async () => {
    const router = await renderRouter(
      { appDir: APP_DIR, overrides: { _layout: ProductionLayout } },
      { initialUrl: '/dev-cenarios' },
    );
    expect(router.getPathname()).toBe('/');
    expect(screen.queryByText(copy.devScenarios.title)).toBeNull();
  });

  it('ajuda não oferece os cenários', async () => {
    await renderRouter(
      { appDir: APP_DIR, overrides: { _layout: ProductionLayout } },
      { initialUrl: '/ajuda' },
    );
    expect(screen.queryByRole('button', { name: copy.help.devScenarios })).toBeNull();
  });
});
