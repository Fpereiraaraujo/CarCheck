import { FUELS, TRANSMISSIONS, type Fuel, type Transmission } from '@/vehicle/vehicle';

/**
 * Catálogo de veículos (ADR 0014). Um "pacote" é um arquivo JSON versionado, gerado por um
 * importador a partir de uma fonte autorizada (hoje: tabelas públicas do PBE Veicular do
 * Inmetro). O app traz um pacote embutido e aceita pacotes mais novos depois.
 *
 * Regra: especificação técnica (motor, câmbio, combustível) só existe no pacote quando a fonte
 * diz. Campo que a fonte não traz fica null e o app mostra "não informado". Nada de
 * compatibilidade OBD2 no catálogo: isso só o scanner responde.
 */

export const CATALOG_SCHEMA = 1;
const MAX_NAME = 60;
const MAX_ID = 80;

export interface CatalogSource {
  /** Ex.: "Inmetro — PBE Veicular". */
  name: string;
  url: string;
  /** Termos de uso da fonte, como a fonte os descreve. */
  license: string;
  /** Data da coleta (AAAA-MM-DD). */
  retrievedAt: string;
}

export interface CatalogVersion {
  id: string;
  /** Nome da versão como a fonte escreve. */
  name: string;
  engine: string | null;
  transmission: Transmission | null;
  fuel: Fuel | null;
  /**
   * Código do câmbio como a fonte escreve (ex.: "A-6", "DCT-7", "CVT"). Ausente se a fonte não
   * traz. Mostrado traduzido pela legenda da própria fonte, sem interpretar além dela.
   */
  gearbox?: string;
}

export interface CatalogYear {
  year: number;
  versions: CatalogVersion[];
}

export interface CatalogModel {
  id: string;
  name: string;
  years: CatalogYear[];
}

export interface CatalogMake {
  id: string;
  name: string;
  /** Chave de um logotipo autorizado em `brandLogos` (null: o app mostra as iniciais). */
  logo: string | null;
  models: CatalogModel[];
}

export interface CatalogPack {
  schema: typeof CATALOG_SCHEMA;
  /** Identifica a linha de pacotes (ex.: "br-inmetro-pbe"). */
  id: string;
  /** Inteiro crescente (AAAAMMDDNN). Só um pacote mais novo substitui o atual. */
  version: number;
  sources: CatalogSource[];
  makes: CatalogMake[];
}

const str = (v: unknown, max = MAX_NAME): string =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const rec = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {};

function parseVersion(raw: unknown): CatalogVersion | null {
  const r = rec(raw);
  const id = str(r.id, MAX_ID);
  const name = str(r.name);
  if (!id || !name) return null;
  const engine = str(r.engine, 20);
  const version: CatalogVersion = {
    id,
    name,
    engine: engine || null,
    transmission: TRANSMISSIONS.includes(r.transmission as Transmission)
      ? (r.transmission as Transmission)
      : null,
    fuel: FUELS.includes(r.fuel as Fuel) ? (r.fuel as Fuel) : null,
  };
  const gearbox = str(r.gearbox, 12);
  if (/^(M|MT|A|AT|CVT|DCT|MTA|AMT|DHT)(-\d{1,2})?$/.test(gearbox)) version.gearbox = gearbox;
  return version;
}

function uniqueBy<T>(items: (T | null)[], key: (t: T) => string | number): T[] {
  const seen = new Set<string | number>();
  const out: T[] = [];
  for (const item of items) {
    if (!item || seen.has(key(item))) continue;
    seen.add(key(item));
    out.push(item);
  }
  return out;
}

/**
 * Lê um pacote sem confiar nele: item sem id ou nome sai, id repetido sai, ano fora da faixa
 * sai, especificação desconhecida vira null. Pacote de outro formato devolve null.
 */
export function parseCatalogPack(json: string | null): CatalogPack | null {
  if (!json) return null;
  try {
    return parseCatalogValue(JSON.parse(json));
  } catch {
    return null;
  }
}

/** Mesmo que `parseCatalogPack`, para um objeto já lido (o pacote embutido no app). */
export function parseCatalogValue(value: unknown): CatalogPack | null {
  const raw = rec(value);
  if (raw.schema !== CATALOG_SCHEMA) return null;
  const id = str(raw.id, MAX_ID);
  const version = raw.version;
  if (!id || typeof version !== 'number' || !Number.isInteger(version) || version < 0) return null;
  const sources = arr(raw.sources)
    .map((s) => {
      const r = rec(s);
      return {
        name: str(r.name, 120),
        url: str(r.url, 300),
        license: str(r.license, 300),
        retrievedAt: str(r.retrievedAt, 10),
      };
    })
    .filter((s) => s.name);
  const makes = uniqueBy(
    arr(raw.makes).map((m): CatalogMake | null => {
      const r = rec(m);
      const makeId = str(r.id, MAX_ID);
      const name = str(r.name);
      if (!makeId || !name) return null;
      const models = uniqueBy(
        arr(r.models).map((mo): CatalogModel | null => {
          const ro = rec(mo);
          const modelId = str(ro.id, MAX_ID);
          const modelName = str(ro.name);
          if (!modelId || !modelName) return null;
          const years = uniqueBy(
            arr(ro.years).map((y): CatalogYear | null => {
              const ry = rec(y);
              const year = ry.year;
              if (typeof year !== 'number' || !Number.isInteger(year) || year < 1900 || year > 2200)
                return null;
              const versions = uniqueBy(arr(ry.versions).map(parseVersion), (v) => v.id).sort(
                (a, b) => compareText(a.name, b.name),
              );
              // Ano sem versão não entra: a escolha sempre termina numa versão da fonte.
              return versions.length ? { year, versions } : null;
            }),
            (y) => y.year,
          ).sort((a, b) => b.year - a.year);
          return years.length ? { id: modelId, name: modelName, years } : null;
        }),
        (mo) => mo.id,
      ).sort((a, b) => compareText(a.name, b.name));
      const logo = str(r.logo, MAX_ID);
      return models.length ? { id: makeId, name, logo: logo || null, models } : null;
    }),
    (m) => m.id,
  ).sort((a, b) => compareText(a.name, b.name));
  return { schema: CATALOG_SCHEMA, id, version, sources, makes };
}

/** Minúsculas e sem acento: "Citroën" acha com "citroen". */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, ' ')
    .trim();
}

function compareText(a: string, b: string): number {
  return normalizeText(a).localeCompare(normalizeText(b));
}

/**
 * Filtra pelo texto digitado: todas as palavras precisam aparecer (em qualquer ordem).
 * Quem começa com o texto vem primeiro; depois, a ordem original.
 */
export function searchByName<T>(items: readonly T[], query: string, name: (t: T) => string): T[] {
  const q = normalizeText(query);
  if (!q) return [...items];
  const words = q.split(' ');
  const hits = items.filter((item) => {
    const n = normalizeText(name(item));
    return words.every((w) => n.includes(w));
  });
  const starts = hits.filter((item) => normalizeText(name(item)).startsWith(q));
  return [...starts, ...hits.filter((item) => !starts.includes(item))];
}

export interface CatalogSelection {
  makeId: string;
  modelId: string;
  year: number;
  versionId: string;
}

export interface ResolvedSelection {
  make: CatalogMake;
  model: CatalogModel;
  year: CatalogYear;
  version: CatalogVersion;
}

/** Encontra a escolha no pacote; null se algo não existir mais (pacote atualizado). */
export function resolveSelection(
  pack: CatalogPack,
  sel: CatalogSelection,
): ResolvedSelection | null {
  const make = pack.makes.find((m) => m.id === sel.makeId);
  const model = make?.models.find((m) => m.id === sel.modelId);
  const year = model?.years.find((y) => y.year === sel.year);
  const version = year?.versions.find((v) => v.id === sel.versionId);
  return make && model && year && version ? { make, model, year, version } : null;
}

/** Quantos itens o pacote tem (para a tela de Ajuda). */
export function catalogStats(pack: CatalogPack): {
  makes: number;
  models: number;
  versions: number;
} {
  let models = 0;
  let versions = 0;
  for (const m of pack.makes) {
    models += m.models.length;
    for (const mo of m.models) for (const y of mo.years) versions += y.versions.length;
  }
  return { makes: pack.makes.length, models, versions };
}

export type GearboxKind = 'M' | 'A' | 'CVT' | 'DCT' | 'AMT' | 'DHT';

/** "A-6" → { kind: 'A', gears: 6 }. Segue a legenda das tabelas do PBE. */
export function parseGearbox(code: string): { kind: GearboxKind; gears: number | null } | null {
  const m = /^(M|MT|A|AT|CVT|DCT|MTA|AMT|DHT)(?:-(\d{1,2}))?$/.exec(code);
  if (!m) return null;
  const raw = m[1]!;
  const kind: GearboxKind =
    raw === 'MT' ? 'M' : raw === 'AT' ? 'A' : raw === 'MTA' ? 'AMT' : (raw as GearboxKind);
  return { kind, gears: m[2] ? Number(m[2]) : null };
}
