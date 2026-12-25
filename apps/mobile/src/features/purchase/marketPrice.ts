/** Interpreta reais brasileiros como centavos, sem arredondar ponto flutuante. */
export function parseBrlMinor(text: string): number | null | 'INVALID' {
  const value = text.trim().replace(/^R\$\s*/, '');
  if (!value) return null;
  if (!/^(?:\d{1,9}|\d{1,3}(?:\.\d{3}){1,2})(?:,\d{1,2})?$/.test(value)) return 'INVALID';
  const [reais, fraction = ''] = value.split(',');
  const minor = Number(reais!.replace(/\./g, '')) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(minor) && minor >= 0 ? minor : 'INVALID';
}

export function formatBrlMinor(minor: number): string {
  const absolute = Math.abs(minor);
  const whole = String(Math.floor(absolute / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${minor < 0 ? '−' : ''}R$ ${whole},${String(absolute % 100).padStart(2, '0')}`;
}

export interface FipeReference {
  provider: 'PARALLELUM';
  fipeCode: string;
  yearId: string;
  modelYear: number;
  fuel: string;
  description: string;
  referenceId: string;
  referenceMonth: string;
  valueMinor: number;
  retrievedAt: number;
  currency: 'BRL';
}

/** A tabela usa 32000 no lugar do ano para carro zero km. */
export const yearLabel = (text: string | number): string =>
  String(text).replace(/^32000\b/, 'Zero km');

export interface FipeBinding {
  /** Null quando a versão veio da placa: a tabela foi achada pelo código FIPE. */
  brandId: string | null;
  modelId: string | null;
  verifiedAt: number;
  reference: FipeReference;
}

export interface FipeOption {
  code: string;
  name: string;
}

const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

export function parseFipeReference(value: unknown): FipeReference | null {
  const r = record(value);
  if (
    !r ||
    r.provider !== 'PARALLELUM' ||
    r.currency !== 'BRL' ||
    typeof r.fipeCode !== 'string' ||
    !/^\d{6}-\d$/.test(r.fipeCode) ||
    typeof r.yearId !== 'string' ||
    !/^\d{4,5}-\d{1,3}$/.test(r.yearId) ||
    r.modelYear !== Number(r.yearId.split('-')[0]) ||
    typeof r.referenceId !== 'string' ||
    !/^\d{1,10}$/.test(r.referenceId) ||
    typeof r.description !== 'string' ||
    !r.description ||
    r.description.length > 400 ||
    typeof r.fuel !== 'string' ||
    !r.fuel ||
    r.fuel.length > 40 ||
    typeof r.referenceMonth !== 'string' ||
    !r.referenceMonth ||
    r.referenceMonth.length > 40 ||
    typeof r.valueMinor !== 'number' ||
    !Number.isSafeInteger(r.valueMinor) ||
    r.valueMinor <= 0 ||
    typeof r.retrievedAt !== 'number' ||
    !Number.isFinite(r.retrievedAt)
  )
    return null;
  return {
    provider: r.provider,
    currency: r.currency,
    fipeCode: r.fipeCode,
    yearId: r.yearId,
    modelYear: r.modelYear as number,
    referenceId: r.referenceId,
    description: r.description,
    fuel: r.fuel,
    referenceMonth: r.referenceMonth,
    valueMinor: r.valueMinor,
    retrievedAt: r.retrievedAt,
  };
}

const listId = (value: unknown): value is string | null =>
  value === null || (typeof value === 'string' && /^\d{1,10}$/.test(value));

export function parseFipeBinding(value: unknown): FipeBinding | null {
  const r = record(value);
  const reference = parseFipeReference(r?.reference);
  if (
    !r ||
    !reference ||
    !listId(r.brandId) ||
    !listId(r.modelId) ||
    typeof r.verifiedAt !== 'number' ||
    !Number.isFinite(r.verifiedAt)
  )
    return null;
  return { brandId: r.brandId, modelId: r.modelId, verifiedAt: r.verifiedAt, reference };
}

export function parseFipeOptions(value: unknown): FipeOption[] | null {
  if (!Array.isArray(value) || value.length > 10000) return null;
  const options: FipeOption[] = [];
  for (const raw of value) {
    const item = record(raw);
    if (
      !item ||
      typeof item.code !== 'string' ||
      !/^[\d-]{1,12}$/.test(item.code) ||
      typeof item.name !== 'string' ||
      !item.name ||
      item.name.length > 200
    )
      return null;
    options.push({ code: item.code, name: item.name });
  }
  return options;
}

/** O que a placa revela do carro, já reduzido pelo servidor ao que a FIPE precisa. */
export interface PlateMatch {
  description: string;
  modelYear: number;
  fuel: string | null;
  versions: { fipeCode: string; name: string }[];
}

export function parsePlateMatch(value: unknown): PlateMatch | null {
  const r = record(value);
  if (
    !r ||
    typeof r.description !== 'string' ||
    !r.description ||
    r.description.length > 300 ||
    !Number.isInteger(r.modelYear) ||
    !(r.fuel === null || (typeof r.fuel === 'string' && r.fuel.length <= 60)) ||
    !Array.isArray(r.versions) ||
    r.versions.length > 5
  )
    return null;
  const versions: PlateMatch['versions'] = [];
  for (const raw of r.versions) {
    const v = record(raw);
    if (
      !v ||
      typeof v.fipeCode !== 'string' ||
      !/^\d{6}-\d$/.test(v.fipeCode) ||
      typeof v.name !== 'string' ||
      !v.name ||
      v.name.length > 200
    )
      return null;
    versions.push({ fipeCode: v.fipeCode, name: v.name });
  }
  return {
    description: r.description,
    modelYear: r.modelYear as number,
    fuel: r.fuel,
    versions,
  };
}

export function comparePrice(askingMinor: number, referenceMinor: number) {
  if (
    !Number.isSafeInteger(askingMinor) ||
    askingMinor < 0 ||
    !Number.isSafeInteger(referenceMinor) ||
    referenceMinor <= 0
  )
    return null;
  const differenceMinor = askingMinor - referenceMinor;
  return {
    differenceMinor,
    differencePercent: (differenceMinor / referenceMinor) * 100,
    relative:
      differenceMinor < 0
        ? ('below' as const)
        : differenceMinor > 0
          ? ('above' as const)
          : ('equal' as const),
  };
}

export function referenceFreshness(
  referenceMonth: string,
  at: number,
): 'CURRENT' | 'OLDER' | 'UNKNOWN' {
  const normalized = referenceMonth
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const match = /^([a-z]+) de (\d{4})$/.exec(normalized);
  if (!match) return 'UNKNOWN';
  const names = [
    'janeiro',
    'fevereiro',
    'marco',
    'abril',
    'maio',
    'junho',
    'julho',
    'agosto',
    'setembro',
    'outubro',
    'novembro',
    'dezembro',
  ];
  const month = names.indexOf(match[1] ?? '');
  if (month < 0) return 'UNKNOWN';
  const date = new Date(at);
  const reference = Number(match[2]) * 12 + month;
  const current = date.getFullYear() * 12 + date.getMonth();
  return reference === current ? 'CURRENT' : reference < current ? 'OLDER' : 'UNKNOWN';
}
