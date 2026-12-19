import { copy } from '@/copy/pt-BR';
import { parseDate, parseKm } from '@/design-system/format';
import {
  MAX_AMOUNT_CENTS,
  parseLiters,
  parseMoney,
  type Expense,
  type FuelKind,
} from '@/expenses/expenses';

import { completePrice, parsePricePerLiter } from './fuelups';

export interface FuelUpDraft {
  date: string;
  km: string;
  liters: string;
  /** Preço por litro ou total pago: um dos dois basta (com os litros). */
  price: string;
  total: string;
  fullTank: boolean;
  fuel: FuelKind | null;
}

const f = copy.fuelups;

/** Valida o abastecimento e devolve o gasto de combustível pronto (sem id e carro). */
export function validateFuelUp(
  d: FuelUpDraft,
  now: number,
): { expense: Omit<Expense, 'id' | 'carId'> } | { error: string } {
  const at = parseDate(d.date, now);
  if (at === null) return { error: copy.maintenance.badDate };
  const km = parseKm(d.km);
  if (km === 'INVALID' || km === null) return { error: f.needKm };
  const liters = parseLiters(d.liters);
  if (liters === null) return { error: f.badLiters };
  const total = d.total.trim() ? parseMoney(d.total) : null;
  if (d.total.trim() && total === null) return { error: f.badTotal };
  const price = d.price.trim() ? parsePricePerLiter(d.price) : null;
  if (d.price.trim() && price === null) return { error: f.badPrice };
  const done = completePrice(total, price, liters);
  if (!done || done.totalCents <= 0 || done.totalCents > MAX_AMOUNT_CENTS)
    return { error: f.needPrice };
  return {
    expense: {
      at,
      category: 'FUEL',
      amountCents: done.totalCents,
      km,
      liters,
      fullTank: d.fullTank,
      note: '',
      ...(d.fuel ? { fuelType: d.fuel } : {}),
    },
  };
}
