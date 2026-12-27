import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { copy } from '@/copy/pt-BR';
import { getClears } from '@/dtcClear/clearLog';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import { addCar, saveVehicle } from '@/vehicle/vehicle';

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

  it('resultado → apagar com duas marcações e confirmação → verificar de novo explica o apagar', async () => {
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
    expect(screen.getByTestId('clear-action')).toBeDisabled();
    // Apagar some com a foto da falha: o app lê e guarda antes.
    await fireEvent.press(screen.getByTestId('clear-freeze-keep'));
    await advanceUntil(() => screen.queryByTestId('freeze-done') !== null);

    await fireEvent.press(screen.getByTestId('clear-check-ignition'));
    expect(screen.getByTestId('clear-action')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('clear-check-understand'));
    expect(screen.getByTestId('clear-action')).toBeEnabled();

    await fireEvent.press(screen.getByTestId('clear-action'));
    expect(screen.getByText(copy.clearCodes.confirmTitle)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('confirm-yes'));
    await advanceUntil(() => screen.queryByTestId('clear-outcome-CLEARED') !== null);
    expect(getClears()).toHaveLength(1);
    expect(getClears()[0]?.codes.sort()).toEqual(['P0171', 'P0301']);

    await fireEvent.press(screen.getByTestId('clear-check-again'));
    await advanceUntil(() => screen.queryByTestId('result-cleared-by-app') !== null);
    expect(router.getPathname()).toBe('/resultado');
    expect(getClears()[0]?.freeze?.dtc).toBe('P0301');
    expect(screen.getByTestId('result-kept-freeze')).toHaveTextContent(/P0301/);
    expect(screen.queryByTestId('result-clear-codes')).toBeNull();
  });

  it('trocou de carro depois da verificação: pede para verificar antes de apagar', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/dev-cenarios' });
    await fireEvent.press(
      screen.getByLabelText(copy.devScenarios.choose('Ignição ligada, motor desligado (P0301)')),
    );
    const backs = screen.getAllByRole('button', { name: copy.common.back });
    await fireEvent.press(backs[backs.length - 1]!);
    await checkCar(router);
    await fireEvent.press(screen.getByTestId('result-clear-codes'));
    expect(screen.getByTestId('clear-action')).toBeTruthy();
    await act(async () => {
      addCar({
        make: 'Fiat',
        model: 'Argo',
        year: 2020,
        engine: '1.0',
        transmission: null,
        fuel: 'FLEX',
      });
    });
    expect(screen.getByTestId('clear-need-check')).toBeTruthy();
    expect(screen.queryByTestId('clear-action')).toBeNull();
  });

  it('híbrido no cadastro: a tela não oferece apagar (ADR 0026)', async () => {
    saveVehicle({
      make: 'TOYOTA',
      model: 'COROLLA CROSS',
      version: 'XRX HYBRID',
      year: 2025,
      engine: '1.8-16V',
      transmission: 'CVT',
      fuel: 'FLEX',
    });
    const router = await renderRouter(APP_DIR, { initialUrl: '/dev-cenarios' });
    await fireEvent.press(
      screen.getByLabelText(copy.devScenarios.choose('Ignição ligada, motor desligado (P0301)')),
    );
    const backs = screen.getAllByRole('button', { name: copy.common.back });
    await fireEvent.press(backs[backs.length - 1]!);
    await checkCar(router);
    await fireEvent.press(screen.getByTestId('result-clear-codes'));
    expect(screen.getByTestId('clear-hybrid')).toBeTruthy();
    expect(screen.queryByTestId('clear-action')).toBeNull();
  });
});
