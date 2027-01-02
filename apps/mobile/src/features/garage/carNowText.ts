import type { Href } from 'expo-router';

import { copy } from '@/copy/pt-BR';
import { formatDate, formatShortWhen, nowMs } from '@/design-system/format';
import type { IconName, StatusTone } from '@/design-system/tokens';
import { formatMoney } from '@/expenses/expenses';
import type { DocumentStatus } from '@/documents/documents';
import type { CarNow } from '@/vehicle/useCarNow';

const t = copy.garageHub.now;
const f = copy.features.items;

export interface NowText {
  text: string;
  tone: StatusTone;
}

function documentText(d: DocumentStatus): NowText {
  const name = copy.documents.items[d.document];
  const days = d.remainingDays ?? 0;
  return {
    text:
      d.status === 'OVERDUE'
        ? t.documentOverdue(name)
        : days === 0
          ? t.documentToday(name)
          : t.documentDays(name, days),
    tone: d.status === 'OVERDUE' || d.status === 'SOON' ? 'attention' : 'neutral',
  };
}

const marked = (text: string, origin: string) => (origin === 'REAL' ? text : t.simulated(text));

/** Uma linha por bloco do Meu carro: o que já se sabe ou o que fazer primeiro. */
export function carNowText(now: CarNow, checks: number): Record<NowKey, NowText> {
  const plain = (text: string): NowText => ({ text, tone: 'neutral' });
  const { overdue, soon, tracked } = now.maintenance;
  return {
    maintenance: overdue
      ? { text: t.overdue(overdue), tone: 'attention' }
      : soon
        ? { text: t.soon(soon), tone: 'attention' }
        : tracked
          ? { text: t.upToDate, tone: 'ok' }
          : plain(t.maintenanceStart),
    documents: now.document ? documentText(now.document) : plain(t.documentsStart),
    expenses: plain(
      now.monthCents === null ? t.expensesStart : t.expensesMonth(formatMoney(now.monthCents)),
    ),
    fuelups: plain(
      now.fuel.kmPerL !== null
        ? t.fuelAverage(now.fuel.kmPerL.toFixed(1).replace('.', ','))
        : now.fuel.count
          ? t.fuelups(now.fuel.count)
          : t.fuelStart,
    ),
    drives: plain(
      now.lastDrive
        ? marked(
            t.lastDrive(
              now.lastDrive.km.toFixed(1).replace('.', ','),
              formatShortWhen(now.lastDrive.startedAt, nowMs()).split(', ')[0] ?? '',
            ),
            now.lastDrive.origin,
          )
        : t.drivesStart,
    ),
    battery: plain(
      now.lastBattery
        ? marked(t.batteryAt(formatDate(now.lastBattery.at)), now.lastBattery.origin)
        : t.batteryStart,
    ),
    history: plain(checks ? t.checks(checks) : t.checksStart),
    consumption: plain(t.consumption),
  };
}

export type NowKey =
  | 'maintenance'
  | 'documents'
  | 'expenses'
  | 'fuelups'
  | 'drives'
  | 'battery'
  | 'history'
  | 'consumption';

/** O que está vencido ou perto de vencer, para o Início. Nada vencendo: null (sem linha vazia). */
export function dueSoon(
  now: CarNow,
): { icon: IconName; title: string; detail: string; tone: StatusTone; href: Href } | null {
  const { overdue, soon } = now.maintenance;
  const d = now.document;
  const doc = d && (d.status === 'OVERDUE' || d.status === 'SOON') ? documentText(d) : null;
  const care = overdue ? t.overdue(overdue) : soon ? t.soon(soon) : null;
  if (care && (overdue || !doc))
    return {
      icon: 'construct-outline',
      title: f.maintenance,
      detail: [care, doc?.text].filter(Boolean).join(' · '),
      tone: 'attention',
      href: '/manutencao',
    };
  if (doc)
    return {
      icon: 'calendar-outline',
      title: f.documents,
      detail: [doc.text, care].filter(Boolean).join(' · '),
      tone: 'attention',
      href: '/documentos',
    };
  return null;
}
