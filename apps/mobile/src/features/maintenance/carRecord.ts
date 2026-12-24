import { copy } from '@/copy/pt-BR';
import { formatDate, formatThousands } from '@/design-system/format';
import type { Expense } from '@/expenses/expenses';
import type { HistoryEntry } from '@/history/HistoryStore';
import type { ServiceLog } from '@/maintenance/maintenance';
import { isCleanCheck } from '@/obd/cleanCheck';
import { vehicleName, type Car } from '@/vehicle/vehicle';

import { escapeHtml } from '../purchase/purchaseDocument';

/**
 * Caderneta do carro: o que a pessoa anotou (serviços e peças) e as verificações feitas com o
 * scanner, em ordem de data, para mostrar na oficina ou na hora de vender. Sem valores pagos, sem
 * dado simulado e sem dizer que o carro está bom: só o que foi registrado e quando.
 */
export interface CarRecordInput {
  car: Car;
  logs: readonly ServiceLog[];
  expenses: readonly Expense[];
  /** Verificações deste carro. */
  checks: readonly HistoryEntry[];
  now: number;
}

export interface CarRecordRow {
  at: number;
  km: number | null;
  text: string;
  note: string;
}

export interface CarRecord {
  services: CarRecordRow[];
  checks: CarRecordRow[];
}

const c = copy.carRecord;
const newestFirst = (a: CarRecordRow, b: CarRecordRow) => b.at - a.at;

export function carRecordRows(input: Omit<CarRecordInput, 'now'>): CarRecord {
  const { car } = input;
  const logs = input.logs.filter((l) => l.carId === car.id);
  // O custo de um serviço vira um gasto com o id do serviço: é o mesmo serviço, não outro.
  const fromLogs = new Set(logs.map((l) => `${l.id}-e`));
  const services: CarRecordRow[] = [
    ...logs.map((l) => ({
      at: l.at,
      km: l.km,
      text: l.items.map((i) => copy.maintenance.items[i].name).join(', '),
      note: l.note,
    })),
    ...input.expenses
      .filter(
        (e) =>
          e.carId === car.id &&
          (e.category === 'MAINTENANCE' || e.category === 'PARTS') &&
          !fromLogs.has(e.id),
      )
      .map((e) => ({
        at: e.at,
        km: e.km,
        text: copy.expenses.categories[e.category],
        note: e.note,
      })),
  ].sort(newestFirst);
  const checks: CarRecordRow[] = input.checks
    .filter((h) => h.result.origin === 'REAL')
    .map(({ result }) => ({
      at: result.finishedAt,
      km: null,
      text: result.dtcs.length
        ? c.codes([...new Set(result.dtcs.map((d) => d.code))].join(', '))
        : isCleanCheck(result)
          ? c.noCodes
          : c.incomplete,
      note: '',
    }))
    .sort(newestFirst);
  return { services, checks };
}

function carDetails(car: Car): string {
  return [
    car.version,
    car.engine,
    car.fuel ? copy.vehicle.fuels[car.fuel] : null,
    car.odometerKm !== null && car.odometerAt !== null
      ? c.odometer(formatThousands(car.odometerKm), formatDate(car.odometerAt))
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

const when = (r: CarRecordRow) =>
  copy.maintenance.logLine(formatDate(r.at), r.km !== null ? formatThousands(r.km) : null);

export function carRecordDocument(input: CarRecordInput): { html: string; text: string } {
  const { car, now } = input;
  const { services, checks } = carRecordRows(input);
  const e = escapeHtml;
  const details = carDetails(car);
  const textRows = (rows: CarRecordRow[], empty: string) =>
    rows.length
      ? rows.map((r) => `- ${when(r)}: ${[r.text, r.note].filter(Boolean).join(' · ')}`)
      : [empty];
  const text = [
    c.title,
    vehicleName(car),
    details,
    c.generated(formatDate(now)),
    '',
    `${c.servicesTitle}:`,
    ...textRows(services, c.noServices),
    '',
    `${c.checksTitle}:`,
    ...textRows(checks, c.noChecks),
    '',
    c.disclaimer,
  ].join('\n');
  const table = (rows: CarRecordRow[], empty: string) =>
    rows.length
      ? `<table><tbody>${rows
          .map(
            (r) =>
              `<tr><td class="when">${e(when(r))}</td><td>${e(r.text)}${
                r.note ? `<p class="hint">${e(r.note)}</p>` : ''
              }</td></tr>`,
          )
          .join('')}</tbody></table>`
      : `<p>${e(empty)}</p>`;
  const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>${e(c.title)}</title>
<style>
  @page { size: A4; margin: 16mm 14mm; }
  body { font-family: Roboto, Arial, sans-serif; color: #111827; font-size: 11pt; line-height: 1.4; }
  h1 { font-size: 18pt; margin: 0 0 4px; color: #0E1235; }
  h2 { font-size: 13pt; margin: 18px 0 6px; border-bottom: 2px solid #FF5A66; padding-bottom: 3px; page-break-after: avoid; }
  .car { font-size: 13pt; font-weight: 700; margin: 8px 0 2px; }
  .meta, .hint { color: #4B5563; margin: 0; }
  .hint { font-size: 9.5pt; }
  table { width: 100%; border-collapse: collapse; }
  tr, .disclaimer { page-break-inside: avoid; }
  td { border-bottom: 1px solid #E5E7EB; padding: 5px 4px; vertical-align: top; }
  .when { width: 38%; }
  .disclaimer { margin-top: 18px; padding: 10px; border: 1px solid #D1D5DB; border-radius: 6px; font-size: 9.5pt; color: #374151; }
</style></head><body>
<h1>${e(c.title)}</h1>
<p class="car">${e(vehicleName(car))}</p>
<p class="meta">${e(details)}</p>
<p class="meta">${e(c.generated(formatDate(now)))}</p>
<h2>${e(c.servicesTitle)}</h2>
${table(services, c.noServices)}
<h2>${e(c.checksTitle)}</h2>
${table(checks, c.noChecks)}
<div class="disclaimer">${e(c.disclaimer)}</div>
</body></html>`;
  return { html, text };
}
