import { useSyncExternalStore } from 'react';

import { preferences } from '@/preferences/preferences';

export const EXPENSE_CATEGORIES = [
  'FUEL',
  'MAINTENANCE',
  'PARTS',
  'INSURANCE',
  'TAXES',
  'PARKING',
  'WASH',
  'OTHER',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

/** Um gasto. Valores em centavos (inteiros), nunca em ponto flutuante. */
export interface Expense {
  id: string;
  carId: string;
  at: number;
  category: ExpenseCategory;
  amountCents: number;
  /** Km do painel no dia (opcional; necessário para custo por km e consumo). */
  km: number | null;
  /** Só abastecimento: litros e se encheu o tanque. */
  liters: number | null;
  fullTank: boolean;
  note: string;
  /** Só abastecimento: o que foi colocado (para o km/l por combustível). Opcional. */
  fuelType?: FuelKind;
}

export const FUEL_KINDS = ['GASOLINE', 'ETHANOL', 'DIESEL'] as const;
export type FuelKind = (typeof FUEL_KINDS)[number];

export const MAX_EXPENSES = 3000;
export const MAX_AMOUNT_CENTS = 100_000_000; // R$ 1 milhão
export const MAX_LITERS = 300;
/** Abaixo disso o custo por km engana (ex.: um abastecimento em 100 km = R$ 2,90/km). */
export const MIN_COST_SPAN_KM = 500;

export interface ExpenseSummary {
  totalCents: number;
  byCategory: Partial<Record<ExpenseCategory, number>>;
  count: number;
  /** Custo por km no período: só com gastos com km cobrindo pelo menos MIN_COST_SPAN_KM. */
  costPerKmCents: number | null;
  /** Consumo médio em km/l: só com 2 ou mais abastecimentos de tanque cheio com km. */
  kmPerLiter: number | null;
}

/**
 * Entre os dois tanques cheios existe um abastecimento sem litros ou sem km? Então faltam litros
 * na conta e o consumo sairia melhor do que é: o trecho não vale.
 */
export function hasIncompleteFill(fuel: readonly Expense[], start: Expense, end: Expense): boolean {
  return fuel.some((e) => {
    if (e.category !== 'FUEL' || (e.km !== null && e.liters !== null)) return false;
    if (e.km !== null && start.km !== null && end.km !== null)
      return e.km > start.km && e.km <= end.km;
    return e.at > start.at && e.at < end.at;
  });
}

/**
 * Consumo pelo método do tanque cheio: entre dois tanques cheios, km rodados divididos pelos
 * litros colocados depois do primeiro (inclusive abastecimentos parciais no meio). Sem dois
 * tanques cheios com km, não há consumo (null), em vez de um número inventado.
 */
export function averageConsumption(expenses: readonly Expense[]): number | null {
  const fuel = expenses
    .filter((e) => e.category === 'FUEL' && e.km !== null && e.liters !== null)
    .sort((a, b) => (a.km ?? 0) - (b.km ?? 0) || a.at - b.at);
  let km = 0;
  let liters = 0;
  let start: Expense | null = null;
  let pendingLiters = 0;
  for (const e of fuel) {
    if (start === null) {
      if (e.fullTank) start = e;
      continue;
    }
    pendingLiters += e.liters ?? 0;
    const from = start.km ?? 0;
    if (e.fullTank && e.km !== null) {
      // Completou no mesmo km: o tanque está cheio de novo, e o trecho recomeça daqui.
      if (e.km > from && !hasIncompleteFill(expenses, start, e)) {
        km += e.km - from;
        liters += pendingLiters;
      }
      start = e;
      pendingLiters = 0;
    }
  }
  return km > 0 && liters > 0 ? km / liters : null;
}

export function summarize(expenses: readonly Expense[]): ExpenseSummary {
  const byCategory: ExpenseSummary['byCategory'] = {};
  let total = 0;
  for (const e of expenses) {
    total += e.amountCents;
    byCategory[e.category] = (byCategory[e.category] ?? 0) + e.amountCents;
  }
  const kms = expenses.map((e) => e.km).filter((k): k is number => k !== null);
  const span = kms.length >= 2 ? Math.max(...kms) - Math.min(...kms) : 0;
  return {
    totalCents: total,
    byCategory,
    count: expenses.length,
    costPerKmCents: span >= MIN_COST_SPAN_KM ? Math.round(total / span) : null,
    kmPerLiter: averageConsumption(expenses),
  };
}

/** Gastos de um carro entre `from` (inclusive) e `to` (exclusive). */
export function inPeriod(
  expenses: readonly Expense[],
  carId: string,
  from: number,
  to: number,
): Expense[] {
  return expenses.filter((e) => e.carId === carId && e.at >= from && e.at < to);
}

export function monthRange(now: number): { from: number; to: number } {
  const d = new Date(now);
  return {
    from: new Date(d.getFullYear(), d.getMonth(), 1).getTime(),
    to: new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime(),
  };
}

export function yearRange(now: number): { from: number; to: number } {
  const y = new Date(now).getFullYear();
  return { from: new Date(y, 0, 1).getTime(), to: new Date(y + 1, 0, 1).getTime() };
}

/** "R$ 1.234,56". */
export function formatMoney(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.round(cents));
  const reais = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}R$ ${reais},${String(abs % 100).padStart(2, '0')}`;
}

/** "123,45", "1.234,56", "123.45" ou "1.234" → centavos. null se inválido. */
export function parseMoney(text: string): number | null {
  const t = text.trim().replace(/^R\$\s*/i, '');
  let normalized: string;
  if (/^\d{1,3}(\.\d{3})*,\d{1,2}$|^\d+,\d{1,2}$/.test(t))
    normalized = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d+\.\d{1,2}$/.test(t)) normalized = t;
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) normalized = t.replace(/\./g, '');
  else if (/^\d+$/.test(t)) normalized = t;
  else return null;
  const cents = Math.round(Number(normalized) * 100);
  return Number.isFinite(cents) && cents > 0 && cents <= MAX_AMOUNT_CENTS ? cents : null;
}

/** "40,5" → 40.5 litros. */
export function parseLiters(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,3})?$/.test(t)) return null;
  const n = Number(t);
  return n > 0 && n <= MAX_LITERS ? n : null;
}

// ---------------------------------------------------------------------------
// Armazenamento (só no celular)

const isCategory = (v: unknown): v is ExpenseCategory =>
  EXPENSE_CATEGORIES.includes(v as ExpenseCategory);

export function parseExpenses(json: string | null): Expense[] {
  if (!json) return [];
  try {
    const raw = JSON.parse(json) as unknown;
    const out: Expense[] = [];
    for (const item of Array.isArray(raw) ? raw.slice(0, MAX_EXPENSES) : []) {
      const e = item as Record<string, unknown>;
      const amount = e.amountCents;
      if (
        typeof e.id !== 'string' ||
        typeof e.carId !== 'string' ||
        typeof e.at !== 'number' ||
        !Number.isFinite(e.at) ||
        !isCategory(e.category) ||
        typeof amount !== 'number' ||
        !Number.isInteger(amount) ||
        amount <= 0 ||
        amount > MAX_AMOUNT_CENTS
      )
        continue;
      const km =
        typeof e.km === 'number' && Number.isInteger(e.km) && e.km >= 0 && e.km <= 9_999_999
          ? e.km
          : null;
      const liters =
        e.category === 'FUEL' &&
        typeof e.liters === 'number' &&
        e.liters > 0 &&
        e.liters <= MAX_LITERS
          ? e.liters
          : null;
      out.push({
        id: e.id.slice(0, 40),
        carId: e.carId.slice(0, 40),
        at: e.at,
        category: e.category,
        amountCents: amount,
        km,
        liters,
        fullTank: e.category === 'FUEL' && e.fullTank === true,
        note: typeof e.note === 'string' ? e.note.slice(0, 200) : '',
        ...(e.category === 'FUEL' && FUEL_KINDS.includes(e.fuelType as FuelKind)
          ? { fuelType: e.fuelType as FuelKind }
          : {}),
      });
    }
    return out.sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}

const listeners = new Set<() => void>();
let cache: { json: string | null; list: Expense[] } | null = null;

function current(): Expense[] {
  const json = preferences().get('expenses');
  if (!cache || cache.json !== json) cache = { json, list: parseExpenses(json) };
  return cache.list;
}

function write(list: Expense[]): void {
  preferences().set('expenses', JSON.stringify(list.slice(0, MAX_EXPENSES)));
  for (const l of listeners) l();
}

export function addExpense(e: Expense): void {
  write([e, ...current()].sort((a, b) => b.at - a.at));
}

/** Troca os dados de um gasto já registrado (mesmo id e mesmo carro). */
export function updateExpense(e: Expense): void {
  write(
    current()
      .map((x) => (x.id === e.id ? e : x))
      .sort((a, b) => b.at - a.at),
  );
}

/** Centavos → texto do campo de valor ("1234,50"). */
export const amountText = (cents: number): string => (cents / 100).toFixed(2).replace('.', ',');

export function removeExpense(id: string): void {
  write(current().filter((e) => e.id !== id));
}

export function forgetCarExpenses(carId: string): void {
  write(current().filter((e) => e.carId !== carId));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useExpenses(): Expense[] {
  return useSyncExternalStore(subscribe, current, current);
}

/** Leitura fora do React. */
export function getExpenses(): Expense[] {
  return current();
}

/** Leitura fora do React (testes). */
export function getExpensesForTests(): Expense[] {
  return current();
}
