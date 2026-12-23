import { copy } from '@/copy/pt-BR';
import type { Expense } from '@/expenses/expenses';

const cell = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
const decimal = (value: number) => value.toFixed(2).replace('.', ',');

/** Compatível com Excel pt-BR. Sem notas de texto livre, placa, id ou nome de carro. */
export function expenseCsv(expenses: readonly Expense[]): string {
  const header = copy.benchmark.expenseColumns.map(cell).join(';');
  const rows = expenses.map((expense) => {
    const date = new Date(expense.at);
    const localDate = `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
    return [
      localDate,
      copy.expenses.categories[expense.category],
      decimal(expense.amountCents / 100),
      expense.km ?? '',
      expense.liters === null ? '' : decimal(expense.liters),
    ]
      .map(cell)
      .join(';');
  });
  return '\uFEFF' + [header, ...rows].join('\r\n');
}
