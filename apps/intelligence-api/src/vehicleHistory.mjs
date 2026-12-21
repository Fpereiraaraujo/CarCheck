export const HISTORY_CATEGORIES = [
  'IDENTITY',
  'THEFT',
  'RESTRICTIONS',
  'AUCTION',
  'ACCIDENT',
  'RECALL',
  'DEBTS',
  'MILEAGE',
];
export const HISTORY_STATUSES = [
  'FOUND',
  'NO_RECORD_IN_SOURCE',
  'NOT_INCLUDED',
  'UNSUPPORTED',
  'UNAVAILABLE',
  'INCONCLUSIVE',
  'NOT_REQUESTED',
];

/** Tipos de apontamento que podem ser mostrados. Nada de nomes, documentos ou payload bruto. */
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
];

/** Resultado normalizado por categoria, sem atributos pessoais nem payload bruto. */
export function normalizeHistoryCategories(items) {
  if (!Array.isArray(items)) throw new Error('INVALID_HISTORY_RESPONSE');
  const seen = new Set();
  for (const item of items) {
    if (
      !item ||
      !HISTORY_CATEGORIES.includes(item.category) ||
      seen.has(item.category) ||
      !HISTORY_STATUSES.includes(item.status)
    )
      throw new Error('INVALID_HISTORY_RESPONSE');
    if (
      ['FOUND', 'NO_RECORD_IN_SOURCE'].includes(item.status) &&
      (typeof item.source !== 'string' || !item.source || !Number.isFinite(item.queriedAt))
    )
      throw new Error('INVALID_HISTORY_RESPONSE');
    seen.add(item.category);
  }
  return HISTORY_CATEGORIES.map((category) => {
    const item = items.find((value) => value.category === category);
    return item
      ? {
          category,
          status: item.status,
          source: typeof item.source === 'string' ? item.source.slice(0, 100) : null,
          queriedAt: Number.isFinite(item.queriedAt) ? item.queriedAt : null,
          codes: Array.isArray(item.codes)
            ? [...new Set(item.codes.filter((code) => HISTORY_CODES.includes(code)))]
            : [],
          count: Number.isSafeInteger(item.count) && item.count >= 0 ? item.count : null,
        }
      : {
          category,
          status: 'NOT_REQUESTED',
          source: null,
          queriedAt: null,
          codes: [],
          count: null,
        };
  });
}

/** Contrato de contratação futura. Nenhum fornecedor de histórico está ativo. */
export const disabledHistoryProvider = {
  capabilities: () => ({ available: false, categories: normalizeHistoryCategories([]) }),
  quote: () => {
    throw new Error('HISTORY_DISABLED');
  },
  submit: () => {
    throw new Error('HISTORY_DISABLED');
  },
  status: () => {
    throw new Error('HISTORY_DISABLED');
  },
  fetchResult: () => {
    throw new Error('HISTORY_DISABLED');
  },
};
