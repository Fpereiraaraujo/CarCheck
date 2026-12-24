import { getExpenses } from '@/expenses/expenses';
import { getMaintenance } from '@/maintenance/maintenance';

import { getGarage, setOdometer } from './vehicle';

const DAY_MS = 86_400_000;
/** Mais que isto desde o último km conhecido, só com muitos dias no meio. */
export const JUMP_KM = 5_000;
export const JUMP_KM_PER_DAY = 300;

export interface OdometerPoint {
  at: number;
  km: number;
}

export interface OdometerDoubt {
  kind: 'BEHIND' | 'AHEAD' | 'JUMP';
  /** O registro que não combina com o km digitado. */
  other: OdometerPoint;
}

/**
 * O km digitado combina com os outros registros? O painel só sobe: um dígito a mais estraga o
 * consumo, o custo por km e os avisos de manutenção. Só pergunta, nunca impede (painel trocado).
 */
export function odometerDoubt(
  points: readonly OdometerPoint[],
  km: number,
  at: number,
): OdometerDoubt | null {
  const sorted = [...points].sort((a, b) => a.at - b.at || a.km - b.km);
  // Mesmo dia não tem ordem conhecida: só compara com registros de outro dia.
  const day = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const before = sorted.filter((p) => day(p.at) < day(at));
  const after = sorted.filter((p) => day(p.at) > day(at));
  const higher = before.filter((p) => p.km > km).at(-1);
  if (higher) return { kind: 'BEHIND', other: higher };
  const lower = after.find((p) => p.km < km);
  if (lower) return { kind: 'AHEAD', other: lower };
  const known = sorted.filter((p) => day(p.at) <= day(at)).at(-1);
  if (known) {
    const days = Math.max(0, (at - known.at) / DAY_MS);
    if (km - known.km > JUMP_KM + days * JUMP_KM_PER_DAY) return { kind: 'JUMP', other: known };
  }
  return null;
}

/**
 * Todos os km já informados para o carro: painel, gastos e serviços. `editing` é o gasto que está
 * sendo corrigido: ele fica de fora, e o painel que veio dele também.
 */
export function odometerPoints(
  carId: string,
  editing: { id: string; km: number | null; at: number } | null = null,
): OdometerPoint[] {
  const out: OdometerPoint[] = [];
  const car = getGarage().cars.find((c) => c.id === carId);
  const fromEditing = editing !== null && cameFrom(car, editing);
  if (car && car.odometerKm !== null && car.odometerAt !== null && !fromEditing)
    out.push({ at: car.odometerAt, km: car.odometerKm });
  for (const e of [...getExpenses(), ...getMaintenance().logs])
    if (e.carId === carId && e.km !== null && e.id !== editing?.id)
      out.push({ at: e.at, km: e.km });
  return out;
}

/** O km do painel é o que este gasto tinha registrado? */
function cameFrom(
  car: { odometerKm: number | null; odometerAt: number | null } | undefined,
  record: { km: number | null; at: number },
): boolean {
  return (
    car !== undefined &&
    record.km !== null &&
    car.odometerKm === record.km &&
    car.odometerAt === record.at
  );
}

/**
 * Um gasto com km digitado errado tinha subido o painel. Corrigido o gasto (já salvo), o painel
 * volta para o maior km que resta nos registros. Painel informado à mão não muda.
 */
export function repairOdometer(
  carId: string,
  before: { id: string; km: number | null; at: number },
): void {
  const car = getGarage().cars.find((c) => c.id === carId);
  if (!cameFrom(car, before)) return;
  const others = [...getExpenses(), ...getMaintenance().logs].flatMap((e) =>
    e.carId === carId && e.km !== null ? [{ at: e.at, km: e.km }] : [],
  );
  const top = others.sort((a, b) => b.km - a.km || b.at - a.at)[0];
  if (top) setOdometer(top.km, top.at, carId);
}
