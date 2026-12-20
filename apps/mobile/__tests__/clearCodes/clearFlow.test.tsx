import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { copy } from '@/copy/pt-BR';
import { getClears } from '@/dtcClear/clearLog';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

jest.setTimeout(60_000);
jest.mock('@/history/sqliteHistoryStore', () => ({ createSqliteHistoryStore: () => null }));

const APP_DIR = './src/app';
const DEVICE = 'OBDII (simulado)';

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

async function checkCar(router: { getPathname(): string }) {
  await fireEvent.press(screen.getByRole('button', { name: copy.home.checkCar }));
  await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
  await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
  await advanceUntil(button(DEVICE));
  await fireEvent.press(screen.getByRole('button', { name: DEVICE }));
  await advanceUntil(button(copy.connection.startCheck));
  await fireEvent.press(screen.getByRole('button', { name: copy.connection.startCheck }));
  await advanceUntil(() => router.getPathname() === '/resultado');
}

describe('apagar a luz da injeção (ADR 0011)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    setPreferencesForTests(new MemoryPreferences({ 'onboarding.done': '1' }));
  });
  afterEach(() => jest.useRealTimers());

  it('resultado → limpeza suspensa, preserva evidências e não registra limpeza', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/dev-cenarios' });
    await fireEvent.press(
      screen.getByLabelText(copy.devScenarios.choose('Ignição ligada, motor desligado (P0301)')),
    );
    const backs = screen.getAllByRole('button', { name: copy.common.back });
    await fireEvent.press(backs[backs.length - 1]!);
    await checkCar(router);

    await fireEvent.press(screen.getByTestId('result-clear-codes'));
    expect(router.getPathname()).toBe('/apagar-codigos');
    expect(screen.getByTestId('clear-codes')).toHaveTextContent(/P0301/);
    expect(screen.getByTestId('clear-codes')).toHaveTextContent(/P0171/);
    expect(screen.getByTestId('clear-safety-blocked')).toHaveTextContent(
      copy.clearCodes.safetyBlocked,
    );
    expect(screen.queryByTestId('clear-action')).toBeNull();
    expect(getClears()).toHaveLength(0);
  });
});
