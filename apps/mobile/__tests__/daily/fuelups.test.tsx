import { fireEvent, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/design-system/theme';
import type { Expense } from '@/expenses/expenses';
import { getExpensesForTests, parseExpenses } from '@/expenses/expenses';
import { FuelUpsScreen } from '@/features/fuelups/FuelUpsScreen';
import { validateFuelUp } from '@/fuelups/fuelupForm';
import {
  completePrice,
  consumptionDrop,
  fuelAdvice,
  fuelIntervals,
  parsePricePerLiter,
  scannerEstimate,
  summarizeFuel,
} from '@/fuelups/fuelups';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

let n = 0;
const fill = (
  km: number,
  liters: number,
  cents: number,
  full = true,
  fuelType?: 'GASOLINE' | 'ETHANOL',
): Expense => ({
  id: `f${++n}`,
  carId: 'c1',
  at: km * 1000,
  category: 'FUEL',
  amountCents: cents,
  km,
  liters,
  fullTank: full,
  note: '',
  ...(fuelType ? { fuelType } : {}),
});

it('estimativa do scanner: junta medições e diário reais, com peso pela distância', () => {
  const real = (km: number, kmPerL: number | null) => ({ km, kmPerL, origin: 'REAL' as const });
  expect(scannerEstimate([real(10, 10), real(30, 15)])).toBeCloseTo(40 / 3);
  expect(scannerEstimate([real(0.8, 10)])).toBeNull();
  expect(scannerEstimate([real(50, null), { km: 50, kmPerL: 9, origin: 'SIMULATED' }])).toBeNull();
});

describe('abastecimentos', () => {
  it('km/l real entre tanques cheios, com parcial no meio', () => {
    const list = [
      fill(10_000, 40, 24_000),
      fill(10_200, 10, 6_000, false),
      fill(10_500, 30, 18_000),
    ];
    const [i] = fuelIntervals(list);
    expect(i?.km).toBe(500);
    expect(i?.liters).toBe(40);
    expect(i?.kmPerL).toBeCloseTo(12.5);
    expect(i?.costPerKmCents).toBeCloseTo(48);
    const s = summarizeFuel(list);
    expect(s.kmPerL).toBeCloseTo(12.5);
    expect(s.costPerKmCents).toBeCloseTo(48);
    expect(s.avgPricePerLiterCents).toBeCloseTo(600);
  });

  it('um tanque cheio só: sem consumo (nunca inventa)', () => {
    const s = summarizeFuel([fill(1000, 40, 24_000), fill(1300, 20, 12_000, false)]);
    expect(s.kmPerL).toBeNull();
    expect(s.costPerKmCents).toBeNull();
  });

  it('etanol ou gasolina: regra dos 70% e consumo real', () => {
    expect(fuelAdvice(399, 599, {})?.better).toBe('ETHANOL'); // 66,6%
    expect(fuelAdvice(449, 599, {})?.better).toBe('GASOLINE'); // 75%
    expect(fuelAdvice(449, 599, {})?.basis).toBe('RULE');
    // Seu carro faz 9 com etanol e 12 com gasolina: compensa até 75%.
    const real = fuelAdvice(440, 599, {
      ETHANOL: { kmPerL: 9, km: 500 },
      GASOLINE: { kmPerL: 12, km: 500 },
    });
    expect(real?.basis).toBe('REAL');
    expect(real?.breakEven).toBeCloseTo(0.75);
    expect(real?.better).toBe('ETHANOL');
  });

  it('preço por litro com 3 casas e total calculado', () => {
    expect(parsePricePerLiter('5,899')).toBeCloseTo(589.9);
    expect(parsePricePerLiter('abc')).toBeNull();
    expect(completePrice(null, 600, 40)?.totalCents).toBe(24_000);
    expect(completePrice(20_000, null, 40)?.pricePerLiterCents).toBe(500);
  });

  it('formulário: precisa de km, litros e preço ou total', () => {
    const base = {
      date: '19/12/2026',
      km: '10.000',
      liters: '40',
      price: '',
      total: '',
      fullTank: true,
      fuel: 'ETHANOL' as const,
    };
    const now = new Date(2026, 11, 19).getTime();
    expect('error' in validateFuelUp(base, now)).toBe(true);
    const ok = validateFuelUp({ ...base, price: '4,10' }, now);
    if ('error' in ok) throw new Error(ok.error);
    expect(ok.expense.amountCents).toBe(16_400);
    expect(ok.expense.fuelType).toBe('ETHANOL');
    expect('error' in validateFuelUp({ ...base, km: '', total: '200' }, now)).toBe(true);
  });

  it('quem trocou de combustível: o trecho conta para o que estava no tanque, não para o novo', () => {
    const [i] = fuelIntervals([
      fill(10_000, 40, 24_000, true, 'GASOLINE'),
      fill(10_480, 40, 16_000, true, 'ETHANOL'),
    ]);
    expect(i?.fuel).toBe('GASOLINE');
    const mixed = fuelIntervals([
      fill(10_000, 40, 24_000, true, 'GASOLINE'),
      fill(10_200, 10, 4_000, false, 'ETHANOL'),
      fill(10_480, 30, 18_000, true, 'GASOLINE'),
    ]);
    expect(mixed[0]?.fuel).toBeNull();
  });

  it('avisa quando o último tanque rende bem menos, só com base para comparar', () => {
    const tanks = (liters: number[], fuel: 'GASOLINE' | 'ETHANOL' = 'GASOLINE') =>
      fuelIntervals(liters.map((l, i) => fill(10_000 + i * 400, l, 100, true, fuel)));
    expect(consumptionDrop(tanks([40, 40, 40, 40, 52]))).toMatchObject({ usual: 10 });
    expect(consumptionDrop(tanks([40, 40, 40, 40, 43]))).toBeNull(); // variação normal
    expect(consumptionDrop(tanks([40, 40, 40, 52]))).toBeNull(); // poucos tanques
    expect(consumptionDrop(tanks([40, 40, 40, 40, 200]))).toBeNull(); // registro errado
  });

  it('o tipo de combustível sobrevive à gravação', () => {
    const [e] = parseExpenses(JSON.stringify([fill(1, 1, 100, true, 'GASOLINE')]));
    expect(e?.fuelType).toBe('GASOLINE');
  });

  it('tela mostra consumo e conselho', async () => {
    const garage = {
      activeId: 'c1',
      cars: [
        {
          id: 'c1',
          make: 'Kia',
          model: 'Cerato',
          year: 2011,
          engine: '1.6',
          transmission: null,
          fuel: 'FLEX',
        },
      ],
    };
    const list = [fill(10_000, 40, 24_000), fill(10_600, 50, 30_000)];
    setPreferencesForTests(
      new MemoryPreferences({ garage: JSON.stringify(garage), expenses: JSON.stringify(list) }),
    );
    expect(getExpensesForTests()).toHaveLength(2);
    await render(
      <ThemeProvider>
        <FuelUpsScreen />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('fuelups-kmpl')).toHaveTextContent(/12,0/);
    await fireEvent.changeText(screen.getByTestId('advice-ethanol'), '3,99');
    await fireEvent.changeText(screen.getByTestId('advice-gasoline'), '5,99');
    expect(screen.getByTestId('advice-result')).toHaveTextContent(/etanol/);
  });
});
