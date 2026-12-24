import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { copy } from '@/copy/pt-BR';
import { shareConversation } from '@/features/scannerTest/shareConversation';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

// A integração monta o router completo; em CI/PC ocupado pode levar mais de 30 s.
jest.setTimeout(180_000);
jest.mock('@/history/sqliteHistoryStore', () => ({ createSqliteHistoryStore: () => null }));
jest.mock('@/features/scannerTest/shareConversation', () => ({
  shareConversation: jest.fn(() => Promise.resolve('FILE')),
}));

const DEVICE = 'OBDII (simulado)';
const t = copy.scannerTest;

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

describe('testar o scanner', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    setPreferencesForTests(new MemoryPreferences({ 'onboarding.done': '1' }));
  });
  afterEach(() => jest.useRealTimers());

  it('ajustes → teste → conectar → volta ao teste com o que o carro informa → compartilha', async () => {
    const router = await renderRouter('./src/app', { initialUrl: '/ajustes' });
    await fireEvent.press(screen.getByTestId('settings-scanner-test'));
    expect(router.getPathname()).toBe('/teste-scanner');
    expect(screen.getByTestId('scanner-test-empty')).toHaveTextContent(t.conversationEmpty);
    expect(screen.getByTestId('scanner-test-share')).toBeDisabled();

    await fireEvent.press(screen.getByTestId('scanner-test-connect'));
    expect(router.getPathname()).toBe('/conexao');
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
    await advanceUntil(button(DEVICE));
    await fireEvent.press(screen.getByRole('button', { name: DEVICE }));
    await advanceUntil(button(t.backToTest));
    await fireEvent.press(screen.getByTestId('connection-back-to-test'));
    expect(router.getPathname()).toBe('/teste-scanner');

    expect(screen.getByText(t.connectedTo(DEVICE))).toBeTruthy();
    expect(screen.getByTestId('scanner-test-reading-ENGINE_RPM')).toHaveTextContent(t.supported, {
      exact: false,
    });
    expect(screen.getAllByTestId('scanner-test-summary-line').length).toBeGreaterThan(0);
    expect(screen.getByText(t.simulatedNote)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('scanner-test-share'));
    await act(async () => {
      await Promise.resolve();
    });
    const [text, file] = jest.mocked(shareConversation).mock.calls[0]!;
    expect(text).toContain('"format":"carcheck-trace"');
    expect(text).toContain('"origin":"SIMULATED"');
    expect(file).toMatch(/^raiox-motor-gravacao-\d{8}-\d{4}\.txt$/);

    // Voltar sai do teste sem empilhar outra tela de conexão.
    await fireEvent.press(screen.getAllByRole('button', { name: copy.common.back }).at(-1)!);
    expect(router.getPathname()).toBe('/ajustes');
  });
});
