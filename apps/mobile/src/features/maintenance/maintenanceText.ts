import { copy } from '@/copy/pt-BR';
import { formatDate, formatThousands } from '@/design-system/format';
import type { StatusTone } from '@/design-system/tokens';
import type { DueStatus, Interval, ItemStatus } from '@/maintenance/maintenance';

const m = copy.maintenance;

/** Estado nunca só por cor: o selo leva ícone e texto (StatusBadge). */
export const STATUS_TONE: Record<DueStatus, StatusTone> = {
  OVERDUE: 'serious',
  SOON: 'attention',
  OK: 'ok',
  UNKNOWN: 'neutral',
};

export function intervalText(i: Interval): string {
  return m.interval(i.km !== null ? formatThousands(i.km) : null, i.months);
}

/** O que falta (ou passou) em km e em dias, numa linha só. */
export function remainingText(s: ItemStatus): string {
  return [
    s.remainingKm === null
      ? ''
      : s.remainingKm >= 0
        ? m.remainingKm(formatThousands(s.remainingKm))
        : m.passedKm(formatThousands(-s.remainingKm)),
    s.remainingDays === null
      ? ''
      : s.remainingDays >= 0
        ? m.remainingDays(s.remainingDays)
        : m.passedDays(-s.remainingDays),
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Linhas de detalhe de um item: última troca, quando vence, quanto falta e a previsão pelo uso. */
export function statusLines(s: ItemStatus, forecast: number | null = null, now = 0): string[] {
  if (!s.last) return [m.lastNone];
  const lines = [
    m.last(formatDate(s.last.at), s.last.km !== null ? formatThousands(s.last.km) : null),
  ];
  const due = [
    s.dueKm !== null ? m.dueKm(formatThousands(s.dueKm)) : '',
    s.dueAt !== null ? m.dueDate(formatDate(s.dueAt)) : '',
  ].filter(Boolean);
  if (due.length) lines.push(m.due(due.join(' ou ')));
  const remaining = remainingText(s);
  if (remaining) lines.push(remaining);
  if (forecast !== null)
    lines.push(forecast <= now ? m.forecastNow : m.forecast(formatDate(forecast)));
  return lines;
}

/** Id local de um registro (serviço ou gasto). */
export function newRecordId(now: number): string {
  return `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
