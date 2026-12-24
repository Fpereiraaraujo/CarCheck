import type { Expense } from '@/expenses/expenses';
import type { Car } from '@/vehicle/vehicle';

import type { ItemStatus, ServiceLog } from './maintenance';

const DAY_MS = 86_400_000;
/** Só o uso recente conta: quem mudou de emprego no ano passado anda outra coisa hoje. */
export const USAGE_WINDOW_DAYS = 180;
/** Com menos que isto o ritmo é chute (uma viagem só muda tudo). */
export const MIN_USAGE_DAYS = 30;
export const MIN_USAGE_KM = 300;
/** Previsão mais longe que isto não ajuda ninguém. */
export const MAX_FORECAST_DAYS = 730;

interface Point {
  at: number;
  km: number;
}

/**
 * Quantos km por dia o carro anda, pelas quilometragens que a pessoa informou (painel, gastos,
 * abastecimentos e trocas). Sem dados suficientes, ou com um km que "volta" (digitado errado),
 * devolve null em vez de um número ruim.
 */
export function kmPerDay(
  car: Pick<Car, 'id' | 'odometerKm' | 'odometerAt'>,
  expenses: readonly Expense[],
  logs: readonly ServiceLog[],
  now: number,
): number | null {
  const points: Point[] = [];
  for (const e of [...expenses, ...logs])
    if (e.carId === car.id && e.km !== null) points.push({ at: e.at, km: e.km });
  if (car.odometerKm !== null && car.odometerAt !== null)
    points.push({ at: car.odometerAt, km: car.odometerKm });
  const recent = points
    .filter((p) => p.at <= now && p.at >= now - USAGE_WINDOW_DAYS * DAY_MS)
    .sort((a, b) => a.at - b.at || a.km - b.km);
  const first = recent[0];
  const last = recent.at(-1);
  if (!first || !last) return null;
  for (let i = 1; i < recent.length; i++)
    if ((recent[i]?.km ?? 0) < (recent[i - 1]?.km ?? 0)) return null;
  const days = (last.at - first.at) / DAY_MS;
  const km = last.km - first.km;
  return days >= MIN_USAGE_DAYS && km >= MIN_USAGE_KM ? km / days : null;
}

/**
 * Quando o item deve vencer por km, no ritmo de uso do carro. Null se não dá para prever, se já
 * passou, se a data do item vence antes (aí ela manda) ou se a previsão é longe demais.
 */
export function forecastByUsage(
  s: Pick<ItemStatus, 'status' | 'remainingKm' | 'dueAt'>,
  odometerAt: number | null,
  rate: number | null,
  now: number,
): number | null {
  if (rate === null || rate <= 0 || odometerAt === null || s.remainingKm === null) return null;
  if (s.status === 'OVERDUE' || s.remainingKm <= 0) return null;
  const at = odometerAt + (s.remainingKm / rate) * DAY_MS;
  // O ritmo diz que já passou, mas o painel não confirma: a previsão vira "agora".
  const due = Math.max(at, now);
  if (due > now + MAX_FORECAST_DAYS * DAY_MS) return null;
  return s.dueAt !== null && s.dueAt <= due ? null : due;
}
