import { copy } from '@/copy/pt-BR';

/** Histórico documental por placa, já normalizado pelo servidor CarCheck (ADR 0022). */
export const HISTORY_CATEGORIES = [
  'IDENTITY',
  'THEFT',
  'RESTRICTIONS',
  'AUCTION',
  'ACCIDENT',
  'RECALL',
  'DEBTS',
  'MILEAGE',
] as const;
export type HistoryCategory = (typeof HISTORY_CATEGORIES)[number];

export const HISTORY_STATUSES = [
  'FOUND',
  'NO_RECORD_IN_SOURCE',
  'NOT_INCLUDED',
  'UNSUPPORTED',
  'UNAVAILABLE',
  'INCONCLUSIVE',
  'NOT_REQUESTED',
] as const;
export type HistoryStatus = (typeof HISTORY_STATUSES)[number];

export const HISTORY_CODES = [
  'FINANCEIRA',
  'RENAJUD',
  'JUDICIAL',
  'ADMINISTRATIVA',
  'TRIBUTARIA',
  'GUINCHO',
  'ROUBO_FURTO',
  'ROUBO_FURTO_ENCERRADO',
  'KM_QUEDA',
  'COMUNICACAO_VENDA',
  'OUTRA',
  'IPVA',
  'LICENCIAMENTO',
  'DPVAT',
  'MULTA',
  'OUTRO',
] as const;
export type HistoryCode = (typeof HISTORY_CODES)[number];

/** Categorias que aparecem para o comprador (as outras o pacote atual não consulta). */
export const SHOWN_CATEGORIES: readonly HistoryCategory[] = [
  'THEFT',
  'RESTRICTIONS',
  'AUCTION',
  'MILEAGE',
  'ACCIDENT',
  'DEBTS',
];

export interface HistoryItem {
  category: HistoryCategory;
  status: HistoryStatus;
  source: string | null;
  queriedAt: number | null;
  codes: HistoryCode[];
  count: number | null;
}

export interface VehicleHistory {
  provider: string;
  /** `test` = sandbox com placas fictícias. Nunca é apresentado como dado real. */
  environment: 'test' | 'live';
  queriedAt: number;
  complete: boolean;
  categories: HistoryItem[];
}

const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const includes = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === 'string' && (list as readonly string[]).includes(value);

/** Lê a resposta (ou o rascunho salvo) sem confiar nela. */
export function parseVehicleHistory(value: unknown): VehicleHistory | null {
  const r = record(value);
  if (
    !r ||
    typeof r.provider !== 'string' ||
    !r.provider ||
    r.provider.length > 40 ||
    (r.environment !== 'test' && r.environment !== 'live') ||
    typeof r.queriedAt !== 'number' ||
    !Number.isFinite(r.queriedAt) ||
    !Array.isArray(r.categories) ||
    r.categories.length > HISTORY_CATEGORIES.length
  )
    return null;
  const categories: HistoryItem[] = [];
  for (const raw of r.categories) {
    const item = record(raw);
    if (
      !item ||
      !includes(HISTORY_CATEGORIES, item.category) ||
      !includes(HISTORY_STATUSES, item.status) ||
      categories.some((c) => c.category === item.category)
    )
      return null;
    categories.push({
      category: item.category,
      status: item.status,
      source: typeof item.source === 'string' ? item.source.slice(0, 100) : null,
      queriedAt:
        typeof item.queriedAt === 'number' && Number.isFinite(item.queriedAt)
          ? item.queriedAt
          : null,
      codes: Array.isArray(item.codes)
        ? item.codes.filter((code): code is HistoryCode => includes(HISTORY_CODES, code))
        : [],
      count:
        typeof item.count === 'number' && Number.isSafeInteger(item.count) && item.count >= 0
          ? item.count
          : null,
    });
  }
  return {
    provider: r.provider,
    environment: r.environment,
    queriedAt: r.queriedAt,
    complete: r.complete === true,
    categories,
  };
}

export function historyItem(history: VehicleHistory, category: HistoryCategory): HistoryItem {
  return (
    history.categories.find((item) => item.category === category) ?? {
      category,
      status: 'NOT_REQUESTED',
      source: null,
      queriedAt: null,
      codes: [],
      count: null,
    }
  );
}

export function historyHasFindings(history: VehicleHistory): boolean {
  return history.categories.some((item) => item.status === 'FOUND');
}

/** "Leilão: Consta apontamento (2 registros de leilão)". */
export function describeHistoryItem(item: HistoryItem): string {
  const p = copy.purchase;
  const details = [
    ...item.codes.map((code) => p.historyCodes[code]),
    ...(item.category === 'AUCTION' && item.count ? [p.historyAuctionCount(item.count)] : []),
    ...(item.category === 'MILEAGE' && item.count ? [p.historyKmCount(item.count)] : []),
  ];
  return `${p.historyCategory[item.category]}: ${p.historyStatus[item.status]}${
    details.length ? ` (${details.join(', ')})` : ''
  }`;
}

/** Linhas do laudo (texto e PDF). Resultado de teste sempre leva o aviso. */
export function historyReportLines(history: VehicleHistory | undefined, date: string): string[] {
  const p = copy.purchase;
  if (!history) return [p.historyNotRequested];
  return [
    ...(history.environment === 'test' ? [p.historyTestBadge] : []),
    ...SHOWN_CATEGORIES.map((category) => describeHistoryItem(historyItem(history, category))),
    ...(history.complete ? [] : [p.historyIncomplete]),
    p.historySource(history.provider, date),
    p.historyScope,
  ];
}
