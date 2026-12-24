import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { copy } from '@/copy/pt-BR';
import { addExpense, getExpenses, type Expense } from '@/expenses/expenses';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import { addCar, bumpOdometer, getGarage, setOdometer } from '@/vehicle/vehicle';

jest.mock('@/history/sqliteHistoryStore', () => ({ createSqliteHistoryStore: () => null }));

const DAY = 86_400_000;
const at = Date.now() - 2 * DAY;
let carId = '';

const fill = (p: Partial<Expense>): Expense => ({
  id: 'x1',
  carId,
  at,
  category: 'FUEL',
  amountCents: 20_050,
  km: 825_000,
  liters: 40.5,
  fullTank: true,
  note: 'posto da esquina',
  fuelType: 'ETHANOL',
  ...p,
});

beforeEach(() => {
  setPreferencesForTests(new MemoryPreferences({ 'onboarding.done': '1' }));
  carId = addCar({
    make: 'Kia',
    model: 'Cerato',
    year: 2011,
    engine: '1.6',
    transmission: null,
    fuel: 'FLEX',
  })!;
});

it('abastecimento com um dígito a mais: corrige sem criar outro e o painel volta', async () => {
  addExpense(fill({ id: 'x0', at: at - 20 * DAY, km: 82_000 }));
  addExpense(fill({}));
  bumpOdometer(carId, 825_000, at);
  await renderRouter('./src/app', { initialUrl: '/abastecimentos/novo?id=x1' });
  expect(screen.getByText(copy.fuelups.editTitle)).toBeTruthy();
  expect(screen.getByTestId('fuelup-total').props.value).toBe('200,50');
  await fireEvent.changeText(screen.getByTestId('fuelup-km'), '82500');
  await fireEvent.press(screen.getByTestId('fuelup-save'));
  expect(getExpenses()).toHaveLength(2);
  // Hora, observação, litros e combustível continuam os mesmos.
  expect(getExpenses()[0]).toEqual(fill({ km: 82_500 }));
  expect(getGarage().cars[0]).toMatchObject({ odometerKm: 82_500, odometerAt: at });
});

it('corrigir só o valor não pergunta do km nem perde o combustível', async () => {
  addExpense(fill({ km: 82_000 }));
  setOdometer(83_000, Date.now());
  await renderRouter('./src/app', { initialUrl: '/gastos/novo?id=x1' });
  await fireEvent.changeText(screen.getByTestId('expense-amount'), '210');
  await fireEvent.press(screen.getByTestId('expense-save'));
  expect(getExpenses()).toEqual([fill({ km: 82_000, amountCents: 21_000 })]);
  // Painel informado à mão não muda.
  expect(getGarage().cars[0]?.odometerKm).toBe(83_000);
});

it('id de outro carro ou inexistente abre um gasto novo', async () => {
  await renderRouter('./src/app', { initialUrl: '/gastos/novo?id=nada' });
  expect(screen.getByText(copy.expenses.formTitle)).toBeTruthy();
});
