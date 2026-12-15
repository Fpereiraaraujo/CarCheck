import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { copy } from '@/copy/pt-BR';
import { escapeHtml } from '@/features/purchase/purchaseDocument';
import { shareReportPdf } from '@/features/purchase/sharePdf';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

jest.setTimeout(30_000);
jest.mock('@/history/sqliteHistoryStore', () => ({ createSqliteHistoryStore: () => null }));
jest.mock('@/features/purchase/sharePdf', () => ({
  shareReportPdf: jest.fn(() => Promise.resolve('PDF')),
}));

const APP_DIR = './src/app';
const DEVICE = 'OBDII (simulado)';
const p = copy.purchase;

async function advanceUntil(done: () => boolean, maxMs = 60_000) {
  for (let elapsed = 0; elapsed <= maxMs; elapsed += 25) {
    if (done()) return;
    await act(async () => {
      jest.advanceTimersByTime(25);
    });
  }
  throw new Error(`condição não atingida em ${maxMs} ms simulados`);
}
const button = (name: string) => () => screen.queryByRole('button', { name }) !== null;

describe('modo "Vou comprar este carro"', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    setPreferencesForTests(new MemoryPreferences({ 'onboarding.done': '1' }));
    jest.mocked(shareReportPdf).mockClear();
  });
  afterEach(() => jest.useRealTimers());

  it('início → roteiro → verificação → volta ao laudo → PDF com o achado da lâmpada', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    await fireEvent.press(screen.getByTestId('home-purchase'));
    expect(router.getPathname()).toBe('/comprar');
    expect(screen.getByTestId('purchase-check-status')).toHaveTextContent(p.checkNone);
    // Sem verificação, não dá para gerar o laudo.
    expect(screen.getByTestId('purchase-generate')).toBeDisabled();

    await fireEvent.changeText(screen.getByTestId('purchase-model'), 'Argo');
    await fireEvent.press(screen.getByTestId('purchase-check-BULB_CHECK-BAD'));

    await fireEvent.press(screen.getByTestId('purchase-run-check'));
    expect(router.getPathname()).toBe('/conexao');
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
    await advanceUntil(button(DEVICE));
    await fireEvent.press(screen.getByRole('button', { name: DEVICE }));
    await advanceUntil(button(copy.connection.startCheck));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.startCheck }));
    await advanceUntil(() => router.getPathname() === '/resultado');

    await fireEvent.press(screen.getByTestId('result-back-to-purchase'));
    expect(router.getPathname()).toBe('/comprar');
    // O que foi preenchido antes de verificar continua lá.
    expect(screen.getByTestId('purchase-model').props.value).toBe('Argo');
    expect(screen.getByTestId('purchase-summary')).toHaveTextContent(p.summary(1, 0));

    await fireEvent.press(screen.getByTestId('purchase-generate'));
    await act(async () => undefined);
    expect(shareReportPdf).toHaveBeenCalledTimes(1);
    const [html, text] = jest.mocked(shareReportPdf).mock.calls[0]!;
    expect(html).toContain(escapeHtml(p.checks.BULB_CHECK.findingMilOff));
    expect(html).toContain(escapeHtml(p.simulated));
    expect(text).toContain('Argo');
  });

  it('verificação feita antes de começar o laudo não vale para ele', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    await fireEvent.press(screen.getByRole('button', { name: copy.home.checkCar }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
    await advanceUntil(button(DEVICE));
    await fireEvent.press(screen.getByRole('button', { name: DEVICE }));
    await advanceUntil(button(copy.connection.startCheck));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.startCheck }));
    await advanceUntil(() => router.getPathname() === '/resultado');
    // Sem laudo em andamento, o resultado não oferece voltar a ele.
    expect(screen.queryByTestId('result-back-to-purchase')).toBeNull();

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    await fireEvent.press(screen.getByRole('button', { name: copy.common.backHome }));
    await fireEvent.press(screen.getByTestId('home-purchase'));
    expect(router.getPathname()).toBe('/comprar');
    expect(screen.getByTestId('purchase-check-status').props.children).toMatch(
      /^A última verificação é de/,
    );
    expect(screen.getByTestId('purchase-generate')).toBeDisabled();
  });
});
