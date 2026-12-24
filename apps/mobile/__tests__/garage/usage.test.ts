import type { Expense } from '@/expenses/expenses';
import type { ServiceLog } from '@/maintenance/maintenance';
import { forecastByUsage, kmPerDay } from '@/maintenance/usage';

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 24, 12).getTime();
const car = { id: 'a', odometerKm: 50_000, odometerAt: NOW };
const spent = (days: number, km: number | null, carId = 'a') =>
  ({ carId, at: NOW - days * DAY, km }) as Expense;

describe('ritmo de uso', () => {
  it('usa painel, gastos e trocas do próprio carro', () => {
    expect(kmPerDay(car, [spent(50, 48_000), spent(60, 1, 'b'), spent(55, null)], [], NOW)).toBe(
      40,
    );
    const log = { carId: 'a', at: NOW - 100 * DAY, km: 45_000 } as ServiceLog;
    expect(kmPerDay(car, [], [log], NOW)).toBe(50);
  });

  it('sem dados suficientes ou com km que volta: não calcula', () => {
    expect(kmPerDay(car, [], [], NOW)).toBeNull();
    expect(kmPerDay(car, [spent(10, 48_000)], [], NOW)).toBeNull();
    expect(kmPerDay(car, [spent(60, 49_900)], [], NOW)).toBeNull();
    expect(kmPerDay(car, [spent(60, 45_000), spent(30, 480_000)], [], NOW)).toBeNull();
    // Uso de um ano atrás não conta.
    expect(kmPerDay(car, [spent(365, 30_000)], [], NOW)).toBeNull();
  });

  it('previsão conta a partir do dia em que o km foi informado', () => {
    const s = { status: 'OK' as const, remainingKm: 1_000, dueAt: null };
    expect(forecastByUsage(s, NOW - 5 * DAY, 50, NOW)).toBe(NOW + 15 * DAY);
    // Já deveria ter passado, mas o painel não confirma.
    expect(forecastByUsage(s, NOW - 90 * DAY, 50, NOW)).toBe(NOW);
  });

  it('a data do item vence antes, item vencido ou previsão longe demais: sem previsão', () => {
    const s = { status: 'OK' as const, remainingKm: 1_000, dueAt: NOW + 10 * DAY };
    expect(forecastByUsage(s, NOW, 50, NOW)).toBeNull();
    expect(forecastByUsage({ ...s, status: 'OVERDUE', dueAt: null }, NOW, 50, NOW)).toBeNull();
    expect(forecastByUsage({ ...s, remainingKm: 90_000, dueAt: null }, NOW, 50, NOW)).toBeNull();
    expect(forecastByUsage(s, NOW, null, NOW)).toBeNull();
  });
});
