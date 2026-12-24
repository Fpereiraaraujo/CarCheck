import { copy } from '@/copy/pt-BR';
import { formatDate, parseDate, parseKm } from '@/design-system/format';
import {
  amountText,
  parseLiters,
  parseMoney,
  type Expense,
  type ExpenseCategory,
} from '@/expenses/expenses';

export interface ExpenseDraft {
  category: ExpenseCategory | null;
  amount: string;
  date: string;
  km: string;
  liters: string;
  fullTank: boolean | null;
  note: string;
}

const e = copy.expenses;

/** Valida o formulário; devolve o gasto pronto (sem id/carro) ou o primeiro erro. */
export function validateExpense(
  d: ExpenseDraft,
  now: number,
): { expense: Omit<Expense, 'id' | 'carId'> } | { error: string } {
  if (!d.category) return { error: e.needCategory };
  const amountCents = parseMoney(d.amount);
  if (amountCents === null) return { error: e.badAmount };
  const at = parseDate(d.date, now);
  if (at === null) return { error: copy.maintenance.badDate };
  const km = parseKm(d.km);
  if (km === 'INVALID') return { error: e.badKm };
  const fuel = d.category === 'FUEL';
  const liters = fuel && d.liters.trim() ? parseLiters(d.liters) : null;
  if (fuel && d.liters.trim() && liters === null) return { error: e.badLiters };
  return {
    expense: {
      at,
      category: d.category,
      amountCents,
      km,
      liters,
      fullTank: fuel && d.fullTank === true,
      note: d.note.trim().slice(0, 200),
    },
  };
}

/** Formulário preenchido com um gasto já registrado, para corrigir. */
export function draftFromExpense(x: Expense): ExpenseDraft {
  return {
    category: x.category,
    amount: amountText(x.amountCents),
    date: formatDate(x.at),
    km: x.km !== null ? String(x.km) : '',
    liters: x.liters !== null ? formatLiters(x.liters) : '',
    fullTank: x.category === 'FUEL' ? x.fullTank : null,
    note: x.note,
  };
}

/** 40 → "40"; 40.5 → "40,5"; 40.25 → "40,25" (sem zeros sobrando). */
export function formatLiters(n: number): string {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}

/** 40.5 → "40,5"; 11.234 → "11,2" (uma casa). */
export function formatDecimal(n: number, digits = 1): string {
  return n.toFixed(digits).replace('.', ',');
}
