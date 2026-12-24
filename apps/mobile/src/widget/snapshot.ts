import { copy } from '@/copy/pt-BR';
import { formatShortWhen, formatThousands } from '@/design-system/format';
import type { ItemStatus } from '@/maintenance/maintenance';
import { preferences } from '@/preferences/preferences';

/**
 * O que o widget da tela inicial mostra. O app monta e guarda este resumo sempre que os dados
 * mudam; o widget só lê (roda sem abrir o app). Nada sai do celular.
 */
export interface WidgetSnapshot {
  carName: string | null;
  lastCheck: {
    at: number;
    faults: number;
    /** A verificação leu tudo e não achou código. Ausente em resumos antigos: não afirma. */
    clean?: boolean;
    simulated: boolean;
  } | null;
  service: {
    /** IPVA, licenciamento ou seguro. Ausente: item de manutenção. */
    kind?: 'DOCUMENT';
    item: string;
    status: ItemStatus['status'];
    remainingKm: number | null;
    remainingDays: number | null;
  } | null;
  alerts: number;
}

const KEY = 'widget.snapshot' as const;

/** Item mais urgente que vale mostrar (vencido ou chegando; senão o próximo com data ou km). */
export function pickService(items: readonly ItemStatus[]): ItemStatus | null {
  return (
    items.find((i) => i.status === 'OVERDUE') ??
    items.find((i) => i.status === 'SOON') ??
    items
      .filter((i) => i.status === 'OK' && (i.remainingKm !== null || i.remainingDays !== null))
      .sort(
        (a, b) =>
          (a.remainingKm ?? Infinity) - (b.remainingKm ?? Infinity) ||
          (a.remainingDays ?? Infinity) - (b.remainingDays ?? Infinity),
      )[0] ??
    null
  );
}

export function readSnapshot(): WidgetSnapshot | null {
  try {
    const raw = preferences().get(KEY);
    return raw ? (JSON.parse(raw) as WidgetSnapshot) : null;
  } catch {
    return null;
  }
}

/** Guarda e diz se mudou (para não acordar o widget à toa). */
export function writeSnapshot(s: WidgetSnapshot): boolean {
  const json = JSON.stringify(s);
  if (preferences().get(KEY) === json) return false;
  preferences().set(KEY, json);
  return true;
}

export interface WidgetLines {
  title: string;
  check: string;
  service: string;
  alerts: string;
  simulated: boolean;
}

const w = copy.widget;

export function widgetLines(s: WidgetSnapshot | null, now: number): WidgetLines {
  if (!s || !s.carName)
    return { title: w.label, check: w.noCar, service: '', alerts: '', simulated: false };
  const check = s.lastCheck
    ? s.lastCheck.faults > 0
      ? w.checkFaults(formatShortWhen(s.lastCheck.at, now), s.lastCheck.faults)
      : s.lastCheck.clean
        ? w.checkOk(formatShortWhen(s.lastCheck.at, now))
        : w.checkPartial(formatShortWhen(s.lastCheck.at, now))
    : w.noCheck;
  let service: string = w.noService;
  const sv = s.service;
  if (sv) {
    if (sv.kind === 'DOCUMENT' && sv.status === 'OVERDUE') service = w.documentOverdue(sv.item);
    else if (sv.kind === 'DOCUMENT' && sv.remainingDays === 0) service = w.documentToday(sv.item);
    else if (sv.status === 'OVERDUE') service = w.serviceOverdue(sv.item);
    else if (sv.remainingKm !== null && sv.remainingKm >= 0)
      service = w.serviceKm(sv.item, formatThousands(sv.remainingKm));
    else if (sv.remainingDays !== null && sv.remainingDays >= 0)
      service = w.serviceDays(sv.item, sv.remainingDays);
    else if (sv.status === 'SOON') service = w.serviceSoon(sv.item);
  }
  return {
    title: s.carName,
    check,
    service,
    alerts: w.alerts(s.alerts),
    simulated: s.lastCheck?.simulated ?? false,
  };
}
