import type { DataOrigin } from '@carcheck/obd-core';

import {
  hasIncompleteFill,
  MIN_COST_SPAN_KM,
  type Expense,
  type FuelKind,
} from '@/expenses/expenses';

/**
 * Abastecimentos: são os gastos de combustível (mesma lista dos Gastos, sem duplicar nada).
 * Consumo real pelo método do tanque cheio: entre dois tanques cheios, km do painel rodados
 * divididos pelos litros colocados depois do primeiro (inclusive os parciais do meio).
 * Nada é estimado aqui: sem dois tanques cheios com km, não há km/l.
 */
export interface FuelInterval {
  /** Abastecimento (tanque cheio) que fecha o trecho. */
  endId: string;
  fromKm: number;
  toKm: number;
  km: number;
  liters: number;
  kmPerL: number;
  /** Soma paga nos abastecimentos do trecho (os de depois do primeiro tanque cheio). */
  costCents: number;
  costPerKmCents: number;
  /** Combustível queimado no trecho, se foi de um tipo só. */
  fuel: FuelKind | null;
  endAt: number;
}

export interface FuelSummary {
  count: number;
  liters: number;
  totalCents: number;
  /** Preço médio pago por litro (só abastecimentos com litros). */
  avgPricePerLiterCents: number | null;
  /** km/l real médio de todos os trechos completos. */
  kmPerL: number | null;
  /** Custo de combustível por km, só com trechos somando pelo menos MIN_COST_SPAN_KM. */
  costPerKmCents: number | null;
  /** km/l real por combustível (só trechos de um tipo só). */
  byFuel: Partial<Record<FuelKind, { kmPerL: number; km: number }>>;
  intervals: FuelInterval[];
}

/** Abastecimentos de um carro, do mais recente para o mais antigo. */
export function fuelUps(expenses: readonly Expense[], carId: string): Expense[] {
  return expenses
    .filter((e) => e.carId === carId && e.category === 'FUEL')
    .sort((a, b) => b.at - a.at);
}

/** Trechos entre tanques cheios, em ordem de km (do mais antigo para o mais novo). */
export function fuelIntervals(fills: readonly Expense[]): FuelInterval[] {
  const ordered = fills
    .filter((e) => e.km !== null && e.liters !== null)
    .sort((a, b) => (a.km ?? 0) - (b.km ?? 0) || a.at - b.at);
  const out: FuelInterval[] = [];
  let start: Expense | null = null;
  let pending: Expense[] = [];
  for (const e of ordered) {
    if (!start) {
      if (e.fullTank) start = e;
      continue;
    }
    pending.push(e);
    if (!e.fullTank) continue;
    const fromKm = start.km ?? 0;
    const toKm = e.km ?? 0;
    const km = toKm - fromKm;
    const liters = pending.reduce((sum, p) => sum + (p.liters ?? 0), 0);
    if (km > 0 && liters > 0 && !hasIncompleteFill(fills, start, e)) {
      const costCents = pending.reduce((sum, p) => sum + p.amountCents, 0);
      // O trecho foi rodado com o que já estava no tanque: o tanque cheio do começo e os
      // parciais do meio. O abastecimento que fecha só repõe, e pode ser do outro combustível.
      const kinds = new Set([start, ...pending.slice(0, -1)].map((p) => p.fuelType ?? null));
      const only = kinds.size === 1 ? ([...kinds][0] ?? null) : null;
      out.push({
        endId: e.id,
        fromKm,
        toKm,
        km,
        liters,
        kmPerL: km / liters,
        costCents,
        costPerKmCents: costCents / km,
        fuel: only,
        endAt: e.at,
      });
    }
    start = e;
    pending = [];
  }
  return out;
}

export function summarizeFuel(fills: readonly Expense[]): FuelSummary {
  const intervals = fuelIntervals(fills);
  const withLiters = fills.filter((f) => f.liters !== null);
  const litersPriced = withLiters.reduce((s, f) => s + (f.liters ?? 0), 0);
  const paidPriced = withLiters.reduce((s, f) => s + f.amountCents, 0);
  const km = intervals.reduce((s, i) => s + i.km, 0);
  const liters = intervals.reduce((s, i) => s + i.liters, 0);
  const cost = intervals.reduce((s, i) => s + i.costCents, 0);
  const byFuel: FuelSummary['byFuel'] = {};
  for (const kind of ['GASOLINE', 'ETHANOL', 'DIESEL'] as const) {
    const mine = intervals.filter((i) => i.fuel === kind);
    const k = mine.reduce((s, i) => s + i.km, 0);
    const l = mine.reduce((s, i) => s + i.liters, 0);
    if (k > 0 && l > 0) byFuel[kind] = { kmPerL: k / l, km: k };
  }
  return {
    count: fills.length,
    liters: fills.reduce((s, f) => s + (f.liters ?? 0), 0),
    totalCents: fills.reduce((s, f) => s + f.amountCents, 0),
    avgPricePerLiterCents: litersPriced > 0 ? paidPriced / litersPriced : null,
    kmPerL: km > 0 && liters > 0 ? km / liters : null,
    costPerKmCents: km >= MIN_COST_SPAN_KM ? cost / km : null,
    byFuel,
    intervals,
  };
}

/**
 * Consumo estimado pelo scanner, juntando as medições e o diário de viagens (os dois nunca leem ao
 * mesmo tempo). Só viagem real com km/l calculado, com peso pela distância. O consumo sai do km/l de
 * cada uma: numa viagem com falhas, a distância total e o combustível medido não casam.
 */
export function scannerEstimate(
  trips: readonly { km: number; kmPerL: number | null; origin: DataOrigin }[],
): number | null {
  let km = 0;
  let liters = 0;
  for (const t of trips) {
    if (t.origin !== 'REAL' || t.kmPerL === null || !(t.kmPerL > 0)) continue;
    km += t.km;
    liters += t.km / t.kmPerL;
  }
  return km > 1 && liters > 0 ? km / liters : null;
}

export const DROP_MIN_TANKS = 3;
export const DROP_WINDOW = 6;
export const DROP_MIN_KM = 150;
export const DROP_RATIO = 0.15;
/** Queda maior que isto é registro errado (litros ou km), não consumo. */
export const DROP_MAX_RATIO = 0.6;

/**
 * O último trecho rendeu bem menos que os anteriores com o mesmo combustível? Só com pelo menos
 * três trechos para comparar: um tanque sozinho varia muito.
 */
export function consumptionDrop(
  intervals: readonly FuelInterval[],
): { last: number; usual: number; ratio: number } | null {
  const last = intervals.at(-1);
  if (!last || last.fuel === null || last.km < DROP_MIN_KM) return null;
  const before = intervals
    .slice(0, -1)
    .filter((i) => i.fuel === last.fuel)
    .slice(-DROP_WINDOW);
  if (before.length < DROP_MIN_TANKS) return null;
  const usual = before.reduce((s, i) => s + i.km, 0) / before.reduce((s, i) => s + i.liters, 0);
  const ratio = 1 - last.kmPerL / usual;
  return ratio >= DROP_RATIO && ratio <= DROP_MAX_RATIO
    ? { last: last.kmPerL, usual, ratio }
    : null;
}

/** Referência de mercado quando ainda não há consumo real dos dois combustíveis. */
export const ETHANOL_RULE_RATIO = 0.7;

export type FuelAdvice = {
  better: 'ETHANOL' | 'GASOLINE' | 'TIE';
  /** Etanol ÷ gasolina no preço. */
  priceRatio: number;
  /** Até quanto o etanol compensa (fração do preço da gasolina). */
  breakEven: number;
  /** De onde veio o limite: consumo real dos dois no seu carro, ou a regra dos 70%. */
  basis: 'REAL' | 'RULE';
  /** Custo por km com cada um (centavos), quando há consumo real. */
  costPerKm: { ETHANOL: number; GASOLINE: number } | null;
};

/**
 * Etanol ou gasolina? Com consumo real dos dois no seu carro, compara o custo por km. Sem isso,
 * usa a referência de 70% (aproximação conhecida, não do fabricante).
 */
export function fuelAdvice(
  ethanolCents: number,
  gasolineCents: number,
  byFuel: FuelSummary['byFuel'],
): FuelAdvice | null {
  if (ethanolCents <= 0 || gasolineCents <= 0) return null;
  const priceRatio = ethanolCents / gasolineCents;
  const e = byFuel.ETHANOL;
  const g = byFuel.GASOLINE;
  const real = e && g ? e.kmPerL / g.kmPerL : null;
  const breakEven = real ?? ETHANOL_RULE_RATIO;
  const diff = priceRatio - breakEven;
  const better = Math.abs(diff) < 0.005 ? 'TIE' : diff < 0 ? 'ETHANOL' : 'GASOLINE';
  return {
    better,
    priceRatio,
    breakEven,
    basis: real === null ? 'RULE' : 'REAL',
    costPerKm:
      e && g ? { ETHANOL: ethanolCents / e.kmPerL, GASOLINE: gasolineCents / g.kmPerL } : null,
  };
}

/** Preço por litro a partir do total e dos litros, ou total a partir do preço e dos litros. */
export function completePrice(
  totalCents: number | null,
  pricePerLiterCents: number | null,
  liters: number | null,
): { totalCents: number; pricePerLiterCents: number | null } | null {
  if (totalCents !== null)
    return { totalCents, pricePerLiterCents: liters ? totalCents / liters : pricePerLiterCents };
  if (pricePerLiterCents !== null && liters !== null)
    return { totalCents: Math.round(pricePerLiterCents * liters), pricePerLiterCents };
  return null;
}

/** "5,89", "5,899", "5.89" → centavos (pode ter fração: 589,9). null se inválido. */
export function parsePricePerLiter(text: string): number | null {
  const t = text
    .trim()
    .replace(/^R\$\s*/i, '')
    .replace(',', '.');
  if (!/^\d{1,2}(\.\d{1,3})?$/.test(t)) return null;
  const cents = Number(t) * 100;
  return cents >= 50 && cents <= 5000 ? Math.round(cents * 10) / 10 : null;
}
