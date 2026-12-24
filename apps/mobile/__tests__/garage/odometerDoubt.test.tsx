import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { getExpenses } from '@/expenses/expenses';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import { odometerDoubt } from '@/vehicle/odometerDoubt';
import { addCar, getGarage, setOdometer } from '@/vehicle/vehicle';

jest.mock('@/history/sqliteHistoryStore', () => ({ createSqliteHistoryStore: () => null }));

const DAY = 86_400_000;
const T = new Date(2026, 10, 20, 12).getTime();

beforeEach(() => setPreferencesForTests(new MemoryPreferences({ 'onboarding.done': '1' })));

it('km que volta, que passa de um registro mais novo ou que pula demais', () => {
  const points = [
    { at: T - 30 * DAY, km: 80_000 },
    { at: T, km: 82_000 },
  ];
  expect(odometerDoubt(points, 82_500, T + DAY)).toBeNull();
  expect(odometerDoubt(points, 8_250, T + DAY)?.kind).toBe('BEHIND');
  expect(odometerDoubt(points, 90_000, T - 10 * DAY)?.kind).toBe('AHEAD');
  expect(odometerDoubt(points, 825_000, T + DAY)?.kind).toBe('JUMP');
  // Um ano sem anotar nada: 20 mil km é normal.
  expect(odometerDoubt(points, 102_000, T + 365 * DAY)).toBeNull();
  // Mesmo dia, sem ordem conhecida.
  expect(odometerDoubt(points, 81_990, T)).toBeNull();
  expect(odometerDoubt([], 10, T)).toBeNull();
});

it('abastecimento: pergunta uma vez e só salva no segundo toque', async () => {
  addCar({
    make: 'Kia',
    model: 'Cerato',
    year: 2011,
    engine: '1.6',
    transmission: null,
    fuel: 'GASOLINE',
  });
  setOdometer(82_000, Date.now() - 2 * DAY);
  await renderRouter('./src/app', { initialUrl: '/abastecimentos/novo' });
  await fireEvent.changeText(screen.getByTestId('fuelup-km'), '825000');
  await fireEvent.changeText(screen.getByTestId('fuelup-liters'), '40');
  await fireEvent.changeText(screen.getByTestId('fuelup-total'), '200');
  await fireEvent.press(screen.getByTestId('fuelup-save'));
  expect(screen.getByTestId('odometer-question')).toHaveTextContent(/825\.000.*82\.000/);
  expect(getExpenses()).toHaveLength(0);
  await fireEvent.changeText(screen.getByTestId('fuelup-km'), '82500');
  await fireEvent.press(screen.getByTestId('fuelup-save'));
  expect(getExpenses()).toHaveLength(1);
  expect(getGarage().cars[0]?.odometerKm).toBe(82_500);
});
