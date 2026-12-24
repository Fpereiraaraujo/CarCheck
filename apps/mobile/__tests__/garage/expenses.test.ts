import { copy } from '@/copy/pt-BR';
import { formatDecimal, validateExpense, type ExpenseDraft } from '@/features/expenses/expenseForm';
import {
  addExpense,
  averageConsumption,
  forgetCarExpenses,
  formatMoney,
  inPeriod,
  monthRange,
  parseExpenses,
  parseLiters,
  parseMoney,
  summarize,
  type Expense,
} from '@/expenses/expenses';
import { fuelIntervals } from '@/fuelups/fuelups';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();
const NOW = at(2026, 12, 15);

let n = 0;
const exp = (patch: Partial<Expense>): Expense => ({
  id: `e${++n}`,
  carId: 'a',
  at: NOW,
  category: 'OTHER',
  amountCents: 1000,
  km: null,
  liters: null,
  fullTank: false,
  note: '',
  ...patch,
});
const fuel = (km: number, liters: number, fullTank: boolean) =>
  exp({ category: 'FUEL', km, liters, fullTank, amountCents: 25_000 });

describe('gastos: dinheiro e números', () => {
  it('formata em reais com milhar e centavos', () => {
    expect(formatMoney(0)).toBe('R$ 0,00');
    expect(formatMoney(18_990)).toBe('R$ 189,90');
    expect(formatMoney(1_234_567)).toBe('R$ 12.345,67');
    expect(formatMoney(100_000_000)).toBe('R$ 1.000.000,00');
  });

  it('lê valores do jeito brasileiro (e o ponto decimal também)', () => {
    expect(parseMoney('189,90')).toBe(18_990);
    expect(parseMoney('R$ 1.234,56')).toBe(123_456);
    expect(parseMoney('1.234')).toBe(123_400);
    expect(parseMoney('189.9')).toBe(18_990);
    expect(parseMoney('50')).toBe(5_000);
    expect(parseMoney('0')).toBeNull();
    expect(parseMoney('-10')).toBeNull();
    expect(parseMoney('12,345')).toBeNull();
    expect(parseMoney('abc')).toBeNull();
    expect(parseMoney('2.000.000,00')).toBeNull(); // acima do teto
  });

  it('litros com vírgula, até 300', () => {
    expect(parseLiters('40,5')).toBe(40.5);
    expect(parseLiters('40.25')).toBe(40.25);
    expect(parseLiters('0')).toBeNull();
    expect(parseLiters('400')).toBeNull();
    expect(formatDecimal(11.26)).toBe('11,3');
  });
});

describe('gastos: consumo e resumo', () => {
  it('consumo pelo método do tanque cheio, somando abastecimentos parciais no meio', () => {
    const list = [
      fuel(10_000, 40, true),
      fuel(10_200, 15, false),
      fuel(10_500, 25, true), // 500 km com 40 l
      fuel(11_000, 50, true), // 500 km com 50 l
    ];
    expect(averageConsumption(list)).toBeCloseTo(1000 / 90);
  });

  it('completar de novo no mesmo km recomeça o trecho, igual em Gastos e Abastecimentos', () => {
    const list = [fuel(10_000, 40, true), fuel(10_000, 5, true), fuel(10_500, 50, true)];
    expect(averageConsumption(list)).toBeCloseTo(10);
    expect(fuelIntervals(list).map((i) => i.kmPerL)).toEqual([10]);
  });

  it('abastecimento sem litros ou sem km no meio: o trecho não vale (sairia econômico demais)', () => {
    const day = (d: number, e: Expense) => ({ ...e, at: at(2026, 12, d) });
    const base = [day(1, fuel(10_000, 40, true)), day(9, fuel(10_500, 25, true))];
    const noKm = day(5, exp({ category: 'FUEL', liters: 20 }));
    const noLiters = day(5, exp({ category: 'FUEL', km: 10_200 }));
    expect(averageConsumption(base)).toBeCloseTo(20);
    expect(averageConsumption([...base, noKm])).toBeNull();
    expect(averageConsumption([...base, noLiters])).toBeNull();
    expect(fuelIntervals([...base, noKm])).toEqual([]);
    // Fora do trecho não atrapalha.
    expect(averageConsumption([...base, { ...noKm, at: at(2026, 12, 12) }])).toBeCloseTo(20);
  });

  it('sem dois tanques cheios com km não inventa consumo', () => {
    expect(averageConsumption([fuel(10_000, 40, true)])).toBeNull();
    expect(averageConsumption([fuel(10_000, 40, false), fuel(10_500, 30, false)])).toBeNull();
    expect(averageConsumption([])).toBeNull();
  });

  it('resumo: total por tipo e custo por km só com pelo menos 500 km rodados', () => {
    const s = summarize([
      exp({ category: 'FUEL', amountCents: 20_000, km: 10_000 }),
      exp({ category: 'WASH', amountCents: 5_000 }),
      exp({ category: 'FUEL', amountCents: 10_000, km: 10_700 }),
    ]);
    expect(s.totalCents).toBe(35_000);
    expect(s.byCategory).toEqual({ FUEL: 30_000, WASH: 5_000 });
    expect(s.costPerKmCents).toBe(50); // R$ 350 / 700 km
    expect(summarize([exp({ km: 10 })]).costPerKmCents).toBeNull();
    // O caso do teste no celular: R$ 289,90 em 100 km não vira "R$ 2,90 por km".
    expect(
      summarize([
        exp({ amountCents: 18_990, km: 98_000 }),
        exp({ amountCents: 10_000, km: 98_100 }),
      ]).costPerKmCents,
    ).toBeNull();
  });

  it('filtra por carro e pelo mês corrente', () => {
    const { from, to } = monthRange(NOW);
    const list = [
      exp({ id: 'in', at: at(2026, 12, 1) }),
      exp({ id: 'nov', at: at(2026, 11, 30) }),
      exp({ id: 'outro', carId: 'b', at: at(2026, 12, 2) }),
    ];
    expect(inPeriod(list, 'a', from, to).map((e) => e.id)).toEqual(['in']);
  });
});

describe('gastos: formulário e armazenamento', () => {
  let prefs: MemoryPreferences;
  beforeEach(() => {
    prefs = new MemoryPreferences();
    setPreferencesForTests(prefs);
  });

  const draft = (patch: Partial<ExpenseDraft>): ExpenseDraft => ({
    category: 'FUEL',
    amount: '250,00',
    date: '14/12/2026',
    km: '10.500',
    liters: '40,5',
    fullTank: true,
    note: ' posto ',
    ...patch,
  });

  it('valida o formulário', () => {
    expect(validateExpense(draft({}), NOW)).toEqual({
      expense: {
        at: at(2026, 12, 14),
        category: 'FUEL',
        amountCents: 25_000,
        km: 10_500,
        liters: 40.5,
        fullTank: true,
        note: 'posto',
      },
    });
    expect(validateExpense(draft({ category: null }), NOW)).toEqual({
      error: copy.expenses.needCategory,
    });
    expect(validateExpense(draft({ amount: '' }), NOW)).toEqual({ error: copy.expenses.badAmount });
    expect(validateExpense(draft({ date: '16/12/2026' }), NOW)).toEqual({
      error: copy.maintenance.badDate,
    });
    expect(validateExpense(draft({ km: '10,5' }), NOW)).toEqual({ error: copy.expenses.badKm });
    expect(validateExpense(draft({ liters: 'muito' }), NOW)).toEqual({
      error: copy.expenses.badLiters,
    });
    // Litros e tanque cheio só valem para combustível.
    expect(validateExpense(draft({ category: 'WASH' }), NOW)).toMatchObject({
      expense: { liters: null, fullTank: false },
    });
  });

  it('leitura descarta lançamentos estranhos e ordena do mais novo', () => {
    const json = JSON.stringify([
      exp({ id: 'velho', at: 1000 }),
      exp({ id: 'novo', at: 2000, category: 'WASH', liters: 30, fullTank: true }),
      { ...exp({}), amountCents: 10.5 },
      { ...exp({}), category: 'CASSINO' },
      'lixo',
    ]);
    const list = parseExpenses(json);
    expect(list.map((e) => e.id)).toEqual(['novo', 'velho']);
    expect(list[0]).toMatchObject({ liters: null, fullTank: false });
    expect(parseExpenses('{')).toEqual([]);
  });

  it('carro removido leva os gastos dele', () => {
    addExpense(exp({ id: 'a1' }));
    addExpense(exp({ id: 'b1', carId: 'b' }));
    forgetCarExpenses('a');
    expect(parseExpenses(prefs.get('expenses')).map((e) => e.id)).toEqual(['b1']);
  });
});
